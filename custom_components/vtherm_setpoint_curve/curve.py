"""Les courbes qui donnent le décalage de consigne en fonction de l'écart.

C'est de la mathématique pure : ce fichier ne dépend pas de Home Assistant.

« Écart » : consigne − température extérieure en chauffage, température
extérieure − consigne en climatisation. Le « décalage » est retiré de la
consigne en chauffage et ajouté en climatisation.

Trois types de courbe, au choix :

1. La droite (par défaut) : elle passe par les deux points (écart, décalage)
   choisis par l'utilisateur et continue au-delà, puis reste plate une fois
   arrivée à 0 ou au décalage maximal :

       décalage(écart) = y1 + (y2 − y1) / (g2 − g1) × (écart − g1),
       limité entre 0 et M.

2. La courbe logistique (le premier calcul du plugin) : une courbe en S qui
   passe par les deux points, tend vers M pour un petit écart et vers 0 pour un
   grand écart :

       décalage(écart) = M / (1 + exp(k × (écart − x0)))

   k et x0 sont calculés pour passer exactement par les deux points :
       y = M / (1 + exp(k (g − x0)))  =>  M / y − 1 = exp(k (g − x0))
   On pose a = M / y − 1. Alors ln(a) = k (g − x0), donc :
       k  = (ln(a2) − ln(a1)) / (g2 − g1)
       x0 = g1 − ln(a1) / k

3. Une formule écrite par l'utilisateur (voir formula.py), limitée elle aussi
   entre 0 et M.

Dans les trois cas, M (le décalage maximal) borne le résultat : quoi qu'il
arrive, le décalage reste entre 0 et M.

Le facteur de la correction intérieure a lui aussi trois types de courbe (fin
du fichier). Il dépend de l'écart intérieur e (consigne − pièce en chauffage,
pièce − consigne en clim, en °C), avec un gain g et des bornes fmin et fmax :

1. La droite : facteur(e) = 1 − g × e, limité entre fmin et fmax.
2. La courbe en S : la même droite « adoucie ». Elle a la même pente au
   milieu, passe au milieu des bornes au même endroit, et rejoint les bornes
   en douceur au lieu de faire un angle (voir IndoorLogisticCurve).
3. Une formule de l'utilisateur (x = e en °C), limitée entre fmin et fmax.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from .formula import Formula, FormulaError, compile_formula

# Codes d'erreur renvoyés quand les deux points ne permettent pas de construire
# la courbe. Chaque code a un message explicatif dans translations/*.json
# (rubrique « exceptions », clé « curve_<code> »).
CURVE_NOT_FINITE = "not_finite"  # une valeur n'est pas un nombre
CURVE_SAME_GAP = "same_gap"  # les deux points ont le même écart
CURVE_OFFSET_RANGE = "offset_range"  # un décalage n'est pas entre 0 et le maximum
#: Courbe en S : un décalage vaut 0 ou le maximum (ou plus). La courbe s'en
#: approche sans jamais l'atteindre : il faut un décalage strictement entre les
#: deux. Code à part, pour un message qui l'explique.
CURVE_LOGISTIC_RANGE = "logistic_offset_range"
CURVE_NOT_DECREASING = "not_decreasing"  # le décalage n'est pas plus petit pour un écart plus grand
CURVE_UNKNOWN_TYPE = "unknown_type"  # type de courbe inconnu

#: Écart minimal entre les deux points (°C). Plus près, ils comptent comme le
#: même écart : la pente serait gigantesque (ou infinie en virgule flottante)
#: et la courbe n'aurait plus de sens. Les entités ont un pas de 0,1 °C.
MIN_GAP_DISTANCE = 0.01

#: Les types de courbe (valeur enregistrée dans les réglages).
CURVE_LINE = "line"
CURVE_LOGISTIC = "logistic"
CURVE_FORMULA = "formula"
CURVE_TYPES = (CURVE_LINE, CURVE_LOGISTIC, CURVE_FORMULA)


class CurveError(ValueError):
    """Les réglages ne permettent pas de construire la courbe.

    Pour une formule, code vaut « formula_<code de l'erreur de formule> » et
    formula_error contient le détail (position, morceau de texte).
    indoor : True si l'erreur vient de la courbe du facteur intérieur (sa
    formule), False si elle vient de la courbe extérieure.
    """

    def __init__(self, code: str, formula_error: FormulaError | None = None, *, indoor: bool = False) -> None:
        super().__init__(code)
        self.code = code
        self.formula_error = formula_error
        self.indoor = indoor


def formula_curve_error(err: FormulaError, *, indoor: bool = False) -> CurveError:
    """Une erreur de formule, présentée comme une erreur de courbe."""
    return CurveError(f"formula_{err.code}", err, indoor=indoor)


def _check_finite(*values: float) -> None:
    if not all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in values):
        raise CurveError(CURVE_NOT_FINITE)


@dataclass(frozen=True)
class LogisticCurve:
    """La courbe, une fois construite (« frozen » : on ne peut plus la modifier)."""

    max_offset: float  # M
    k: float
    x0: float

    @classmethod
    def from_points(
        cls,
        p1: tuple[float, float],
        p2: tuple[float, float],
        max_offset: float,
    ) -> LogisticCurve:
        """Construit la courbe qui passe par deux points (écart, décalage).

        Lève CurveError si c'est impossible. Les conditions sont :
        - toutes les valeurs sont des nombres finis ;
        - les deux écarts sont différents ;
        - chaque décalage est strictement entre 0 et le décalage maximal ;
        - le point qui a le plus grand écart a le plus petit décalage
          (la courbe descend).
        L'ordre des deux points n'a pas d'importance.
        """
        _check_finite(*p1, *p2, max_offset)

        # On trie les points par écart croissant : (g1, y1) a le plus petit écart.
        (g1, y1), (g2, y2) = sorted((p1, p2))
        if abs(g2 - g1) < MIN_GAP_DISTANCE:
            raise CurveError(CURVE_SAME_GAP)
        if max_offset <= 0:
            raise CurveError(CURVE_OFFSET_RANGE)
        if not (0 < y1 < max_offset and 0 < y2 < max_offset):
            raise CurveError(CURVE_LOGISTIC_RANGE)
        if y1 <= y2:
            raise CurveError(CURVE_NOT_DECREASING)

        # Des points extrêmement proches peuvent donner, en virgule flottante,
        # une pente nulle ou infinie : la courbe serait fausse. On le refuse.
        try:
            a1 = max_offset / y1 - 1.0
            a2 = max_offset / y2 - 1.0
            k = (math.log(a2) - math.log(a1)) / (g2 - g1)
            x0 = g1 - math.log(a1) / k
        except (ZeroDivisionError, OverflowError, ValueError) as err:
            raise CurveError(CURVE_NOT_FINITE) from err
        if k == 0:
            raise CurveError(CURVE_NOT_FINITE)
        _check_finite(k, x0)
        return cls(max_offset, k, x0)

    def __call__(self, gap: float) -> float:
        """Décalage (toujours entre 0 et M) pour un écart donné."""
        # On limite l'exposant à ±60 pour éviter un dépassement de capacité de
        # exp() avec des écarts extrêmes. exp(60) vaut environ 1e26 : le
        # résultat est déjà 0 ou M à la précision près.
        z = max(-60.0, min(60.0, self.k * (gap - self.x0)))
        return self.max_offset / (1.0 + math.exp(z))


@dataclass(frozen=True)
class LineCurve:
    """La droite qui passe par deux points, limitée entre 0 et M."""

    max_offset: float  # M
    slope: float  # pente : variation du décalage pour 1 °C d'écart en plus
    intercept: float  # décalage pour un écart de 0

    @classmethod
    def from_points(
        cls,
        p1: tuple[float, float],
        p2: tuple[float, float],
        max_offset: float,
    ) -> LineCurve:
        """Construit la droite qui passe par deux points (écart, décalage).

        Lève CurveError si c'est impossible : valeur qui n'est pas un nombre,
        deux écarts identiques (la droite serait verticale), ou décalage en
        dehors de 0..M. La pente peut être dans un sens ou dans l'autre.
        """
        _check_finite(*p1, *p2, max_offset)
        (g1, y1), (g2, y2) = p1, p2
        if abs(g2 - g1) < MIN_GAP_DISTANCE:
            raise CurveError(CURVE_SAME_GAP)
        if max_offset <= 0 or not (0 <= y1 <= max_offset and 0 <= y2 <= max_offset):
            raise CurveError(CURVE_OFFSET_RANGE)
        # Deux écarts extrêmement proches (1e-308...) donneraient une pente
        # infinie et une courbe fausse : refusé comme une valeur non numérique.
        try:
            slope = (y2 - y1) / (g2 - g1)
            intercept = y1 - slope * g1
        except (ZeroDivisionError, OverflowError) as err:
            raise CurveError(CURVE_NOT_FINITE) from err
        _check_finite(slope, intercept)
        return cls(max_offset, slope, intercept)

    def __call__(self, gap: float) -> float:
        """Décalage (toujours entre 0 et M) pour un écart donné."""
        return min(self.max_offset, max(0.0, self.intercept + self.slope * gap))


@dataclass(frozen=True)
class FormulaCurve:
    """Une formule de l'utilisateur, limitée entre 0 et M."""

    max_offset: float  # M
    formula: Formula

    @classmethod
    def from_text(cls, text: str, max_offset: float) -> FormulaCurve:
        """Lit la formule. Lève CurveError si elle est mal écrite."""
        _check_finite(max_offset)
        if max_offset <= 0:
            raise CurveError(CURVE_OFFSET_RANGE)
        try:
            return cls(max_offset, compile_formula(text))
        except FormulaError as err:
            raise formula_curve_error(err) from err

    def __call__(self, gap: float) -> float:
        """Décalage (toujours entre 0 et M). Lève CurveError si le calcul est impossible."""
        try:
            value = self.formula.evaluate(gap)
        except FormulaError as err:
            raise formula_curve_error(err) from err
        return min(self.max_offset, max(0.0, value))


