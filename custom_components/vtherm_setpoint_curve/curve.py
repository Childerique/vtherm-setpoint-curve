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

#: Les types de courbe (valeur enregistrée dans les réglages).
CURVE_LINE = "line"
CURVE_LOGISTIC = "logistic"
CURVE_FORMULA = "formula"
CURVE_TYPES = (CURVE_LINE, CURVE_LOGISTIC, CURVE_FORMULA)


class CurveError(ValueError):
    """Les réglages ne permettent pas de construire la courbe.

    Pour une formule, code vaut « formula_<code de l'erreur de formule> » et
    formula_error contient le détail (position, morceau de texte).
    """

    def __init__(self, code: str, formula_error: FormulaError | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.formula_error = formula_error


def formula_curve_error(err: FormulaError) -> CurveError:
    """Une erreur de formule, présentée comme une erreur de courbe."""
    return CurveError(f"formula_{err.code}", err)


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
        if g1 == g2:
            raise CurveError(CURVE_SAME_GAP)
        if max_offset <= 0:
            raise CurveError(CURVE_OFFSET_RANGE)
        if not (0 < y1 < max_offset and 0 < y2 < max_offset):
            raise CurveError(CURVE_LOGISTIC_RANGE)
        if y1 <= y2:
            raise CurveError(CURVE_NOT_DECREASING)

        a1 = max_offset / y1 - 1.0
        a2 = max_offset / y2 - 1.0
        k = (math.log(a2) - math.log(a1)) / (g2 - g1)
        x0 = g1 - math.log(a1) / k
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
        if g1 == g2:
            raise CurveError(CURVE_SAME_GAP)
        if max_offset <= 0 or not (0 <= y1 <= max_offset and 0 <= y2 <= max_offset):
            raise CurveError(CURVE_OFFSET_RANGE)
        slope = (y2 - y1) / (g2 - g1)
        return cls(max_offset, slope, y1 - slope * g1)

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
