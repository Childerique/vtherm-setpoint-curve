"""Tests du plugin dans un vrai Home Assistant, avec Versatile Thermostat.

Ce fichier se lance depuis le dépôt de Versatile Thermostat (il utilise ses
outils de test : climatiseur simulé, création de VTherm...).
"""

# pylint: disable=wildcard-import, unused-wildcard-import, protected-access, unused-argument, redefined-outer-name

import logging
from datetime import timedelta
from unittest.mock import patch

import pytest
from homeassistant.config_entries import ConfigEntryDisabler, ConfigEntryState
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED, EntityCategory
from homeassistant.core import CoreState, HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant.common import MockConfigEntry, async_fire_time_changed, async_mock_service

from custom_components.vtherm_setpoint_curve.const import DOMAIN as SC_DOMAIN
from custom_components.vtherm_setpoint_curve.const import STORAGE_KEY, STORAGE_VERSION
from custom_components.vtherm_setpoint_curve.runtime import get_runtime
from custom_components.vtherm_setpoint_curve.storage import SettingsStore

from .commons import *  # outils de test de VT

NOT_REGULATED = PARTIAL_CLIMATE_NOT_REGULATED_CONFIG
COOL_NOT_REGULATED = {**PARTIAL_CLIMATE_AC_CONFIG, CONF_AUTO_REGULATION_MODE: CONF_AUTO_REGULATION_NONE}


# ---------------------------------------------------------------------------
# Outils
# ---------------------------------------------------------------------------


async def make_vtherm(hass, data=NOT_REGULATED, *, step=0.5, device_min=7.0, room=17.5, ext=8.0, send_ext=True):
    """Un climatiseur simulé (pas `step`) piloté par un VTherm over_climate."""
    await create_and_register_mock_climate(hass, "mock_climate", "MockClimateName", {}, step=step, min_temp=device_min, max_temp=30)
    entry = MockConfigEntry(domain=DOMAIN, title="TheOverClimateMockName", unique_id="uniqueId", data=data)
    vtherm = await create_thermostat(hass, entry, "climate.theoverclimatemockname")
    await wait_for_local_condition(lambda: vtherm.is_ready is True)
    now = dt_util.now()
    await send_temperature_change_event(vtherm, room, now)
    if send_ext:
        await send_ext_temperature_change_event(vtherm, ext, now)
    return vtherm, entry


async def make_second_vtherm(hass):
    await create_and_register_mock_climate(hass, "mock_climate_2", "MockClimate2", {}, step=0.5, min_temp=7, max_temp=30)
    data = {**NOT_REGULATED, CONF_NAME: "Second", CONF_UNDERLYING_LIST: ["climate.mock_climate_2"]}
    entry = MockConfigEntry(domain=DOMAIN, title="Second", unique_id="second", data=data)
    second = await create_thermostat(hass, entry, "climate.second")
    await wait_for_local_condition(lambda: second.is_ready is True)
    await send_temperature_change_event(second, 17.5, dt_util.now())
    await send_ext_temperature_change_event(second, 8.0, dt_util.now())
    return second, entry


async def add_plugin(hass, data=None, options=None, minor_version=2):
    """Ajoute le plugin. minor_version=1 : une entrée des versions 0.2 à 0.4."""
    entry = MockConfigEntry(
        domain=SC_DOMAIN, title="VTherm Setpoint Curve", data=data or {}, options=options or {}, version=1, minor_version=minor_version
    )
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry


async def flush_vt_timers(hass):
    """Laisse passer les envois différés propres à VT (il renvoie parfois une consigne 2 s après)."""
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=30))
    await hass.async_block_till_done()


async def apply_pending(hass):
    """Avance le temps de 11 s : les modifications en attente sont envoyées."""
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=11))
    await hass.async_block_till_done()


def entity_id_of(hass, platform, vtherm, key):
    return er.async_get(hass).async_get_entity_id(platform, SC_DOMAIN, f"{vtherm.unique_id}_{key}")


def sensor_state(hass, vtherm):
    return hass.states.get(entity_id_of(hass, "sensor", vtherm, "curve_calculated_setpoint"))


def sent(vtherm):
    """Dernière consigne envoyée par VT au climatiseur simulé."""
    return vtherm.underlying_entity(0).last_sent_temperature


def spy_commands(vtherm):
    """Enregistre chaque consigne envoyée au climatiseur."""
    under = vtherm.underlying_entity(0)
    calls = []
    real = under.set_temperature

    async def spy(temperature, *args, **kwargs):
        calls.append(temperature)
        return await real(temperature, *args, **kwargs)

    return calls, patch.object(under, "set_temperature", spy)


async def heat_at(hass, vtherm, setpoint=17.5):
    await vtherm.async_set_hvac_mode(VThermHvacMode_HEAT)
    await vtherm.async_set_temperature(temperature=setpoint)
    await hass.async_block_till_done()
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()


async def set_outdoor(hass, vtherm, value):
    await send_ext_temperature_change_event(vtherm, value, dt_util.now())
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()


#: Les réglages propres à un thermostat (jamais centraux).
THERMOSTAT_ONLY_KEYS = {"curve_enabled", "curve_use_central", "curve_send_mode", "curve_temperature_keepalive"}


def central_entity_id(hass, platform, key):
    return er.async_get(hass).async_get_entity_id(platform, SC_DOMAIN, f"central_{key}")


def setting_entity_id(hass, platform, vtherm, key):
    """L'entité qui règle ce paramètre pour ce VTherm : la centrale s'il suit les réglages centraux."""
    if key not in THERMOSTAT_ONLY_KEYS and get_runtime(hass).thermostats[vtherm.unique_id].settings.use_central:
        return central_entity_id(hass, platform, key)
    return entity_id_of(hass, platform, vtherm, key)


async def set_number(hass, vtherm, key, value):
    await hass.services.async_call("number", "set_value", {"entity_id": setting_entity_id(hass, "number", vtherm, key), "value": value}, blocking=True)


async def set_switch(hass, vtherm, key, on):
    await hass.services.async_call("switch", "turn_on" if on else "turn_off", {"entity_id": setting_entity_id(hass, "switch", vtherm, key)}, blocking=True)


async def use_own_settings(hass, vtherm):
    """Le VTherm cesse de suivre les réglages centraux (il part d'une copie)."""
    await hass.services.async_call("switch", "turn_off", {"entity_id": entity_id_of(hass, "switch", vtherm, "curve_use_central")}, blocking=True)


#: Nombre d'entités : par VTherm, et pour les réglages centraux.
PER_VTHERM = 20
CENTRAL = 14


async def central_line_curve(hass):
    """Réglages centraux : la droite de la 0.6.2 (maximum 10 °C), sur laquelle beaucoup de tests comptent."""
    await hass.services.async_call("select", "select_option", {"entity_id": central_entity_id(hass, "select", "curve_type"), "option": "line"}, blocking=True)
    await hass.services.async_call("number", "set_value", {"entity_id": central_entity_id(hass, "number", "curve_max_offset"), "value": 10}, blocking=True)
    await hass.async_block_till_done()


async def set_curve_type(hass, vtherm, option):
    await hass.services.async_call("select", "select_option", {"entity_id": setting_entity_id(hass, "select", vtherm, "curve_type"), "option": option}, blocking=True)


async def set_formula(hass, vtherm, text):
    await hass.services.async_call("text", "set_value", {"entity_id": setting_entity_id(hass, "text", vtherm, "curve_formula"), "value": text}, blocking=True)


async def cleanup(hass, vtherm, plugin):
    vtherm.remove_thermostat()
    if plugin.state is ConfigEntryState.LOADED:
        assert await hass.config_entries.async_unload(plugin.entry_id)
    await hass.async_block_till_done()


# ---------------------------------------------------------------------------
# Installation, entités, écran de configuration
# ---------------------------------------------------------------------------


async def test_config_flow(hass: HomeAssistant):
    result = await hass.config_entries.flow.async_init(SC_DOMAIN, context={"source": "user"})
    assert result["type"] == "form" and result["step_id"] == "user"
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {})
    assert result["type"] == "create_entry"
    assert result["data"] == {"outdoor_sensor": None, "forced_outdoor_temperature": None}
    await hass.async_block_till_done()
    entry = hass.config_entries.async_entries(SC_DOMAIN)[0]
    assert (entry.version, entry.minor_version) == (1, 3)
    again = await hass.config_entries.flow.async_init(SC_DOMAIN, context={"source": "user"})
    assert again["type"] == "abort" and again["reason"] == "single_instance_allowed"
    await hass.config_entries.async_unload(entry.entry_id)


async def test_entities_on_vtherm_device(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor, caplog):
    caplog.set_level(logging.WARNING)
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)

    registry = er.async_get(hass)
    ours = er.async_entries_for_config_entry(registry, plugin.entry_id)
    assert len(ours) == PER_VTHERM + CENTRAL
    # Celles du VTherm sur son appareil ; celles des réglages centraux sur un
    # appareil créé par le plugin (le seul).
    vtherm_device = registry.async_get(vtherm.entity_id).device_id
    plugin_devices = dr.async_entries_for_config_entry(dr.async_get(hass), plugin.entry_id)
    assert len(plugin_devices) == 1
    assert {e.device_id for e in ours} == {vtherm_device, plugin_devices[0].id}
    assert sum(e.device_id == vtherm_device for e in ours) == PER_VTHERM
    # Depuis la 0.9 : le capteur « température corrigée » n'a pas de catégorie
    # (c'est une vraie mesure, à laquelle un appareil peut s'abonner).
    assert {e.entity_category for e in ours} == {EntityCategory.CONFIG, EntityCategory.DIAGNOSTIC, None}
    assert [e.entity_id for e in ours if e.entity_category is None] == [entity_id_of(hass, "sensor", vtherm, "curve_corrected_temperature")]

    # Le VTherm suit les réglages centraux : ses réglages de courbe sont indisponibles.
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_use_central")).state == "on"
    assert hass.states.get(entity_id_of(hass, "number", vtherm, "curve_gap_1")).state == "unavailable"
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_enabled")).state == "on"
    # Valeurs par défaut et noms traduits (réglages centraux).
    gap_1 = hass.states.get(central_entity_id(hass, "number", "curve_gap_1"))
    assert gap_1.state == "10.0"
    assert gap_1.attributes["friendly_name"] == "Setpoint curve – central settings Curve point 1: gap"
    assert gap_1.attributes["unit_of_measurement"] == "°C"
    assert hass.states.get(central_entity_id(hass, "number", "curve_offset_2")).state == "0.5"
    assert hass.states.get(central_entity_id(hass, "number", "curve_rounding_hysteresis")).state == "0.1"
    # Depuis la 0.6.3 : courbe en S par défaut, décalage maximal 2 °C.
    assert hass.states.get(central_entity_id(hass, "select", "curve_type")).state == "logistic"
    assert hass.states.get(central_entity_id(hass, "number", "curve_max_offset")).state == "2.0"
    assert hass.states.get(central_entity_id(hass, "text", "curve_formula")).state == "2 - 0.1 * x"
    assert hass.states.get(central_entity_id(hass, "switch", "curve_indoor_correction")).state == "off"
    assert sensor_state(hass, vtherm).attributes["friendly_name"] == "TheOverClimateMockName Curve calculated setpoint"

    # Le gestionnaire est attaché au VTherm.
    assert vtherm.get_feature_manager("setpoint_curve") is not None
    # Aucun avertissement de HA ou du plugin (sauf le message standard de HA
    # pour toute intégration personnalisée).
    problems = [
        r.getMessage()
        for r in caplog.records
        if r.levelno >= logging.WARNING
        and r.name != "homeassistant.loader"
        and ("vtherm_setpoint_curve" in r.name or "setpoint_curve" in r.getMessage())
    ]
    assert problems == []
    await cleanup(hass, vtherm, plugin)


async def test_french_names_and_messages(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """HA en français : noms d'entités et messages d'erreur en français."""
    hass.config.language = "fr"
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    names = {
        hass.states.get(entity_id_of(hass, platform, vtherm, key)).attributes["friendly_name"]
        for platform, key in (
            ("number", "curve_gap_1"),
            ("number", "curve_rounding_hysteresis"),
            ("switch", "curve_enabled"),
            ("switch", "curve_indoor_correction"),
            ("sensor", "curve_calculated_setpoint"),
        )
    }
    assert names == {
        "TheOverClimateMockName Courbe point 1 : écart",
        "TheOverClimateMockName Courbe hystérésis d'arrondi",
        "TheOverClimateMockName Courbe de consigne",
        "TheOverClimateMockName Courbe correction intérieure",
        "TheOverClimateMockName Courbe consigne calculée",
    }
    # Chaque message d'erreur se construit avec les valeurs fournies par le code.
    from homeassistant.helpers.translation import async_get_translations

    placeholders = {"value": "1", "min": "0", "max": "2", "gap_1": "10", "offset_1": "1", "gap_2": "15", "offset_2": "0.5", "max_offset": "10", "unit": "°C"}
    for language in ("fr", "en"):
        messages = await async_get_translations(hass, language, "exceptions", [SC_DOMAIN])
        for key in (
            "value_out_of_range",
            "curve_not_finite",
            "curve_same_gap",
            "curve_offset_range",
            "curve_logistic_offset_range",
            "curve_not_decreasing",
        ):
            template = messages[f"component.{SC_DOMAIN}.exceptions.{key}.message"]
            assert "{" not in template.format(**placeholders)
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Le calcul appliqué par VT
# ---------------------------------------------------------------------------


async def test_user_case_heating(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor, caplog):
    """Consigne 17,5 et 8 °C dehors : le climatiseur reçoit 16,5."""
    caplog.set_level(logging.DEBUG, logger="custom_components.vtherm_setpoint_curve")
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)

    assert sent(vtherm) == 16.5
    state = sensor_state(hass, vtherm)
    assert float(state.state) == 16.5 and state.attributes["unit_of_measurement"] == "°C"
    attrs = state.attributes
    assert attrs["status"] == "ok"
    assert attrs["outdoor_temperature"] == 8.0 and attrs["outdoor_source"] == "vtherm"
    assert attrs["gap"] == 9.5
    # Courbe en S par défaut (maximum 2 °C) : écart 9,5 → 1,055 → 16,445 → 16,5.
    assert attrs["curve_offset"] == pytest.approx(1.055, abs=1e-3)
    assert attrs["unrounded_setpoint"] == pytest.approx(16.445, abs=1e-3)
    assert attrs["curve_type"] == "logistic" and attrs["use_central"] is True
    assert attrs["rounding_step"] == 0.5 and attrs["rounding_step_source"] == "climate.mock_climate"
    assert attrs["held_by_hysteresis"] is False
    # Tous les messages du plugin se forment sans erreur (bon nombre de %s).
    ours = [r.getMessage() for r in caplog.records if r.name.startswith("custom_components.vtherm_setpoint_curve")]
    assert any("avant arrondi → 16.5" in m for m in ours), ours
    assert any("rattachée au VTherm" in m for m in ours)
    await cleanup(hass, vtherm, plugin)


