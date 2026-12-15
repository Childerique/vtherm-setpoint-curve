"""Tests du calcul pur (curve.py et algorithm.py), sans Home Assistant."""

import itertools
import math
import random
from dataclasses import replace

import pytest

from custom_components.vtherm_setpoint_curve.algorithm import (
    COOL,
    HEAT,
    Inputs,
    SendPath,
    Settings,
    compute,
    corrected_temperature,
    indoor_factor,
    pick_with_hysteresis,
    reachable_values,
    vt_send_transform,
)
from custom_components.vtherm_setpoint_curve.curve import (
    CURVE_FORMULA,
    CURVE_LINE,
    CURVE_LOGISTIC,
    CURVE_LOGISTIC_RANGE,
    CURVE_NOT_DECREASING,
    CURVE_NOT_FINITE,
    CURVE_OFFSET_RANGE,
    CURVE_SAME_GAP,
    CURVE_UNKNOWN_TYPE,
    CurveError,
    FormulaCurve,
    IndoorFormulaCurve,
    IndoorLineCurve,
    IndoorLogisticCurve,
    LineCurve,
    LogisticCurve,
)

#: La courbe en S d'origine (0.5) : maximum 10 °C.
LOGISTIC = Settings(curve_type=CURVE_LOGISTIC, max_offset=10)
#: La droite par défaut de la 0.6.2 : maximum 10 °C.
LINE = Settings(curve_type=CURVE_LINE, max_offset=10)


def test_defaults_since_0_6_3():
    """Depuis la 0.6.3 : courbe en S par défaut, décalage maximal 2 °C."""
    settings = Settings()
    assert settings.curve_type == CURVE_LOGISTIC and settings.max_offset == 2.0
    curve = settings.curve()
    assert curve(10) == pytest.approx(1.0) and curve(15) == pytest.approx(0.5)
    assert curve(-50) < 2.0 and curve(-50) == pytest.approx(2.0, abs=0.01)


# --- droite (courbe par défaut) --------------------------------------------------


def test_line_curve():
    """La droite qui passe par (10 ; 1) et (15 ; 0,5) (type par défaut en 0.6.2)."""
    curve = LINE.curve()
    assert isinstance(curve, LineCurve)
    assert curve(10) == pytest.approx(1.0)
    assert curve(15) == pytest.approx(0.5)
    assert curve.slope == pytest.approx(-0.1)
    assert curve(9.5) == pytest.approx(1.05)
    # Au-delà des deux points, la droite continue...
    assert curve(5) == pytest.approx(1.5)
    assert curve(0) == pytest.approx(2.0)
    assert curve(-5) == pytest.approx(2.5)
    # ... puis reste plate aux bornes 0 et M.
    assert curve(20) == 0.0 and curve(40) == 0.0
    assert curve(-100) == 10.0 and curve(-1e300) == 10.0


def test_line_order_of_points_and_rising_line():
    a = LineCurve.from_points((10, 1), (15, 0.5), 10)
    b = LineCurve.from_points((15, 0.5), (10, 1), 10)
    assert a(12) == pytest.approx(b(12))
    # Une droite qui monte est permise (choix de l'utilisateur).
    rising = LineCurve.from_points((0, 0), (10, 2), 3)
    assert rising(5) == pytest.approx(1.0) and rising(100) == 3.0 and rising(-5) == 0.0
    # Une droite horizontale aussi.
    assert LineCurve.from_points((0, 1), (10, 1), 3)(50) == 1.0


@pytest.mark.parametrize(
    ("p1", "p2", "maximum", "code"),
    [
        ((10, 1), (10, 0.5), 10, CURVE_SAME_GAP),
        ((10, 1), (15, 10.5), 10, CURVE_OFFSET_RANGE),
        ((10, -0.1), (15, 0.5), 10, CURVE_OFFSET_RANGE),
        ((10, 1), (15, 0.5), 0, CURVE_OFFSET_RANGE),
        ((10, float("nan")), (15, 0.5), 10, CURVE_NOT_FINITE),
        ((10, 1), (float("inf"), 0.5), 10, CURVE_NOT_FINITE),
    ],
)
def test_invalid_lines(p1, p2, maximum, code):
    with pytest.raises(CurveError) as err:
        LineCurve.from_points(p1, p2, maximum)
    assert err.value.code == code


def test_line_bounds_are_allowed():
    """Pour une droite, un décalage de 0 ou de M est permis (pas pour la logistique)."""
    curve = LineCurve.from_points((0, 10), (20, 0), 10)
    assert curve(0) == 10.0 and curve(20) == 0.0 and curve(10) == pytest.approx(5.0)


# --- courbe logistique (0.5) -----------------------------------------------------


def test_logistic_curve_is_the_original_function():
    """f(10) = 1, f(15) = 0,5, asymptote 10 (k ≈ 0,1494, x0 ≈ -4,70)."""
    curve = LOGISTIC.curve()
    assert isinstance(curve, LogisticCurve)
    assert curve(10) == pytest.approx(1.0)
    assert curve(15) == pytest.approx(0.5)
    assert curve.k == pytest.approx(math.log(19 / 9) / 5)
    assert curve.x0 == pytest.approx(-4.703, abs=1e-3)
    assert curve(9.5) == pytest.approx(1.069, abs=1e-3)


def test_curve_order_of_points_does_not_matter():
    a = LogisticCurve.from_points((10, 1), (15, 0.5), 10)
    b = LogisticCurve.from_points((15, 0.5), (10, 1), 10)
    assert a == b


