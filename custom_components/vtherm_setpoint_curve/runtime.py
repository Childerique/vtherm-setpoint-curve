"""La « mémoire » du plugin pendant que Home Assistant tourne.

Ce fichier fait le lien entre quatre mondes :
- les entités du plugin (number.py, select.py, switch.py, text.py, sensor.py),
  qui affichent et modifient les réglages centraux et ceux de chaque
  thermostat ;
- le tableau de bord VTherm, qui fait la même chose avec ses écrans
  (websocket_api.py) ;
- Versatile Thermostat (VT), qui demande la consigne à envoyer (manager.py) ;
- le calcul pur (algorithm.py).

Réglages centraux et réglages d'un thermostat : chaque thermostat a ses propres
réglages, et un interrupteur « Utiliser les réglages centraux ». Quand il est
allumé (par défaut), le calcul utilise les réglages centraux (voir
PluginRuntime.effective) ; seuls « Courbe de consigne » (marche / arrêt) et cet
interrupteur restent propres au thermostat.

Quelques notions Home Assistant (HA) utiles pour le lire :

- hass : l'objet central de Home Assistant. hass.data est un grand dictionnaire
  où chaque intégration range ses objets ; le plugin y range un PluginRuntime
  sous la clé DOMAIN (voir __init__.py).
- Entrée de configuration (config entry) : ce que l'on crée en ajoutant une
  intégration dans Paramètres → Appareils et services. Chaque VTherm est une
  entrée de configuration de VT ; le plugin a sa propre entrée.
- Registre des entités / des appareils : des « annuaires » que HA enregistre
  sur disque. Ils associent un identifiant unique (unique_id) à chaque entité,
  et rattachent les entités à un appareil (device). La page d'un appareil
  affiche toutes les entités qui lui sont rattachées.
- Boucle d'événements : HA exécute tout son code « async » dans un seul fil.
  Les fonctions marquées @callback s'exécutent dans cette boucle sans
  l'interrompre : elles doivent être rapides et ne jamais attendre.
"""

from __future__ import annotations

import logging
import math
from collections.abc import Callable, Iterable, Mapping
from dataclasses import asdict, dataclass, field, replace
from typing import TYPE_CHECKING, Any

from homeassistant.components.climate import DOMAIN as CLIMATE_DOMAIN
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import ATTR_UNIT_OF_MEASUREMENT, Platform, UnitOfTemperature
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later
from homeassistant.util.unit_conversion import TemperatureConverter

from .algorithm import COOL, HEAT, Inputs, SendPath, Settings, compute, gap_for, vt_send_transform
from .changes import ChangeError, apply_changes, curve_change_error
from .const import (
    APPLY_DELAY_SEC,
    ATTACH_CHECK_DELAY_SEC,
    ATTR_CURRENT_TEMPERATURE,
    ATTR_CURVE_ERROR,
    ATTR_CURVE_ERROR_POSITION,
    ATTR_CURVE_OFFSET,
    ATTR_CURVE_TYPE,
    ATTR_DEVICE_OFFSET,
    ATTR_GAP,
    ATTR_HELD,
    ATTR_HVAC_MODE,
    ATTR_INDOOR,
    ATTR_INDOOR_FACTOR,
    ATTR_MAX_TEMP,
    ATTR_MIN_TEMP,
    ATTR_OFFSET,
    ATTR_OUTDOOR,
    ATTR_OUTDOOR_SOURCE,
    ATTR_SENT_PER_DEVICE,
    ATTR_STATUS,
    ATTR_STEP,
    ATTR_STEP_SOURCE,
    ATTR_TARGET_TEMP_STEP,
    ATTR_UNROUNDED,
    ATTR_USE_CENTRAL,
    ATTR_VT_STEP,
    ATTR_VTHERM_REQUEST,
    ATTR_VTHERM_SETPOINT,
    CENTRAL_UID,
    CONF_FORCED_OUTDOOR,
    CONF_OUTDOOR_SENSOR,
    DOMAIN,
    FACTORY_NAME,
    NUMBER_PARAMS,
    PLATFORMS,
    SELECT_PARAMS,
    SENSOR_KEY,
    SOURCE_FORCED,
    SOURCE_VTHERM,
    STATUS_DEVICE_CHANGE,
    STATUS_DISABLED,
    STATUS_INVALID_CURVE,
    STATUS_NO_OUTDOOR,
    STATUS_NOT_HEAT_COOL,
    STATUS_OK,
    STATUS_WAITING,
    SWITCH_PARAMS,
    TEXT_PARAMS,
    VT_AUTO_REGULATION_VALVE,
    VT_CAUSE_UNDERLYING_TRACKING,
    VT_CONF_AUTO_REGULATION_MODE,
    VT_CONF_THERMOSTAT_TYPE,
    VT_CONF_UNDERLYING_LIST,
    VT_DOMAIN,
    VT_THERMOSTAT_CENTRAL_CONFIG,
    VT_THERMOSTAT_OVER_CLIMATE,
)
from .curve import CURVE_FORMULA, CurveError
from .entity import central_device_info
from .formula import help_catalog
from .storage import shared_record
from .units import (
    changes_from_display,
    details_to_display,
    display_step,
    record_to_display,
    temperature_from_celsius,
    temperature_scale,
    to_display,
)

if TYPE_CHECKING:
    from homeassistant.helpers.entity import Entity
    from homeassistant.helpers.entity_platform import AddEntitiesCallback

    from .storage import Memory, SettingsStore

_LOGGER = logging.getLogger(__name__)

#: Les clés d'entités, rangées par plateforme (utile pour le ménage).
_KEYS_BY_PLATFORM: dict[Platform, tuple[str, ...]] = {
    Platform.NUMBER: tuple(p.key for p in NUMBER_PARAMS),
    Platform.SWITCH: tuple(p.key for p in SWITCH_PARAMS),
    Platform.SELECT: tuple(p.key for p in SELECT_PARAMS),
    Platform.TEXT: tuple(p.key for p in TEXT_PARAMS),
    Platform.SENSOR: (SENSOR_KEY,),
}

#: Tolérance pour comparer deux températures (en °C).
_SAME_VALUE_TOLERANCE = 1e-6


# ---------------------------------------------------------------------------
# Petites fonctions utilitaires
# ---------------------------------------------------------------------------


def get_runtime(hass: HomeAssistant) -> PluginRuntime | None:
    """La mémoire du plugin, ou None si le plugin n'est pas chargé."""
    runtime = hass.data.get(DOMAIN)
    return runtime if isinstance(runtime, PluginRuntime) else None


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


def display_error(err: ChangeError, scale: float) -> dict[str, Any]:
    """Un refus, pour le tableau de bord : ses valeurs dans l'unité de Home Assistant."""
    return {**err.as_dict(), "details": details_to_display(err.field, err.details, scale)}


def memory_conditions(inputs: Inputs) -> tuple[Any, ...]:
    """Les conditions d'un calcul, comparées à celles de la mémoire de l'hystérésis.

    L'hystérésis ne s'applique que si elles n'ont pas changé depuis le calcul
    précédent (voir PluginRuntime.evaluate).
    """
    path = inputs.path
    return (
        inputs.mode,
        inputs.requested,
        inputs.setpoint,
        path.regulation_step,
        path.device_step,
        path.device_min,
        path.device_max,
    )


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