async def test_cooling(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass, COOL_NOT_REGULATED, room=24, ext=33.5)
    plugin = await add_plugin(hass)
    await vtherm.async_set_hvac_mode(VThermHvacMode_COOL)
    await vtherm.async_set_temperature(temperature=24)
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    assert sent(vtherm) == 25.0  # 24 + 1,07 → 25,07 → 25,0
    assert sensor_state(hass, vtherm).attributes["hvac_mode"] == "cool"
    await cleanup(hass, vtherm, plugin)


async def test_step_from_vtherm_when_bigger(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Pas de régulation de VT de 1 °C : le plugin arrondit au degré."""
    vtherm, _ = await make_vtherm(hass, {**NOT_REGULATED, CONF_AUTO_REGULATION_DTEMP: 1.0})
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    # VT arrondit d'abord lui-même 17,5 → 18 (pas de 1) ; 18 − 1,07 = 16,93 → 17.
    assert sent(vtherm) == 17.0
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["vtherm_request"] == 18.0
    assert attrs["rounding_step"] == 0.5 and attrs["vtherm_rounding_step"] == 1.0
    await cleanup(hass, vtherm, plugin)


async def test_step_fallback_without_device_step(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Le climatiseur n'indique pas de pas : on prend celui de VT (0,5 par défaut)."""
    vtherm, _ = await make_vtherm(hass, step=None)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    assert sensor_state(hass, vtherm).attributes["rounding_step_source"] == "vtherm"
    await cleanup(hass, vtherm, plugin)


async def test_device_minimum_is_respected(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Le capteur affiche la valeur réellement envoyée, bornée par le climatiseur."""
    vtherm, _ = await make_vtherm(hass, device_min=17.0, ext=15.0)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 17.0
    assert float(sensor_state(hass, vtherm).state) == 17.0
    await cleanup(hass, vtherm, plugin)


async def test_hysteresis_end_to_end(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    await set_outdoor(hass, vtherm, 4.9)  # valeur brute 16,80 : dans la bande, on garde 16,5
    assert sent(vtherm) == 16.5
    assert sensor_state(hass, vtherm).attributes["held_by_hysteresis"] is True
    await set_outdoor(hass, vtherm, 4.0)  # valeur brute 16,88 : hors de la bande
    assert sent(vtherm) == 17.0
    await set_outdoor(hass, vtherm, 4.9)  # retour : 16,80, toujours dans la bande autour de 17
    assert sent(vtherm) == 17.0
    await set_outdoor(hass, vtherm, 6.5)  # 16,63 : hors de la bande
    assert sent(vtherm) == 16.5

    # Hystérésis à 0 : arrondi simple.
    await set_number(hass, vtherm, "curve_rounding_hysteresis", 0)
    await apply_pending(hass)
    await set_outdoor(hass, vtherm, 4.9)
    assert sent(vtherm) == 17.0
    await cleanup(hass, vtherm, plugin)


async def test_new_setpoint_is_not_held(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Un changement de consigne repart d'un arrondi simple (pas d'hystérésis)."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await set_number(hass, vtherm, "curve_rounding_hysteresis", 1.0)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    await heat_at(hass, vtherm, 18.0)  # 16,93 → 17,0 malgré une grande hystérésis
    assert sent(vtherm) == 17.0
    await cleanup(hass, vtherm, plugin)


async def test_parameter_without_effect_keeps_setpoint(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Un réglage sans effet ne déplace pas une valeur gardée par l'hystérésis."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await set_outdoor(hass, vtherm, 4.9)
    assert sent(vtherm) == 16.5  # gardée par l'hystérésis
    await flush_vt_timers(hass)
    calls, spy = spy_commands(vtherm)
    with spy:
        await set_number(hass, vtherm, "curve_indoor_gain", 0.6)  # correction intérieure éteinte
        await apply_pending(hass)
    assert sent(vtherm) == 16.5 and calls == []
    await cleanup(hass, vtherm, plugin)


async def test_indoor_correction(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass, room=18.5)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5  # correction désactivée par défaut
    assert sensor_state(hass, vtherm).attributes["indoor_factor"] == 1.0

    await set_switch(hass, vtherm, "curve_indoor_correction", True)
    await apply_pending(hass)
    # Pièce 1 °C au-dessus, facteur maximal 1 par défaut : facteur 1, rien ne change.
    attributes = sensor_state(hass, vtherm).attributes
    assert attributes["indoor_factor"] == 1.0 and attributes["indoor_gap"] == -1.0
    assert attributes["indoor_curve_type"] == "line"
    assert sent(vtherm) == 16.5
    # Facteur maximal 1,5 : facteur 1,5 → décalage 1,6 → 15,9 → 16,0.
    await set_number(hass, vtherm, "curve_indoor_factor_max", 1.5)
    await apply_pending(hass)
    assert sensor_state(hass, vtherm).attributes["indoor_factor"] == 1.5
    assert sent(vtherm) == 16.0
    # Pièce 1 °C en dessous : facteur 0,5 → 0,53 → 16,97 → 17,0.
    await send_temperature_change_event(vtherm, 16.5, dt_util.now())
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    assert sent(vtherm) == 17.0
    await cleanup(hass, vtherm, plugin)


async def test_no_outdoor_temperature(hass: HomeAssistant, fake_temp_sensor, caplog):
    vtherm, _ = await make_vtherm(hass, send_ext=False)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert vtherm.current_outdoor_temperature is None
    assert sent(vtherm) == 17.5
    assert sensor_state(hass, vtherm).attributes["status"] == "no_outdoor_temperature"
    await vtherm.async_control_heating(force=True)
    warnings = [r for r in caplog.records if r.levelno == logging.WARNING and "aucune température extérieure" in r.getMessage()]
    assert len(warnings) == 1  # une seule fois
    await cleanup(hass, vtherm, plugin)


async def test_vtherm_off_status(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await vtherm.async_set_hvac_mode(VThermHvacMode_OFF)
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    assert sensor_state(hass, vtherm).attributes["status"] == "not_heating_or_cooling"
    await cleanup(hass, vtherm, plugin)


async def test_device_change_is_not_modified(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    manager = vtherm.get_feature_manager("setpoint_curve")
    assert manager.adjust_regulated_temperature(20.0, 0.5, "underlying_tracking") is None
    assert sensor_state(hass, vtherm).attributes["status"] == "device_change"
    assert manager.adjust_regulated_temperature(17.5, 0.5, None) == 16.5
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Modification des réglages
# ---------------------------------------------------------------------------


async def test_switch_off_and_on(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    await set_switch(hass, vtherm, "curve_enabled", False)
    assert sensor_state(hass, vtherm).attributes["status"] == "disabled"  # tout de suite
    await apply_pending(hass)
    assert sent(vtherm) == 17.5
    assert vtherm.get_feature_manager("setpoint_curve").is_configured is False

    await set_switch(hass, vtherm, "curve_enabled", True)
    await apply_pending(hass)
    assert sent(vtherm) == 16.5
    assert sensor_state(hass, vtherm).attributes["status"] == "ok"
    await cleanup(hass, vtherm, plugin)


async def test_number_changes_and_validation(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await central_line_curve(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await apply_pending(hass)
    assert sent(vtherm) == 16.0  # droite : décalage 1,6 → 15,9 → 16,0

    # Même écart pour les deux points : refusé, la valeur ne change pas.
    with pytest.raises(ServiceValidationError) as err:
        await set_number(hass, vtherm, "curve_gap_1", 15)
    assert err.value.translation_key == "curve_same_gap"
    assert hass.states.get(setting_entity_id(hass, "number", vtherm, "curve_gap_1")).state == "10.0"
    # Une droite peut monter ; la courbe logistique non : refusé une fois logistique.
    await set_curve_type(hass, vtherm, "logistic")
    with pytest.raises(ServiceValidationError) as err:
        await set_number(hass, vtherm, "curve_offset_2", 2.0)
    assert err.value.translation_key == "curve_not_decreasing"
    # Décalage plus grand que le maximum : refusé.
    with pytest.raises(ServiceValidationError) as err:
        await set_number(hass, vtherm, "curve_max_offset", 1.0)
    assert err.value.translation_key == "curve_logistic_offset_range"
    # Déplacer les deux points dans un ordre qui garde la courbe valide fonctionne :
    # (10 ; 1,5) (15 ; 0,5) → (5 ; 1,5) → (5 ; 1) → (5 ; 1) (10 ; 0,5).
    await set_number(hass, vtherm, "curve_gap_1", 5)
    await set_number(hass, vtherm, "curve_offset_1", 1)
    await set_number(hass, vtherm, "curve_gap_2", 10)
    await apply_pending(hass)
    assert sent(vtherm) == 17.0  # l'ancienne courbe logistique : 16,96 → 17,0
    await cleanup(hass, vtherm, plugin)


async def test_debounce_sends_once_and_preview_is_immediate(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await flush_vt_timers(hass)
    calls, spy = spy_commands(vtherm)
    with spy:
        await set_number(hass, vtherm, "curve_offset_1", 1.5)
        # Le capteur montre tout de suite le nouveau calcul...
        assert float(sensor_state(hass, vtherm).state) == 16.0
        # ... mais rien n'est envoyé : une deuxième saisie arrive 8 s plus tard.
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=8))
        await hass.async_block_till_done()
        assert calls == []
        await set_number(hass, vtherm, "curve_offset_1", 1.4)
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=8))
        await hass.async_block_till_done()
        assert calls == []  # le délai repart à chaque saisie
        await apply_pending(hass)
    assert calls == [16.0]  # un seul envoi, avec la valeur finale
    await cleanup(hass, vtherm, plugin)


async def test_options_forced_and_sensor(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    async def configure(values):
        result = await hass.config_entries.options.async_init(plugin.entry_id)
        assert result["type"] == "form"
        result = await hass.config_entries.options.async_configure(result["flow_id"], values)
        assert result["type"] == "create_entry"
        await hass.async_block_till_done()
        await apply_pending(hass)

    # Valeur imposée : 4 °C → écart 13,5 → décalage 0,65 → 16,85 → 17,0.
    await configure({"forced_outdoor_temperature": 4})
    assert sent(vtherm) == 17.0
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["outdoor_source"] == "forced" and attrs["outdoor_temperature"] == 4.0

    # Entité choisie dans le plugin (entrée numérique) à 12,5 °C.
    hass.states.async_set("input_number.ext_test", "12.5")
    await configure({"outdoor_sensor": "input_number.ext_test"})
    assert sensor_state(hass, vtherm).attributes["outdoor_source"] == "input_number.ext_test"
    assert sent(vtherm) == 16.0  # écart 5 → décalage 1,5 → 16,0
    # Entité météo.
    hass.states.async_set("weather.maison", "sunny", {"temperature": 8.0})
    await configure({"outdoor_sensor": "weather.maison"})
    assert sent(vtherm) == 16.5
    # Unités : un capteur ou une entité météo en °F est converti dans l'unité de HA (°C).
    hass.states.async_set("sensor.dehors_f", "41", {"unit_of_measurement": "°F"})
    await configure({"outdoor_sensor": "sensor.dehors_f"})
    assert sensor_state(hass, vtherm).attributes["outdoor_temperature"] == 5.0
    hass.states.async_set("weather.maison_f", "sunny", {"temperature": 41, "temperature_unit": "°F"})
    await configure({"outdoor_sensor": "weather.maison_f"})
    assert sensor_state(hass, vtherm).attributes["outdoor_temperature"] == 5.0
    # Une entité qui n'est pas une température n'est pas utilisée : le capteur du VTherm prend le relais.
    hass.states.async_set("sensor.humidite", "41", {"unit_of_measurement": "%"})
    await configure({"outdoor_sensor": "sensor.humidite"})
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["outdoor_source"] == "vtherm" and attrs["outdoor_temperature"] == 8.0
    # Tout vider : retour au capteur du VTherm.
    await configure({})
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["outdoor_source"] == "vtherm" and attrs["outdoor_temperature"] == 8.0
    assert sent(vtherm) == 16.5
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Enregistrement des réglages, rechargements, démarrage de HA
# ---------------------------------------------------------------------------


async def test_settings_are_saved_in_the_file(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await set_switch(hass, vtherm, "curve_indoor_correction", True)
    # L'écriture est différée de quelques secondes ; le déchargement l'écrit tout de suite.
    await cleanup(hass, vtherm, plugin)
    record = hass_storage[STORAGE_KEY]["data"]["thermostats"][vtherm.unique_id]
    assert record["offset_1"] == 1.5 and record["indoor_enabled"] is True and record["gap_1"] == 10.0


async def test_disabled_entity_keeps_its_setting(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Une entité désactivée (pour alléger la page) garde sa valeur."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await set_number(hass, vtherm, "curve_gap_2", 20)
    await set_number(hass, vtherm, "curve_gap_1", 16)
    await apply_pending(hass)
    er.async_get(hass).async_update_entity(entity_id_of(hass, "number", vtherm, "curve_gap_2"), disabled_by=er.RegistryEntryDisabler.USER)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_reload(plugin.entry_id)  # comme un redémarrage de HA
    await hass.async_block_till_done()
    await heat_at(hass, vtherm, 17.5)
    settings = get_runtime(hass).thermostats[vtherm.unique_id].settings
    assert settings.gap_2 == 20 and settings.gap_1 == 16
    assert sensor_state(hass, vtherm).attributes["status"] == "ok"
    await cleanup(hass, vtherm, plugin)


async def test_values_survive_plugin_reload(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await heat_at(hass, vtherm, 17.5)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await set_number(hass, vtherm, "curve_rounding_hysteresis", 0.3)
    await set_switch(hass, vtherm, "curve_indoor_correction", True)
    await apply_pending(hass)
    first = sent(vtherm)

    assert await hass.config_entries.async_reload(plugin.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get(entity_id_of(hass, "number", vtherm, "curve_offset_1")).state == "1.5"
    assert hass.states.get(entity_id_of(hass, "number", vtherm, "curve_rounding_hysteresis")).state == "0.3"
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_indoor_correction")).state == "on"
    settings = get_runtime(hass).thermostats[vtherm.unique_id].settings
    assert settings.offset_1 == 1.5 and settings.hysteresis == 0.3 and settings.indoor_enabled
    # L'ancien gestionnaire (gardé par VT) utilise les réglages rechargés.
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    assert sent(vtherm) == first
    assert len(er.async_entries_for_config_entry(er.async_get(hass), plugin.entry_id)) == PER_VTHERM + CENTRAL
    await cleanup(hass, vtherm, plugin)


async def test_plugin_reload_sends_nothing(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Un rechargement du plugin n'envoie aucun ordre au climatiseur."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=30))
    await hass.async_block_till_done()
    assert sent(vtherm) == 16.5
    calls, spy = spy_commands(vtherm)
    with spy:
        assert await hass.config_entries.async_reload(plugin.entry_id)
        await hass.async_block_till_done()
        await apply_pending(hass)
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=60))
        await hass.async_block_till_done()
        await vtherm.async_control_heating(force=False)
        await hass.async_block_till_done()
    assert calls == []
    assert sent(vtherm) == 16.5
    await cleanup(hass, vtherm, plugin)


async def test_reenabling_another_vtherm_does_not_touch_the_ac(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Réactiver un appareil VTherm fait recharger le plugin par HA : sans effet sur les autres."""
    vtherm, _ = await make_vtherm(hass)
    second, _ = await make_second_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=30))
    await hass.async_block_till_done()
    assert sent(vtherm) == 16.5
    devreg = dr.async_get(hass)
    device_id = er.async_get(hass).async_get(second.entity_id).device_id
    calls, spy = spy_commands(vtherm)
    with spy:
        devreg.async_update_device(device_id, disabled_by=dr.DeviceEntryDisabler.USER)
        await hass.async_block_till_done()
        devreg.async_update_device(device_id, disabled_by=None)
        await hass.async_block_till_done()
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=40))
        await hass.async_block_till_done()
        await apply_pending(hass)
    assert calls == []
    second.remove_thermostat()
    await cleanup(hass, vtherm, plugin)