def test_curve_is_decreasing_and_bounded():
    curve = LOGISTIC.curve()
    values = [curve(g / 2) for g in range(-200, 200)]
    assert all(x > y for x, y in zip(values, values[1:]))
    assert all(0 <= v <= 10 for v in values)
    assert curve(1e9) >= 0 and curve(-1e9) <= 10  # pas de dépassement de capacité


@pytest.mark.parametrize(
    ("p1", "p2", "maximum", "code"),
    [
        ((10, 1), (10, 0.5), 10, CURVE_SAME_GAP),
        ((10, 1), (15, 1.5), 10, CURVE_NOT_DECREASING),
        ((10, 1), (15, 1), 10, CURVE_NOT_DECREASING),
        ((10, 1), (15, 0.5), 0.9, CURVE_LOGISTIC_RANGE),
        ((10, 1), (15, 0.5), 1.0, CURVE_LOGISTIC_RANGE),  # point égal au maximum
        ((10, 0), (15, 0.5), 10, CURVE_LOGISTIC_RANGE),
        ((10, 1), (15, 10), 10, CURVE_LOGISTIC_RANGE),
        ((10, 1), (15, 0.5), 0, CURVE_OFFSET_RANGE),
        ((10, float("nan")), (15, 0.5), 10, CURVE_NOT_FINITE),
        ((10, 1), (15, 0.5), float("inf"), CURVE_NOT_FINITE),
    ],
)
def test_invalid_curves(p1, p2, maximum, code):
    with pytest.raises(CurveError) as err:
        LogisticCurve.from_points(p1, p2, maximum)
    assert err.value.code == code


# --- formule ---------------------------------------------------------------------


def test_default_formula_is_the_default_line():
    formula = Settings(curve_type=CURVE_FORMULA, max_offset=10).curve()
    line = LINE.curve()
    assert isinstance(formula, FormulaCurve)
    for gap in (-30, -5, 0, 5, 9.5, 10, 15, 19.9, 20, 35):
        assert formula(gap) == pytest.approx(line(gap))


def test_formula_is_clamped_between_0_and_max():
    curve = Settings(curve_type=CURVE_FORMULA, formula="x", max_offset=4).curve()
    assert curve(-3) == 0.0 and curve(2.5) == 2.5 and curve(9) == 4.0


def test_formula_errors_become_curve_errors():
    # Erreur d'écriture : détectée à la construction.
    err = Settings(curve_type=CURVE_FORMULA, formula="2 - 0,1 * x").curve_error()
    assert err.code == "formula_decimal_comma" and err.formula_error.position == 6
    # Erreur de calcul : détectée pour un écart donné seulement.
    curve = Settings(curve_type=CURVE_FORMULA, formula="sqrt(x)").curve()
    assert curve(4) == 2.0
    with pytest.raises(CurveError) as caught:
        curve(-1)
    assert caught.value.code == "formula_math_domain"


def test_curve_error_helper():
    assert LINE.curve_error() is None
    assert LOGISTIC.curve_error() is None
    assert Settings(curve_type=CURVE_LINE, gap_1=15).curve_error().code == CURVE_SAME_GAP
    assert Settings(curve_type=CURVE_LOGISTIC, offset_2=1.5).curve_error().code == CURVE_NOT_DECREASING
    assert Settings(curve_type="spline").curve_error().code == CURVE_UNKNOWN_TYPE
    # Le type choisi seul compte : une formule fausse ne gêne pas la droite.
    assert Settings(curve_type=CURVE_LINE, formula="2 *").curve_error() is None


def test_with_central():
    """Un VTherm qui suit les réglages centraux garde seulement son interrupteur."""
    own = Settings(enabled=False, use_central=True, gap_1=3, hysteresis=0.4)
    central = Settings(gap_1=12, curve_type=CURVE_FORMULA, formula="1")
    effective = own.with_central(central)
    assert effective.enabled is False and effective.use_central is True
    assert effective.gap_1 == 12 and effective.curve_type == CURVE_FORMULA and effective.hysteresis == central.hysteresis


def test_with_central_keeps_the_thermostat_own_settings():
    """Depuis la 0.9 : le mode d'action, les entités et le renvoi restent propres au thermostat."""
    own = Settings(send_mode="temperature", temperature_targets=("number.clim",), temperature_keepalive=5.0)
    central = Settings(gap_1=12)
    effective = own.with_central(central)
    assert effective.send_mode == "temperature" and effective.temperature_targets == ("number.clim",)
    assert effective.temperature_keepalive == 5.0 and effective.gap_1 == 12


# --- ce que VT fait après le plugin ------------------------------------------------
# On compare avec le vrai code de VT (commons.round_to_nearest et
# UnderlyingClimate.clamp_sent_value), appelé sur un climatiseur simulé.

from custom_components.versatile_thermostat.commons import round_to_nearest as vt_round  # noqa: E402


class _FakeUnderlying:
    """Juste ce dont clamp_sent_value de VT a besoin."""

    def __init__(self, step, low, high):
        self.target_temperature_step = step
        self.min_temp = low
        self.max_temp = high
        self.is_initialized = True

    def adapt_to_device_step(self, value):
        from custom_components.versatile_thermostat.underlyings import UnderlyingClimate

        return UnderlyingClimate.adapt_to_device_step(self, value)


def _real_vt(value, regulation_step, step, low, high):
    from custom_components.versatile_thermostat.underlyings import UnderlyingClimate

    under = _FakeUnderlying(step, low, high)
    rounded = vt_round(value + 0, regulation_step)
    return UnderlyingClimate.clamp_sent_value(under, rounded)


