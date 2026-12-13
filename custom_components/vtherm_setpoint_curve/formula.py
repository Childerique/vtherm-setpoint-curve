"""Les formules saisies par l'utilisateur : lecture, vérification et calcul.

L'utilisateur peut écrire lui-même la courbe, par exemple :

    2 - 0.1 * x
    max(0, 1.5 - 0.05 * x ^ 1.2)
    si(x < 5, 1.5, 3 / x)

où x est l'écart en °C (consigne − extérieur en chauffage, extérieur −
consigne en clim).

Pourquoi un évaluateur « maison » ?
Python sait calculer une expression écrite en texte (eval), mais il exécuterait
n'importe quel code : une formule pourrait alors lire des fichiers ou arrêter
Home Assistant. Ici, on lit la formule caractère par caractère et on n'accepte
QUE des nombres, la variable x (l'écart), quelques constantes, les opérations et les
fonctions de la liste ci-dessous. Tout le reste est refusé avec un message qui
dit où est le problème.

Comment ça marche, en deux temps :
1. Lecture (« compile_formula ») : le texte est découpé en morceaux (nombres,
   noms, opérateurs, parenthèses), puis analysé selon les règles de priorité
   habituelles (^ avant × et ÷, eux-mêmes avant + et −). Le résultat est une
   petite fonction Python prête à calculer. Les erreurs d'écriture sont
   détectées ici, une seule fois, quand on enregistre la formule.
2. Calcul (« Formula.evaluate ») : on donne l'écart, on obtient le décalage.
   Les erreurs de calcul (division par zéro, racine d'un nombre négatif...)
   sont détectées ici.

Ce fichier ne dépend pas de Home Assistant.
"""

from __future__ import annotations

import math
import re
from collections.abc import Callable
from dataclasses import dataclass

# ---------------------------------------------------------------------------
# Limites
# ---------------------------------------------------------------------------

#: Longueur maximale d'une formule (c'est aussi la limite d'une entité « texte »
#: de Home Assistant).
MAX_LENGTH = 255
#: Profondeur maximale d'imbrication (parenthèses, fonctions dans des
#: fonctions...). Largement assez pour une vraie formule, et cela évite qu'une
#: formule absurde fasse planter l'analyse.
MAX_DEPTH = 40

# ---------------------------------------------------------------------------
# Erreurs
# ---------------------------------------------------------------------------
# Chaque erreur a un code (traduit dans le tableau de bord et dans
# translations/*.json) et, si possible, la position du problème dans le texte
# (en caractères, à partir de 1) et le morceau de texte concerné.

# Erreurs d'écriture (détectées à la lecture)
ERROR_EMPTY = "empty"  # formule vide
ERROR_TOO_LONG = "too_long"  # plus de MAX_LENGTH caractères
ERROR_TOO_DEEP = "too_deep"  # trop de parenthèses imbriquées
ERROR_UNEXPECTED_CHAR = "unexpected_char"  # caractère qui n'a rien à faire là (« $ », « ; »...)
ERROR_UNEXPECTED_TOKEN = "unexpected_token"  # élément mal placé (« 2 * * 3 »...)
ERROR_UNEXPECTED_END = "unexpected_end"  # la formule s'arrête trop tôt (« 2 * »)
ERROR_MISSING_PARENTHESIS = "missing_parenthesis"  # parenthèse ouverte jamais fermée
ERROR_DECIMAL_COMMA = "decimal_comma"  # « 0,5 » au lieu de « 0.5 »
ERROR_UNKNOWN_NAME = "unknown_name"  # nom inconnu (faute de frappe...)
ERROR_UNKNOWN_FUNCTION = "unknown_function"  # « truc(...) » : fonction qui n'existe pas
ERROR_NOT_A_FUNCTION = "not_a_function"  # « x(2) » : ce nom n'est pas une fonction
ERROR_MISSING_ARGUMENTS = "missing_arguments"  # « max » sans parenthèses
ERROR_ARGUMENT_COUNT = "argument_count"  # mauvais nombre d'arguments

# Erreurs de calcul (détectées au calcul, pour un écart donné)
ERROR_DIVISION_BY_ZERO = "division_by_zero"
ERROR_MATH_DOMAIN = "math_domain"  # racine d'un négatif, ln de 0...
ERROR_OVERFLOW = "overflow"  # nombre trop grand (exp(1000)...)
ERROR_NOT_FINITE = "not_finite"  # résultat qui n'est pas un nombre