async def test_restore_at_ha_startup(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    """Démarrage de HA : VT et le plugin démarrent avant que HA soit « en route »."""
    hass.set_state(CoreState.starting)
    await create_and_register_mock_climate(hass, "mock_climate", "MockClimateName", {}, step=0.5, min_temp=7.0, max_temp=30)
    vt_entry = MockConfigEntry(domain=DOMAIN, title="TheOverClimateMockName", unique_id="uniqueId", data=NOT_REGULATED)
    vt_entry.add_to_hass(hass)
    hass_storage[STORAGE_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": STORAGE_KEY,
        "data": {"thermostats": {vt_entry.entry_id: {"offset_1": 1.5, "enabled": True}}},
    }
    plugin = MockConfigEntry(domain=SC_DOMAIN, title="VTherm Setpoint Curve", data={}, version=1, minor_version=2)
    plugin.add_to_hass(hass)
    assert await hass.config_entries.async_setup(vt_entry.entry_id)
    assert await hass.config_entries.async_setup(plugin.entry_id)
    await hass.async_block_till_done()
    vtherm = search_entity(hass, "climate.theoverclimatemockname", "climate")
    hass.set_state(CoreState.running)
    hass.bus.async_fire(EVENT_HOMEASSISTANT_STARTED)
    await hass.async_block_till_done()
    await wait_for_local_condition(lambda: vtherm.is_ready is True)
    await send_temperature_change_event(vtherm, 17.5, dt_util.now())
    await send_ext_temperature_change_event(vtherm, 8.0, dt_util.now())
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.0  # offset_1 = 1,5 relu dans le fichier (version 1)
    # Un seul thermostat dans l'ancien fichier : ses réglages deviennent les
    # réglages centraux, qu'il suit.
    assert hass.states.get(central_entity_id(hass, "number", "curve_offset_1")).state == "1.5"
    assert hass.states.get(entity_id_of(hass, "number", vtherm, "curve_offset_1")).state == "unavailable"
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_use_central")).state == "on"
    await cleanup(hass, vtherm, plugin)


async def test_vt_entry_disabled_then_enabled(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, vt_entry = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await set_switch(hass, vtherm, "curve_enabled", False)
    await apply_pending(hass)
    vtherm.remove_thermostat()
    assert await hass.config_entries.async_set_disabled_by(vt_entry.entry_id, ConfigEntryDisabler.USER)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_reload(plugin.entry_id)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_set_disabled_by(vt_entry.entry_id, None)
    await hass.async_block_till_done()
    reloaded = search_entity(hass, "climate.theoverclimatemockname", "climate")
    await wait_for_local_condition(lambda: reloaded.is_ready is True)
    settings = get_runtime(hass).thermostats[reloaded.unique_id].settings
    assert settings.offset_1 == 1.5 and settings.enabled is False
    await cleanup(hass, reloaded, plugin)


async def test_vtherm_reload_keeps_settings(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Recharger un VTherm (après modification de sa configuration) garde la courbe."""
    vtherm, vt_entry = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await apply_pending(hass)

    vtherm.remove_thermostat()
    assert await hass.config_entries.async_reload(vt_entry.entry_id)
    await hass.async_block_till_done()
    reloaded = search_entity(hass, "climate.theoverclimatemockname", "climate")
    assert reloaded is not vtherm
    await wait_for_local_condition(lambda: reloaded.is_ready is True)
    await send_temperature_change_event(reloaded, 17.5, dt_util.now())
    await send_ext_temperature_change_event(reloaded, 8.0, dt_util.now())
    assert reloaded.get_feature_manager("setpoint_curve") is not None
    await heat_at(hass, reloaded, 17.5)
    assert sent(reloaded) == 16.0  # courbe modifiée (1,5 au point 1) toujours appliquée
    assert len(er.async_entries_for_config_entry(er.async_get(hass), plugin.entry_id)) == PER_VTHERM + CENTRAL
    await cleanup(hass, reloaded, plugin)


async def test_two_vtherms_are_independent(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    first, _ = await make_vtherm(hass)
    second, _ = await make_second_vtherm(hass)
    plugin = await add_plugin(hass)
    assert len(er.async_entries_for_config_entry(er.async_get(hass), plugin.entry_id)) == 2 * PER_VTHERM + CENTRAL
    await heat_at(hass, first, 17.5)
    await heat_at(hass, second, 17.5)
    assert sent(first) == 16.5 and sent(second) == 16.5

    await set_switch(hass, second, "curve_enabled", False)
    await apply_pending(hass)
    assert sent(first) == 16.5 and sent(second) == 17.5
    second.remove_thermostat()
    await cleanup(hass, first, plugin)


# ---------------------------------------------------------------------------
# Déchargement, suppression, VTherm ajoutés ou supprimés
# ---------------------------------------------------------------------------


async def test_unload_then_vt_cycle_sends_plain_setpoint(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    assert await hass.config_entries.async_unload(plugin.entry_id)
    await hass.async_block_till_done()
    assert vtherm.get_feature_manager("setpoint_curve").is_configured is False
    await vtherm.async_control_heating(force=True)  # prochain calcul de VT
    assert sent(vtherm) == 17.5
    await cleanup(hass, vtherm, plugin)


async def test_plugin_removed_and_readded(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor, caplog):
    caplog.set_level(logging.WARNING)
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await apply_pending(hass)
    caplog.clear()
    assert await hass.config_entries.async_remove(plugin.entry_id)
    await hass.async_block_till_done()
    assert STORAGE_KEY not in hass_storage  # fichier des réglages supprimé
    assert er.async_entries_for_config_entry(er.async_get(hass), plugin.entry_id) == []
    await vtherm.async_control_heating(force=True)
    assert sent(vtherm) == 17.5
    plugin2 = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5  # réglages par défaut
    assert not [r for r in caplog.records if "setpoint_curve" in r.name and r.levelno >= logging.WARNING]
    await cleanup(hass, vtherm, plugin2)


async def test_vtherm_created_after_plugin_and_removed(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    plugin = await add_plugin(hass)
    vtherm, vt_entry = await make_vtherm(hass)
    await hass.async_block_till_done()
    registry = er.async_get(hass)
    assert len(er.async_entries_for_config_entry(registry, plugin.entry_id)) == PER_VTHERM + CENTRAL
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    # Suppression du VTherm : ses entités et ses réglages disparaissent aussi.
    uid = vtherm.unique_id
    vtherm.remove_thermostat()
    assert await hass.config_entries.async_remove(vt_entry.entry_id)
    await hass.async_block_till_done()
    # Les entités des réglages centraux restent.
    assert {e.unique_id.split("_")[0] for e in er.async_entries_for_config_entry(registry, plugin.entry_id)} == {"central"}
    runtime = get_runtime(hass)
    assert runtime.thermostats == {} and not runtime.store.has(uid)
    assert await hass.config_entries.async_unload(plugin.entry_id)


# ---------------------------------------------------------------------------
# Mise à jour depuis la version 0.4
# ---------------------------------------------------------------------------

OLD_DEFAULTS_0_4 = {
    "gap_1": 5.0, "offset_1": 1.0, "gap_2": 10.0, "offset_2": 0.5, "max_offset": 10.0,
    "indoor_gain": 0.5, "factor_min": 0.0, "factor_max": 1.5, "outdoor_sensor": None,
}


async def test_upgrade_from_0_4_with_a_list(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Entrée 0.4 qui listait un autre thermostat : celui-ci démarre éteint, une seule fois."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass, data={**OLD_DEFAULTS_0_4, "entities": ["climate.another_one"]}, minor_version=1)
    assert (plugin.version, plugin.minor_version) == (1, 3)
    assert plugin.data == {"outdoor_sensor": None, "forced_outdoor_temperature": None} and plugin.options == {}
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_enabled")).state == "off"
    # Courbe 0.4 non modifiée : la nouvelle courbe par défaut, en réglages centraux.
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_use_central")).state == "on"
    assert hass.states.get(central_entity_id(hass, "number", "curve_gap_1")).state == "10.0"
    assert hass.states.get(central_entity_id(hass, "switch", "curve_indoor_correction")).state == "off"
    # Un VTherm créé après la mise à jour démarre activé.
    second, _ = await make_second_vtherm(hass)
    await hass.async_block_till_done()
    assert hass.states.get(entity_id_of(hass, "switch", second, "curve_enabled")).state == "on"
    second.remove_thermostat()
    await cleanup(hass, vtherm, plugin)


async def test_upgrade_from_0_4_keeps_a_customised_curve(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    custom = {**OLD_DEFAULTS_0_4, "gap_1": 8.0, "offset_1": 1.2, "gap_2": 12.0, "offset_2": 0.6, "max_offset": 8.0, "indoor_gain": 0.8, "entities": []}
    plugin = await add_plugin(hass, data={"outdoor_sensor": None}, options=custom, minor_version=1)
    runtime = get_runtime(hass)
    settings = runtime.thermostats[vtherm.unique_id].settings
    assert settings.enabled is True and settings.use_central is True  # liste vide = tous
    # L'ancienne courbe est devenue les réglages centraux.
    central = runtime.central.settings
    assert (central.gap_1, central.offset_1, central.gap_2, central.offset_2, central.max_offset) == (8.0, 1.2, 12.0, 0.6, 8.0)
    assert central.indoor_enabled is False and central.indoor_gain == 0.8
    await cleanup(hass, vtherm, plugin)


async def test_upgrade_keeps_the_outdoor_sensor(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    hass.states.async_set("sensor.dehors", "8.0")
    plugin = await add_plugin(hass, data={**OLD_DEFAULTS_0_4, "entities": []}, options={**OLD_DEFAULTS_0_4, "outdoor_sensor": "sensor.dehors"}, minor_version=1)
    assert plugin.data["outdoor_sensor"] == "sensor.dehors"
    await heat_at(hass, vtherm, 17.5)
    assert sensor_state(hass, vtherm).attributes["outdoor_source"] == "sensor.dehors"
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Hystérésis : changements voulus, rechargements, premier ajout
# ---------------------------------------------------------------------------


async def advance(hass, vtherm, start, seconds):
    """Avance l'horloge de HA et celle de VT (VT s'en sert pour sa période de régulation)."""
    vtherm._set_now(start + timedelta(seconds=seconds))
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=seconds))
    await hass.async_block_till_done()


async def test_curve_change_is_not_held_by_hysteresis(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Point 1 : 1,0 → 1,2 : valeur brute 16,43 → 16,20, arrondie à 16,0 (et pas gardée à 16,5)."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    await set_number(hass, vtherm, "curve_offset_1", 1.2)
    await apply_pending(hass)
    assert sent(vtherm) == 16.0
    assert sensor_state(hass, vtherm).attributes["held_by_hysteresis"] is False
    await cleanup(hass, vtherm, plugin)


async def test_forced_outdoor_change_is_not_held_by_hysteresis(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Imposer 5 °C au lieu de 8 : valeur brute 16,79 → 17,0 (et pas gardée à 16,5)."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    result = await hass.config_entries.options.async_init(plugin.entry_id)
    await hass.config_entries.options.async_configure(result["flow_id"], {"forced_outdoor_temperature": 5})
    await hass.async_block_till_done()
    await apply_pending(hass)
    assert sent(vtherm) == 17.0
    await cleanup(hass, vtherm, plugin)


async def test_held_value_survives_plugin_reload(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    """Une valeur gardée par l'hystérésis le reste après un rechargement (mémoire dans le fichier)."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    start = dt_util.now()
    vtherm._set_now(start)
    await heat_at(hass, vtherm, 17.5)
    await set_outdoor(hass, vtherm, 4.9)  # valeur brute 16,80
    await advance(hass, vtherm, start, 5)
    assert sent(vtherm) == 16.5
    assert sensor_state(hass, vtherm).attributes["held_by_hysteresis"] is True
    calls, spy = spy_commands(vtherm)
    with spy:
        assert await hass.config_entries.async_reload(plugin.entry_id)
        await hass.async_block_till_done()
        for seconds in (30, 120, 330, 400):  # au-delà de la période de régulation de VT
            await advance(hass, vtherm, start, seconds)
        await vtherm.async_control_heating(force=True)
        await hass.async_block_till_done()
    assert sent(vtherm) == 16.5
    assert calls in ([], [16.5])  # au plus un renvoi de la même valeur (calcul forcé)
    memory = hass_storage[STORAGE_KEY]["data"]["rounding_memory"][vtherm.unique_id]
    assert memory["value"] == 16.5
    await cleanup(hass, vtherm, plugin)


async def test_first_install_applies_immediately(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Premier ajout du plugin alors que HA tourne : la courbe s'applique tout de suite."""
    vtherm, _ = await make_vtherm(hass)
    start = dt_util.now()
    vtherm._set_now(start)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 17.5
    plugin = await add_plugin(hass)
    assert sent(vtherm) == 16.5
    await cleanup(hass, vtherm, plugin)


async def test_missing_manager_is_attached_after_start(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Filet de sécurité : un VTherm qui n'a pas reçu le gestionnaire le reçoit une minute plus tard."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    # On retire le gestionnaire du plugin, comme si VT l'avait oublié.
    external = vtherm._external_managers
    manager = external._managers_by_name.pop("setpoint_curve")
    external._managers.remove(manager)
    vtherm._managers.remove(manager)
    assert vtherm.get_feature_manager("setpoint_curve") is None
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    assert sent(vtherm) == 17.5  # sans gestionnaire, VT envoie sa consigne telle quelle

    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=61))
    await hass.async_block_till_done()
    await flush_vt_timers(hass)
    assert vtherm.get_feature_manager("setpoint_curve") is not None
    # VT renvoie à son rythme (période de 5 min) : on avance son horloge.
    vtherm._set_now(dt_util.now() + timedelta(minutes=6))
    await vtherm.async_control_heating(force=False)
    await hass.async_block_till_done()
    await flush_vt_timers(hass)
    assert sent(vtherm) == 16.5
    await cleanup(hass, vtherm, plugin)


async def test_attach_check_is_cancelled_on_unload(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Le plugin déchargé avant la vérification : aucune minuterie ne reste en attente."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    runtime = get_runtime(hass)
    assert runtime._cancel_attach_check is not None
    assert await hass.config_entries.async_unload(plugin.entry_id)
    assert runtime._cancel_attach_check is None
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Corrections après la relecture indépendante
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("dtemp", "step", "device_min"),
    [
        (0.7, 0.5, 7.0),
        (0.6, 0.5, 7.0),
        (0.75, 0.5, 7.0),
        (0.8, 0.5, 16.0),
        (1.5, 1.0, 7.0),
        (1.0, 1.0, 16.5),
        (0.25, 0.1, 7.0),
        (0.5, 0.5, 7.0),
        (1.0, 0.5, 7.0),
    ],
)
async def test_sensor_shows_what_the_ac_receives(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor, dtemp, step, device_min):
    """Quel que soit le pas de régulation de VT, le capteur montre ce que reçoit le climatiseur."""
    vtherm, _ = await make_vtherm(hass, {**NOT_REGULATED, CONF_AUTO_REGULATION_DTEMP: dtemp}, step=step, device_min=device_min)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    for outdoor in (8.0, 3.0, 12.5, -4.0):
        await set_outdoor(hass, vtherm, outdoor)
        await apply_pending(hass)
        await flush_vt_timers(hass)
        await vtherm.async_control_heating(force=True)
        await hass.async_block_till_done()
        assert float(sensor_state(hass, vtherm).state) == pytest.approx(sent(vtherm)), (outdoor, sensor_state(hass, vtherm).attributes)
    await cleanup(hass, vtherm, plugin)


async def test_curve_change_while_off_is_applied(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Un réglage modifié pendant l'arrêt du VTherm n'est pas retenu par l'hystérésis au redémarrage."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    await vtherm.async_set_hvac_mode(VThermHvacMode_OFF)
    await hass.async_block_till_done()
    await set_number(hass, vtherm, "curve_offset_1", 0.7)  # brut 16,78 → arrondi simple 17,0
    await apply_pending(hass)
    await flush_vt_timers(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 17.0
    assert sensor_state(hass, vtherm).attributes["held_by_hysteresis"] is False
    await cleanup(hass, vtherm, plugin)


async def test_valve_regulation_keeps_settings(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Passer un VTherm en régulation par vanne puis revenir : ses réglages sont gardés."""
    vtherm, vt_entry = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await apply_pending(hass)
    uid = vtherm.unique_id
    vtherm.remove_thermostat()
    data = dict(vt_entry.data)
    data[CONF_AUTO_REGULATION_MODE] = CONF_AUTO_REGULATION_VALVE
    hass.config_entries.async_update_entry(vt_entry, data=data)
    await hass.async_block_till_done()
    get_runtime(hass).async_sync_thermostats()
    # Plus d'entités pour ce VTherm, mais ses réglages sont toujours enregistrés.
    assert entity_id_of(hass, "number", vtherm, "curve_offset_1") is None
    assert get_runtime(hass).store.has(uid)
    data[CONF_AUTO_REGULATION_MODE] = CONF_AUTO_REGULATION_NONE
    hass.config_entries.async_update_entry(vt_entry, data=data)
    await hass.async_block_till_done()
    assert await hass.config_entries.async_reload(plugin.entry_id)
    await hass.async_block_till_done()
    thermostat_runtime = get_runtime(hass).thermostats.get(uid)
    assert thermostat_runtime is not None and thermostat_runtime.settings.offset_1 == 1.5
    assert await hass.config_entries.async_unload(plugin.entry_id)
    await hass.async_block_till_done()


async def test_vt_cycle_during_plugin_reload_is_corrected(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Un calcul de VT pendant le rechargement du plugin : la bonne valeur est renvoyée aussitôt."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    start = dt_util.now()
    vtherm._set_now(start)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    vtherm._set_now(start + timedelta(minutes=6))  # au-delà de la période de régulation de VT
    real_load = SettingsStore.async_load

    async def load_with_cycle(self):
        await vtherm.async_control_heating(force=False)  # VT calcule sans le plugin
        await real_load(self)

    calls, spy = spy_commands(vtherm)
    with spy, patch.object(SettingsStore, "async_load", load_with_cycle):
        assert await hass.config_entries.async_reload(plugin.entry_id)
        await hass.async_block_till_done()
    assert calls == [17.5, 16.5]  # la valeur sans courbe, aussitôt corrigée
    assert sent(vtherm) == 16.5
    await cleanup(hass, vtherm, plugin)


async def test_plain_reload_sends_nothing_even_after_a_while(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Rechargement sans calcul de VT pendant ce temps : aucun envoi."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    start = dt_util.now()
    vtherm._set_now(start)
    await heat_at(hass, vtherm, 17.5)
    vtherm._set_now(start + timedelta(minutes=6))
    calls, spy = spy_commands(vtherm)
    with spy:
        assert await hass.config_entries.async_reload(plugin.entry_id)
        await hass.async_block_till_done()
    assert calls == []
    assert sent(vtherm) == 16.5
    await cleanup(hass, vtherm, plugin)


async def test_plugin_never_creates_the_vt_api(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Sans API de VT (aucun VTherm), le plugin attend au lieu d'en créer une."""
    from vtherm_api.const import VTHERM_API_NAME

    vtherm, _ = await make_vtherm(hass)
    vtherm.remove_thermostat()
    api = hass.data[DOMAIN].pop(VTHERM_API_NAME)
    entry = MockConfigEntry(domain=SC_DOMAIN, title="VTherm Setpoint Curve", data={}, version=1, minor_version=2)
    entry.add_to_hass(hass)
    await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_RETRY
    assert VTHERM_API_NAME not in hass.data[DOMAIN]
    hass.data[DOMAIN][VTHERM_API_NAME] = api
    assert await hass.config_entries.async_unload(entry.entry_id)


async def test_no_outdoor_then_reload_sends_nothing(hass: HomeAssistant, fake_temp_sensor):
    """Pas de température extérieure au dernier calcul, puis simple rechargement : aucun envoi inutile."""
    vtherm, _ = await make_vtherm(hass, send_ext=False)
    hass.states.async_set("sensor.test_outdoor", "8.0")
    plugin = await add_plugin(hass, data={"outdoor_sensor": "sensor.test_outdoor"})
    start = dt_util.now()
    vtherm._set_now(start)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5
    hass.states.async_set("sensor.test_outdoor", "unavailable")
    vtherm._set_now(start + timedelta(minutes=6))
    await vtherm.async_control_heating(force=False)
    await hass.async_block_till_done()
    assert sent(vtherm) == 17.5  # sans température extérieure, VT envoie sa valeur
    assert sensor_state(hass, vtherm).attributes["status"] == "no_outdoor_temperature"
    vtherm._set_now(start + timedelta(minutes=7))
    calls, spy = spy_commands(vtherm)
    with spy:
        assert await hass.config_entries.async_reload(plugin.entry_id)
        await hass.async_block_till_done()
    assert calls == []
    await cleanup(hass, vtherm, plugin)


async def test_use_device_temperature_option(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Option de VT « utiliser la température de l'appareil » : le capteur montre la valeur envoyée."""
    vtherm, _ = await make_vtherm(hass, {**NOT_REGULATED, CONF_AUTO_REGULATION_USE_DEVICE_TEMP: True})
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    state = sensor_state(hass, vtherm)
    assert float(state.state) == sent(vtherm)
    assert state.attributes["vtherm_device_offset"] is not None
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Réglages centraux, type de courbe et formule
# ---------------------------------------------------------------------------


async def set_central_number(hass, key, value):
    await hass.services.async_call("number", "set_value", {"entity_id": central_entity_id(hass, "number", key), "value": value}, blocking=True)


async def test_central_settings_drive_all_followers(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    second, _ = await make_second_vtherm(hass)
    plugin = await add_plugin(hass)
    await central_line_curve(hass)
    await heat_at(hass, vtherm, 17.5)
    await heat_at(hass, second, 17.5)
    assert sent(vtherm) == 16.5 and sent(second) == 16.5

    # Un réglage central change les deux thermostats.
    # Droite (10 ; 2) (15 ; 0,5) : pente −0,3 ; écart 9,5 → 2,15 → 15,35 → 15,5.
    await set_central_number(hass, "curve_offset_1", 2.0)
    await apply_pending(hass)
    assert sent(vtherm) == 15.5 and sent(second) == 15.5

    # Le second quitte les réglages centraux : il part d'une copie, rien ne change.
    await use_own_settings(hass, second)
    own = get_runtime(hass).thermostats[second.unique_id].settings
    assert own.use_central is False and own.offset_1 == 2.0
    assert hass.states.get(entity_id_of(hass, "number", second, "curve_offset_1")).state == "2.0"
    await apply_pending(hass)
    assert sent(second) == 15.5

    # Les réglages centraux ne le concernent plus.
    await set_central_number(hass, "curve_offset_1", 1.0)
    await apply_pending(hass)
    assert sent(vtherm) == 16.5 and sent(second) == 15.5

    # Il revient aux réglages centraux : ses propres réglages ne servent plus.
    await hass.services.async_call("switch", "turn_on", {"entity_id": entity_id_of(hass, "switch", second, "curve_use_central")}, blocking=True)
    await apply_pending(hass)
    assert sent(second) == 16.5
    assert hass.states.get(entity_id_of(hass, "number", second, "curve_offset_1")).state == "unavailable"
    # L'interrupteur « Courbe de consigne » reste propre à chaque thermostat.
    assert hass.states.get(entity_id_of(hass, "switch", second, "curve_enabled")).state == "on"
    assert central_entity_id(hass, "switch", "curve_enabled") is None
    assert central_entity_id(hass, "switch", "curve_use_central") is None
    second.remove_thermostat()
    await cleanup(hass, vtherm, plugin)


async def test_curve_type_and_formula_entities(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 20)
    assert sent(vtherm) == 19.0  # écart 12 → 0,8 → 19,2 → 19,0

    # L'entité « formule » refuse une formule fausse, même quand la courbe
    # choisie est la droite : le message donne la position, l'ancienne reste.
    with pytest.raises(ServiceValidationError) as err:
        await set_formula(hass, vtherm, "2 - 0,1 * x")
    assert err.value.translation_key == "curve_formula_decimal_comma"
    assert err.value.translation_placeholders["position"] == "6"
    # Depuis la 0.6.1, la variable s'appelle seulement x.
    with pytest.raises(ServiceValidationError) as err:
        await set_formula(hass, vtherm, "2 - 0.1 * ecart")
    assert err.value.translation_key == "curve_formula_unknown_name"
    assert hass.states.get(central_entity_id(hass, "text", "curve_formula")).state == "2 - 0.1 * x"

    # Une formule correcte, puis le type « formule ».
    await set_formula(hass, vtherm, "si(x < 13, 2, 0.5)")
    await set_curve_type(hass, vtherm, "formula")
    await apply_pending(hass)
    assert sent(vtherm) == 18.0  # écart 12 → 2
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["curve_type"] == "formula" and attrs["curve_offset"] == 2.0

    # Calcul impossible pour l'écart du moment : le capteur le dit, et VT envoie
    # sa propre consigne.
    await set_formula(hass, vtherm, "1 / (x - 12)")
    await apply_pending(hass)
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["status"] == "invalid_curve" and attrs["curve_error"] == "formula_division_by_zero"
    assert sent(vtherm) == 20.0

    # Retour à la droite : la formule reste enregistrée, sans effet.
    await set_curve_type(hass, vtherm, "line")
    await apply_pending(hass)
    assert sent(vtherm) == 19.0
    assert hass.states.get(central_entity_id(hass, "text", "curve_formula")).state == "1 / (x - 12)"
    await cleanup(hass, vtherm, plugin)


async def test_indoor_curve_entities(hass: HomeAssistant, hass_ws_client, fake_temp_sensor, fake_ext_temp_sensor):
    """Depuis la 0.8 : type de courbe et formule du facteur intérieur."""
    vtherm, _ = await make_vtherm(hass, room=16.5)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await set_switch(hass, vtherm, "curve_indoor_correction", True)
    await apply_pending(hass)
    # Droite par défaut : écart intérieur 1 → facteur 0,5 → 1,58 × 0,5 = 0,79 → 16,71 → 16,5.
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["indoor_curve_type"] == "line" and attrs["indoor_gap"] == 1.0 and attrs["indoor_factor"] == 0.5

    select = central_entity_id(hass, "select", "curve_indoor_type")
    text = central_entity_id(hass, "text", "curve_indoor_formula")
    assert hass.states.get(select).state == "line" and hass.states.get(text).state == "1 - 0.5 * x"
    # L'entité « formule du facteur » refuse une formule fausse, avec la position.
    with pytest.raises(ServiceValidationError) as err:
        await hass.services.async_call("text", "set_value", {"entity_id": text, "value": "1 - 0,5 * x"}, blocking=True)
    assert err.value.translation_key == "curve_formula_decimal_comma"
    await hass.services.async_call("text", "set_value", {"entity_id": text, "value": "0.25"}, blocking=True)
    await hass.services.async_call("select", "select_option", {"entity_id": select, "option": "formula"}, blocking=True)
    await apply_pending(hass)
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["indoor_curve_type"] == "formula" and attrs["indoor_factor"] == 0.25
    # Courbe en S : la droite adoucie (0,5 au milieu, ici à l'écart 1).
    await hass.services.async_call("select", "select_option", {"entity_id": select, "option": "logistic"}, blocking=True)
    await apply_pending(hass)
    assert sensor_state(hass, vtherm).attributes["indoor_factor"] == 0.5

    # Formule qui ne se calcule pas pour l'écart du moment : courbe invalide, et
    # le capteur dit que c'est celle du facteur.
    await hass.services.async_call("text", "set_value", {"entity_id": text, "value": "1 / (x - 1)"}, blocking=True)
    await hass.services.async_call("select", "select_option", {"entity_id": select, "option": "formula"}, blocking=True)
    await apply_pending(hass)
    attrs = sensor_state(hass, vtherm).attributes
    assert attrs["status"] == "invalid_curve" and attrs["curve_error_source"] == "indoor"
    assert attrs["curve_error"] == "formula_division_by_zero"
    assert sent(vtherm) == 17.5

    # Le tableau de bord : courbe du facteur calculée par le plugin, repère avec
    # l'écart intérieur.
    client = await hass_ws_client(hass)
    preview = (
        await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"indoor_curve_type": "line", "indoor_gain": 0.5})
    )["result"]
    assert preview["error"] is None
    indoor = preview["indoor"]
    assert indoor["curve_type"] == "line" and indoor["factor_min"] == 0.0 and indoor["factor_max"] == 1.0
    assert indoor["range"][0] <= -4 and indoor["range"][1] >= 4 and len(indoor["points"]) == 161
    points = dict((x, y) for x, y in indoor["points"])
    assert points[0.0] == 1.0 and points[1.0] == 0.5 and points[2.0] == 0.0
    (marker,) = preview["markers"]
    assert marker["indoor_gap"] == 1.0 and marker["factor"] == 0.5 and marker["outdoor"] == 8.0
    # Une formule du facteur fausse est refusée dans l'aperçu (champ indoor_formula).
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"indoor_formula": "1 -"}))["result"]
    assert preview["error"]["code"] == "curve_formula_unexpected_end" and preview["error"]["field"] == "indoor_formula"
    # Formule qui ne se calcule pas partout : avertissement, comme la courbe extérieure.
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"indoor_formula": "sqrt(x)"}))["result"]
    assert preview["error"] is None and preview["indoor"]["warning"]["code"] == "math_domain"
    await cleanup(hass, vtherm, plugin)