GRIDS = list(
    itertools.product(
        (0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 1.0, 1.5, 2.0),  # pas de régulation de VT
        (0.1, 0.5, 1.0, None),  # pas du climatiseur
        (7.0, 16.0, 16.5, 17.0),  # consigne min du climatiseur
    )
)


@pytest.mark.parametrize(("regulation_step", "step", "low"), GRIDS)
def test_transform_is_exactly_vt(regulation_step, step, low):
    path = SendPath(regulation_step, step, low, 30.2)
    for i in range(300):
        value = 14.0 + i * 0.0371
        assert vt_send_transform(value, path) == _real_vt(value, regulation_step, step, low, 30.2)


@pytest.mark.parametrize(("regulation_step", "step", "low"), GRIDS)
def test_sensor_value_is_what_the_ac_receives(regulation_step, step, low):
    """La valeur affichée = ce que VT envoie vraiment, quels que soient les pas."""
    path = SendPath(regulation_step, step, low, 30.0)
    for i in range(120):
        outdoor = -10 + i * 0.25
        result = compute(LINE, _inputs(outdoor=outdoor, path=path))
        assert _real_vt(result.returned, regulation_step, step, low, 30.0) == pytest.approx(result.value, abs=1e-6)
        # Jamais plus que ce que VT enverrait sans le plugin (chauffage).
        assert result.value <= _real_vt(17.5, regulation_step, step, low, 30.0) + 1e-9


def test_reachable_values_with_default_vt_settings():
    """VT par défaut (pas de régulation 0,5) et climatiseur au pas de 0,5 depuis 16."""
    values = reachable_values(17.0, 1.2, SendPath(0.5, 0.5, 16.0, 30.0))
    assert {16.0, 16.5, 17.0, 17.5, 18.0} <= set(values)  # au moins toute la zone demandée
    assert all(values[v] == v for v in values)  # VT les envoie telles quelles


def test_reachable_values_when_vt_step_is_coarser():
    """Pas de régulation 0,7 sur un climatiseur au pas de 0,5 : chaque valeur s'obtient bien."""
    path = SendPath(0.7, 0.5, 7.0, 30.0)
    values = reachable_values(17.0, 2.0, path)
    for received, returned in values.items():
        assert vt_send_transform(returned, path) == pytest.approx(received)


# --- hystérésis -----------------------------------------------------------------

GRID = [15.5, 16.0, 16.5, 17.0, 17.5, 18.0]


def test_pick_without_memory_is_nearest():
    assert pick_with_hysteresis(16.74, GRID, 0.1, None) == (16.5, False)
    assert pick_with_hysteresis(16.76, GRID, 0.1, None) == (17.0, False)
    assert pick_with_hysteresis(16.75, GRID, 0.1, None) == (17.0, False)  # milieu : vers le haut


def test_pick_hysteresis():
    # Valeur précédente 17,0, pas 0,5, hystérésis 0,1 : bande ±0,35.
    assert pick_with_hysteresis(16.70, GRID, 0.1, 17.0) == (17.0, True)
    assert pick_with_hysteresis(16.66, GRID, 0.1, 17.0) == (17.0, True)
    assert pick_with_hysteresis(16.64, GRID, 0.1, 17.0) == (16.5, False)
    # Retour : il faut dépasser 16,85.
    assert pick_with_hysteresis(16.84, GRID, 0.1, 16.5) == (16.5, True)
    assert pick_with_hysteresis(16.86, GRID, 0.1, 16.5) == (17.0, False)
    # Sans hystérésis : arrondi simple.
    assert pick_with_hysteresis(16.70, GRID, 0.0, 17.0) == (16.5, False)
    # Valeur précédente qui n'est plus possible : arrondi simple.
    assert pick_with_hysteresis(16.70, GRID, 0.1, 16.8) == (16.5, False)


def test_pick_hysteresis_on_an_irregular_grid():
    """Grille irrégulière (pas de VT 0,7 sur un pas de 0,5) : la frontière est à mi-chemin."""
    grid = [16.0, 17.0, 17.5, 18.0, 19.0]
    # Entre 17,0 et 17,5 la frontière est 17,25 ; entre 17,0 et 16,0 elle est 16,5.
    assert pick_with_hysteresis(16.45, grid, 0.1, 17.0) == (17.0, True)
    assert pick_with_hysteresis(16.39, grid, 0.1, 17.0) == (16.0, False)
    assert pick_with_hysteresis(17.34, grid, 0.1, 17.0) == (17.0, True)
    assert pick_with_hysteresis(17.36, grid, 0.1, 17.0) == (17.5, False)


def test_hysteresis_never_flaps_on_noise():
    """Un signal bruité autour d'une limite ne change la valeur qu'une fois."""
    random.seed(1)
    previous = None
    changes = 0
    for _ in range(500):
        raw = 16.75 + random.uniform(-0.09, 0.09)
        value, _held = pick_with_hysteresis(raw, GRID, 0.1, previous)
        if previous is not None and value != previous:
            changes += 1
        previous = value
    assert changes == 0


# --- correction intérieure ------------------------------------------------------


def test_indoor_factor_disabled_by_default():
    assert indoor_factor(Settings(), HEAT, 20, 18) == 1.0


@pytest.mark.parametrize(("room", "factor"), [(21, 1.0), (20, 1.0), (19, 0.5), (18, 0.0), (15, 0.0), (25, 1.0)])
def test_indoor_factor_heat(room, factor):
    """Réglages par défaut depuis la 0.8 : droite, gain 0,5, facteur entre 0 et 1."""
    settings = Settings(indoor_enabled=True)
    assert indoor_factor(settings, HEAT, 20, room) == pytest.approx(factor)