def uid_from_unique_id(unique_id: str) -> str | None:
    """Retrouve l'identifiant du VTherm dans l'identifiant unique d'une entité.

    Les entités du plugin ont pour identifiant "<identifiant du VTherm>_<clé>",
    ou "central_<clé>" pour les réglages centraux (renvoie alors CENTRAL_UID).
    """
    for keys in _KEYS_BY_PLATFORM.values():
        for key in keys:
            suffix = f"_{key}"
            if unique_id.endswith(suffix):
                return unique_id[: -len(suffix)]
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


def path_from_conditions(conditions: tuple[Any, ...]) -> SendPath:
    """Reconstruit le SendPath enregistré dans la mémoire de l'hystérésis."""
    return SendPath(*conditions[3:7])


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


# ---------------------------------------------------------------------------
# Ce que le plugin sait d'un thermostat
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Diagnostic:
    """Ce que publie le capteur de diagnostic d'un thermostat."""

    status: str  # un des STATUS_* de const.py
    value: float | None = None  # la consigne calculée (état du capteur)
    details: Mapping[str, Any] = field(default_factory=dict)  # attributs du capteur

    def attributes(self) -> dict[str, Any]:
        """Les attributs du capteur, statut en premier."""
        return {ATTR_STATUS: self.status, **self.details}


class SettingsTarget:
    """Un ensemble de réglages modifiable : les réglages centraux, ou un thermostat.

    Les entités d'un ensemble de réglages s'abonnent à ses changements
    (add_listener) pour se mettre à jour : un réglage peut changer sans passer
    par elles (tableau de bord, copie des réglages centraux...).
    """

    is_central = False

    def __init__(self, uid: str, name: str, settings: Settings) -> None:
        self.uid = uid
        self.name = name
        self.settings = settings
        self._listeners: list[Callable[[], None]] = []

    def add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        """Abonne une entité aux changements. Renvoie de quoi la désabonner."""
        self._listeners.append(listener)

        def _remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return _remove

    def notify(self) -> None:
        """Prévient les entités abonnées qu'il y a du nouveau."""
        for listener in list(self._listeners):
            listener()


class CentralTarget(SettingsTarget):
    """Les réglages centraux, suivis par les thermostats qui le demandent."""

    is_central = True

    def __init__(self, settings: Settings) -> None:
        super().__init__(CENTRAL_UID, "Réglages centraux", settings)


class ThermostatRuntime(SettingsTarget):
    """Les réglages et la mémoire du calcul pour un VTherm.

    Un objet par VTherm over_climate. self.settings contient les réglages
    PROPRES au thermostat ; le calcul utilise PluginRuntime.effective (les
    réglages centraux si le thermostat les suit).
    """

    def __init__(self, info: VThermInfo, settings: Settings, memory: Memory | None = None) -> None:
        super().__init__(info.uid, info.title, settings)
        # Mémoire de l'hystérésis : (conditions du calcul, valeur envoyée). Elle
        # est enregistrée dans le fichier (storage.py) pour survivre à un
        # rechargement du plugin ou à un redémarrage de HA.
        self.memory: Memory | None = memory
        # Dernière demande de VT : (valeur demandée, pas de régulation). Sert à
        # calculer un aperçu quand un réglage change.
        self.last_request: tuple[float, Any] | None = None
        # Valeur que VT envoie au climatiseur, d'après ce que le plugin sait.
        self.sent_value: float | None = None
        self.diagnostic = Diagnostic(STATUS_WAITING)
        self._last_logged: float | None = None
        self._warned: str | None = None  # dernier avertissement écrit (pour ne pas le répéter)

    # --- capteur de diagnostic -------------------------------------------

    def publish(self, diagnostic: Diagnostic) -> None:
        """Mémorise le dernier diagnostic et prévient les entités s'il a changé."""
        if diagnostic == self.diagnostic:
            return
        self.diagnostic = diagnostic
        self.notify()

    # --- journal -----------------------------------------------------------

    def warn_once(self, code: str, message: str, *args: Any) -> None:
        """Écrit un avertissement, mais pas deux fois de suite le même."""
        if self._warned != code:
            self._warned = code
            _LOGGER.warning(message, *args)

    def clear_warning(self) -> None:
        """Le problème signalé a disparu : on pourra le signaler à nouveau."""
        self._warned = None

    def log_result(self, diagnostic: Diagnostic) -> None:
        """Journal : niveau INFO quand la valeur envoyée change, DEBUG sinon."""
        details = diagnostic.details
        level = logging.INFO if diagnostic.value != self._last_logged else logging.DEBUG
        self._last_logged = diagnostic.value
        _LOGGER.log(
            level,
            "%s : %s, consigne %s, VT demande %s, extérieur %s °C (%s), intérieur %s, "
            "écart %s → courbe %s × facteur %s = décalage %s → %s avant arrondi → %s "
            "(pas %s, gardé par l'hystérésis : %s)",
            self.name,
            details.get(ATTR_HVAC_MODE),
            details.get(ATTR_VTHERM_SETPOINT),
            details.get(ATTR_VTHERM_REQUEST),
            details.get(ATTR_OUTDOOR),
            details.get(ATTR_OUTDOOR_SOURCE),
            details.get(ATTR_INDOOR),
            details.get(ATTR_GAP),
            details.get(ATTR_CURVE_OFFSET),
            details.get(ATTR_INDOOR_FACTOR),
            details.get(ATTR_OFFSET),
            details.get(ATTR_UNROUNDED),
            diagnostic.value,
            details.get(ATTR_STEP),
            "oui" if details.get(ATTR_HELD) else "non",
        )


# Une « fabrique d'entités » : la fonction qu'une plateforme (number, switch...)
# fournit pour créer ses entités pour un ensemble de réglages donné. L'appareil
# est celui du VTherm, ou None pour les réglages centraux (les entités
# décrivent alors elles-mêmes leur appareil, créé par le plugin).
EntityBuilder = Callable[["PluginRuntime", SettingsTarget, "dr.DeviceEntry"], "list[Entity]"]


# ---------------------------------------------------------------------------
# La mémoire du plugin
# ---------------------------------------------------------------------------