async def test_indoor_settings_saved(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    """Les réglages du facteur sont enregistrés ; un fichier d'avant la 0.8 garde sa droite."""
    vtherm, vt_entry = await make_vtherm(hass)
    hass_storage[STORAGE_KEY] = {
        "version": STORAGE_VERSION,
        "minor_version": 1,
        "key": STORAGE_KEY,
        "data": {"central": {"indoor_enabled": True, "factor_max": 1.5}, "thermostats": {}},
    }
    plugin = await add_plugin(hass)
    central = get_runtime(hass).central.settings
    # Rien sur la courbe du facteur dans le fichier : la droite, comme avant ;
    # le facteur maximal enregistré (1,5) est gardé.
    assert (central.indoor_curve_type, central.indoor_formula, central.factor_max) == ("line", "1 - 0.5 * x", 1.5)
    await hass.services.async_call(
        "select", "select_option", {"entity_id": central_entity_id(hass, "select", "curve_indoor_type"), "option": "logistic"}, blocking=True
    )
    await hass.config_entries.async_reload(plugin.entry_id)
    await hass.async_block_till_done()
    assert get_runtime(hass).central.settings.indoor_curve_type == "logistic"
    del vt_entry
    await cleanup(hass, vtherm, plugin)


def test_uid_from_unique_id_prefers_the_longest_key():
    """« curve_indoor_type » ne doit pas être lu comme la clé « …_type » d'un autre réglage."""
    from custom_components.vtherm_setpoint_curve.entity_sync import uid_from_unique_id  # noqa: PLC0415

    assert uid_from_unique_id("abc_curve_indoor_type") == "abc"
    assert uid_from_unique_id("abc_curve_type") == "abc"
    assert uid_from_unique_id("central_curve_indoor_formula") == "central"
    assert uid_from_unique_id("abc_curve_formula") == "abc"


async def test_formula_written_with_ecart_in_0_6_0(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    """Une formule de la 0.6.0 avec « ecart » est réécrite avec x, et continue de marcher."""
    vtherm, _ = await make_vtherm(hass)
    hass_storage[STORAGE_KEY] = {
        "version": 2,
        "minor_version": 1,
        "key": STORAGE_KEY,
        "data": {"central": {"curve_type": "formula", "formula": "si(écart < 13, 2, 0.5)"}, "thermostats": {}, "rounding_memory": {}},
    }
    plugin = await add_plugin(hass)
    assert hass.states.get(central_entity_id(hass, "text", "curve_formula")).state == "si(x < 13, 2, 0.5)"
    await heat_at(hass, vtherm, 20)
    assert sent(vtherm) == 18.0
    await cleanup(hass, vtherm, plugin)


def test_migrate_v1():
    from custom_components.vtherm_setpoint_curve.storage import migrate_v1  # noqa: PLC0415

    # Mêmes réglages de courbe partout : ils deviennent les réglages centraux.
    same = migrate_v1(
        {
            "thermostats": {"a": {"offset_1": 1.5, "enabled": True}, "b": {"offset_1": 1.5, "enabled": False}},
            "rounding_memory": {"a": {"conditions": [], "value": 16.5}},
        }
    )
    assert same["central"]["offset_1"] == 1.5 and "enabled" not in same["central"]
    assert all(record["use_central"] for record in same["thermostats"].values())
    assert same["thermostats"]["b"]["enabled"] is False
    assert same["rounding_memory"] == {"a": {"conditions": [], "value": 16.5}}
    # Ce qui n'était pas enregistré (le type de courbe...) prend les défauts actuels.
    assert (same["central"]["curve_type"], same["central"]["max_offset"]) == ("logistic", 2.0)
    # Réglages différents : chacun garde les siens.
    different = migrate_v1({"thermostats": {"a": {"offset_1": 1.5}, "b": {"offset_1": 1.2}}})
    assert different["central"]["offset_1"] == 1.0
    assert not any(record["use_central"] for record in different["thermostats"].values())
    assert different["thermostats"]["a"]["offset_1"] == 1.5
    assert (different["central"]["curve_type"], different["central"]["max_offset"]) == ("logistic", 2.0)
    # Fichier vide ou abîmé.
    assert migrate_v1(None) == {}
    assert migrate_v1({"thermostats": "x"})["thermostats"] == {}


async def test_two_different_thermostats_from_0_5(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    """Fichier 0.5 avec des réglages différents : chaque VTherm garde les siens."""
    vtherm, vt_entry = await make_vtherm(hass)
    hass_storage[STORAGE_KEY] = {
        "version": 1,
        "minor_version": 1,
        "key": STORAGE_KEY,
        "data": {"thermostats": {vt_entry.entry_id: {"offset_1": 1.5}, "autre": {"offset_1": 1.2}}},
    }
    plugin = await add_plugin(hass)
    assert hass.states.get(entity_id_of(hass, "switch", vtherm, "curve_use_central")).state == "off"
    assert hass.states.get(entity_id_of(hass, "number", vtherm, "curve_offset_1")).state == "1.5"
    assert hass.states.get(central_entity_id(hass, "number", "curve_offset_1")).state == "1.0"
    await heat_at(hass, vtherm, 17.5)
    # Ses réglages : (10 ; 1,5) (15 ; 0,5), et les défauts actuels pour le reste
    # (courbe en S, maximum 2 °C) : écart 9,5 → 1,58 → 15,92 → 16,0.
    assert get_runtime(hass).thermostats[vt_entry.entry_id].settings.curve_type == "logistic"
    assert sent(vtherm) == 16.0
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Commandes du tableau de bord
# ---------------------------------------------------------------------------


async def ws(client, **message):
    await client.send_json_auto_id(message)
    return await client.receive_json()


async def test_websocket_commands(hass: HomeAssistant, hass_ws_client, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, vt_entry = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await central_line_curve(hass)
    await heat_at(hass, vtherm, 17.5)
    uid = vt_entry.entry_id
    client = await hass_ws_client(hass)

    # Lecture de tout l'état.
    msg = await ws(client, type="vtherm_setpoint_curve/get")
    assert msg["success"]
    snapshot = msg["result"]
    assert snapshot["central"]["curve_type"] == "line" and "enabled" not in snapshot["central"]
    thermostat = snapshot["thermostats"][uid]
    assert thermostat["name"] == "TheOverClimateMockName"
    assert thermostat["settings"]["use_central"] is True
    assert thermostat["effective"]["gap_1"] == 10.0
    assert thermostat["diagnostic"]["value"] == 16.5
    assert thermostat["diagnostic"]["attributes"]["status"] == "ok"
    assert snapshot["limits"]["max_offset"]["max"] > 0
    assert snapshot["curve_types"] == ["logistic", "line", "formula"]
    assert "si" in {item["name"] for item in snapshot["formula_help"]["functions"]}

    # Aperçu : rien n'est enregistré.
    msg = await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"offset_1": 2.0})
    preview = msg["result"]
    assert preview["error"] is None and preview["warning"] is None
    assert preview["handles"] == [[10.0, 2.0], [15.0, 0.5]]
    (marker,) = preview["markers"]
    assert marker["uid"] == uid and marker["name"] == "TheOverClimateMockName"
    assert (marker["gap"], marker["offset"], marker["factor"], marker["final_offset"]) == (9.5, 2.15, 1.0, 2.15)
    # La valeur arrondie que recevrait le climatiseur avec ces réglages.
    assert (marker["unrounded"], marker["sent"], marker["setpoint"], marker["indoor"]) == (15.35, 15.5, 17.5, 17.5)
    assert len(preview["points"]) == 161 and preview["range"][0] <= -5 and preview["range"][1] >= 30
    assert get_runtime(hass).central.settings.offset_1 == 1.0
    # Formule mal écrite : l'erreur et sa position.
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"curve_type": "formula", "formula": "2 *"}))["result"]
    assert preview["error"]["code"] == "curve_formula_unexpected_end" and preview["error"]["details"]["position"] == 4
    # Formule incalculable pour certains écarts : un avertissement, des trous dans la courbe.
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"curve_type": "formula", "formula": "sqrt(x) / 2"}))["result"]
    assert preview["error"] is None and preview["warning"]["code"] == "math_domain"
    assert preview["handles"] == []
    assert preview["points"][0][1] is None and preview["points"][-1][1] is not None
    # Aperçu pour le thermostat qui quitterait les réglages centraux.
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target=uid, changes={"use_central": False, "gap_1": 9.5}))["result"]
    assert preview["handles"] == [[9.5, 1.0], [15.0, 0.5]] and preview["markers"][0]["offset"] == 1.0
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="inconnu", changes={}))["result"]
    assert preview["error"]["code"] == "not_found"

    # Enregistrement : tout ou rien.
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"offset_1": 2.0, "gap_2": 10.0}))["result"]
    assert result == {"ok": False, "error": {"code": "curve_same_gap", "field": None, "details": result["error"]["details"]}}
    assert get_runtime(hass).central.settings.offset_1 == 1.0
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"offset_1": 2.0}))["result"]
    assert result["ok"] and result["snapshot"]["central"]["offset_1"] == 2.0
    assert hass.states.get(central_entity_id(hass, "number", "curve_offset_1")).state == "2.0"
    await apply_pending(hass)
    assert sent(vtherm) == 15.5

    # Les refus.
    for target, changes, code in [
        ("central", {"enabled": False}, "not_for_central"),
        ("central", {"bogus": 1}, "unknown_field"),
        ("central", {"gap_1": "10"}, "wrong_type"),
        ("central", {"gap_1": True}, "wrong_type"),
        ("central", {"curve_type": "spline"}, "wrong_type"),
        ("central", {"max_offset": 1000}, "value_out_of_range"),
        ("central", {"formula": "x" * 300}, "text_too_long"),
        ("central", {"curve_type": "formula", "formula": ""}, "curve_formula_empty"),
        ("inconnu", {}, "not_found"),
    ]:
        result = (await ws(client, type="vtherm_setpoint_curve/save", target=target, changes=changes))["result"]
        assert result["ok"] is False and result["error"]["code"] == code, (changes, result)

    # Une formule écrite puis abandonnée pour une autre courbe : aucune erreur,
    # le graphique suit la droite, et la dernière formule valide est gardée.
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"curve_type": "line", "formula": ""}))["result"]
    assert preview["error"] is None and preview["curve_type"] == "line"
    assert preview["formula"] == "2 - 0.1 * x"  # la formule vide ne serait pas gardée
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"formula": "max(1, 3 - x / 4)", "curve_type": "formula"}))["result"]
    assert result["ok"] and result["snapshot"]["central"]["formula"] == "max(1, 3 - x / 4)"
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"formula": "3 - x /", "curve_type": "line"}))["result"]
    assert result["ok"]
    assert result["snapshot"]["central"]["curve_type"] == "line"
    assert result["snapshot"]["central"]["formula"] == "max(1, 3 - x / 4)"
    # Mais choisir une formule fausse est refusé.
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"formula": "3 - x /", "curve_type": "formula"}))["result"]
    assert result["ok"] is False and result["error"]["code"] == "curve_formula_unexpected_end"
    # La courbe en S refuse un point égal au maximum, avec son propre message.
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"curve_type": "logistic", "max_offset": 1.0, "offset_1": 1.0}))["result"]
    assert result["ok"] is False and result["error"]["code"] == "curve_logistic_offset_range"
    # La droite l'accepte.
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"max_offset": 2.0, "offset_1": 2.0}))["result"]
    assert result["ok"], result
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"max_offset": 10.0, "offset_1": 2.0}))["result"]
    assert result["ok"], result

    # Le thermostat prend ses propres réglages, en une fois.
    result = (await ws(client, type="vtherm_setpoint_curve/save", target=uid, changes={"use_central": False, "offset_1": 1.5}))["result"]
    assert result["ok"]
    own = result["snapshot"]["thermostats"][uid]["settings"]
    assert own["use_central"] is False and own["offset_1"] == 1.5 and own["gap_1"] == 10.0
    await apply_pending(hass)
    assert sent(vtherm) == 16.0

    # Plugin déchargé : les commandes le disent.
    assert await hass.config_entries.async_unload(plugin.entry_id)
    msg = await ws(client, type="vtherm_setpoint_curve/get")
    assert not msg["success"] and msg["error"]["code"] == "not_loaded"
    await cleanup(hass, vtherm, plugin)


