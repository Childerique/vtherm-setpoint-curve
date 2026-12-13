"""Tests des formules de l'utilisateur (formula.py), sans Home Assistant."""

import math
import random

import pytest

from custom_components.vtherm_setpoint_curve.formula import (
    CONDITIONAL_NAMES,
    FUNCTIONS,
    MAX_DEPTH,
    MAX_LENGTH,
    FormulaError,
    compile_formula,
    help_catalog,
)


def calc(text, gap=10.0):
    return compile_formula(text).evaluate(gap)


# --- ce qui doit marcher -------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "gap", "expected"),
    [
        # Variable, constantes, nombres
        ("x", 7, 7),
        ("X + x", 7, 14),
        ("pi", 0, math.pi),
        ("e", 0, math.e),
        ("1.5e1 + .5 + 2. + 1E-1", 0, 17.6),
        # Priorités
        ("2 - 0.1 * x", 10, 1),
        ("2 + 3 * 4", 0, 14),
        ("(2 + 3) * 4", 0, 20),
        ("10 / 4 / 5", 0, 0.5),
        ("10 - 4 - 3", 0, 3),
        ("2 ^ 3 ^ 2", 0, 512),  # de droite à gauche
        ("2 ** 3", 0, 8),
        ("-2 ^ 2", 0, -4),  # comme en maths
        ("2 ^ -1", 0, 0.5),
        ("--3", 0, 3),
        ("+3", 0, 3),
        ("2 * -x", 3, -6),
        # Comparaisons : 1 ou 0
        ("x < 5", 4, 1),
        ("x >= 5", 4, 0),
        ("x == 4", 4, 1),
        ("x != 4", 4, 0),
        ("(x > 2) * 3 + 1", 4, 4),
        ("1 + 1 < 3", 0, 1),  # la comparaison passe après le calcul
        # Fonctions
        ("abs(-x)", 3, 3),
        ("min(3, x, 5)", 4, 3),
        ("max(3)", 0, 3),
        ("max(1, 2, 3, 4, 5)", 0, 5),
        ("clamp(x, 0, 2)", 5, 2),
        ("clamp(x, 0, 2)", -5, 0),
        ("round(2.5)", 0, 3),
        ("round(-2.5)", 0, -3),
        ("round(1.2345, 2)", 0, 1.23),
        ("floor(-1.5)", 0, -2),
        ("ceil(1.2)", 0, 2),
        ("sign(-3) + sign(0) + sign(2)", 0, 0),
        ("sqrt(16)", 0, 4),
        ("exp(0)", 0, 1),
        ("ln(e)", 0, 1),
        ("log(1000)", 0, 3),
        ("log(8, 2)", 0, 3),
        ("tanh(0)", 0, 0),
        ("sigmoid(0)", 0, 0.5),
        ("sigmoid(-1000)", 0, 0),
        ("sigmoid(1000)", 0, 1),
        ("MAX(1, 2)", 0, 2),  # majuscules acceptées
        # Condition : seule la branche choisie est calculée
        ("si(x > 0, 1 / x, 0)", 0, 0),
        ("if(x > 0, 1 / x, 0)", 4, 0.25),
        ("si(x, 1, 2)", 0, 2),
        # Signes typographiques
        ("2 − 0.1 × x", 10, 1),
        ("9 ÷ 3", 0, 3),
        # Espaces partout ou nulle part
        ("  2-0.1*x  ", 10, 1),
    ],
)
def test_valid(text, gap, expected):
    assert calc(text, gap) == pytest.approx(expected)


def test_uses_variable():
    assert compile_formula("2 - 0.1 * x").uses_variable
    assert not compile_formula("1.5").uses_variable
    assert not compile_formula("max(1, 2)").uses_variable


def test_long_but_valid_formula():
    text = "+".join(["1"] * 128)  # 255 caractères
    assert len(text) == MAX_LENGTH
    assert calc(text) == 128


# --- erreurs d'écriture : code et position ----------------------------------------


@pytest.mark.parametrize(
    ("text", "code", "position", "fragment"),
    [
        ("", "empty", None, None),
        ("   ", "empty", None, None),
        ("x" * (MAX_LENGTH + 1), "too_long", MAX_LENGTH + 1, None),
        ("2 $ 3", "unexpected_char", 3, "$"),
        ("x²", "unexpected_char", 2, "²"),
        ("2 * * 3", "unexpected_token", 5, "*"),
        ("2 3", "unexpected_token", 3, "3"),
        ("2x", "unexpected_token", 2, "x"),
        ("2e", "unexpected_token", 2, "e"),
        ("1 < x < 3", "unexpected_token", 7, "<"),
        ("2 *", "unexpected_end", 4, None),
        ("(2 + 3", "missing_parenthesis", 1, "("),
        ("max(1, 2", "missing_parenthesis", 4, "("),
        ("2 + 3)", "unexpected_token", 6, ")"),
        ("()", "unexpected_token", 2, ")"),
        ("0,5 * x", "decimal_comma", 2, ","),
        ("(0,5)", "decimal_comma", 3, ","),
        ("ecrat * 2", "unknown_name", 1, "ecrat"),
        ("truc(2)", "unknown_function", 1, "truc"),
        ("x(2)", "not_a_function", 1, "x"),
        # Depuis la 0.6.1, la variable s'appelle seulement x.
        ("2 - 0.1 * ecart", "unknown_name", 11, "ecart"),
        ("écart", "unknown_name", 1, "écart"),
        ("pi(2)", "not_a_function", 1, "pi"),
        ("2 * max", "missing_arguments", 5, "max"),
        ("max()", "argument_count", 1, "max"),
        ("sqrt(1, 2)", "argument_count", 1, "sqrt"),
        ("clamp(1, 2)", "argument_count", 1, "clamp"),
        ("si(1, 2)", "argument_count", 1, "si"),
        ("max(1,)", "unexpected_token", 7, ")"),
    ],
)
def test_syntax_errors(text, code, position, fragment):
    with pytest.raises(FormulaError) as err:
        compile_formula(text)
    assert err.value.code == code
    assert err.value.position == position
    if fragment is not None:
        assert err.value.text == fragment
    assert err.value.as_dict() == {"code": code, "position": position, "text": err.value.text}


