"""Lire Versatile Thermostat (VT) et Home Assistant.

Petites fonctions sans état, utilisées par runtime.py et ses parties
(entity_sync.py, dashboard_data.py), et par migration.py :
- nombres, modes et températures lus dans HA (avec conversion d'unité) ;
- la liste des VTherm over_climate (known_vtherms) et l'appareil de la
  configuration centrale de VT ;
- le chemin d'arrondi de chaque climatiseur (read_send_path) : pas et bornes
  que VT applique avant d'envoyer la consigne ;
- l'objet Python d'un VTherm, et la demande de recalcul.

Ce fichier ne garde rien en mémoire (sauf la liste des unités déjà signalées
dans le journal).
"""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from homeassistant.components.climate import DOMAIN as CLIMATE_DOMAIN
from homeassistant.const import ATTR_UNIT_OF_MEASUREMENT, UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter

from .algorithm import SendPath
from .const import (
    ATTR_CURRENT_TEMPERATURE,
    ATTR_MAX_TEMP,
    ATTR_MIN_TEMP,
    ATTR_TARGET_TEMP_STEP,
    SOURCE_VTHERM,
    VT_AUTO_REGULATION_VALVE,
    VT_CONF_AUTO_REGULATION_MODE,
    VT_CONF_THERMOSTAT_TYPE,
    VT_CONF_UNDERLYING_LIST,
    VT_DOMAIN,
    VT_THERMOSTAT_CENTRAL_CONFIG,
    VT_THERMOSTAT_OVER_CLIMATE,
)

_LOGGER = logging.getLogger(__name__)


def as_number(value: Any) -> float | None:
    """Convertit en nombre fini, ou renvoie None.

    Accepte les nombres et les textes comme "8.5" (l'état d'une entité HA est
    toujours un texte). Refuse None, "unavailable", "unknown", nan, l'infini et
    les booléens (en Python, True vaut 1, ce qui serait trompeur ici).
    """
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        try:
            number = float(value)
        except ValueError:
            return None
    else:
        return None
    return number if math.isfinite(number) else None


def hvac_mode_name(mode: Any) -> str:
    """Nom simple du mode du VTherm : "heat", "cool", "off"...

    VT utilise sa propre classe de mode ; str() en donne le nom. Le découpage
    sur le point gère aussi une écriture du type "HVACMode.HEAT".
    """
    return str(mode or "").lower().rsplit(".", 1)[-1]


def room_measure_age(thermostat: Any) -> tuple[datetime | None, float | None, float | None]:
    """L'âge de la dernière mesure de la pièce reçue par VT, et son délai de sécurité.

    Renvoie (date de la mesure, âge en minutes, délai en minutes). VT garde la
    dernière température reçue quand son capteur devient indisponible, et ne
    met jamais un VTherm over_climate en mode sécurité : le plugin compare
    lui-même l'âge de la mesure au délai de sécurité réglé dans VT. None quand
    une information manque (sécurité non configurée dans VT, pas encore de
    mesure...) : la mesure compte alors comme récente.
    """
    measured = getattr(thermostat, "last_temperature_measure", None)
    if not isinstance(measured, datetime):
        return None, None, None
    manager = getattr(thermostat, "safety_manager", None)
    delay = as_number(getattr(manager, "safety_delay_min", None)) if getattr(manager, "is_configured", False) is True else None
    # L'heure de VT (que ses tests peuvent fixer), sinon celle de HA.
    now = getattr(thermostat, "now", None)
    if not isinstance(now, datetime):
        now = dt_util.now()
    if measured.tzinfo is None:
        measured = measured.replace(tzinfo=dt_util.get_default_time_zone())
    if now.tzinfo is None:
        now = now.replace(tzinfo=dt_util.get_default_time_zone())
    return measured, (now - measured).total_seconds() / 60.0, delay


#: Les unités de température que l'on sait convertir.
_TEMPERATURE_UNITS = frozenset(unit.value for unit in UnitOfTemperature)
#: Les entités dont l'unité refusée a déjà été signalée dans le journal.
_WARNED_UNITS: set[tuple[str, str]] = set()


def display_unit(hass: HomeAssistant, unit: str | None) -> str | None:
    """L'étiquette d'un réglage dans l'unité de Home Assistant (« °C » → « °F »).

    Les valeurs sont converties à part (voir units.py) : les réglages restent
    enregistrés en °C.
    """
    if unit is None:
        return None
    return unit.replace("°C", hass.config.units.temperature_unit)