async def test_websocket_save_needs_admin(hass: HomeAssistant, hass_ws_client, hass_read_only_access_token, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    client = await hass_ws_client(hass, hass_read_only_access_token)
    assert (await ws(client, type="vtherm_setpoint_curve/get"))["success"]
    msg = await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"offset_1": 2.0})
    assert not msg["success"] and msg["error"]["code"] == "unauthorized"
    assert get_runtime(hass).central.settings.offset_1 == 1.0
    await cleanup(hass, vtherm, plugin)


async def test_dashboard_registration(hass: HomeAssistant, hass_client, fake_temp_sensor, fake_ext_temp_sensor):
    from vtherm_api.const import VTHERM_API_NAME  # noqa: PLC0415

    from custom_components.vtherm_setpoint_curve.const import DASHBOARD_VERSION  # noqa: PLC0415

    vtherm, _ = await make_vtherm(hass)
    api = hass.data[DOMAIN][VTHERM_API_NAME]

    def ours():
        return [plugin for plugin in api.get_ui_plugins() if plugin.id == SC_DOMAIN]

    # Sans tableau de bord : rien n'est déclaré.
    plugin = await add_plugin(hass)
    assert ours() == []
    assert await hass.config_entries.async_unload(plugin.entry_id)

    # Avec le tableau de bord.
    hass.config.components.add("vtherm_dashboard")
    assert await hass.config_entries.async_setup(plugin.entry_id)
    await hass.async_block_till_done()
    (declared,) = ours()
    assert declared.js_url.startswith("/vtherm_setpoint_curve_static/vtherm-setpoint-curve.js?v=")
    assert declared.requires == ("core",) and declared.dashboard_version == DASHBOARD_VERSION
    client = await hass_client()
    response = await client.get(declared.js_url)
    assert response.status == 200
    assert "vtherm_setpoint_curve" in await response.text()

    # Rechargement : toujours une seule déclaration ; déchargement : plus rien.
    assert await hass.config_entries.async_reload(plugin.entry_id)
    await hass.async_block_till_done()
    assert len(ours()) == 1
    assert await hass.config_entries.async_unload(plugin.entry_id)
    assert ours() == []
    await cleanup(hass, vtherm, plugin)