def test_not_a_string():
    with pytest.raises(FormulaError) as err:
        compile_formula(None)
    assert err.value.code == "empty"


def test_too_deep():
    with pytest.raises(FormulaError) as err:
        compile_formula("(" * (MAX_DEPTH + 1) + "1" + ")" * (MAX_DEPTH + 1))
    assert err.value.code == "too_deep"
    with pytest.raises(FormulaError) as err:
        compile_formula("-" * 200 + "1")
    assert err.value.code == "too_deep"
    with pytest.raises(FormulaError) as err:
        compile_formula("2^" * 100 + "1")
    assert err.value.code == "too_deep"
    # Juste à la limite : accepté.
    assert calc("(" * 10 + "1" + ")" * 10) == 1


# --- erreurs de calcul ------------------------------------------------------------


@pytest.mark.parametrize(
    ("text", "gap", "code"),
    [
        ("1 / x", 0, "division_by_zero"),
        ("1 / (x - 2)", 2, "division_by_zero"),
        ("sqrt(x)", -1, "math_domain"),
        ("ln(x)", 0, "math_domain"),
        ("log(x, 1)", 10, "math_domain"),
        ("log(10, -2)", 0, "math_domain"),
        ("(-8) ^ 0.5", 0, "math_domain"),
        ("0 ^ -1", 0, "math_domain"),
        ("round(1, 0.5)", 0, "math_domain"),
        ("round(1, 9)", 0, "math_domain"),
        ("clamp(1, 3, 2)", 0, "math_domain"),
        ("exp(1000)", 0, "overflow"),
        ("10 ^ 400", 0, "overflow"),
        ("1e308 * 10", 0, "not_finite"),
        ("1e308 * 10 - 1e308 * 10", 0, "not_finite"),
        ("floor(1e308 * 10)", 0, "overflow"),
    ],
)
def test_calculation_errors(text, gap, code):
    formula = compile_formula(text)  # bien écrite
    with pytest.raises(FormulaError) as err:
        formula.evaluate(gap)
    assert err.value.code == code


def test_random_text_never_crashes():
    """Du texte au hasard : soit une formule, soit une FormulaError, jamais autre chose."""
    alphabet = "0123456789.,+-*/^()<>=! ecartxpisqrlnmaxif²−×÷$_"
    rng = random.Random(1234)
    for _ in range(5000):
        text = "".join(rng.choice(alphabet) for _ in range(rng.randint(0, 30)))
        try:
            formula = compile_formula(text)
        except FormulaError:
            continue
        for gap in (-20.0, 0.0, 9.5, 40.0):
            try:
                value = formula.evaluate(gap)
            except FormulaError:
                continue
            assert math.isfinite(value)


# --- aide du tableau de bord ------------------------------------------------------


def test_help_catalog_matches_the_functions():
    catalog = help_catalog()
    names = {item["name"] for item in catalog["functions"]}
    assert names == set(FUNCTIONS) | {CONDITIONAL_NAMES[0]}
    assert catalog["variables"] == ["x"]
    assert catalog["max_length"] == MAX_LENGTH
    # Chaque signature donnée en aide s'écrit telle quelle (sauf « … »).
    for item in catalog["functions"]:
        assert item["signature"].startswith(item["name"] + "(")


def test_upgrade_legacy_formula():
    from custom_components.vtherm_setpoint_curve.formula import upgrade_legacy_formula  # noqa: PLC0415

    assert upgrade_legacy_formula("2 - 0.1 * ecart") == "2 - 0.1 * x"
    assert upgrade_legacy_formula("si(Écart < 5, 2, 3 / ECART)") == "si(x < 5, 2, 3 / x)"
    assert upgrade_legacy_formula("max(0,ecart)") == "max(0,x)"
    # Un autre nom qui contient ces lettres n'est pas touché.
    assert upgrade_legacy_formula("decart + ecarts") == "decart + ecarts"
    assert upgrade_legacy_formula("2 - 0.1 * x") == "2 - 0.1 * x"