def read_temperature(hass: HomeAssistant, entity_id: str) -> float | None:
    """Température lue dans une entité HA, dans l'unité de Home Assistant.

    Pour une entité météo (weather.xxx), la température est un attribut (son
    unité : « temperature_unit ») ; pour un capteur ou une entrée numérique,
    c'est l'état lui-même (son unité : « unit_of_measurement »).

    Les consignes de VT sont dans l'unité de Home Assistant (°C ou °F, réglage
    du système) : la température extérieure est convertie dans cette unité.
    Sans unité indiquée, elle est supposée déjà dans cette unité. Une entité
    dont l'unité n'est pas une température (%, W...) n'est pas utilisée.
    Renvoie None si la température n'est pas disponible ou pas utilisable.
    """
    state = hass.states.get(entity_id)
    if state is None:
        return None
    if entity_id.startswith("weather."):
        value = as_number(state.attributes.get("temperature"))
        unit = state.attributes.get("temperature_unit")
    else:
        value = as_number(state.state)
        unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT)
    if value is None:
        return None
    if unit in (None, ""):
        return value
    if unit not in _TEMPERATURE_UNITS:
        # Signalé une seule fois par entité et par unité (ce calcul est refait
        # à chaque cycle de VT).
        if (entity_id, unit) not in _WARNED_UNITS:
            _WARNED_UNITS.add((entity_id, unit))
            _LOGGER.warning("%s : unité « %s », ce n'est pas une température : elle n'est pas utilisée", entity_id, unit)
        return None
    target = hass.config.units.temperature_unit
    if unit != target:
        value = TemperatureConverter.convert(value, unit, target)
    return value


@dataclass(frozen=True)
class VThermInfo:
    """Ce qu'il faut savoir d'un VTherm over_climate pour lui créer des entités."""

    uid: str  # identifiant unique du VTherm (VT utilise l'identifiant de son entrée)
    entity_id: str  # ex. climate.clim_salon
    device_id: str  # identifiant de l'appareil du VTherm dans le registre des appareils
    title: str  # nom du VTherm
    disabled: bool  # True si l'entrée du VTherm est désactivée dans HA


def known_vtherms(hass: HomeAssistant) -> dict[str, VThermInfo]:
    """Les VTherm over_climate (hors régulation par vanne), par identifiant.

    On les trouve à partir des entrées de configuration de VT et du registre
    des entités, et non à partir des thermostats en mémoire : cela fonctionne
    même si un VTherm n'est pas (encore) démarré.
    """
    registry = er.async_get(hass)
    result: dict[str, VThermInfo] = {}
    for entry in hass.config_entries.async_entries(VT_DOMAIN):
        conf = {**entry.data, **entry.options}
        if conf.get(VT_CONF_THERMOSTAT_TYPE) != VT_THERMOSTAT_OVER_CLIMATE:
            continue
        # Avec la régulation par vanne, VT ne passe pas par le crochet de
        # consigne utilisé par le plugin : il n'aurait aucun effet.
        if conf.get(VT_CONF_AUTO_REGULATION_MODE) == VT_AUTO_REGULATION_VALVE:
            continue
        # L'entité climate d'un VTherm a pour identifiant unique l'identifiant
        # de son entrée de configuration.
        entity_id = registry.async_get_entity_id(CLIMATE_DOMAIN, VT_DOMAIN, entry.entry_id)
        registry_entry = registry.async_get(entity_id) if entity_id else None
        if registry_entry is None or registry_entry.device_id is None:
            continue  # VTherm en cours de création : on réessaiera plus tard
        result[entry.entry_id] = VThermInfo(
            uid=entry.entry_id,
            entity_id=registry_entry.entity_id,
            device_id=registry_entry.device_id,
            title=entry.title,
            disabled=entry.disabled_by is not None,
        )
    return result


def vt_central_device(hass: HomeAssistant) -> dr.DeviceEntry | None:
    """L'appareil de la configuration centrale de VT, s'il existe.

    VT crée cet appareil pour les entités de sa configuration centrale
    (températures centrales des préréglages...), avec pour identifiant
    (versatile_thermostat, identifiant de l'entrée de configuration). Le plugin
    y rattache ses réglages centraux : ils apparaissent alors avec le reste de
    la configuration centrale de VT.
    """
    device_registry = dr.async_get(hass)
    for entry in hass.config_entries.async_entries(VT_DOMAIN):
        conf = {**entry.data, **entry.options}
        if conf.get(VT_CONF_THERMOSTAT_TYPE) != VT_THERMOSTAT_CENTRAL_CONFIG or entry.disabled_by is not None:
            continue
        device = device_registry.async_get_device_by_identifier((VT_DOMAIN, entry.entry_id), entry.entry_id)
        if device is not None:
            return device
    return None


def _underlying_states(hass: HomeAssistant, thermostat: Any) -> list[tuple[str, Any]]:
    """Les états HA des climatiseurs pilotés par un VTherm (souvent un seul).

    Leur liste est dans la configuration du VTherm ; leur état (avec les
    attributs « target_temp_step », « min_temp », « max_temp ») est lu dans HA.
    """
    infos = getattr(thermostat, "entry_infos", None) or {}
    underlyings = infos.get(VT_CONF_UNDERLYING_LIST) or []
    if isinstance(underlyings, str):
        underlyings = [underlyings]
    result = []
    for entity_id in underlyings:
        state = hass.states.get(entity_id) if isinstance(entity_id, str) else None
        if state is not None:
            result.append((entity_id, state))
    return result