class FormulaError(ValueError):
    """Une formule incorrecte, ou un calcul impossible."""

    def __init__(self, code: str, position: int | None = None, text: str | None = None) -> None:
        super().__init__(code if position is None else f"{code} @{position}")
        self.code = code
        self.position = position  # en caractères, à partir de 1
        self.text = text  # le morceau de texte concerné

    def as_dict(self) -> dict[str, object]:
        """Pour le tableau de bord (traduction du message côté navigateur)."""
        return {"code": self.code, "position": self.position, "text": self.text}


# ---------------------------------------------------------------------------
# Ce qu'une formule peut utiliser
# ---------------------------------------------------------------------------

#: Le nom de la variable : x, l'écart (consigne − extérieur en chauffage,
#: extérieur − consigne en clim).
VARIABLE_NAMES = ("x",)

#: Les noms de la variable dans la version 0.6.0 (ecart, écart, en majuscules
#: ou non) : voir upgrade_legacy_formula.
_LEGACY_VARIABLE = re.compile(r"(?<!\w)[eé]cart(?!\w)", re.IGNORECASE)


def upgrade_legacy_formula(text: str) -> str:
    """Réécrit une formule de la version 0.6.0 avec la variable x.

    En 0.6.0, la variable pouvait s'appeler ecart, écart ou x ; depuis la 0.6.1,
    c'est seulement x. Une formule enregistrée avec « ecart » est donc réécrite
    à la lecture du fichier des réglages : « 2 - 0.1 * ecart » devient
    « 2 - 0.1 * x ». Un nom qui contient seulement ces lettres (« decart »...)
    n'est pas touché.
    """
    return _LEGACY_VARIABLE.sub("x", text)

#: Les constantes.
CONSTANTS: dict[str, float] = {"pi": math.pi, "e": math.e}


def _ln(value: float) -> float:
    # math.log lève ValueError pour 0 ou un négatif : c'est une erreur de domaine.
    return math.log(value)


def _log(value: float, base: float = 10.0) -> float:
    """Logarithme en base 10 par défaut, ou dans la base donnée."""
    if base <= 0 or base == 1:
        raise ValueError("math domain error")
    return math.log(value, base)


def _round(value: float, digits: float = 0.0) -> float:
    """Arrondi « comme à l'école » : 2,5 → 3 et −2,5 → −3 (et non 2 comme Python).

    digits : nombre de chiffres après la virgule (0 à 6).
    """
    places = int(digits)
    if places != digits or not 0 <= places <= 6:
        raise ValueError("math domain error")
    factor = 10.0**places
    return math.copysign(math.floor(abs(value) * factor + 0.5) / factor, value)


def _clamp(value: float, low: float, high: float) -> float:
    """La valeur ramenée entre low et high."""
    if low > high:
        raise ValueError("math domain error")
    return min(max(value, low), high)


def _sign(value: float) -> float:
    return (value > 0) - (value < 0)


def _sigmoid(value: float) -> float:
    """Courbe en S entre 0 et 1 : 1 / (1 + e^−x). Vaut 0,5 pour x = 0."""
    # Écrite ainsi pour ne jamais calculer l'exponentielle d'un très grand nombre.
    if value >= 0:
        return 1.0 / (1.0 + math.exp(-value))
    z = math.exp(value)
    return z / (1.0 + z)


@dataclass(frozen=True)
class FunctionSpec:
    """Une fonction utilisable dans une formule."""

    min_args: int
    max_args: int | None  # None = autant qu'on veut
    impl: Callable[..., float]
    signature: str  # comme on l'écrit, pour l'aide du tableau de bord


#: Les fonctions disponibles. La fonction « si » est à part (voir _parse_call) :
#: elle ne calcule que la branche choisie, pour que si(x > 0, 1 / x, 0)
#: ne fasse pas de division par zéro.
FUNCTIONS: dict[str, FunctionSpec] = {
    "abs": FunctionSpec(1, 1, abs, "abs(x)"),
    # min et max reçoivent leurs arguments un par un (min(a, b, c)) ; avec un
    # seul argument, la fonction min de Python attendrait une liste.
    "min": FunctionSpec(1, None, lambda *values: min(values), "min(a, b, …)"),
    "max": FunctionSpec(1, None, lambda *values: max(values), "max(a, b, …)"),
    "clamp": FunctionSpec(3, 3, _clamp, "clamp(x, bas, haut)"),
    "round": FunctionSpec(1, 2, _round, "round(x) · round(x, n)"),
    "floor": FunctionSpec(1, 1, math.floor, "floor(x)"),
    "ceil": FunctionSpec(1, 1, math.ceil, "ceil(x)"),
    "sign": FunctionSpec(1, 1, _sign, "sign(x)"),
    "sqrt": FunctionSpec(1, 1, math.sqrt, "sqrt(x)"),
    "exp": FunctionSpec(1, 1, math.exp, "exp(x)"),
    "ln": FunctionSpec(1, 1, _ln, "ln(x)"),
    "log": FunctionSpec(1, 2, _log, "log(x) · log(x, base)"),
    "tanh": FunctionSpec(1, 1, math.tanh, "tanh(x)"),
    "sigmoid": FunctionSpec(1, 1, _sigmoid, "sigmoid(x)"),
}
#: Noms de la fonction conditionnelle : si(condition, valeur si vraie, valeur si fausse).
CONDITIONAL_NAMES = ("si", "if")
CONDITIONAL_SIGNATURE = "si(condition, alors, sinon)"