@pytest.mark.parametrize(("room", "factor"), [(21, 1.5), (20, 1.0), (19, 0.5), (25, 1.5)])
def test_indoor_factor_heat_max_above_1(room, factor):
    """Avec un facteur maximal au-dessus de 1 (1,5 : le défaut avant la 0.8)."""
    settings = Settings(indoor_enabled=True, factor_max=1.5)
    assert indoor_factor(settings, HEAT, 20, room) == pytest.approx(factor)


def test_indoor_factor_cool_is_symmetric():
    settings = Settings(indoor_enabled=True, factor_max=1.5)
    assert indoor_factor(settings, COOL, 24, 23) == pytest.approx(1.5)
    assert indoor_factor(settings, COOL, 24, 25) == pytest.approx(0.5)


def test_indoor_factor_unknown_room():
    assert indoor_factor(Settings(indoor_enabled=True), HEAT, 20, None) == 1.0


# --- courbes du facteur intérieur (depuis la 0.8) ----------------------------------


def test_indoor_line_curve():
    curve = IndoorLineCurve(0.5, 0.0, 1.0)
    assert [curve(e) for e in (-3, -1, 0, 1, 2, 5)] == pytest.approx([1.0, 1.0, 1.0, 0.5, 0.0, 0.0])


def test_indoor_logistic_curve_is_the_smoothed_line():
    """Courbe en S : même milieu et même pente que la droite, entre les bornes."""
    curve = IndoorLogisticCurve(0.5, 0.0, 1.0)
    # Milieu des bornes (0,5) atteint au même écart que la droite (e = 1).
    assert curve(1.0) == pytest.approx(0.5)
    # Même pente que la droite à cet endroit (−0,5 par °C).
    slope = (curve(1.0 + 1e-6) - curve(1.0 - 1e-6)) / 2e-6
    assert slope == pytest.approx(-0.5, rel=1e-4)
    # Valeurs annoncées dans curve.py.
    assert curve(0.0) == pytest.approx(0.8808, abs=1e-4) and curve(2.0) == pytest.approx(0.1192, abs=1e-4)
    # Toujours entre les bornes, et décroissante.
    values = [curve(e / 10) for e in range(-200, 201)]
    assert all(0.0 <= v <= 1.0 for v in values)
    assert all(a >= b for a, b in itertools.pairwise(values))
    # Écarts extrêmes : pas de dépassement de capacité.
    assert curve(1e9) == pytest.approx(0.0) and curve(-1e9) == pytest.approx(1.0)


def test_indoor_logistic_curve_other_bounds():
    curve = IndoorLogisticCurve(1.0, 0.2, 1.5)
    middle = (0.2 + 1.5) / 2
    e0 = (1 - middle) / 1.0
    assert curve(e0) == pytest.approx(middle)
    slope = (curve(e0 + 1e-6) - curve(e0 - 1e-6)) / 2e-6
    assert slope == pytest.approx(-1.0, rel=1e-4)


@pytest.mark.parametrize(("gain", "low", "high"), [(0.0, 0.0, 1.0), (0.5, 1.0, 1.0)])
def test_indoor_logistic_curve_without_slope_is_the_line(gain, low, high):
    """Gain nul ou bornes égales : facteur constant, comme la droite."""
    logistic, line = IndoorLogisticCurve(gain, low, high), IndoorLineCurve(gain, low, high)
    assert all(logistic(e) == line(e) for e in (-5, -1, 0, 1, 5))


def test_indoor_formula_curve():
    curve = IndoorFormulaCurve.from_text("1 - 0.5 * x", 0.0, 1.0)
    assert [curve(e) for e in (-2, 0, 1, 3)] == pytest.approx([1.0, 1.0, 0.5, 0.0])
    with pytest.raises(CurveError) as err:
        IndoorFormulaCurve.from_text("1 -", 0.0, 1.0)
    assert err.value.code == "formula_unexpected_end" and err.value.indoor is True
    with pytest.raises(CurveError) as err:
        IndoorFormulaCurve.from_text("1 / x", 0.0, 1.0)(0.0)
    assert err.value.code == "formula_division_by_zero" and err.value.indoor is True


def test_default_indoor_formula_is_the_default_line():
    line = Settings(indoor_enabled=True).indoor_curve()
    formula = Settings(indoor_enabled=True, indoor_curve_type=CURVE_FORMULA).indoor_curve()
    assert all(line(e / 4) == pytest.approx(formula(e / 4)) for e in range(-20, 21))


@pytest.mark.parametrize("kind", [CURVE_LINE, CURVE_LOGISTIC, CURVE_FORMULA])
def test_indoor_factor_uses_the_chosen_curve(kind):
    settings = Settings(indoor_enabled=True, indoor_curve_type=kind, indoor_formula="0.25")
    expected = {CURVE_LINE: 0.5, CURVE_LOGISTIC: 0.5, CURVE_FORMULA: 0.25}[kind]
    # Chauffage, consigne 20, pièce 19 : écart intérieur 1.
    assert indoor_factor(settings, HEAT, 20, 19) == pytest.approx(expected)
    # Clim : écart intérieur = pièce − consigne.
    assert indoor_factor(settings, COOL, 24, 25) == pytest.approx(expected)