def read_send_paths(hass: HomeAssistant, thermostat: Any, regulation_step: Any) -> list[tuple[str, SendPath]]:
    """Pour chaque climatiseur du VTherm : son identifiant et ce que VT fera de la valeur.

    VT transforme la valeur du plugin pour chaque climatiseur, avec le pas, la
    plage et (option) la température interne de chacun (voir read_send_path).
    """
    vt_step = as_number(regulation_step)
    if vt_step is not None and vt_step <= 0:
        vt_step = None
    return [
        (entity_id, _send_path_for(thermostat, state, vt_step)) for entity_id, state in _underlying_states(hass, thermostat)
    ]


def _send_path_for(thermostat: Any, state: Any, vt_step: float | None) -> SendPath:
    """Ce que VT fait de la valeur du plugin pour un climatiseur."""
    device_step = as_number(state.attributes.get(ATTR_TARGET_TEMP_STEP))
    if device_step is not None and device_step <= 0:
        device_step = None
    device_offset = 0.0
    if getattr(thermostat, "auto_regulation_use_device_temp", False):
        room = as_number(getattr(thermostat, "current_temperature", None))
        device_temperature = as_number(state.attributes.get(ATTR_CURRENT_TEMPERATURE))
        if room is not None and device_temperature is not None:
            device_offset = device_temperature - room
    return SendPath(
        regulation_step=vt_step,
        device_step=device_step,
        device_min=as_number(state.attributes.get(ATTR_MIN_TEMP)),
        device_max=as_number(state.attributes.get(ATTR_MAX_TEMP)),
        device_offset=device_offset,
    )


def read_send_path(hass: HomeAssistant, thermostat: Any, regulation_step: Any) -> tuple[SendPath, str]:
    """Ce que VT fera de la valeur du plugin avant de l'envoyer, et d'où vient le pas.

    - regulation_step : le pas de régulation de VT, qu'il fournit à chaque
      calcul. VT y arrondit d'abord la valeur du plugin (c'est son « delta de
      régulation », 0,5 par défaut, même quand l'auto-régulation est désactivée).
    - le pas et la plage du climatiseur : attributs « target_temp_step »,
      « min_temp » et « max_temp » de l'entité climate pilotée par VT. VT arrondit
      ensuite à ce pas, en partant de la consigne minimale, puis reste dans la
      plage (voir algorithm.vt_send_transform).

    - si l'option de VT « utiliser la température interne de l'appareil » est
      activée, VT ajoute d'abord (température du climatiseur − température de
      la pièce) : on lit les deux pour faire pareil.

    Avec plusieurs climatiseurs sur un même VTherm, VT fait ce calcul pour
    chacun ; le plugin choisit sa valeur pour le premier de la liste (c'est lui
    que le capteur de diagnostic décrit). Si les climatiseurs n'ont pas les
    mêmes pas ou la même plage, le capteur donne aussi la valeur que reçoit
    chacun (attribut « sent_per_device ») et le journal le signale.

    Renvoie (SendPath, provenance du pas affiché : identifiant du climatiseur,
    « vtherm » s'il n'indique pas de pas, ou « default »).
    """
    paths = read_send_paths(hass, thermostat, regulation_step)
    if not paths:
        vt_step = as_number(regulation_step)
        vt_step = vt_step if vt_step is not None and vt_step > 0 else None
        return SendPath(vt_step, None, None, None), SOURCE_VTHERM if vt_step else "default"
    entity_id, path = paths[0]
    vt_step = path.regulation_step
    if path.device_step is not None:
        return path, entity_id
    return path, SOURCE_VTHERM if vt_step else "default"


def displayed_step(path: SendPath) -> float | None:
    """Le pas montré dans le capteur : celui du climatiseur, sinon celui de VT."""
    return path.device_step if path.device_step is not None else path.regulation_step


def find_vtherm_entity(hass: HomeAssistant, uid: str) -> Any | None:
    """L'objet Python du VTherm (l'entité climate de VT), s'il est chargé.

    HA range toutes les entités climate dans hass.data["climate"] ; VT fait la
    même recherche dans son propre code.
    """
    entity_id = er.async_get(hass).async_get_entity_id(CLIMATE_DOMAIN, VT_DOMAIN, uid)
    component = hass.data.get(CLIMATE_DOMAIN)
    if entity_id is None or component is None:
        return None
    entity = component.get_entity(entity_id)
    if entity is None or not callable(getattr(entity, "async_control_heating", None)):
        return None
    return entity


async def async_ask_vtherm_to_recalculate(thermostat: Any, name: str, *, force: bool) -> None:
    """Demande à VT de relancer sa boucle de calcul (et donc l'envoi de la consigne).

    async_control_heating fait partie de l'interface publique que VT offre aux
    plugins (vtherm_api). VT l'ignore lui-même s'il n'est pas prêt.
    - force=False : VT respecte ses propres règles. Il attend la fin de sa
      période de régulation s'il a envoyé une consigne il y a peu, et n'envoie
      rien si la valeur ne change pas.
    - force=True : VT calcule et envoie tout de suite, même une valeur inchangée.
      Le plugin ne l'utilise que lorsqu'il sait que la valeur change.
    """
    try:
        await thermostat.async_control_heating(force=force)
    except Exception:  # noqa: BLE001 - une erreur de VT ne doit pas casser le plugin
        _LOGGER.exception("%s : VT n'a pas pu recalculer la consigne", name)