#: Les opérateurs, pour l'aide du tableau de bord.
OPERATORS = ("+", "-", "*", "/", "^", "<", "<=", ">", ">=", "==", "!=", "(", ")")


def help_catalog() -> dict[str, object]:
    """Tout ce qu'une formule peut utiliser (pour l'aide du tableau de bord)."""
    return {
        "variables": list(VARIABLE_NAMES),
        "constants": sorted(CONSTANTS),
        "functions": [{"name": name, "signature": spec.signature} for name, spec in FUNCTIONS.items()]
        + [{"name": CONDITIONAL_NAMES[0], "signature": CONDITIONAL_SIGNATURE}],
        "operators": list(OPERATORS),
        "max_length": MAX_LENGTH,
    }


# ---------------------------------------------------------------------------
# Étape 1 : découpage du texte en morceaux (« tokens »)
# ---------------------------------------------------------------------------

_NUMBER = "number"
_NAME = "name"
_OP = "op"
_END = "end"

#: Opérateurs de deux caractères (à reconnaître avant ceux d'un caractère).
_TWO_CHAR_OPS = ("<=", ">=", "==", "!=", "**")
_ONE_CHAR_OPS = "+-*/^(),<>"
#: Signes typographiques acceptés à la place des opérateurs (texte copié
#: d'un document, clavier de téléphone...) : − (moins), × et ÷.
_OP_ALIASES = {"\u2212": "-", "\u00d7": "*", "\u00f7": "/"}
#: Les chiffres. On n'utilise pas str.isdigit(), qui accepte aussi « ² » ou
#: « ٣ » : float() ne saurait pas les lire.
_DIGITS = "0123456789"


@dataclass(frozen=True)
class _Token:
    kind: str  # _NUMBER, _NAME, _OP ou _END
    text: str
    position: int  # position du premier caractère, à partir de 1
    value: float = 0.0  # pour un nombre


def _is_name_start(char: str) -> bool:
    return char.isalpha() or char == "_"


def _is_digit(char: str) -> bool:
    return char in _DIGITS


def _tokenize(text: str) -> list[_Token]:
    """Découpe la formule. Lève FormulaError sur un caractère inconnu."""
    tokens: list[_Token] = []
    index = 0
    length = len(text)
    while index < length:
        char = text[index]
        position = index + 1
        if char.isspace():
            index += 1
            continue
        # Un nombre : 12, 1.5, .5, 1e-3, 2.5E+2
        if _is_digit(char) or (char == "." and index + 1 < length and _is_digit(text[index + 1])):
            end = index
            while end < length and _is_digit(text[end]):
                end += 1
            if end < length and text[end] == ".":
                end += 1
                while end < length and _is_digit(text[end]):
                    end += 1
            # Notation scientifique (1e-3) : seulement si un chiffre suit le e,
            # sinon « 2e » serait lu comme « 2 » suivi de la constante e.
            if end < length and text[end] in "eE":
                exponent = end + 1
                if exponent < length and text[exponent] in "+-":
                    exponent += 1
                if exponent < length and _is_digit(text[exponent]):
                    end = exponent
                    while end < length and _is_digit(text[end]):
                        end += 1
            literal = text[index:end]
            tokens.append(_Token(_NUMBER, literal, position, float(literal)))
            index = end
            continue
        # Un nom : x, max, pi...
        if _is_name_start(char):
            end = index
            while end < length and (_is_name_start(text[end]) or _is_digit(text[end])):
                end += 1
            tokens.append(_Token(_NAME, text[index:end], position))
            index = end
            continue
        # Un opérateur
        pair = text[index : index + 2]
        if pair in _TWO_CHAR_OPS:
            # « ** » est une autre écriture de « ^ » (la puissance).
            tokens.append(_Token(_OP, "^" if pair == "**" else pair, position))
            index += 2
            continue
        if char in _ONE_CHAR_OPS or char in _OP_ALIASES:
            tokens.append(_Token(_OP, _OP_ALIASES.get(char, char), position))
            index += 1
            continue
        raise FormulaError(ERROR_UNEXPECTED_CHAR, position, char)
    tokens.append(_Token(_END, "", length + 1))
    return tokens