def test_indoor_curve_errors():
    """Une formule du facteur mal écrite n'est une erreur que si la correction est activée."""
    wrong = Settings(indoor_curve_type=CURVE_FORMULA, indoor_formula="1 -")
    assert wrong.curve_error() is None
    error = replace(wrong, indoor_enabled=True).curve_error()
    assert error is not None and error.indoor and error.code == "formula_unexpected_end"
    with pytest.raises(CurveError) as err:
        Settings(indoor_enabled=True, indoor_curve_type="?").indoor_curve()
    assert err.value.code == CURVE_UNKNOWN_TYPE and err.value.indoor
    # Calcul impossible pour l'écart du moment : compute lève l'erreur.
    settings = Settings(indoor_enabled=True, indoor_curve_type=CURVE_FORMULA, indoor_formula="1 / x")
    with pytest.raises(CurveError) as err:
        compute(settings, _inputs(indoor=17.5))
    assert err.value.indoor and err.value.code == "formula_division_by_zero"


def test_apply_changes_indoor_curve():
    from custom_components.vtherm_setpoint_curve.changes import ChangeError, apply_changes  # noqa: PLC0415

    base = Settings()
    # Type de courbe du facteur : une des trois valeurs.
    assert apply_changes(base, {"indoor_curve_type": "logistic"}, central=True).indoor_curve_type == "logistic"
    with pytest.raises(ChangeError) as err:
        apply_changes(base, {"indoor_curve_type": "spline"}, central=True)
    assert err.value.code == "wrong_type" and err.value.field == "indoor_curve_type"
    # Formule du facteur fausse, et qui sert : refusée, sur le bon champ.
    with pytest.raises(ChangeError) as err:
        apply_changes(base, {"indoor_enabled": True, "indoor_curve_type": "formula", "indoor_formula": "1 -"}, central=True)
    assert err.value.code == "curve_formula_unexpected_end" and err.value.field == "indoor_formula"
    # Seuls les détails de la formule, pas les points de la courbe extérieure.
    assert err.value.details["position"] == 4
    assert not {"gap_1", "offset_1", "gap_2", "offset_2", "max_offset"} & err.value.details.keys()
    # Fausse et qui ne sert pas (autre type, ou correction éteinte) : la dernière
    # formule valide est gardée.
    kept = apply_changes(base, {"indoor_formula": "1 -"}, central=True)
    assert kept.indoor_formula == base.indoor_formula
    kept = apply_changes(base, {"indoor_curve_type": "formula", "indoor_formula": "1 -"}, central=True)
    assert kept.indoor_formula == base.indoor_formula and kept.indoor_curve_type == "formula"
    # Correcte : enregistrée, même si elle ne sert pas encore.
    assert apply_changes(base, {"indoor_formula": "0.5"}, central=True).indoor_formula == "0.5"


# --- calcul complet ---------------------------------------------------------------

#: VT par défaut (pas de régulation 0,5), climatiseur au pas de 0,5, de 16 à 30.
DEFAULT_PATH = SendPath(0.5, 0.5, 16.0, 30.0)


def _inputs(**kw):
    base = dict(mode=HEAT, requested=17.5, setpoint=17.5, outdoor=8.0, indoor=17.5, path=DEFAULT_PATH)
    base.update(kw)
    return Inputs(**base)


def test_user_case_heating_line():
    """Consigne 17,5, 8 °C dehors, droite par défaut : écart 9,5 → décalage 1,05 → 16,45 → 16,5."""
    result = compute(LINE, _inputs())
    assert result.gap == pytest.approx(9.5)
    assert result.curve_offset == pytest.approx(1.05)
    assert result.unrounded == pytest.approx(16.45)
    assert result.value == 16.5 and result.returned == 16.5


def test_example_20_15_line():
    """Consigne 20, 15 °C dehors : écart 5 → décalage 1,5 → 18,5."""
    assert compute(LINE, _inputs(requested=20, setpoint=20, outdoor=15)).value == 18.5


def test_formula_in_compute():
    settings = Settings(curve_type=CURVE_FORMULA, formula="si(x < 10, 2, 0.5)")
    assert compute(settings, _inputs(requested=20, setpoint=20, outdoor=12)).value == 18.0  # écart 8 → 20 − 2
    assert compute(settings, _inputs(requested=20, setpoint=20, outdoor=5)).value == 19.5  # écart 15 → 20 − 0,5
    # Calcul impossible pour cet écart : CurveError (le plugin laisse alors VT faire).
    with pytest.raises(CurveError):
        compute(Settings(curve_type=CURVE_FORMULA, formula="1 / (x - 9.5)"), _inputs())


def test_user_case_heating():
    """Logistique : écart 9,5 → décalage 1,07 → 16,43 → 16,5."""
    result = compute(LOGISTIC, _inputs())
    assert result.gap == pytest.approx(9.5)
    assert result.curve_offset == pytest.approx(1.069, abs=1e-3)
    assert result.unrounded == pytest.approx(16.431, abs=1e-3)
    assert result.value == 16.5 and result.returned == 16.5


def test_example_20_15():
    """Consigne 20, 15 °C dehors : écart 5 → décalage 1,9 → 18,1 → 18,0."""
    result = compute(LOGISTIC, _inputs(requested=20, setpoint=20, outdoor=15))
    assert result.curve_offset == pytest.approx(1.90, abs=0.01)
    assert result.value == 18.0


def test_old_default_curve_gives_17():
    """Avec l'ancienne courbe (5 → 1 ; 10 → 0,5), le même cas donnait 17."""
    old = Settings(curve_type=CURVE_LOGISTIC, gap_1=5, offset_1=1, gap_2=10, offset_2=0.5)
    assert compute(old, _inputs()).value == 17.0