class PluginRuntime:
    """Tout ce que le plugin garde en mémoire pendant que HA tourne.

    Il n'y en a qu'un (le plugin n'accepte qu'une entrée de configuration). Il
    est créé au chargement du plugin et rangé dans hass.data[DOMAIN].
    """

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, store: SettingsStore) -> None:
        self.hass = hass
        self.entry_id = entry.entry_id
        # Le fichier des réglages (storage.py), déjà lu.
        self.store = store
        # False tant que le chargement n'est pas terminé : pendant ce temps le
        # plugin ne modifie aucune consigne.
        self.ready = False
        # True pendant le déchargement : plus aucune entité n'est créée.
        self.closing = False
        self.outdoor_sensor: str | None = None
        self.forced_outdoor: float | None = None
        # Les réglages centraux, et ceux de chaque thermostat.
        self.central = CentralTarget(store.get_central())
        self._central_entities_added = False
        # Synchronisation prévue une seconde plus tard (voir _sync_later).
        self._cancel_sync_later: Callable[[], None] | None = None
        # True dès que ces entités sont inscrites au registre de HA (leur
        # inscription prend un instant après leur création).
        self._central_registered = False
        # Les entités des réglages centraux inscrites au registre de HA.
        self._central_entity_ids: set[str] = set()
        # Protection contre une synchronisation lancée pendant une autre.
        self._syncing = False
        self._sync_again = False
        self.thermostats: dict[str, ThermostatRuntime] = {}
        # Pour chaque plateforme : la fonction HA qui ajoute des entités, et la
        # fabrique d'entités de la plateforme.
        self._platforms: dict[Platform, tuple[AddEntitiesCallback, EntityBuilder]] = {}
        # Thermostats dont un réglage a changé, en attente d'un nouvel envoi.
        self._pending: set[str] = set()
        self._cancel_pending: Callable[[], None] | None = None
        # Vérification programmée après le démarrage de HA (voir
        # async_schedule_attach_check), et de quoi l'annuler.
        self._cancel_attach_check: Callable[[], None] | None = None
        self.load_options(entry)

    # --- réglages effectifs --------------------------------------------------

    def effective(self, thermostat_runtime: ThermostatRuntime) -> Settings:
        """Les réglages qui servent au calcul pour ce thermostat.

        Les réglages centraux s'il les suit (avec ses deux interrupteurs
        propres), sinon les siens.
        """
        own = thermostat_runtime.settings
        return own.with_central(self.central.settings) if own.use_central else own

    def target(self, uid: str) -> SettingsTarget | None:
        """Les réglages centraux (uid = CENTRAL_UID) ou ceux d'un thermostat."""
        if uid == CENTRAL_UID:
            return self.central
        return self.thermostats.get(uid)

    # --- options de l'écran de configuration -------------------------------

    def load_options(self, entry: ConfigEntry) -> None:
        """Lit les réglages communs (température extérieure).

        Si la nouvelle source de température change le calcul d'un thermostat,
        sa mémoire d'hystérésis est effacée, pour que le changement soit appliqué
        tel quel (voir _forget_memory_if_changed).
        """
        before = {uid: self._unrounded_value(tr, self.effective(tr)) for uid, tr in self.thermostats.items()}
        conf = {**entry.data, **entry.options}
        sensor = conf.get(CONF_OUTDOOR_SENSOR)
        self.outdoor_sensor = sensor if isinstance(sensor, str) and sensor else None
        # En °C (voir units.py), converti dans l'unité de HA à l'utilisation.
        self.forced_outdoor = as_number(conf.get(CONF_FORCED_OUTDOOR))
        for uid, thermostat_runtime in self.thermostats.items():
            self._forget_memory_if_changed(thermostat_runtime, before[uid], self.effective(thermostat_runtime))
        if self.forced_outdoor is not None:
            _LOGGER.warning(
                "Température extérieure imposée à %s °C pour tous les thermostats (mode test). "
                "Vide le champ dans la configuration du plugin pour revenir au capteur.",
                self.forced_outdoor,
            )

    def outdoor_temperature(self, thermostat: Any) -> tuple[float | None, str | None]:
        """Température extérieure à utiliser, et sa provenance.

        Ordre de priorité :
        1. la valeur imposée dans la configuration du plugin (test) ;
        2. l'entité choisie dans la configuration du plugin ;
        3. la température extérieure connue du VTherm (son propre capteur).
        """
        if self.forced_outdoor is not None:
            # Enregistrée en °C ; VT travaille dans l'unité de Home Assistant.
            return temperature_from_celsius(self.hass, self.forced_outdoor), SOURCE_FORCED
        if self.outdoor_sensor:
            value = read_temperature(self.hass, self.outdoor_sensor)
            if value is not None:
                return value, self.outdoor_sensor
        value = as_number(getattr(thermostat, "current_outdoor_temperature", None))
        if value is not None:
            return value, SOURCE_VTHERM
        return None, None

    # --- création et suppression des entités -------------------------------

    @callback
    def register_platform(self, platform: Platform, add_entities: AddEntitiesCallback, builder: EntityBuilder) -> None:
        """Appelé par chaque plateforme (number.py...) lors de son chargement."""
        self._platforms[platform] = (add_entities, builder)
        self.async_sync_thermostats()

    @callback
    def async_sync_thermostats(self) -> None:
        """Met les entités du plugin en accord avec la liste des VTherm.

        - crée les entités des VTherm over_climate qui n'en ont pas encore ;
        - supprime les entités (et les réglages enregistrés) des VTherm qui
          n'existent plus.
        Peut être appelée autant de fois que l'on veut : elle ne fait que ce qui
        manque.
        """
        if self.closing or len(self._platforms) < len(PLATFORMS):
            return  # déchargement en cours, ou plateformes pas toutes chargées
        if self._syncing:
            # Appelée de nouveau pendant qu'elle tourne (une suppression ou une
            # création qu'elle fait prévient aussitôt le plugin) : on refera un
            # tour à la fin, plutôt que de tout mélanger.
            self._sync_again = True
            return
        self._syncing = True
        try:
            self._sync_again = True
            while self._sync_again:
                self._sync_again = False
                self._sync_once()
        finally:
            self._syncing = False

    @callback
    def _sync_once(self) -> None:
        """Un tour de async_sync_thermostats."""
        known = known_vtherms(self.hass)
        self._remove_orphans(known)

        self._sync_central_entities()

        device_registry = dr.async_get(self.hass)
        for uid, info in known.items():
            if uid in self.thermostats or info.disabled:
                continue
            device = device_registry.async_get(info.device_id)
            if device is None:
                continue
            if not self.store.has(uid):
                # Nouveau VTherm : il démarre avec les réglages par défaut,
                # enregistrés tout de suite.
                self.store.set(uid, Settings())
            thermostat_runtime = ThermostatRuntime(info, self.store.get(uid, Settings()), self.store.get_memory(uid))
            self.thermostats[uid] = thermostat_runtime
            for add_entities, builder in self._platforms.values():
                add_entities(builder(self, thermostat_runtime, device))
            _LOGGER.info("%s : entités de la courbe de consigne ajoutées", info.title)

    def _central_device(self) -> dr.DeviceEntry:
        """L'appareil des réglages centraux.

        Celui de la configuration centrale de VT s'il existe ; sinon un appareil
        du plugin, « Courbe de consigne – réglages centraux » (créé s'il manque).
        """
        device = vt_central_device(self.hass)
        if device is not None:
            return device
        return dr.async_get(self.hass).async_get_or_create(config_entry_id=self.entry_id, **central_device_info())

    def _central_registry_entries(self) -> list[er.RegistryEntry]:
        """Les entités des réglages centraux connues du registre de HA."""
        registry = er.async_get(self.hass)
        return [
            entry
            for entry in er.async_entries_for_config_entry(registry, self.entry_id)
            if uid_from_unique_id(entry.unique_id) == CENTRAL_UID
        ]

    @callback
    def _sync_central_entities(self) -> None:
        """Crée les entités des réglages centraux, et les garde sur le bon appareil.

        - première fois : création, sur l'appareil de la configuration centrale
          de VT, ou sur celui du plugin s'il n'y en a pas ;
        - configuration centrale de VT créée ou supprimée ensuite : les entités
          changent d'appareil (même identifiant, donc même historique et mêmes
          noms personnalisés ; les réglages sont enregistrés à part) ;
        - si HA a supprimé ces entités avec l'appareil de VT, elles sont recréées
          sur celui du plugin.
        L'appareil du plugin est supprimé quand il n'a plus d'entité.
        """
        device = self._central_device()
        entries = self._central_registry_entries()
        self._central_entity_ids = {entry.entity_id for entry in entries}
        registered = bool(entries)
        # Recréées seulement si elles ont été inscrites puis supprimées par HA
        # (pas pendant leur inscription, qui suit de peu leur création).
        removed_by_ha = self._central_registered and not registered
        self._central_registered = registered
        if not self._central_entities_added or removed_by_ha:
            self._central_entities_added = True
            self._central_registered = False
            for add_entities, builder in self._platforms.values():
                add_entities(builder(self, self.central, device))
        elif any(entry.device_id != device.id for entry in entries):
            # Nouvel appareil, ou appareil supprimé (HA a alors retiré le lien).
            registry = er.async_get(self.hass)
            for entry in entries:
                if entry.device_id != device.id:
                    registry.async_update_entity(entry.entity_id, device_id=device.id)
            _LOGGER.info("Réglages centraux de la courbe de consigne déplacés sur l'appareil « %s »", device.name)
        self._remove_empty_plugin_device(device.id)

    @callback
    def _remove_empty_plugin_device(self, used_device_id: str) -> None:
        """Supprime l'appareil des réglages centraux du plugin s'il ne sert plus."""
        device_registry = dr.async_get(self.hass)
        own = device_registry.async_get_device_by_identifier((DOMAIN, CENTRAL_UID), self.entry_id)
        if own is None or own.id == used_device_id:
            return
        if er.async_entries_for_device(er.async_get(self.hass), own.id, include_disabled_entities=True):
            return
        device_registry.async_remove_device(own.id)

    def _remove_orphans(self, known: Mapping[str, VThermInfo]) -> None:
        """Fait le ménage pour les VTherm que le plugin ne gère plus.

        - Les entités sont supprimées dès que le VTherm n'est plus géré : VTherm
          supprimé, ou passé en régulation par vanne (le plugin n'aurait plus
          d'effet sur lui).
        - Les réglages enregistrés ne sont supprimés que si le VTherm lui-même
          n'existe plus. Un VTherm repassé de la régulation par vanne à un autre
          mode retrouve ainsi ses réglages.
        """
        registry = er.async_get(self.hass)
        for registry_entry in er.async_entries_for_config_entry(registry, self.entry_id):
            uid = uid_from_unique_id(registry_entry.unique_id)
            if uid is not None and uid != CENTRAL_UID and uid not in known:
                _LOGGER.info("Suppression de %s : son VTherm n'est plus géré par le plugin", registry_entry.entity_id)
                registry.async_remove(registry_entry.entity_id)
        existing_vtherms = {entry.entry_id for entry in self.hass.config_entries.async_entries(VT_DOMAIN)}
        for uid in self.store.uids():
            if uid not in existing_vtherms:
                self.store.remove(uid)
        # La mémoire de calcul des VTherm qui ne sont plus gérés, ou dont
        # l'entrée de VT est désactivée : ils n'apparaissent plus sur le tableau
        # de bord. Leurs réglages restent enregistrés ; réactivé, le VTherm
        # repart de ces réglages (voir _sync_once).
        for uid in [uid for uid in self.thermostats if uid not in known or known[uid].disabled]:
            del self.thermostats[uid]
            self._pending.discard(uid)

    @callback
    def async_handle_registry_event(self, event: Event[er.EventEntityRegistryUpdatedData]) -> None:
        """Réagit à l'ajout, à la modification ou à la suppression d'une entité.

        - une entité climate : un VTherm créé ou supprimé ajoute ou retire son
          entité climate dans le registre ;
        - une entité des réglages centraux supprimée par HA : c'est ce qui se
          passe quand on supprime la configuration centrale de VT (HA supprime
          les entités de son appareil). On les recrée alors sur l'appareil du
          plugin, une seconde plus tard, quand HA a fini de les retirer.
        """
        entity_id = event.data["entity_id"]
        action = event.data["action"]
        if entity_id.startswith(f"{CLIMATE_DOMAIN}."):
            self.async_sync_thermostats()
            return
        if action == "create":
            entry = er.async_get(self.hass).async_get(entity_id)
            if entry is not None and entry.config_entry_id == self.entry_id and uid_from_unique_id(entry.unique_id) == CENTRAL_UID:
                self._central_entity_ids.add(entity_id)
        elif action == "remove" and entity_id in self._central_entity_ids:
            self._central_entity_ids.discard(entity_id)
            if not self._central_entity_ids and not self.closing:
                self._sync_later()

    @callback
    def _sync_later(self) -> None:
        """Synchronise dans une seconde (une seule fois, même si on le demande plusieurs fois)."""
        if self._cancel_sync_later is not None:
            return

        @callback
        def _run(_now: Any) -> None:
            self._cancel_sync_later = None
            self.async_sync_thermostats()

        self._cancel_sync_later = async_call_later(self.hass, 1, _run)

    @callback
    def async_handle_device_event(self, event: Event[dr.EventDeviceRegistryUpdatedData]) -> None:
        """Réagit à la création ou à la suppression d'un appareil.

        C'est peut-être la configuration centrale de VT : les réglages centraux
        du plugin changent alors d'appareil. Pour une suppression, on attend une
        seconde que HA ait fini de défaire les liens vers cet appareil.
        """
        action = event.data["action"]
        if action == "create":
            self.async_sync_thermostats()
        elif action == "remove" and not self.closing:
            self._sync_later()

    # --- modification d'un réglage par l'utilisateur -----------------------

    @callback
    def async_change_settings(self, target: SettingsTarget, changes: Mapping[str, Any]) -> None:
        """Applique des réglages modifiés (par une entité ou par le tableau de bord).

        Les modifications sont vérifiées ensemble (changes.apply_changes) : si
        l'une est refusée, ChangeError est levée et rien n'est modifié.

        Ensuite : les réglages sont enregistrés dans le fichier, les entités et
        le capteur de diagnostic montrent tout de suite le nouveau calcul, et la
        consigne est renvoyée au climatiseur APPLY_DELAY_SEC secondes après la
        dernière modification. Pour les réglages centraux, cela concerne tous
        les thermostats qui les suivent.

        Si une modification change la valeur avant arrondi d'un thermostat, sa
        mémoire de l'hystérésis est effacée : le changement voulu par
        l'utilisateur s'applique tel quel, sans être retenu par l'hystérésis.
        Un réglage sans effet sur le calcul (le gain d'une correction intérieure
        éteinte, l'hystérésis elle-même...) garde la mémoire et ne déplace donc
        pas une valeur gardée. Si le calcul est impossible à ce moment-là
        (VTherm arrêté...), on ne peut pas savoir : la mémoire est effacée par
        prudence.
        """
        if isinstance(target, CentralTarget):
            new = apply_changes(target.settings, changes, central=True)
            affected = [tr for tr in self.thermostats.values() if tr.settings.use_central]
            before = {tr.uid: self._unrounded_value(tr, self.effective(tr)) for tr in affected}
            target.settings = new
            self.store.set_central(new)
            for tr in affected:
                self._forget_memory_if_changed(tr, before[tr.uid], self.effective(tr))
            target.notify()
            if affected:
                self.async_request_update([tr.uid for tr in affected])
            return

        if not isinstance(target, ThermostatRuntime):
            return
        new = apply_changes(target.settings, changes, central=False, central_settings=self.central.settings)
        before_value = self._unrounded_value(target, self.effective(target))
        target.settings = new
        self._forget_memory_if_changed(target, before_value, self.effective(target))
        self.store.set(target.uid, new)
        target.notify()
        self.async_request_update([target.uid])

    def _unrounded_value(self, thermostat_runtime: ThermostatRuntime, settings: Settings) -> float | None:
        """Valeur avant arrondi avec ces réglages, pour la dernière demande de VT.

        None si on ne peut pas la calculer (pas encore de demande de VT, VTherm
        arrêté, pas de température extérieure, courbe invalide...).
        """
        thermostat = find_vtherm_entity(self.hass, thermostat_runtime.uid)
        if thermostat is None or thermostat_runtime.last_request is None:
            return None
        requested, regulation_step = thermostat_runtime.last_request
        prepared = self._prepare(thermostat, requested, regulation_step)
        if isinstance(prepared, Diagnostic):
            return None
        try:
            return compute(settings, prepared[0]).unrounded
        except CurveError:
            return None

    def _forget_memory_if_changed(
        self, thermostat_runtime: ThermostatRuntime, before: float | None, settings: Settings
    ) -> None:
        """Efface la mémoire de l'hystérésis si la valeur avant arrondi a changé.

        Si l'une des deux valeurs n'a pas pu être calculée (VTherm arrêté, pas
        encore de demande de VT depuis le chargement, pas de température
        extérieure...), on ne sait pas si le réglage change le calcul : on efface
        la mémoire. Au pire, le calcul suivant repart d'un arrondi simple ; sinon
        un réglage modifié pendant l'arrêt du VTherm pourrait rester sans effet
        au redémarrage, retenu par l'hystérésis.
        """
        after = self._unrounded_value(thermostat_runtime, settings)
        unchanged = before is not None and after is not None and math.isclose(before, after, abs_tol=1e-9)
        if not unchanged:
            self._forget_memory(thermostat_runtime)

    def _forget_memory(self, thermostat_runtime: ThermostatRuntime) -> None:
        """Efface la mémoire de l'hystérésis (le prochain calcul fera un arrondi simple)."""
        if thermostat_runtime.memory is not None:
            thermostat_runtime.memory = None
            self.store.set_memory(thermostat_runtime.uid, None)

    # --- le calcul demandé par VT ------------------------------------------

    def adjust(
        self,
        uid: str,
        thermostat: Any,
        desired: Any,
        regulation_step: Any,
        command_cause: str | None,
    ) -> float | None:
        """Valeur à envoyer au climatiseur, ou None pour laisser celle de VT.

        Appelé par le gestionnaire (manager.py) à chaque fois que VT calcule la
        consigne à envoyer.
        """
        thermostat_runtime = self.thermostats.get(uid)
        if not self.ready or thermostat_runtime is None:
            return None
        requested = as_number(desired)
        if requested is not None:
            thermostat_runtime.last_request = (requested, regulation_step)

        # VT recopie un changement fait sur l'appareil : on n'y touche pas.
        # La mémoire de l'hystérésis ne correspond plus à ce qu'a le climatiseur :
        # on l'efface.
        if command_cause == VT_CAUSE_UNDERLYING_TRACKING:
            self._forget_memory(thermostat_runtime)
            thermostat_runtime.sent_value = self._received(thermostat, requested, regulation_step, None, Diagnostic(STATUS_DEVICE_CHANGE))
            thermostat_runtime.publish(
                Diagnostic(STATUS_DEVICE_CHANGE, details={ATTR_VTHERM_REQUEST: requested})
            )
            return None

        returned, diagnostic = self.evaluate(thermostat_runtime, thermostat, requested, regulation_step, commit=True)
        if returned is None:
            # Pas de courbe cette fois (pas de température extérieure, courbe
            # invalide...) : VT envoie sa propre valeur. La mémoire de
            # l'hystérésis ne correspond plus à ce qu'a le climatiseur.
            self._forget_memory(thermostat_runtime)
        self._report(thermostat_runtime, diagnostic)
        thermostat_runtime.sent_value = self._received(thermostat, requested, regulation_step, returned, diagnostic)
        thermostat_runtime.publish(diagnostic)
        return returned

    def _received(
        self,
        thermostat: Any,
        requested: float | None,
        regulation_step: Any,
        returned: float | None,
        diagnostic: Diagnostic,
    ) -> float | None:
        """La valeur que le climatiseur reçoit après ce calcul.

        Avec la courbe : celle du capteur de diagnostic. Sans (plugin désactivé,
        VTherm arrêté...) : la valeur de VT, après ses propres arrondis.
        """
        if returned is not None:
            return diagnostic.value
        if requested is None:
            return None
        path, _source = read_send_path(self.hass, thermostat, regulation_step)
        return vt_send_transform(requested, path)

    def evaluate(
        self,
        thermostat_runtime: ThermostatRuntime,
        thermostat: Any,
        requested: float | None,
        regulation_step: Any,
        *,
        commit: bool,
    ) -> tuple[float | None, Diagnostic]:
        """Fait le calcul et prépare le diagnostic.

        commit=True : calcul réel (demandé par VT), la mémoire de l'hystérésis
        est mise à jour. commit=False : simple aperçu, rien n'est mémorisé.
        Renvoie (valeur à rendre à VT ou None, diagnostic). La valeur rendue à VT
        et celle que reçoit le climatiseur (diagnostic.value) sont presque
        toujours identiques ; elles ne diffèrent que si VT doit encore la
        transformer (voir algorithm.compute).
        """
        settings = self.effective(thermostat_runtime)
        if not settings.enabled:
            return None, Diagnostic(STATUS_DISABLED)
        prepared = self._prepare(thermostat, requested, regulation_step)
        if isinstance(prepared, Diagnostic):
            return None, prepared
        inputs, details, step_source = prepared
        details[ATTR_CURVE_TYPE] = settings.curve_type
        details[ATTR_USE_CENTRAL] = settings.use_central

        # L'hystérésis ne s'applique que si les conditions n'ont pas changé
        # depuis le calcul précédent : même mode, même demande de VT, même
        # consigne, mêmes pas et mêmes bornes du climatiseur. Sinon on repart
        # d'un arrondi simple, pour qu'un changement voulu (nouvelle consigne,
        # changement de mode...) passe tout de suite.
        path = inputs.path
        conditions = memory_conditions(inputs)
        memory = thermostat_runtime.memory
        previous = memory[1] if memory is not None and memory[0] == conditions else None

        try:
            result = compute(settings, inputs, previous)
        except CurveError as err:
            details[ATTR_CURVE_ERROR] = err.code
            if err.formula_error is not None and err.formula_error.position is not None:
                details[ATTR_CURVE_ERROR_POSITION] = err.formula_error.position
            return None, Diagnostic(STATUS_INVALID_CURVE, details=details)

        if commit and (conditions, result.value) != memory:
            thermostat_runtime.memory = (conditions, result.value)
            self.store.set_memory(thermostat_runtime.uid, thermostat_runtime.memory)

        details.update(
            {
                ATTR_GAP: round(result.gap, 2),
                ATTR_CURVE_OFFSET: round(result.curve_offset, 3),
                ATTR_INDOOR_FACTOR: round(result.indoor_factor, 3),
                ATTR_OFFSET: round(result.offset, 3),
                ATTR_UNROUNDED: round(result.unrounded, 3),
                ATTR_STEP: displayed_step(path),
                ATTR_VT_STEP: path.regulation_step,
                # Correction ajoutée par VT après le plugin (option « utiliser la
                # température interne de l'appareil ») ; None si désactivée.
                ATTR_DEVICE_OFFSET: round(path.device_offset, 2) if path.device_offset else None,
                ATTR_STEP_SOURCE: step_source,
                ATTR_HELD: result.held_by_hysteresis,
            }
        )
        self._check_other_devices(thermostat_runtime, thermostat, regulation_step, result.returned, details)
        return result.returned, Diagnostic(STATUS_OK, result.received, details)

    def _check_other_devices(
        self,
        thermostat_runtime: ThermostatRuntime,
        thermostat: Any,
        regulation_step: Any,
        returned: float,
        details: dict[str, Any],
    ) -> None:
        """Plusieurs climatiseurs : la valeur que reçoit chacun, et un avertissement s'ils diffèrent.

        Le plugin choisit sa valeur pour le premier climatiseur. VT la
        transforme ensuite pour chacun, avec son pas et sa plage : des
        climatiseurs différents peuvent donc recevoir des valeurs différentes.
        """
        paths = read_send_paths(self.hass, thermostat, regulation_step)
        if len(paths) < 2:
            return
        sent = {entity_id: vt_send_transform(returned, path) for entity_id, path in paths}
        details[ATTR_SENT_PER_DEVICE] = sent
        if len({round(value, 6) for value in sent.values()}) > 1:
            thermostat_runtime.warn_once(
                "devices_differ",
                "%s : les climatiseurs n'ont pas les mêmes pas ou la même plage de consigne ; "
                "le plugin choisit sa valeur pour %s, et ils reçoivent %s",
                thermostat_runtime.name,
                paths[0][0],
                sent,
            )

    def _prepare(
        self, thermostat: Any, requested: float | None, regulation_step: Any
    ) -> tuple[Inputs, dict[str, Any], str] | Diagnostic:
        """Rassemble les données d'entrée du calcul, lues dans VT et dans HA.

        Renvoie (données d'entrée, attributs du capteur, provenance du pas), ou
        un Diagnostic qui explique pourquoi le calcul n'est pas possible.
        """
        mode = hvac_mode_name(getattr(thermostat, "vtherm_hvac_mode", None))
        if mode not in (HEAT, COOL):
            return Diagnostic(STATUS_NOT_HEAT_COOL, details={ATTR_HVAC_MODE: mode or None})

        setpoint = as_number(getattr(thermostat, "target_temperature", None))
        if requested is None or setpoint is None:
            return Diagnostic(STATUS_WAITING)

        outdoor, source = self.outdoor_temperature(thermostat)
        indoor = as_number(getattr(thermostat, "current_temperature", None))
        details: dict[str, Any] = {
            ATTR_HVAC_MODE: mode,
            ATTR_VTHERM_SETPOINT: setpoint,
            ATTR_VTHERM_REQUEST: requested,
            ATTR_OUTDOOR: outdoor,
            ATTR_OUTDOOR_SOURCE: source,
            ATTR_INDOOR: indoor,
        }
        if outdoor is None:
            return Diagnostic(STATUS_NO_OUTDOOR, details=details)

        path, step_source = read_send_path(self.hass, thermostat, regulation_step)
        inputs = Inputs(
            mode=mode,
            requested=requested,
            setpoint=setpoint,
            outdoor=outdoor,
            indoor=indoor,
            path=path,
            min_temp=as_number(getattr(thermostat, "min_temp", None)),
            max_temp=as_number(getattr(thermostat, "max_temp", None)),
            scale=temperature_scale(self.hass),
        )
        return inputs, details, step_source

    def _report(self, thermostat_runtime: ThermostatRuntime, diagnostic: Diagnostic) -> None:
        """Écrit le résultat dans le journal (et les problèmes une seule fois)."""
        if diagnostic.status == STATUS_NO_OUTDOOR:
            thermostat_runtime.warn_once(
                STATUS_NO_OUTDOOR,
                "%s : aucune température extérieure disponible, la consigne n'est pas modifiée. "
                "Choisis une entité dans la configuration du plugin ou un capteur extérieur dans le VTherm.",
                thermostat_runtime.name,
            )
            return
        if diagnostic.status == STATUS_INVALID_CURVE:
            thermostat_runtime.warn_once(
                STATUS_INVALID_CURVE,
                "%s : la courbe ne peut pas être calculée (%s), la consigne n'est pas modifiée.",
                thermostat_runtime.name,
                diagnostic.details.get(ATTR_CURVE_ERROR),
            )
            return
        if diagnostic.status == STATUS_OK:
            thermostat_runtime.clear_warning()
            thermostat_runtime.log_result(diagnostic)

    def refresh(self, uid: str, thermostat: Any) -> None:
        """Appelé à chaque cycle de VT : tient le capteur de diagnostic à jour.

        Quand le VTherm est arrêté (ou en ventilation, déshumidification...), VT
        ne demande plus de calcul ; sans cela, le capteur garderait la dernière
        valeur calculée alors qu'elle ne s'applique plus.
        """
        thermostat_runtime = self.thermostats.get(uid)
        if thermostat_runtime is None:
            return
        if not thermostat_runtime.settings.enabled:
            thermostat_runtime.publish(Diagnostic(STATUS_DISABLED))
            return
        mode = hvac_mode_name(getattr(thermostat, "vtherm_hvac_mode", None))
        if mode not in (HEAT, COOL):
            thermostat_runtime.publish(Diagnostic(STATUS_NOT_HEAT_COOL, details={ATTR_HVAC_MODE: mode or None}))

    # --- appliquer un réglage modifié --------------------------------------

    @callback
    def async_request_update(self, uids: Iterable[str] | None = None) -> None:
        """Demande un nouvel envoi de consigne après une modification.

        - le capteur de diagnostic montre tout de suite le nouveau calcul ;
        - l'envoi au climatiseur a lieu APPLY_DELAY_SEC secondes après la
          DERNIÈRE demande (chaque demande relance le délai).
        uids=None : tous les thermostats (modification de la configuration du
        plugin).
        """
        targets = list(self.thermostats if uids is None else uids)
        for uid in targets:
            self._publish_preview(uid)
        self._pending.update(targets)
        if self._cancel_pending is not None:
            self._cancel_pending()
        self._cancel_pending = async_call_later(self.hass, APPLY_DELAY_SEC, self._async_apply_pending)

    def _publish_preview(self, uid: str) -> None:
        """Met le capteur de diagnostic à jour avec un aperçu du nouveau calcul."""
        thermostat_runtime = self.thermostats.get(uid)
        thermostat = find_vtherm_entity(self.hass, uid)
        if thermostat_runtime is None or thermostat is None or thermostat_runtime.last_request is None:
            return
        requested, regulation_step = thermostat_runtime.last_request
        _value, diagnostic = self.evaluate(thermostat_runtime, thermostat, requested, regulation_step, commit=False)
        thermostat_runtime.publish(diagnostic)

    async def _async_apply_pending(self, _now: Any) -> None:
        """Exécuté APPLY_DELAY_SEC secondes après la dernière demande."""
        self._cancel_pending = None
        uids, self._pending = self._pending, set()
        for uid in uids:
            await self.async_apply_now(uid)

    async def async_apply_now(self, uid: str) -> None:
        """Fait renvoyer la consigne par VT si le plugin la modifie autrement.

        On calcule un aperçu avec la dernière demande de VT. Si la valeur à
        envoyer change, on demande à VT de relancer son calcul en mode forcé
        (sinon VT attendrait la fin de sa période de régulation). Si rien ne
        change, on n'envoie rien : pas d'ordre inutile au climatiseur.
        """
        thermostat_runtime = self.thermostats.get(uid)
        thermostat = find_vtherm_entity(self.hass, uid)
        if not self.ready or thermostat_runtime is None or thermostat is None:
            return

        if thermostat_runtime.last_request is None:
            # Aucun calcul depuis le chargement du plugin : on ne sait pas ce que
            # VT envoie. On le laisse recalculer selon ses propres règles.
            await async_ask_vtherm_to_recalculate(thermostat, thermostat_runtime.name, force=False)
            return

        requested, regulation_step = thermostat_runtime.last_request
        returned, diagnostic = self.evaluate(thermostat_runtime, thermostat, requested, regulation_step, commit=False)
        thermostat_runtime.publish(diagnostic)
        # Ce que le climatiseur recevrait avec les nouveaux réglages, comparé à
        # ce qu'il a reçu la dernière fois.
        expected = self._received(thermostat, requested, regulation_step, returned, diagnostic)
        before = thermostat_runtime.sent_value
        if before is not None and expected is not None and math.isclose(before, expected, abs_tol=_SAME_VALUE_TOLERANCE):
            return
        await async_ask_vtherm_to_recalculate(thermostat, thermostat_runtime.name, force=True)
        if not thermostat_runtime.settings.enabled:
            # Plugin désactivé pour ce thermostat : VT ne l'appelle plus et
            # envoie sa propre valeur.
            thermostat_runtime.sent_value = expected

    async def async_recalculate_all(self, *, force: bool) -> None:
        """Demande à chaque VTherm de recalculer sa consigne.

        Utilisé quand le plugin est chargé alors que HA tourne déjà :
        - premier ajout du plugin (force=True) : la courbe s'applique tout de
          suite ;
        - simple rechargement (force=False) : VT renvoie la consigne seulement si
          elle change, et à son rythme. Comme les réglages et la mémoire de
          l'hystérésis sont relus dans le fichier, rien n'est envoyé.
        Exception : si VT a calculé une consigne pendant le rechargement (le
        plugin était absent une fraction de seconde), il a envoyé sa valeur
        sans la courbe. On le détecte (voir _sent_without_curve) et on fait
        alors renvoyer la bonne valeur tout de suite, sans attendre la fin de
        la période de régulation de VT.
        """
        for uid, thermostat_runtime in list(self.thermostats.items()):
            thermostat = find_vtherm_entity(self.hass, uid)
            if thermostat is None:
                continue
            # VT rattache le gestionnaire du plugin aux thermostats déjà démarrés
            # un peu plus tard (dans une tâche à part). On le fait rattacher tout
            # de suite pour que le calcul ci-dessous l'utilise déjà. Sans effet
            # si le gestionnaire est déjà là.
            attach = getattr(thermostat, "async_start_new_external_managers", None)
            if callable(attach):
                try:
                    await attach()
                except Exception:  # noqa: BLE001 - VT réessaiera de lui-même
                    _LOGGER.debug("%s : rattachement immédiat impossible", thermostat_runtime.name, exc_info=True)
            force_this = force or self._sent_without_curve(thermostat_runtime, thermostat)
            await async_ask_vtherm_to_recalculate(thermostat, thermostat_runtime.name, force=force_this)

    def _sent_without_curve(self, thermostat_runtime: ThermostatRuntime, thermostat: Any) -> bool:
        """True si VT a envoyé autre chose que la dernière valeur du plugin.

        La mémoire de l'hystérésis (relue dans le fichier) contient la dernière
        valeur reçue par le climatiseur et les pas et bornes de ce calcul. VT
        garde de son côté la dernière valeur qu'il a calculée
        (regulated_target_temp, après le plugin s'il était là). Si VT a calculé
        pendant que le plugin était absent, les deux ne correspondent plus.
        """
        memory = thermostat_runtime.memory
        if memory is None or not thermostat_runtime.settings.enabled:
            return False
        if hvac_mode_name(getattr(thermostat, "vtherm_hvac_mode", None)) not in (HEAT, COOL):
            return False  # VTherm arrêté : rien à renvoyer
        last_vt_value = as_number(getattr(thermostat, "regulated_target_temp", None))
        if last_vt_value is None:
            return False
        conditions, value = memory
        received = vt_send_transform(last_vt_value, path_from_conditions(conditions))
        if math.isclose(received, value, abs_tol=_SAME_VALUE_TOLERANCE):
            return False
        _LOGGER.info(
            "%s : VT a envoyé %s pendant le rechargement du plugin, la courbe donne %s : nouvel envoi",
            thermostat_runtime.name,
            received,
            value,
        )
        return True

    # --- filet de sécurité au démarrage de HA ---------------------------------

    @callback
    def async_schedule_attach_check(self, _hass: HomeAssistant) -> None:
        """Programme une vérification ATTACH_CHECK_DELAY_SEC secondes plus tard.

        Appelée une fois HA démarré (voir __init__.py). VT attache le
        gestionnaire du plugin à chaque VTherm quand ce VTherm démarre, ou tout
        de suite s'il tourne déjà. Il reste une toute petite fenêtre : un VTherm
        en plein démarrage au moment exact où le plugin s'enregistre pourrait
        être oublié, et la courbe ne s'appliquerait qu'après un rechargement de
        ce VTherm. Cette vérification le rattache sans attendre.
        """
        if self.closing:
            return
        self._cancel_attach_check = async_call_later(self.hass, ATTACH_CHECK_DELAY_SEC, self._async_attach_check)

    async def _async_attach_check(self, _now: Any) -> None:
        """Rattache le gestionnaire aux VTherm qui ne l'ont pas (normalement aucun)."""
        self._cancel_attach_check = None
        if not self.ready:
            return
        for uid, thermostat_runtime in list(self.thermostats.items()):
            thermostat = find_vtherm_entity(self.hass, uid)
            # get_feature_manager et async_start_new_external_managers sont des
            # méthodes des thermostats de VT 12. On vérifie qu'elles existent,
            # pour ne jamais planter avec une autre version.
            get_manager = getattr(thermostat, "get_feature_manager", None)
            attach = getattr(thermostat, "async_start_new_external_managers", None)
            if not callable(get_manager) or not callable(attach):
                continue
            try:
                if get_manager(FACTORY_NAME) is not None:
                    continue  # le cas normal : déjà rattaché
                # VT crée le gestionnaire manquant (il ignore ceux qui existent).
                await attach()
                attached = get_manager(FACTORY_NAME) is not None
            except Exception:  # noqa: BLE001 - une erreur de VT ne doit pas casser le plugin
                _LOGGER.debug("%s : vérification du rattachement impossible", thermostat_runtime.name, exc_info=True)
                continue
            if attached:
                _LOGGER.info("%s : courbe de consigne rattachée en retard", thermostat_runtime.name)
                # VT recalcule à son rythme et applique alors la courbe.
                await async_ask_vtherm_to_recalculate(thermostat, thermostat_runtime.name, force=False)

    # --- données pour le tableau de bord (websocket_api.py) ------------------

    def snapshot(self) -> dict[str, Any]:
        """Tout ce que les écrans du tableau de bord affichent, en une fois.

        Les réglages et leurs limites sont donnés dans l'unité de Home
        Assistant (ils sont enregistrés en °C, voir units.py).
        """
        scale = temperature_scale(self.hass)
        thermostats: dict[str, Any] = {}
        for uid, tr in self.thermostats.items():
            diagnostic = tr.diagnostic
            thermostats[uid] = {
                "name": tr.name,
                "settings": record_to_display(asdict(tr.settings), scale),
                "effective": record_to_display(asdict(self.effective(tr)), scale),
                "diagnostic": {"value": diagnostic.value, "attributes": diagnostic.attributes()},
            }
        limits: dict[str, Any] = {}
        for p in NUMBER_PARAMS:
            low, high = to_display(p.field, p.minimum, scale), to_display(p.field, p.maximum, scale)
            limits[p.field] = {"min": min(low, high), "max": max(low, high), "step": display_step(p.field, p.step, scale), "unit": display_unit(self.hass, p.unit)}
        return {
            "central": record_to_display(shared_record(self.central.settings), scale),
            "thermostats": thermostats,
            "limits": limits,
            "curve_types": list(SELECT_PARAMS[0].options),
            "formula_help": help_catalog(),
            "outdoor": {
                "sensor": self.outdoor_sensor,
                "forced": temperature_from_celsius(self.hass, self.forced_outdoor) if self.forced_outdoor is not None else None,
            },
        }

    def preview(self, uid: str, changes: Mapping[str, Any]) -> dict[str, Any]:
        """La courbe que donneraient ces modifications, sans rien enregistrer.

        Sert au graphique du tableau de bord pendant que l'on modifie les
        réglages. Renvoie :
        - points : [écart, décalage] sur toute la plage affichée (décalage None
          là où une formule ne peut pas être calculée) ;
        - handles : les deux points de la courbe (droite et logistique) ;
        - markers : la situation actuelle de chaque thermostat concerné, avec
          ces réglages : écart, décalage de la courbe, facteur intérieur,
          décalage final, valeur arrondie envoyée (voir _preview_marker) ;
        - error : la modification serait refusée (et pourquoi) ;
        - warning : la formule ne se calcule pas pour certains écarts ;
        - formula : la formule qui serait enregistrée.

        Les modifications reçues et tout ce qui est renvoyé sont dans l'unité
        de Home Assistant ; la courbe, elle, est calculée en °C (voir units.py).
        """
        scale = temperature_scale(self.hass)
        target = self.target(uid)
        if target is None:
            return {"error": ChangeError("not_found").as_dict()}
        try:
            settings = apply_changes(
                target.settings,
                changes_from_display(changes, scale),
                central=target.is_central,
                central_settings=self.central.settings,
            )
        except ChangeError as err:
            return {"error": display_error(err, scale)}
        if not target.is_central and settings.use_central:
            settings = settings.with_central(self.central.settings)
        error = curve_change_error(settings)
        if error is not None:
            return {"error": display_error(error, scale)}
        curve = settings.curve()

        # Les thermostats concernés : celui-ci, ou tous ceux qui suivent les
        # réglages centraux.
        concerned = (
            [tr for tr in self.thermostats.values() if tr.settings.use_central]
            if target.is_central
            else [target]
        )
        # Les écarts du moment, ramenés en °C comme la courbe.
        gaps = [
            g / scale for g in (self._current_gap(tr) for tr in concerned if isinstance(tr, ThermostatRuntime)) if g is not None
        ]

        uses_points = settings.curve_type != CURVE_FORMULA
        interesting = [*gaps, *((settings.gap_1, settings.gap_2) if uses_points else ())]
        low = math.floor(min([-5.0, *interesting]) - 3)
        high = math.ceil(max([30.0, *interesting]) + 3)
        count = 160
        points: list[list[float | None]] = []
        warning: dict[str, Any] | None = None
        for index in range(count + 1):
            gap = low + (high - low) * index / count  # en °C
            try:
                points.append([round(gap * scale, 3), round(curve(gap) * scale, 4)])
            except CurveError as err:
                points.append([round(gap * scale, 3), None])
                if warning is None and err.formula_error is not None:
                    warning = {**err.formula_error.as_dict(), "gap": round(gap * scale, 2)}

        markers = []
        for tr in concerned:
            if not isinstance(tr, ThermostatRuntime):
                continue
            # Réglages de ce thermostat avec cet aperçu (son interrupteur à lui).
            marker = self._preview_marker(tr, replace(settings, enabled=tr.settings.enabled) if target.is_central else settings)
            if marker is not None:
                markers.append(marker)

        return {
            "points": points,
            "range": [round(low * scale, 3), round(high * scale, 3)],
            "max_offset": round(settings.max_offset * scale, 4),
            "curve_type": settings.curve_type,
            # La formule qui serait enregistrée : une formule incorrecte qui ne
            # sert pas est remplacée par la dernière valide (changes.py).
            "formula": settings.formula,
            "handles": [
                [round(settings.gap_1 * scale, 4), round(settings.offset_1 * scale, 4)],
                [round(settings.gap_2 * scale, 4), round(settings.offset_2 * scale, 4)],
            ]
            if uses_points
            else [],
            "markers": markers,
            "error": None,
            "warning": warning,
        }

    def _preview_marker(self, thermostat_runtime: ThermostatRuntime, settings: Settings) -> dict[str, Any] | None:
        """La situation d'un thermostat avec ces réglages, pour le graphique.

        On refait tout le calcul avec la dernière demande de VT : écart,
        décalage de la courbe, facteur de la correction intérieure, décalage
        final et valeur que recevrait le climatiseur (arrondie, avec la même
        mémoire de l'hystérésis que le vrai calcul). Rien n'est enregistré.
        Sans demande de VT pour l'instant, seul l'écart du dernier calcul est
        connu. None si l'écart n'est pas connu non plus.
        """
        base: dict[str, Any] = {"uid": thermostat_runtime.uid, "name": thermostat_runtime.name, "enabled": settings.enabled}
        thermostat = find_vtherm_entity(self.hass, thermostat_runtime.uid)
        prepared = (
            self._prepare(thermostat, *thermostat_runtime.last_request)
            if thermostat is not None and thermostat_runtime.last_request is not None
            else None
        )
        if prepared is None or isinstance(prepared, Diagnostic):
            gap = self._current_gap(thermostat_runtime)
            if gap is None:
                return None
            scale = temperature_scale(self.hass)
            try:
                offset: float | None = round(settings.curve()(gap / scale) * scale, 4)
            except CurveError:
                offset = None
            return {**base, "gap": round(gap, 2), "offset": offset}
        inputs = prepared[0]
        memory = thermostat_runtime.memory
        previous = memory[1] if memory is not None and memory[0] == memory_conditions(inputs) else None
        gap = gap_for(inputs.mode, inputs.setpoint, inputs.outdoor)
        details = {
            **base,
            "gap": round(gap, 2),
            "mode": inputs.mode,
            "setpoint": inputs.setpoint,
            "outdoor": inputs.outdoor,
            "indoor": inputs.indoor,
            "requested": inputs.requested,
        }
        try:
            result = compute(settings, inputs, previous)
        except CurveError:
            return {**details, "offset": None}
        return {
            **details,
            "offset": round(result.curve_offset, 4),
            "factor": round(result.indoor_factor, 4),
            "final_offset": round(result.offset, 4),
            "unrounded": round(result.unrounded, 3),
            # Ce que recevrait le climatiseur : la valeur arrondie. Courbe éteinte
            # pour ce thermostat : VT envoie sa propre consigne.
            "sent": result.received if settings.enabled else None,
            "held": result.held_by_hysteresis,
        }

    def _current_gap(self, thermostat_runtime: ThermostatRuntime) -> float | None:
        """L'écart du moment pour ce thermostat (d'après son dernier calcul)."""
        details = thermostat_runtime.diagnostic.details
        mode = details.get(ATTR_HVAC_MODE)
        setpoint = as_number(details.get(ATTR_VTHERM_SETPOINT))
        outdoor = as_number(details.get(ATTR_OUTDOOR))
        if mode not in (HEAT, COOL) or setpoint is None or outdoor is None:
            return None
        return gap_for(mode, setpoint, outdoor)

    # --- arrêt -------------------------------------------------------------

    @callback
    def async_shutdown(self) -> None:
        """Déchargement du plugin : plus de calcul, plus d'entité, plus d'envoi en attente."""
        self.ready = False
        self.closing = True
        if self._cancel_pending is not None:
            self._cancel_pending()
            self._cancel_pending = None
        if self._cancel_attach_check is not None:
            self._cancel_attach_check()
            self._cancel_attach_check = None
        if self._cancel_sync_later is not None:
            self._cancel_sync_later()
            self._cancel_sync_later = None
        self._pending.clear()