# ---------------------------------------------------------------------------
# Étape 2 : analyse (règles de priorité) et construction du calcul
# ---------------------------------------------------------------------------
# Chaque élément de la formule devient une petite fonction « calcul(x) ».
# Par exemple « 2 - 0.1 * x » devient :
#     soustraction(constante 2, multiplication(constante 0.1, variable x))
# Les règles de priorité, de la plus faible à la plus forte :
#     comparaison  :  a < b, a <= b, a > b, a >= b, a == b, a != b  (vaut 1 ou 0)
#     somme        :  a + b, a - b
#     produit      :  a * b, a / b
#     signe        :  -a, +a
#     puissance    :  a ^ b   (de droite à gauche : 2^3^2 = 2^9 ; -2^2 = -4)
#     élément      :  nombre, nom, fonction(...), (expression)

_Node = Callable[[float], float]

_COMPARISONS: dict[str, Callable[[float, float], bool]] = {
    "<": lambda a, b: a < b,
    "<=": lambda a, b: a <= b,
    ">": lambda a, b: a > b,
    ">=": lambda a, b: a >= b,
    "==": lambda a, b: a == b,
    "!=": lambda a, b: a != b,
}


def _power(base: float, exponent: float) -> float:
    # math.pow lève ValueError pour (-8) ^ 0.5 ou 0 ^ -1 (erreur de domaine) et
    # OverflowError pour un résultat trop grand, ce que l'on veut.
    return math.pow(base, exponent)