def test_cooling_is_symmetric():
    result = compute(LOGISTIC, _inputs(mode=COOL, requested=24, setpoint=24, outdoor=33.5))
    assert result.gap == pytest.approx(9.5)
    assert result.value == 25.0  # 24 + 1,07 = 25,07 → 25,0


def test_bounds_heat_and_cool():
    # Chauffage : jamais sous la consigne minimale du VTherm.
    path = SendPath(0.5, 0.5, 7.0, 30.0)
    hot_outside = _inputs(requested=16, setpoint=16, outdoor=30, min_temp=15, path=path)
    result = compute(LOGISTIC, hot_outside)
    assert result.curve_offset > 5
    assert result.value == 15.0
    # Clim : jamais au-dessus de la consigne maximale.
    cold_outside = _inputs(mode=COOL, requested=29, setpoint=29, outdoor=15, max_temp=30, path=SendPath(0.5, 0.5, 7.0, 32.0))
    assert compute(LINE, cold_outside).value == 30.0
    # Si VT demande déjà moins que le minimum, on ne descend pas plus bas.
    assert compute(LINE, _inputs(requested=14, setpoint=14, outdoor=13, min_temp=15, path=path)).value == 14.0


def test_device_range():
    """VT ramène la consigne dans la plage du climatiseur : le calcul aussi."""
    # VT demande 7 (hors gel) mais le climatiseur ne descend pas sous 16 : rien à décaler.
    frost = compute(LINE, _inputs(requested=7, setpoint=7, outdoor=0, min_temp=7))
    assert frost.value == 16.0
    # Clim : jamais au-dessus du maximum du climatiseur (30,2 → 30,0 sur la grille).
    hot = compute(LINE, _inputs(mode=COOL, requested=31, setpoint=31, outdoor=20, path=SendPath(0.5, 0.5, 16.0, 30.2)))
    assert hot.value == 30.0


def test_bound_after_rounding_respected():
    """L'arrondi ne doit pas repasser sous la borne (pas de 0,5, borne 15,2)."""
    path = SendPath(0.5, 0.5, 7.0, 30.0)
    result = compute(LINE, _inputs(requested=16, setpoint=16, outdoor=30, min_temp=15.2, path=path))
    assert result.value == 15.5


def test_hysteresis_in_compute():
    settings = Settings(curve_type=CURVE_LOGISTIC, hysteresis=0.1)
    first = compute(settings, _inputs(outdoor=8.0))
    assert first.value == 16.5
    # L'extérieur se refroidit : l'écart grandit, le décalage diminue et la
    # valeur brute dépasse 16,75, mais reste dans la bande de l'hystérésis.
    colder = compute(settings, _inputs(outdoor=4.9), previous=first.value)
    assert 16.75 < colder.unrounded < 16.85
    assert colder.value == 16.5 and colder.held_by_hysteresis
    # Sans mémoire, l'arrondi simple aurait donné 17.
    assert compute(settings, _inputs(outdoor=4.9)).value == 17.0
    # Plus froid encore : la valeur brute sort de la bande, la valeur change.
    assert compute(settings, _inputs(outdoor=4.0), previous=first.value).value == 17.0


def test_never_above_request_in_heat_and_on_the_device_grid():
    """Propriété générale : en chauffage, jamais au-dessus de ce que VT enverrait seul."""
    for settings, setpoint, outdoor, step in itertools.product(
        (LINE, LOGISTIC, Settings(curve_type=CURVE_FORMULA, formula="max(0.5, 3 - x / 5)")),
        (16, 17.5, 20, 22.5),
        range(-15, 30, 3),
        (0.1, 0.5, 1.0),
    ):
        path = SendPath(0.5, step, 7.0, 30.0)
        result = compute(settings, _inputs(requested=setpoint, setpoint=setpoint, outdoor=outdoor, path=path))
        assert result.value <= vt_send_transform(setpoint, path) + 1e-9
        assert abs((result.value - 7.0) / step - round((result.value - 7.0) / step)) < 1e-6


# --- Home Assistant en °F (réglages toujours en °C, voir units.py) ---------------


def _to_f(celsius):
    return celsius * 1.8 + 32


@pytest.mark.parametrize(
    "settings",
    [
        Settings(),
        LINE,
        Settings(curve_type=CURVE_FORMULA, formula="2 - 0.1 * x"),
        Settings(indoor_curve_type=CURVE_LOGISTIC, factor_max=1.5),
        Settings(indoor_curve_type=CURVE_FORMULA, indoor_formula="clamp(1.2 - 0.4 * x, 0, 1.5)", factor_max=1.5),
    ],
    ids=["S", "droite", "formule", "facteur S", "facteur formule"],
)
@pytest.mark.parametrize("mode,setpoint,outdoor,indoor", [(HEAT, 17.5, 8.0, 18.5), (HEAT, 21.0, -3.0, 20.0), (COOL, 24.0, 33.5, 25.0)])
def test_fahrenheit_gives_the_same_physical_result(settings, mode, setpoint, outdoor, indoor):
    """Les mêmes réglages (en °C) donnent le même décalage physique, que HA soit en °C ou en °F."""
    settings = replace(settings, indoor_enabled=True)
    # Pas d'arrondi gênant : pas de 0,01 de part et d'autre, bornes larges.
    path_c = SendPath(0.01, 0.01, -100.0, 200.0)
    celsius = compute(settings, Inputs(mode, setpoint, setpoint, outdoor, indoor, path_c), None)
    fahrenheit = compute(
        settings, Inputs(mode, _to_f(setpoint), _to_f(setpoint), _to_f(outdoor), _to_f(indoor), path_c, scale=1.8), None
    )
    assert fahrenheit.gap == pytest.approx(celsius.gap * 1.8)
    assert fahrenheit.curve_offset == pytest.approx(celsius.curve_offset * 1.8)
    assert fahrenheit.indoor_factor == pytest.approx(celsius.indoor_factor)
    assert fahrenheit.offset == pytest.approx(celsius.offset * 1.8)
    assert fahrenheit.unrounded == pytest.approx(_to_f(celsius.unrounded))