# ---------------------------------------------------------------------------
# Courbes du facteur de la correction intérieure
# ---------------------------------------------------------------------------
# Elles reçoivent l'écart intérieur e (en °C) et rendent le facteur, qui
# multiplie le décalage de la courbe extérieure. Le gain et les bornes sont
# vérifiés à la saisie (const.NUMBER_PARAMS : gain ≥ 0, fmin ≤ 1 ≤ fmax).


@dataclass(frozen=True)
class IndoorLineCurve:
    """facteur(e) = 1 − gain × e, limité entre fmin et fmax."""

    gain: float
    factor_min: float
    factor_max: float

    def __call__(self, error: float) -> float:
        return max(self.factor_min, min(self.factor_max, 1.0 - self.gain * error))


@dataclass(frozen=True)
class IndoorLogisticCurve:
    """La droite 1 − gain × e « adoucie » en courbe en S entre fmin et fmax.

    facteur(e) = fmin + (fmax − fmin) / (1 + exp(k × (e − e0)))

    - e0 : l'écart où la droite passe au milieu des bornes
      (1 − gain × e0 = (fmin + fmax) / 2) ; la courbe y passe aussi ;
    - k = 4 × gain / (fmax − fmin) : la pente de la courbe en e0 est alors
      exactement −gain, celle de la droite.

    Exemple (gain 0,5, bornes 0 et 1) : e0 = 1 °C. La droite vaut 1 jusqu'à
    e = 0 puis descend jusqu'à 0 en e = 2 ; la courbe vaut environ 0,88 en
    e = 0, 0,5 en e = 1 et 0,12 en e = 2, et s'approche des bornes sans les
    atteindre.

    Gain nul ou bornes égales : il n'y a pas de pente, la courbe est la droite
    (un facteur constant).
    """

    gain: float
    factor_min: float
    factor_max: float

    def __call__(self, error: float) -> float:
        width = self.factor_max - self.factor_min
        if self.gain <= 0 or width <= 0:
            return IndoorLineCurve(self.gain, self.factor_min, self.factor_max)(error)
        middle = (self.factor_min + self.factor_max) / 2
        e0 = (1.0 - middle) / self.gain
        k = 4.0 * self.gain / width
        # Exposant limité à ±60 comme pour LogisticCurve.
        z = max(-60.0, min(60.0, k * (error - e0)))
        return self.factor_min + width / (1.0 + math.exp(z))


@dataclass(frozen=True)
class IndoorFormulaCurve:
    """Une formule de l'utilisateur (x = écart intérieur en °C), limitée entre fmin et fmax."""

    formula: Formula
    factor_min: float
    factor_max: float

    @classmethod
    def from_text(cls, text: str, factor_min: float, factor_max: float) -> IndoorFormulaCurve:
        """Lit la formule. Lève CurveError (indoor=True) si elle est mal écrite."""
        try:
            return cls(compile_formula(text), factor_min, factor_max)
        except FormulaError as err:
            raise formula_curve_error(err, indoor=True) from err

    def __call__(self, error: float) -> float:
        """Facteur (entre fmin et fmax). Lève CurveError (indoor=True) si le calcul est impossible."""
        try:
            value = self.formula.evaluate(error)
        except FormulaError as err:
            raise formula_curve_error(err, indoor=True) from err
        return max(self.factor_min, min(self.factor_max, value))