class _Parser:
    """Lit la liste des morceaux et construit le calcul."""

    def __init__(self, tokens: list[_Token]) -> None:
        self._tokens = tokens
        self._index = 0
        self._depth = 0
        self.uses_variable = False

    # --- outils -------------------------------------------------------------

    @property
    def _current(self) -> _Token:
        return self._tokens[self._index]

    def _advance(self) -> _Token:
        token = self._tokens[self._index]
        self._index += 1
        return token

    def _is_op(self, *texts: str) -> bool:
        return self._current.kind == _OP and self._current.text in texts

    def _fail_here(self) -> FormulaError:
        """L'erreur à signaler pour le morceau courant, qui n'est pas attendu."""
        token = self._current
        if token.kind == _END:
            return FormulaError(ERROR_UNEXPECTED_END, token.position)
        return FormulaError(ERROR_UNEXPECTED_TOKEN, token.position, token.text)

    def _enter(self) -> None:
        self._depth += 1
        if self._depth > MAX_DEPTH:
            raise FormulaError(ERROR_TOO_DEEP, self._current.position)

    def _leave(self) -> None:
        self._depth -= 1

    # --- la formule entière -------------------------------------------------

    def parse(self) -> _Node:
        node = self._comparison()
        if self._current.kind != _END:
            if self._is_op(","):
                # Une virgule en dehors d'une fonction : presque toujours « 0,5 »
                # écrit à la française.
                raise FormulaError(ERROR_DECIMAL_COMMA, self._current.position, ",")
            if self._is_op(")"):
                raise FormulaError(ERROR_UNEXPECTED_TOKEN, self._current.position, ")")
            raise self._fail_here()
        return node

    # --- les niveaux de priorité -------------------------------------------

    def _comparison(self) -> _Node:
        left = self._additive()
        if self._current.kind == _OP and self._current.text in _COMPARISONS:
            compare = _COMPARISONS[self._advance().text]
            right = self._additive()
            return lambda x: 1.0 if compare(left(x), right(x)) else 0.0
        return left

    def _additive(self) -> _Node:
        node = self._term()
        while self._is_op("+", "-"):
            operator = self._advance().text
            right = self._term()
            if operator == "+":
                node = (lambda a, b: lambda x: a(x) + b(x))(node, right)
            else:
                node = (lambda a, b: lambda x: a(x) - b(x))(node, right)
        return node

    def _term(self) -> _Node:
        node = self._unary()
        while self._is_op("*", "/"):
            operator = self._advance().text
            right = self._unary()
            if operator == "*":
                node = (lambda a, b: lambda x: a(x) * b(x))(node, right)
            else:
                node = (lambda a, b: lambda x: a(x) / b(x))(node, right)
        return node

    def _unary(self) -> _Node:
        if self._is_op("-", "+"):
            operator = self._advance().text
            self._enter()
            operand = self._unary()
            self._leave()
            return (lambda a: lambda x: -a(x))(operand) if operator == "-" else operand
        return self._power()

    def _power(self) -> _Node:
        base = self._primary()
        if self._is_op("^"):
            self._advance()
            self._enter()
            exponent = self._unary()  # de droite à gauche, et 2 ^ -1 est permis
            self._leave()
            return (lambda a, b: lambda x: _power(a(x), b(x)))(base, exponent)
        return base

    def _primary(self) -> _Node:
        token = self._current
        if token.kind == _NUMBER:
            self._advance()
            value = token.value
            return lambda _x: value
        if token.kind == _NAME:
            self._advance()
            return self._name(token)
        if self._is_op("("):
            self._advance()
            self._enter()
            node = self._comparison()
            self._leave()
            if not self._is_op(")"):
                if self._current.kind == _END:
                    raise FormulaError(ERROR_MISSING_PARENTHESIS, token.position, "(")
                if self._is_op(","):
                    raise FormulaError(ERROR_DECIMAL_COMMA, self._current.position, ",")
                raise self._fail_here()
            self._advance()
            return node
        raise self._fail_here()

    # --- noms : variable, constante ou fonction -----------------------------

    def _name(self, token: _Token) -> _Node:
        name = token.text.lower()
        is_call = self._is_op("(")
        if name in VARIABLE_NAMES or name in CONSTANTS:
            if is_call:
                raise FormulaError(ERROR_NOT_A_FUNCTION, token.position, token.text)
            if name in CONSTANTS:
                value = CONSTANTS[name]
                return lambda _x: value
            self.uses_variable = True
            return lambda x: x
        if name in FUNCTIONS or name in CONDITIONAL_NAMES:
            if not is_call:
                raise FormulaError(ERROR_MISSING_ARGUMENTS, token.position, token.text)
            return self._call(token, name)
        if is_call:
            raise FormulaError(ERROR_UNKNOWN_FUNCTION, token.position, token.text)
        raise FormulaError(ERROR_UNKNOWN_NAME, token.position, token.text)

    def _call(self, token: _Token, name: str) -> _Node:
        opening = self._advance()  # la parenthèse ouvrante
        self._enter()
        arguments: list[_Node] = []
        if not self._is_op(")"):
            while True:
                arguments.append(self._comparison())
                if self._is_op(","):
                    self._advance()
                    continue
                break
        if not self._is_op(")"):
            if self._current.kind == _END:
                raise FormulaError(ERROR_MISSING_PARENTHESIS, opening.position, "(")
            raise self._fail_here()
        self._advance()
        self._leave()

        if name in CONDITIONAL_NAMES:
            if len(arguments) != 3:
                raise FormulaError(ERROR_ARGUMENT_COUNT, token.position, token.text)
            condition, if_true, if_false = arguments
            # Seule la branche choisie est calculée.
            return lambda x: if_true(x) if condition(x) != 0 else if_false(x)

        spec = FUNCTIONS[name]
        if len(arguments) < spec.min_args or (spec.max_args is not None and len(arguments) > spec.max_args):
            raise FormulaError(ERROR_ARGUMENT_COUNT, token.position, token.text)
        impl = spec.impl
        return lambda x: float(impl(*(argument(x) for argument in arguments)))


# ---------------------------------------------------------------------------
# Ce que les autres fichiers utilisent
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Formula:
    """Une formule lue et vérifiée, prête à calculer."""

    text: str
    uses_variable: bool  # False si la formule ne dépend pas de l'écart
    _node: _Node

    def evaluate(self, gap: float) -> float:
        """Le résultat pour un écart donné. Lève FormulaError si le calcul est impossible."""
        try:
            value = self._node(float(gap))
        except ZeroDivisionError as err:
            raise FormulaError(ERROR_DIVISION_BY_ZERO) from err
        except OverflowError as err:
            raise FormulaError(ERROR_OVERFLOW) from err
        except (ValueError, TypeError) as err:
            raise FormulaError(ERROR_MATH_DOMAIN) from err
        if not isinstance(value, float) or not math.isfinite(value):
            raise FormulaError(ERROR_NOT_FINITE)
        return value


def compile_formula(text: str) -> Formula:
    """Lit et vérifie une formule. Lève FormulaError si elle est mal écrite."""
    if not isinstance(text, str) or not text.strip():
        raise FormulaError(ERROR_EMPTY)
    if len(text) > MAX_LENGTH:
        raise FormulaError(ERROR_TOO_LONG, MAX_LENGTH + 1)
    parser = _Parser(_tokenize(text))
    node = parser.parse()
    return Formula(text, parser.uses_variable, node)