async def test_websocket_back_to_line_with_unfinished_formula(hass: HomeAssistant, hass_ws_client, fake_temp_sensor, fake_ext_temp_sensor):
    """Formule vide ou fausse, puis retour à la droite : l'aperçu et l'enregistrement marchent."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    client = await hass_ws_client(hass)
    changes = {"curve_type": "formula", "formula": ""}
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes=changes))["result"]
    assert preview["error"]["code"] == "curve_formula_empty"
    changes = {"curve_type": "line", "formula": "", "gap_1": 9.0}
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes=changes))["result"]
    assert preview["error"] is None and preview["handles"][0] == [9.0, 1.0]
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes=changes))["result"]
    # La formule vide n'est pas enregistrée : la dernière formule valide reste.
    assert result["ok"] and result["snapshot"]["central"]["formula"] == "2 - 0.1 * x"
    assert result["snapshot"]["central"]["gap_1"] == 9.0
    await cleanup(hass, vtherm, plugin)


# ---------------------------------------------------------------------------
# Réglages centraux sur l'appareil de la configuration centrale de VT
# ---------------------------------------------------------------------------


def central_devices(hass, plugin):
    """(appareil des entités centrales, appareil propre au plugin ou None)."""
    registry = er.async_get(hass)
    devices = {
        registry.async_get(central_entity_id(hass, platform, key)).device_id
        for platform, key in (("number", "curve_gap_1"), ("select", "curve_type"), ("text", "curve_formula"), ("switch", "curve_indoor_correction"))
    }
    assert len(devices) == 1
    own = dr.async_get(hass).async_get_device_by_identifier((SC_DOMAIN, "central"), plugin.entry_id)
    return devices.pop(), own


async def test_central_settings_on_vt_central_config(hass: HomeAssistant, init_vtherm_api, fake_temp_sensor, fake_ext_temp_sensor):
    """Configuration centrale VT déjà là : les réglages centraux du plugin y sont rattachés."""
    central = await create_central_config(hass)
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    vt_central_device = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, central.entry_id), central.entry_id)
    assert vt_central_device is not None
    device_id, own = central_devices(hass, plugin)
    assert device_id == vt_central_device.id and own is None
    assert len(er.async_entries_for_config_entry(er.async_get(hass), plugin.entry_id)) == PER_VTHERM + CENTRAL
    # Toujours réglables.
    await hass.services.async_call("number", "set_value", {"entity_id": central_entity_id(hass, "number", "curve_offset_1"), "value": 1.5}, blocking=True)
    assert get_runtime(hass).central.settings.offset_1 == 1.5
    await cleanup(hass, vtherm, plugin)


async def test_central_settings_follow_vt_central_config(hass: HomeAssistant, init_vtherm_api, fake_temp_sensor, fake_ext_temp_sensor):
    """Configuration centrale VT créée après le plugin, puis supprimée."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    device_id, own = central_devices(hass, plugin)
    assert own is not None and device_id == own.id
    entity_id = central_entity_id(hass, "number", "curve_gap_1")

    # Création de la configuration centrale VT : les entités y passent, l'appareil du plugin disparaît.
    central = await create_central_config(hass)
    await hass.async_block_till_done()
    vt_central_device = dr.async_get(hass).async_get_device_by_identifier((DOMAIN, central.entry_id), central.entry_id)
    device_id, own = central_devices(hass, plugin)
    assert device_id == vt_central_device.id and own is None
    assert central_entity_id(hass, "number", "curve_gap_1") == entity_id  # même entité, même historique

    # Suppression de la configuration centrale VT : les entités reviennent sur l'appareil du plugin.
    assert await hass.config_entries.async_remove(central.entry_id)
    await hass.async_block_till_done()
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=2))
    await hass.async_block_till_done()
    device_id, own = central_devices(hass, plugin)
    assert own is not None and device_id == own.id
    assert hass.states.get(central_entity_id(hass, "number", "curve_gap_1")).state == "10.0"
    await cleanup(hass, vtherm, plugin)



# ---------------------------------------------------------------------------
# Plusieurs climatiseurs, API trop ancienne
# ---------------------------------------------------------------------------


async def test_two_air_conditioners_with_different_steps(hass: HomeAssistant, caplog, fake_temp_sensor, fake_ext_temp_sensor):
    """Le capteur donne la valeur reçue par chaque climatiseur, et le journal signale la différence."""
    from custom_components.vtherm_setpoint_curve.algorithm import SendPath, vt_send_transform  # noqa: PLC0415

    await create_and_register_mock_climate(hass, "mock_climate_b", "MockClimateB", {}, step=1.0, min_temp=7.0, max_temp=30)
    data = {**NOT_REGULATED, CONF_UNDERLYING_LIST: ["climate.mock_climate", "climate.mock_climate_b"]}
    vtherm, _ = await make_vtherm(hass, data)
    plugin = await add_plugin(hass)
    await central_line_curve(hass)
    caplog.set_level(logging.WARNING, logger="custom_components.vtherm_setpoint_curve")
    await heat_at(hass, vtherm, 17.5)
    attrs = sensor_state(hass, vtherm).attributes
    per_device = attrs["sent_per_device"]
    assert per_device["climate.mock_climate"] == 16.5
    assert per_device["climate.mock_climate_b"] == vt_send_transform(16.5, SendPath(0.5, 1.0, 7.0, 30.0))
    assert per_device["climate.mock_climate_b"] != 16.5
    assert any("n'ont pas les mêmes pas" in record.getMessage() for record in caplog.records)
    # Ce que chaque climatiseur a vraiment reçu de VT.
    assert vtherm.underlying_entity(0).last_sent_temperature == 16.5
    assert vtherm.underlying_entity(1).last_sent_temperature == per_device["climate.mock_climate_b"]
    await cleanup(hass, vtherm, plugin)


async def test_vtherm_api_too_old(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Une API de VT sans les fonctions nécessaires : arrêt propre, avec un message clair."""
    from types import SimpleNamespace  # noqa: PLC0415

    vtherm, _ = await make_vtherm(hass)
    entry = MockConfigEntry(domain=SC_DOMAIN, title="VTherm Setpoint Curve", data={}, version=1, minor_version=2)
    entry.add_to_hass(hass)
    with patch("custom_components.vtherm_setpoint_curve._existing_vtherm_api", return_value=SimpleNamespace()):
        assert not await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.state is ConfigEntryState.SETUP_ERROR
    assert "register_feature_manager" in (entry.reason or "")
    vtherm.remove_thermostat()



async def test_units_follow_home_assistant(hass: HomeAssistant):
    """Home Assistant en °F : température extérieure convertie en °F, réglages affichés en °F."""
    from homeassistant.util.unit_system import US_CUSTOMARY_SYSTEM  # noqa: PLC0415

    from custom_components.vtherm_setpoint_curve.vtherm_access import display_unit, read_temperature  # noqa: PLC0415

    hass.config.units = US_CUSTOMARY_SYSTEM
    hass.states.async_set("sensor.dehors_c", "5", {"unit_of_measurement": "°C"})
    hass.states.async_set("sensor.dehors_f", "41", {"unit_of_measurement": "°F"})
    hass.states.async_set("sensor.sans_unite", "41")
    hass.states.async_set("weather.maison", "sunny", {"temperature": 5, "temperature_unit": "°C"})
    hass.states.async_set("sensor.humidite", "41", {"unit_of_measurement": "%"})
    assert read_temperature(hass, "sensor.dehors_c") == pytest.approx(41.0)
    assert read_temperature(hass, "sensor.dehors_f") == 41.0
    assert read_temperature(hass, "sensor.sans_unite") == 41.0
    assert read_temperature(hass, "weather.maison") == pytest.approx(41.0)
    assert read_temperature(hass, "sensor.humidite") is None
    assert read_temperature(hass, "sensor.absent") is None
    assert display_unit(hass, "°C") == "°F" and display_unit(hass, "/°C") == "/°F" and display_unit(hass, None) is None


# ---------------------------------------------------------------------------
# Home Assistant en °F : réglages enregistrés en °C, affichés et saisis en °F
# ---------------------------------------------------------------------------


def _use_fahrenheit(hass):
    from homeassistant.util.unit_system import US_CUSTOMARY_SYSTEM  # noqa: PLC0415

    hass.config.units = US_CUSTOMARY_SYSTEM


def _number_state(hass, key):
    return hass.states.get(central_entity_id(hass, "number", key))


async def test_fahrenheit_end_to_end(hass: HomeAssistant, hass_ws_client, fake_temp_sensor, fake_ext_temp_sensor):
    """HA en °F : même courbe qu'en °C, réglages affichés et saisis en °F, enregistrés en °C."""
    _use_fahrenheit(hass)
    # Climatiseur et VTherm en °F (45 à 86 °F, soit environ 7 à 30 °C).
    climate = await create_and_register_mock_climate(hass, "mock_climate", "MockClimateName", {}, step=0.5, min_temp=45, max_temp=86)
    climate._attr_temperature_unit = "°F"  # le climatiseur simulé de VT est en °C
    climate.async_write_ha_state()
    data = {**NOT_REGULATED, CONF_TEMP_MIN: 45.0, CONF_TEMP_MAX: 86.0}
    vt_entry = MockConfigEntry(domain=DOMAIN, title="TheOverClimateMockName", unique_id="uniqueId", data=data)
    vtherm = await create_thermostat(hass, vt_entry, "climate.theoverclimatemockname")
    await wait_for_local_condition(lambda: vtherm.is_ready is True)
    # Pièce 63,5 °F (17,5 °C), dehors 46,4 °F (8 °C) : le cas de test_user_case_heating.
    await send_temperature_change_event(vtherm, 63.5, dt_util.now())
    await send_ext_temperature_change_event(vtherm, 46.4, dt_util.now())
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 63.5)

    # Écart 17,1 °F = 9,5 °C → courbe 1,055 °C = 1,899 °F → 61,601 → 61,5 (16,445 °C en °C).
    assert sent(vtherm) == 61.5
    # Le capteur donne la consigne envoyée, dans l'unité de HA (pas « °C »).
    state = sensor_state(hass, vtherm)
    assert state.state == "61.5" and state.attributes["unit_of_measurement"] == "°F"
    attrs = state.attributes
    assert attrs["gap"] == pytest.approx(17.1)
    assert attrs["curve_offset"] == pytest.approx(1.899, abs=1e-3)
    assert attrs["unrounded_setpoint"] == pytest.approx(61.601, abs=1e-3)

    # Les entités montrent les réglages (en °C : 10, 2, 0,1, 0,5/°C) en °F.
    runtime = get_runtime(hass)
    state = _number_state(hass, "curve_gap_1")
    assert state.state == "18.0" and state.attributes["unit_of_measurement"] == "°F"
    assert (state.attributes["min"], state.attributes["max"], state.attributes["step"]) == (-54.0, 90.0, 0.01)
    assert _number_state(hass, "curve_max_offset").state == "3.6"
    assert _number_state(hass, "curve_rounding_hysteresis").state == "0.18"
    gain = _number_state(hass, "curve_indoor_gain")
    assert gain.state == "0.2778" and gain.attributes["unit_of_measurement"] == "/°F"
    assert _number_state(hass, "curve_indoor_factor_max").state == "1.0"  # sans unité : inchangé

    # Saisie en °F, enregistrement en °C.
    await set_number(hass, vtherm, "curve_offset_1", 2.7)
    assert runtime.central.settings.offset_1 == 1.5
    assert _number_state(hass, "curve_offset_1").state == "2.7"
    await set_number(hass, vtherm, "curve_rounding_hysteresis", 0.18)
    assert runtime.central.settings.hysteresis == 0.1
    # Un refus : le message donne les valeurs en °F.
    with pytest.raises(ServiceValidationError) as err:
        await set_number(hass, vtherm, "curve_gap_1", 27)
    assert err.value.translation_key == "curve_same_gap"
    assert err.value.translation_placeholders["gap_1"] == "27" and err.value.translation_placeholders["unit"] == "°F"
    assert runtime.central.settings.gap_1 == 10.0

    # Tableau de bord : tout en °F.
    client = await hass_ws_client(hass)
    snapshot = (await ws(client, type="vtherm_setpoint_curve/get"))["result"]
    assert snapshot["central"]["gap_1"] == 18.0 and snapshot["central"]["offset_1"] == 2.7
    assert snapshot["central"]["indoor_gain"] == 0.2778 and snapshot["central"]["factor_min"] == 0.0
    assert snapshot["limits"]["gap_1"] == {"min": -54.0, "max": 90.0, "step": 0.01, "unit": "°F"}
    assert snapshot["limits"]["factor_min"]["step"] == 0.05
    thermostat = snapshot["thermostats"][vt_entry.entry_id]
    assert thermostat["effective"]["max_offset"] == 3.6
    preview = (await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={"offset_1": 3.24}))["result"]
    assert preview["error"] is None
    assert preview["handles"] == [[18.0, 3.24], [27.0, 0.9]] and preview["max_offset"] == 3.6
    assert preview["range"][0] <= -9 and preview["range"][1] >= 54  # −5 °C et 30 °C au moins
    (marker,) = preview["markers"]
    assert marker["gap"] == pytest.approx(17.1) and marker["sent"] is not None
    assert runtime.central.settings.offset_1 == 1.5  # un aperçu n'enregistre rien
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"max_offset": 5.4}))["result"]
    assert result["ok"] and result["snapshot"]["central"]["max_offset"] == 5.4
    assert runtime.central.settings.max_offset == 3.0
    result = (await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"max_offset": 1000}))["result"]
    assert result["error"]["code"] == "value_out_of_range"
    assert result["error"]["details"] == {"value": 1000.0, "min": 0.18, "max": 36.0}
    await cleanup(hass, vtherm, plugin)


