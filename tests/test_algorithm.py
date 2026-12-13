"""Tests du calcul pur (curve.py et algorithm.py), sans Home Assistant."""

import itertools
import math
import random

import pytest

from custom_components.vtherm_setpoint_curve.algorithm import (
    COOL,
    HEAT,
    Inputs,
    SendPath,
    Settings,
    compute,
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


@pytest.mark.parametrize(("room", "factor"), [(21, 1.5), (20, 1.0), (19, 0.5), (18, 0.0), (15, 0.0), (25, 1.5)])
def test_indoor_factor_heat(room, factor):
    settings = Settings(indoor_enabled=True)
    assert indoor_factor(settings, HEAT, 20, room) == pytest.approx(factor)


def test_indoor_factor_cool_is_symmetric():
    settings = Settings(indoor_enabled=True)
    assert indoor_factor(settings, COOL, 24, 23) == pytest.approx(1.5)
    assert indoor_factor(settings, COOL, 24, 25) == pytest.approx(0.5)


def test_indoor_factor_unknown_room():
    assert indoor_factor(Settings(indoor_enabled=True), HEAT, 20, None) == 1.0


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