def test_fahrenheit_hysteresis_is_converted():
    """L'hystérésis (0,1 °C) vaut 0,18 °F : une valeur gardée en °C l'est aussi en °F."""
    settings = Settings(hysteresis=0.1)
    path = SendPath(0.5, 0.5, 0.0, 200.0)
    # Consigne 63,5 °F (17,5 °C), dehors 46,4 °F (8 °C) : 61,601 °F avant arrondi.
    inputs = Inputs(HEAT, 63.5, 63.5, 46.4, 63.5, path, scale=1.8)
    first = compute(settings, inputs, None)
    assert first.unrounded == pytest.approx(61.601, abs=1e-3) and first.received == 61.5
    # Valeur précédente 62,0 : la frontière avec 61,5 est à 61,75. Elle est
    # gardée tant que la valeur brute reste au-dessus de 61,75 − h : avec
    # h = 0,18 °F (0,1 °C converti), 61,57 → gardée ; avec 0,1 non converti,
    # 61,65 → elle ne le serait pas.
    held = compute(settings, inputs, 62.0)
    assert held.held_by_hysteresis is True and held.received == 62.0
    not_held = compute(replace(settings, hysteresis=0.05), inputs, 62.0)  # 0,09 °F
    assert not_held.held_by_hysteresis is False and not_held.received == 61.5


def test_units_conversions():
    from custom_components.vtherm_setpoint_curve.units import (  # noqa: PLC0415
        changes_from_display,
        details_to_display,
        display_step,
        from_display,
        record_to_display,
        to_display,
    )

    # En °C : rien ne change.
    assert to_display("gap_1", 10.0, 1.0) == 10.0 and from_display("indoor_gain", 0.5, 1.0) == 0.5
    assert display_step("hysteresis", 0.05, 1.0) == 0.05
    # En °F : écarts × 1,8 ; gain par degré ÷ 1,8 ; facteurs sans unité.
    assert to_display("gap_1", 10.0, 1.8) == 18.0
    assert to_display("hysteresis", 0.1, 1.8) == 0.18
    assert to_display("indoor_gain", 0.5, 1.8) == 0.2778
    assert to_display("factor_max", 1.5, 1.8) == 1.5
    # Le retour en °C n'a pas de « bruit » de virgule flottante.
    assert from_display("hysteresis", 0.18, 1.8) == 0.1
    assert from_display("gap_1", 27.0, 1.8) == 15.0
    assert from_display("indoor_gain", 0.2778, 1.8) == pytest.approx(0.5, abs=1e-4)
    # Aller-retour d'une valeur saisie en °F : on retrouve ce qui a été saisi.
    for value in (1.0, 0.18, 3.6, 17.3, -4.5):
        assert to_display("offset_1", from_display("offset_1", value, 1.8), 1.8) == value
    # Pas proposé dans l'interface : plus fin en °F.
    assert display_step("hysteresis", 0.05, 1.8) == 0.01 and display_step("indoor_gain", 0.05, 1.8) == 0.0001
    assert display_step("factor_min", 0.05, 1.8) == 0.05
    # Enregistrements complets et modifications saisies.
    record = record_to_display({"gap_1": 10.0, "curve_type": "line", "enabled": True, "factor_min": 0.0}, 1.8)
    assert record == {"gap_1": 18.0, "curve_type": "line", "enabled": True, "factor_min": 0.0}
    changes = changes_from_display({"max_offset": 3.6, "gap_1": "10", "use_central": False}, 1.8)
    assert changes == {"max_offset": 2.0, "gap_1": "10", "use_central": False}
    # Messages d'erreur : les valeurs du réglage, et les points de la courbe.
    details = details_to_display("max_offset", {"value": 1000.0, "min": 0.1, "max": 20.0}, 1.8)
    assert details == {"value": 1800.0, "min": 0.18, "max": 36.0}
    assert details_to_display(None, {"gap_1": 10.0, "position": 3}, 1.8) == {"gap_1": 18.0, "position": 3}


@pytest.mark.parametrize("cls", [LineCurve, LogisticCurve])
@pytest.mark.parametrize("gap_2", [1e-308, 5e-324, 1e-300, 0.009, -0.005])
def test_points_extremely_close_are_refused(cls, gap_2):
    """Deux écarts presque égaux (moins de 0,01 °C) : même écart, pas de pente gigantesque ou infinie."""
    with pytest.raises(CurveError) as err:
        cls.from_points((0.0, 1.5), (gap_2, 0.5), 2.0)
    assert err.value.code == CURVE_SAME_GAP


@pytest.mark.parametrize("cls", [LineCurve, LogisticCurve])
def test_points_0_01_apart_are_accepted(cls):
    curve = cls.from_points((0.0, 1.5), (0.01, 0.5), 2.0)
    assert math.isfinite(curve(0.005))