async def test_unit_change_keeps_the_curve(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Passer HA de °C à °F ne change pas les réglages : seul l'affichage change."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await set_number(hass, vtherm, "curve_gap_1", 8)
    await set_number(hass, vtherm, "curve_max_offset", 2.5)
    assert _number_state(hass, "curve_gap_1").state == "8.0"

    # Changement d'unité dans Paramètres → Système → Général : le plugin se recharge tout seul.
    await hass.config.async_update(unit_system="us_customary")
    await hass.async_block_till_done()
    assert plugin.state is ConfigEntryState.LOADED
    settings = get_runtime(hass).central.settings
    assert (settings.gap_1, settings.max_offset) == (8.0, 2.5)
    assert _number_state(hass, "curve_gap_1").state == "14.4"
    assert _number_state(hass, "curve_max_offset").state == "4.5"
    await cleanup(hass, vtherm, plugin)


async def test_forced_outdoor_in_fahrenheit(hass: HomeAssistant):
    """La valeur imposée est saisie en °F, enregistrée en °C ; ses limites suivent l'unité."""
    _use_fahrenheit(hass)

    def field(result, name):
        return next((key, value) for key, value in result["data_schema"].schema.items() if str(key) == name)

    result = await hass.config_entries.flow.async_init(SC_DOMAIN, context={"source": "user"})
    _, number = field(result, "forced_outdoor_temperature")
    assert (number.config["min"], number.config["max"], number.config["unit_of_measurement"]) == (-58, 140, "°F")
    result = await hass.config_entries.flow.async_configure(result["flow_id"], {"forced_outdoor_temperature": 41})
    assert result["type"] == "create_entry" and result["data"]["forced_outdoor_temperature"] == 5.0
    await hass.async_block_till_done()
    entry = hass.config_entries.async_entries(SC_DOMAIN)[0]
    runtime = get_runtime(hass)
    assert runtime.outdoor_temperature(None) == (41.0, "forced")

    # Le formulaire « Configurer » la montre en °F.
    result = await hass.config_entries.options.async_init(entry.entry_id)
    key, _ = field(result, "forced_outdoor_temperature")
    assert key.description["suggested_value"] == 41.0
    result = await hass.config_entries.options.async_configure(result["flow_id"], {"forced_outdoor_temperature": 50})
    await hass.async_block_till_done()
    assert entry.options["forced_outdoor_temperature"] == 10.0
    assert get_runtime(hass).outdoor_temperature(None) == (50.0, "forced")
    await hass.config_entries.async_unload(entry.entry_id)


@pytest.mark.parametrize("fahrenheit,stored,expected", [(False, 5.0, 5.0), (True, 41.0, 5.0), (True, None, None)])
async def test_forced_outdoor_migrated_to_celsius(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor, fahrenheit, stored, expected):
    """Avant la 0.6.3, la valeur imposée était dans l'unité de HA : elle passe en °C une fois."""
    if fahrenheit:
        _use_fahrenheit(hass)
    plugin = await add_plugin(hass, data={"outdoor_sensor": None}, options={"forced_outdoor_temperature": stored}, minor_version=2)
    assert plugin.minor_version == 3
    assert plugin.data == {"outdoor_sensor": None, "forced_outdoor_temperature": expected} and plugin.options == {}
    assert get_runtime(hass).forced_outdoor == expected
    assert await hass.config_entries.async_unload(plugin.entry_id)


async def test_vt_entry_disabled_while_plugin_runs(hass: HomeAssistant, hass_ws_client, fake_temp_sensor, fake_ext_temp_sensor):
    """VTherm désactivé sans recharger le plugin : il quitte le tableau de bord, puis revient avec ses réglages."""
    vtherm, vt_entry = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await use_own_settings(hass, vtherm)
    await set_number(hass, vtherm, "curve_offset_1", 1.5)
    await apply_pending(hass)
    vtherm.remove_thermostat()
    assert await hass.config_entries.async_set_disabled_by(vt_entry.entry_id, ConfigEntryDisabler.USER)
    await hass.async_block_till_done()
    runtime = get_runtime(hass)
    assert vt_entry.entry_id not in runtime.thermostats
    client = await hass_ws_client(hass)
    snapshot = (await ws(client, type="vtherm_setpoint_curve/get"))["result"]
    assert snapshot["thermostats"] == {}

    assert await hass.config_entries.async_set_disabled_by(vt_entry.entry_id, None)
    await hass.async_block_till_done()
    reloaded = search_entity(hass, "climate.theoverclimatemockname", "climate")
    await wait_for_local_condition(lambda: reloaded.is_ready is True)
    await hass.async_block_till_done()
    assert runtime.thermostats[reloaded.unique_id].settings.offset_1 == 1.5
    assert hass.states.get(entity_id_of(hass, "number", reloaded, "curve_offset_1")).state == "1.5"
    await cleanup(hass, reloaded, plugin)


async def test_failed_unload_rearms_the_attach_check(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Déchargement des entités refusé : le plugin reste en place, vérification de sécurité comprise."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    runtime = get_runtime(hass)
    assert runtime._cancel_attach_check is not None
    with patch.object(hass.config_entries, "async_unload_platforms", return_value=False):
        assert await hass.config_entries.async_unload(plugin.entry_id) is False
    assert runtime.ready is True and runtime.closing is False
    assert runtime._cancel_attach_check is not None
    # HA marque l'entrée « échec du déchargement » : on arrête le plugin à la main.
    runtime.async_shutdown()
    vtherm.remove_thermostat()
    await hass.async_block_till_done()


# ---------------------------------------------------------------------------
# Mode « température » : injection d'une température corrigée (0.9)
# ---------------------------------------------------------------------------


def corrected_state(hass, vtherm):
    return hass.states.get(entity_id_of(hass, "sensor", vtherm, "curve_corrected_temperature"))


async def set_send_mode(hass, vtherm, option):
    await hass.services.async_call(
        "select", "select_option", {"entity_id": entity_id_of(hass, "select", vtherm, "curve_send_mode"), "option": option}, blocking=True
    )
    await hass.async_block_till_done()


async def change(hass, vtherm, **changes):
    """Modifie des réglages du thermostat comme le tableau de bord (tous ensemble)."""
    runtime = get_runtime(hass)
    runtime.async_change_settings(runtime.thermostats[vtherm.unique_id], changes)
    await hass.async_block_till_done()


def fake_target(hass, entity_id="input_number.clim_temp", **attributes):
    """Une entité qui reçoit la température (son service set_value est simulé, voir async_mock_service)."""
    hass.states.async_set(entity_id, "20.0", {"min": 0, "max": 40, "step": 0.5, "unit_of_measurement": "°C", **attributes})


async def test_temperature_mode_end_to_end(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor, caplog):
    """Mode consigne : température réelle ; mode température : consigne intacte, pièce + décalage."""
    caplog.set_level(logging.DEBUG, logger="custom_components.vtherm_setpoint_curve")
    vtherm, _ = await make_vtherm(hass)
    calls = async_mock_service(hass, "input_number", "set_value")
    fake_target(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    assert sent(vtherm) == 16.5

    # Mode consigne (par défaut) : le capteur donne la température réelle de la pièce.
    state = corrected_state(hass, vtherm)
    assert float(state.state) == 17.5 and state.attributes["unit_of_measurement"] == "°C"
    assert state.attributes["status"] == "setpoint_mode" and state.attributes["send_mode"] == "setpoint"
    assert state.attributes["friendly_name"] == "TheOverClimateMockName Curve corrected temperature"
    assert "entity_category" not in state.attributes
    # Une entité ajoutée à la liste reçoit la valeur tout de suite (la réelle, en mode consigne).
    await change(hass, vtherm, temperature_targets=["input_number.clim_temp"])
    assert [(c.data["entity_id"], c.data["value"]) for c in calls] == [("input_number.clim_temp", 17.5)]
    # Rien de nouveau : rien n'est renvoyé.
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    assert len(calls) == 1

    # Mode température : la pièce est « plus chaude » du décalage (chauffage).
    await set_send_mode(hass, vtherm, "temperature")
    state = corrected_state(hass, vtherm)
    attrs = state.attributes
    assert attrs["status"] == "corrected" and attrs["send_mode"] == "temperature"
    offset = attrs["temperature_offset"]
    # Même décalage que la consigne (courbe en S par défaut, écart 9,5 → 1,055), dans l'autre sens.
    assert offset == pytest.approx(1.055, abs=1e-3)
    assert attrs["indoor_temperature"] == 17.5 and attrs["gap"] == 9.5
    corrected = float(state.state)
    assert corrected == pytest.approx(17.5 + offset, abs=0.05)
    assert calls[-1].data["value"] == corrected
    # La consigne n'est plus décalée : VT renvoie la sienne (après le délai des réglages).
    await apply_pending(hass)
    assert sent(vtherm) == 17.5
    diagnostic = sensor_state(hass, vtherm)
    assert diagnostic.attributes["status"] == "temperature_mode"
    assert float(diagnostic.state) == 17.5
    assert diagnostic.attributes["corrected_temperature"] == corrected
    assert diagnostic.attributes["send_mode"] == "temperature"

    # La pièce change : la température corrigée suit, et part tout de suite.
    await send_temperature_change_event(vtherm, 18.2, dt_util.now())
    await hass.async_block_till_done()
    corrected = float(corrected_state(hass, vtherm).state)
    assert corrected == pytest.approx(18.2 + offset, abs=0.05)
    assert calls[-1].data["value"] == corrected
    assert sent(vtherm) == 17.5

    # Courbe éteinte pour ce thermostat : la température réelle (le climatiseur
    # ne garde pas une température corrigée périmée).
    await set_switch(hass, vtherm, "curve_enabled", False)
    await hass.async_block_till_done()
    assert corrected_state(hass, vtherm).attributes["status"] == "disabled"
    assert float(corrected_state(hass, vtherm).state) == 18.2
    assert calls[-1].data["value"] == 18.2
    await set_switch(hass, vtherm, "curve_enabled", True)
    await hass.async_block_till_done()

    # Retour au mode consigne : température réelle, consigne de nouveau décalée.
    await set_send_mode(hass, vtherm, "setpoint")
    assert float(corrected_state(hass, vtherm).state) == 18.2
    await apply_pending(hass)
    assert sent(vtherm) == 16.5
    ours = [r.getMessage() for r in caplog.records if r.name.startswith("custom_components.vtherm_setpoint_curve")]
    assert any("envoyé à input_number.clim_temp" in m for m in ours)
    await cleanup(hass, vtherm, plugin)


async def test_temperature_mode_cooling_and_vtherm_off(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, _ = await make_vtherm(hass, COOL_NOT_REGULATED, room=25, ext=33.5)
    plugin = await add_plugin(hass)
    await set_send_mode(hass, vtherm, "temperature")
    await vtherm.async_set_hvac_mode(VThermHvacMode_COOL)
    await vtherm.async_set_temperature(temperature=24)
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    # Clim : la pièce est « plus fraîche » du décalage ; la consigne n'est pas touchée.
    assert sent(vtherm) == 24.0
    attrs = corrected_state(hass, vtherm).attributes
    assert attrs["status"] == "corrected" and attrs["temperature_offset"] < 0
    assert float(corrected_state(hass, vtherm).state) == pytest.approx(25 + attrs["temperature_offset"], abs=0.05)
    # VTherm arrêté : la température réelle.
    await vtherm.async_set_hvac_mode(VThermHvacMode_OFF)
    await hass.async_block_till_done()
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    state = corrected_state(hass, vtherm)
    assert state.attributes["status"] == "not_heating_or_cooling" and float(state.state) == 25.0
    await cleanup(hass, vtherm, plugin)


async def test_temperature_targets_keepalive_units_and_errors(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor, caplog):
    vtherm, _ = await make_vtherm(hass)
    calls = async_mock_service(hass, "input_number", "set_value")
    fake_target(hass, "input_number.clim_f", unit_of_measurement="°F", min=32, max=100)
    fake_target(hass, "input_number.clim_bornes", max=17)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await change(hass, vtherm, temperature_targets=["input_number.clim_f", "input_number.clim_bornes", "input_number.absente"])
    written = {c.data["entity_id"]: c.data["value"] for c in calls}
    # Une entité en °F reçoit la valeur convertie ; une valeur au-delà de la
    # borne de l'entité est ramenée à la borne ; une entité absente est signalée
    # une fois dans le journal, sans bloquer les autres.
    assert written == {"input_number.clim_f": 63.5, "input_number.clim_bornes": 17.0}
    warnings = [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING and "input_number.absente" in r.getMessage()]
    assert len(warnings) == 1
    await vtherm.async_control_heating(force=True)
    await hass.async_block_till_done()
    warnings = [r.getMessage() for r in caplog.records if r.levelno == logging.WARNING and "input_number.absente" in r.getMessage()]
    assert len(warnings) == 1
    assert len(calls) == 2

    # Renvoi régulier toutes les 5 minutes, même sans changement.
    await hass.services.async_call(
        "number", "set_value", {"entity_id": entity_id_of(hass, "number", vtherm, "curve_temperature_keepalive"), "value": 5}, blocking=True
    )
    await hass.async_block_till_done()
    assert len(calls) == 2
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=5, seconds=1))
    await hass.async_block_till_done()
    assert len(calls) == 4 and {c.data["value"] for c in calls[2:]} == {63.5, 17.0}
    # L'entité apparaît : elle reçoit la valeur au renvoi suivant (et le problème est levé).
    fake_target(hass, "input_number.absente")
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=10, seconds=2))
    await hass.async_block_till_done()
    assert {c.data["entity_id"] for c in calls[4:]} == {"input_number.clim_f", "input_number.clim_bornes", "input_number.absente"}
    assert any("de nouveau envoyée à input_number.absente" in r.getMessage() for r in caplog.records)
    # Renvoi désactivé (0) : plus rien.
    await change(hass, vtherm, temperature_keepalive=0.0)
    count = len(calls)
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=30))
    await hass.async_block_till_done()
    assert len(calls) == count
    await cleanup(hass, vtherm, plugin)