def test_line_with_extreme_slope_is_refused_by_apply_changes():
    from custom_components.vtherm_setpoint_curve.changes import ChangeError, apply_changes  # noqa: PLC0415

    with pytest.raises(ChangeError) as err:
        apply_changes(
            Settings(),
            {"curve_type": "line", "gap_1": 0.0, "gap_2": 1e-308, "offset_1": 20.0, "offset_2": 0.0, "max_offset": 20.0},
            central=True,
        )
    assert err.value.code == "curve_same_gap"


# --- mode « température » (0.9) ------------------------------------------------------


def test_corrected_temperature_heat_and_cool():
    """Chauffage : pièce + décalage ; clim : pièce − décalage (l'inverse de la consigne)."""
    settings = Settings(curve_type=CURVE_LINE, max_offset=10)  # écart 5 → décalage 1,5
    heat = corrected_temperature(settings, HEAT, 20.0, 15.0, 19.0)
    assert heat.gap == 5 and heat.offset == pytest.approx(1.5) and heat.value == 20.5
    cool = corrected_temperature(settings, COOL, 24.0, 29.0, 25.0)
    assert cool.gap == 5 and cool.offset == pytest.approx(1.5) and cool.value == 23.5
    # Arrondi à 0,1.
    assert corrected_temperature(settings, HEAT, 20.0, 15.0, 19.04).value == 20.5


@pytest.mark.parametrize("mode", [HEAT, COOL])
@pytest.mark.parametrize("room", [17.3, 20.0, 22.9])
def test_corrected_temperature_gives_the_same_gap_as_the_shifted_setpoint(mode, room):
    """Le climatiseur voit le même écart (consigne − « sa » température) dans les deux modes.

    Sans arrondi ni bornes, avec la correction intérieure : consigne décalée −
    pièce = consigne − température corrigée (au 0,1 près).
    """
    settings = Settings(curve_type=CURVE_LINE, max_offset=10, hysteresis=0, indoor_enabled=True, factor_max=1.5)
    setpoint, outdoor = (20.0, 12.0) if mode == HEAT else (24.0, 31.0)
    path = SendPath(regulation_step=0.01, device_step=0.01, device_min=None, device_max=None)
    shifted = compute(settings, Inputs(mode, setpoint, setpoint, outdoor, room, path)).unrounded
    injected = corrected_temperature(settings, mode, setpoint, outdoor, room)
    assert shifted - room == pytest.approx(setpoint - injected.value, abs=0.051)


def test_corrected_temperature_in_fahrenheit():
    """Les réglages en °C : avec HA en °F, le décalage est converti (× 1,8)."""
    settings = Settings(curve_type=CURVE_LINE, max_offset=10)
    celsius = corrected_temperature(settings, HEAT, 20.0, 15.0, 19.0)
    fahrenheit = corrected_temperature(settings, HEAT, 68.0, 59.0, 66.2, scale=1.8)
    assert fahrenheit.value == pytest.approx(celsius.value * 1.8 + 32, abs=0.05)


def test_corrected_temperature_curve_error():
    with pytest.raises(CurveError):
        corrected_temperature(Settings(curve_type=CURVE_FORMULA, formula="1 / (x - 5)"), HEAT, 20.0, 15.0, 19.0)


def test_entity_lists():
    """La liste des entités qui reçoivent la température : vérifiée, sans doublon."""
    from custom_components.vtherm_setpoint_curve.changes import ChangeError, apply_changes, entity_list

    assert entity_list("temperature_targets", ["number.a", " input_number.b ", "number.a"]) == ("number.a", "input_number.b")
    assert entity_list("temperature_targets", []) == ()
    for bad, code in (
        ("number.a", "wrong_type"),
        ([1], "wrong_type"),
        (["sensor.a"], "invalid_entity"),
        (["number"], "invalid_entity"),
        (["Number.A"], "invalid_entity"),
        ([f"number.n{i}" for i in range(21)], "too_many_entities"),
    ):
        with pytest.raises(ChangeError) as err:
            entity_list("temperature_targets", bad)
        assert err.value.code == code
    # Ces réglages n'existent pas pour les réglages centraux.
    for field, value in (("send_mode", "temperature"), ("temperature_targets", []), ("temperature_keepalive", 5)):
        with pytest.raises(ChangeError) as err:
            apply_changes(Settings(), {field: value}, central=True)
        assert err.value.code == "not_for_central"
    # Un thermostat qui quitte les réglages centraux garde les siens.
    own = Settings(send_mode="temperature", temperature_targets=("number.a",))
    new = apply_changes(own, {"use_central": False}, central=False, central_settings=Settings(gap_1=12))
    assert new.send_mode == "temperature" and new.temperature_targets == ("number.a",) and new.gap_1 == 12
    with pytest.raises(ChangeError):
        apply_changes(own, {"send_mode": "other"}, central=False)
    with pytest.raises(ChangeError):
        apply_changes(own, {"temperature_keepalive": 1441}, central=False)


def test_entity_lists_read_from_the_file():
    from custom_components.vtherm_setpoint_curve.storage import settings_from_record

    base = Settings()
    assert settings_from_record({"temperature_targets": ["number.a", "input_number.b"]}, base).temperature_targets == ("number.a", "input_number.b")
    # Une liste abîmée est ignorée en entier ; un fichier d'avant la 0.9 n'en a pas.
    assert settings_from_record({"temperature_targets": ["number.a", "sensor.b"]}, base).temperature_targets == ()
    assert settings_from_record({"temperature_targets": "number.a"}, base).temperature_targets == ()
    old = settings_from_record({"gap_1": 12.0}, base)
    assert old.send_mode == "setpoint" and old.temperature_keepalive == 0.0 and old.temperature_targets == ()