async def test_temperature_written_to_a_real_input_number(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Avec la vraie intégration input_number (vérification du service comprise)."""
    from homeassistant.setup import async_setup_component

    vtherm, _ = await make_vtherm(hass)
    assert await async_setup_component(
        hass, "input_number", {"input_number": {"clim": {"min": 5, "max": 35, "step": 0.5, "unit_of_measurement": "°C"}}}
    )
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await change(hass, vtherm, send_mode="temperature", temperature_targets=["input_number.clim"])
    corrected = float(corrected_state(hass, vtherm).state)
    assert corrected != 17.5
    assert float(hass.states.get("input_number.clim").state) == corrected
    await cleanup(hass, vtherm, plugin)


async def test_temperature_not_resent_when_written_value_is_the_same(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """La comparaison se fait sur la valeur écrite : ramenée à la même borne, elle n'est pas renvoyée."""
    vtherm, _ = await make_vtherm(hass)
    calls = async_mock_service(hass, "input_number", "set_value")
    fake_target(hass, "input_number.clim_bornes", max=17)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await change(hass, vtherm, send_mode="temperature", temperature_targets=["input_number.clim_bornes"])
    assert [c.data["value"] for c in calls] == [17.0]
    # La température corrigée change, mais reste au-dessus de la borne.
    for room in (17.8, 18.1):
        await send_temperature_change_event(vtherm, room, dt_util.now())
        await hass.async_block_till_done()
        assert float(corrected_state(hass, vtherm).state) > 17
    assert [c.data["value"] for c in calls] == [17.0]
    # Sous la borne : la nouvelle valeur part.
    await send_temperature_change_event(vtherm, 15.0, dt_util.now())
    await hass.async_block_till_done()
    assert calls[-1].data["value"] == float(corrected_state(hass, vtherm).state) < 17
    await cleanup(hass, vtherm, plugin)


async def test_temperature_one_write_at_a_time_and_last_value_wins(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Un seul envoi en cours par entité ; les valeurs arrivées pendant ce temps : seule la dernière part."""
    import asyncio

    vtherm, _ = await make_vtherm(hass)
    fake_target(hass)
    written: list[float] = []
    in_flight = 0
    most_in_flight = 0
    release = asyncio.Event()

    async def _slow_set_value(call):
        nonlocal in_flight, most_in_flight
        in_flight += 1
        most_in_flight = max(most_in_flight, in_flight)
        await release.wait()
        written.append(call.data["value"])
        in_flight -= 1

    hass.services.async_register("input_number", "set_value", _slow_set_value)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await change(hass, vtherm, send_mode="temperature")
    # La première valeur part et reste bloquée ; trois autres arrivent pendant ce temps.
    runtime = get_runtime(hass)
    runtime.async_change_settings(runtime.thermostats[vtherm.unique_id], {"temperature_targets": ["input_number.clim_temp"]})
    await asyncio.sleep(0)
    for room in (17.8, 18.1, 18.4):
        await send_temperature_change_event(vtherm, room, dt_util.now(), sleep=False)
        await asyncio.sleep(0)
    last = float(corrected_state(hass, vtherm).state)
    release.set()
    await hass.async_block_till_done()
    assert most_in_flight == 1
    # La première, puis seulement la dernière.
    assert len(written) == 2 and written[-1] == last
    await cleanup(hass, vtherm, plugin)


async def test_temperature_not_sent_when_room_measure_is_too_old(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """Plus de mesure de la pièce depuis le délai de sécurité de VT : plus rien n'est envoyé, renvoi régulier compris."""
    vtherm, _ = await make_vtherm(hass)
    calls = async_mock_service(hass, "input_number", "set_value")
    fake_target(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    await change(hass, vtherm, send_mode="temperature", temperature_targets=["input_number.clim_temp"], temperature_keepalive=10.0)
    assert corrected_state(hass, vtherm).attributes["status"] == "corrected"
    assert len(calls) == 1
    delay = vtherm.safety_manager.safety_delay_min  # 5 min dans cette configuration de test

    # Dernière mesure plus vieille que le délai (VT la garde, sans mode sécurité pour un over_climate).
    await send_temperature_change_event(vtherm, 17.5, dt_util.now() - timedelta(minutes=delay + 1))
    await hass.async_block_till_done()
    assert not vtherm.safety_manager.is_safety_detected
    await vtherm.async_control_heating(force=True)  # un cycle de VT
    await hass.async_block_till_done()
    state = corrected_state(hass, vtherm)
    assert state.attributes["status"] == "stale_room_temperature" and state.state == "unknown"
    assert state.attributes["stale_after_min"] == delay and state.attributes["room_measured_at"]
    async_fire_time_changed(hass, dt_util.utcnow() + timedelta(minutes=10, seconds=1))
    await hass.async_block_till_done()
    assert len(calls) == 1

    # Nouvelle mesure : l'envoi reprend.
    await send_temperature_change_event(vtherm, 18.0, dt_util.now())
    await hass.async_block_till_done()
    assert corrected_state(hass, vtherm).attributes["status"] == "corrected"
    assert len(calls) == 2 and calls[-1].data["value"] == float(corrected_state(hass, vtherm).state)
    await cleanup(hass, vtherm, plugin)


async def test_temperature_mode_settings_rules(hass: HomeAssistant, hass_storage, fake_temp_sensor, fake_ext_temp_sensor):
    """Réglages propres au thermostat : gardés en quittant les réglages centraux, enregistrés, refusés pour les centraux."""
    vtherm, _ = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    runtime = get_runtime(hass)
    await change(hass, vtherm, send_mode="temperature", temperature_targets=["number.clim", "input_number.clim"], temperature_keepalive=3.0)
    tr = runtime.thermostats[vtherm.unique_id]
    assert tr.settings.use_central is True
    assert runtime.effective(tr).send_mode == "temperature"
    # Le thermostat quitte les réglages centraux : il garde son mode et ses entités.
    await use_own_settings(hass, vtherm)
    assert tr.settings.send_mode == "temperature" and tr.settings.temperature_targets == ("number.clim", "input_number.clim")
    assert tr.settings.temperature_keepalive == 3.0
    # Enregistrés dans le fichier, la liste en liste JSON.
    await runtime.store.async_save_now()
    record = hass_storage[STORAGE_KEY]["data"]["thermostats"][vtherm.unique_id]
    assert record["send_mode"] == "temperature" and record["temperature_targets"] == ["number.clim", "input_number.clim"]
    assert "send_mode" not in hass_storage[STORAGE_KEY]["data"]["central"]
    # Refusés : une entité d'un autre type, une liste trop longue, ces réglages pour les réglages centraux.
    from custom_components.vtherm_setpoint_curve.changes import ChangeError

    for bad in ({"temperature_targets": ["sensor.salon"]}, {"temperature_targets": [f"number.n{i}" for i in range(21)]}, {"temperature_targets": "number.clim"}):
        with pytest.raises(ChangeError):
            runtime.async_change_settings(tr, bad)
    with pytest.raises(ChangeError) as err:
        runtime.async_change_settings(runtime.central, {"send_mode": "temperature"})
    assert err.value.code == "not_for_central"
    # Les entités des réglages centraux n'ont ni mode ni renvoi.
    assert central_entity_id(hass, "select", "curve_send_mode") is None
    assert central_entity_id(hass, "number", "curve_temperature_keepalive") is None
    await cleanup(hass, vtherm, plugin)


async def test_temperature_mode_follows_the_plugin_outdoor_sensor(hass: HomeAssistant, fake_temp_sensor, fake_ext_temp_sensor):
    """L'entité extérieure choisie dans le plugin : VT ne la suit pas, la température corrigée si."""
    vtherm, _ = await make_vtherm(hass)
    hass.states.async_set("sensor.dehors", "8.0", {"unit_of_measurement": "°C"})
    plugin = await add_plugin(hass, data={"outdoor_sensor": "sensor.dehors"})
    await set_send_mode(hass, vtherm, "temperature")
    await heat_at(hass, vtherm, 17.5)
    before = float(corrected_state(hass, vtherm).state)
    # Plus froid dehors : écart plus grand, décalage plus petit (courbe en S).
    hass.states.async_set("sensor.dehors", "2.0", {"unit_of_measurement": "°C"})
    await hass.async_block_till_done()
    after = corrected_state(hass, vtherm)
    assert after.attributes["outdoor_temperature"] == 2.0 and after.attributes["gap"] == 15.5
    assert float(after.state) < before
    # Plugin déchargé : plus d'abonnement (rien ne casse si le capteur change encore).
    assert await hass.config_entries.async_unload(plugin.entry_id)
    hass.states.async_set("sensor.dehors", "5.0", {"unit_of_measurement": "°C"})
    await hass.async_block_till_done()
    await cleanup(hass, vtherm, plugin)


async def test_temperature_mode_dashboard(hass: HomeAssistant, hass_ws_client, fake_temp_sensor, fake_ext_temp_sensor):
    vtherm, vt_entry = await make_vtherm(hass)
    plugin = await add_plugin(hass)
    await heat_at(hass, vtherm, 17.5)
    uid = vt_entry.entry_id
    client = await hass_ws_client(hass)
    msg = await ws(client, type="vtherm_setpoint_curve/get")
    snapshot = msg["result"]
    thermostat = snapshot["thermostats"][uid]
    assert thermostat["settings"]["send_mode"] == "setpoint" and thermostat["settings"]["temperature_targets"] == []
    assert thermostat["corrected_entity"] == entity_id_of(hass, "sensor", vtherm, "curve_corrected_temperature")
    assert thermostat["injection"]["value"] == 17.5 and thermostat["injection"]["attributes"]["status"] == "setpoint_mode"
    assert snapshot["send_modes"] == ["setpoint", "temperature"] and snapshot["target_domains"] == ["number", "input_number"]
    assert snapshot["limits"]["temperature_keepalive"] == {"min": 0.0, "max": 1440.0, "step": 1.0, "unit": "min"}
    assert "send_mode" not in snapshot["central"]

    # Aperçu en mode température : la consigne de VT, et la température corrigée.
    msg = await ws(client, type="vtherm_setpoint_curve/preview", target=uid, changes={"send_mode": "temperature"})
    marker = msg["result"]["markers"][0]
    assert marker["send_mode"] == "temperature" and marker["sent"] == 17.5 and marker["held"] is False
    assert marker["corrected"] == pytest.approx(17.5 + marker["final_offset"], abs=0.05) and marker["final_offset"] > 0
    assert "unrounded" not in marker
    # Mode consigne : la température réelle.
    msg = await ws(client, type="vtherm_setpoint_curve/preview", target=uid, changes={})
    marker = msg["result"]["markers"][0]
    assert marker["send_mode"] == "setpoint" and marker["corrected"] == 17.5 and marker["sent"] == 16.5
    # Aperçu des réglages centraux : chaque thermostat avec son propre mode.
    await change(hass, vtherm, send_mode="temperature")
    msg = await ws(client, type="vtherm_setpoint_curve/preview", target="central", changes={})
    assert msg["result"]["markers"][0]["send_mode"] == "temperature"

    # Enregistrement d'une liste ; une entité refusée l'est avec son nom.
    msg = await ws(client, type="vtherm_setpoint_curve/save", target=uid, changes={"temperature_targets": ["number.clim_salon"]})
    assert msg["result"]["ok"] is True
    assert msg["result"]["snapshot"]["thermostats"][uid]["settings"]["temperature_targets"] == ["number.clim_salon"]
    msg = await ws(client, type="vtherm_setpoint_curve/save", target=uid, changes={"temperature_targets": ["climate.salon"]})
    assert msg["result"]["ok"] is False
    assert msg["result"]["error"] == {
        "code": "invalid_entity",
        "field": "temperature_targets",
        "details": {"entity": "climate.salon", "domains": "number, input_number"},
    }
    msg = await ws(client, type="vtherm_setpoint_curve/save", target="central", changes={"send_mode": "temperature"})
    assert msg["result"]["ok"] is False and msg["result"]["error"]["code"] == "not_for_central"
    await cleanup(hass, vtherm, plugin)

