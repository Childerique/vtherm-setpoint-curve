"""La « mémoire » du plugin pendant que Home Assistant tourne.

Ce fichier fait le lien entre quatre mondes :
- les entités du plugin (number.py, select.py, switch.py, text.py, sensor.py),
  qui affichent et modifient les réglages centraux et ceux de chaque
  thermostat ;
- le tableau de bord VTherm, qui fait la même chose avec ses écrans
  (websocket_api.py) ;
- Versatile Thermostat (VT), qui demande la consigne à envoyer (manager.py) ;
- le calcul pur (algorithm.py).
Depuis la 0.9, un thermostat peut être en mode « température » : la consigne
n'est plus modifiée, le décalage est appliqué à une température de pièce
corrigée, envoyée au climatiseur (voir injection.py).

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
from typing import TYPE_CHECKING, Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later, async_track_state_change_event

from .algorithm import COOL, HEAT, Inputs, Settings, compute, corrected_temperature, indoor_gap_for, vt_send_transform
from .changes import apply_changes
from .const import (
    APPLY_DELAY_SEC,
    ATTACH_CHECK_DELAY_SEC,
    ATTR_CORRECTED,
    ATTR_CURVE_ERROR,
    ATTR_CURVE_ERROR_POSITION,
    ATTR_CURVE_ERROR_SOURCE,
    ATTR_CURVE_OFFSET,
    ATTR_CURVE_TYPE,
    ATTR_DEVICE_OFFSET,
    ATTR_GAP,
    ATTR_HELD,
    ATTR_HVAC_MODE,
    ATTR_INDOOR,
    ATTR_INDOOR_CURVE_TYPE,
    ATTR_INDOOR_FACTOR,
    ATTR_INDOOR_GAP,
    ATTR_OFFSET,
    ATTR_OUTDOOR,
    ATTR_OUTDOOR_SOURCE,
    ATTR_SEND_MODE,
    ATTR_SENT_PER_DEVICE,
    ATTR_STEP,
    ATTR_STEP_SOURCE,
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
    SEND_TEMPERATURE,
    SOURCE_FORCED,
    SOURCE_VTHERM,
    STATUS_DEVICE_CHANGE,
    STATUS_DISABLED,
    STATUS_INVALID_CURVE,
    STATUS_NO_OUTDOOR,
    STATUS_NOT_HEAT_COOL,
    STATUS_OK,
    STATUS_TEMPERATURE_MODE,
    STATUS_WAITING,
    VT_CAUSE_UNDERLYING_TRACKING,
)
from .curve import CurveError
from .dashboard_data import DashboardMixin
from .entity_sync import EntityBuilder, EntitySyncMixin
from .injection import InjectionMixin
from .targets import CentralTarget, Diagnostic, SettingsTarget, ThermostatRuntime, memory_conditions, path_from_conditions
from .units import (
    temperature_from_celsius,
    temperature_scale,
)
from .vtherm_access import (
    as_number,
    async_ask_vtherm_to_recalculate,
    displayed_step,
    find_vtherm_entity,
    hvac_mode_name,
    read_send_path,
    read_send_paths,
    read_temperature,
)

if TYPE_CHECKING:
    from homeassistant.helpers.entity_platform import AddEntitiesCallback

    from .storage import SettingsStore

_LOGGER = logging.getLogger(__name__)

_SAME_VALUE_TOLERANCE = 1e-6


# ---------------------------------------------------------------------------
# Accès à la mémoire du plugin
# ---------------------------------------------------------------------------


def get_runtime(hass: HomeAssistant) -> PluginRuntime | None:
    """La mémoire du plugin, ou None si le plugin n'est pas chargé."""
    runtime = hass.data.get(DOMAIN)
    return runtime if isinstance(runtime, PluginRuntime) else None


# ---------------------------------------------------------------------------
# La mémoire du plugin
# ---------------------------------------------------------------------------


class PluginRuntime(EntitySyncMixin, DashboardMixin, InjectionMixin):
    """Tout ce que le plugin garde en mémoire pendant que HA tourne.

    Il n'y en a qu'un (le plugin n'accepte qu'une entrée de configuration). Il
    est créé au chargement du plugin et rangé dans hass.data[DOMAIN].

    Ses méthodes sont rangées dans quatre fichiers :
    - ici : les réglages, le calcul demandé par VT, l'application des
      modifications, le filet de sécurité au démarrage et l'arrêt ;
    - entity_sync.py (EntitySyncMixin) : la création et la suppression des
      entités et des appareils du plugin ;
    - dashboard_data.py (DashboardMixin) : les données du tableau de bord ;
    - injection.py (InjectionMixin) : la température corrigée (mode
      « température ») et son envoi.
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
        # Abonnement aux changements de l'entité de température extérieure
        # choisie dans la configuration du plugin (voir load_options).
        self._cancel_outdoor_listener: Callable[[], None] | None = None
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
        self._listen_to_outdoor_sensor()
        if self.forced_outdoor is not None:
            _LOGGER.warning(
                "Température extérieure imposée à %s °C pour tous les thermostats (mode test). "
                "Vide le champ dans la configuration du plugin pour revenir au capteur.",
                self.forced_outdoor,
            )

    def _listen_to_outdoor_sensor(self) -> None:
        """Suit l'entité de température extérieure choisie dans la configuration du plugin.

        VT ne la connaît pas : un changement de cette entité ne relance pas son
        calcul. La consigne suit au prochain cycle de VT, mais la température
        corrigée (mode « température ») doit suivre tout de suite : elle est
        recalculée à chaque changement.
        """
        if self._cancel_outdoor_listener is not None:
            self._cancel_outdoor_listener()
            self._cancel_outdoor_listener = None
        if self.outdoor_sensor is None or self.forced_outdoor is not None:
            return

        @callback
        def _outdoor_changed(_event: Event[EventStateChangedData]) -> None:
            if self.ready:
                self.async_update_all_injections()

        self._cancel_outdoor_listener = async_track_state_change_event(self.hass, [self.outdoor_sensor], _outdoor_changed)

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
        # Mode d'action, entités de la liste, renvoi régulier (voir injection.py).
        self.async_injection_settings_changed(target)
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
        # La consigne ou le mode viennent peut-être de changer : la température
        # corrigée aussi.
        self.async_update_injection(thermostat_runtime, thermostat)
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
        details[ATTR_SEND_MODE] = settings.send_mode
        details[ATTR_CURVE_TYPE] = settings.curve_type
        details[ATTR_USE_CENTRAL] = settings.use_central
        if settings.indoor_enabled:
            details[ATTR_INDOOR_CURVE_TYPE] = settings.indoor_curve_type
        if inputs.indoor is not None:
            details[ATTR_INDOOR_GAP] = round(indoor_gap_for(inputs.mode, inputs.setpoint, inputs.indoor), 2)
        if settings.send_mode == SEND_TEMPERATURE:
            return None, self._temperature_mode_diagnostic(settings, inputs, details)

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
            details[ATTR_CURVE_ERROR_SOURCE] = "indoor" if err.indoor else "outdoor"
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

    def _temperature_mode_diagnostic(self, settings: Settings, inputs: Inputs, details: dict[str, Any]) -> Diagnostic:
        """Le diagnostic en mode « température » : la consigne n'est pas modifiée.

        VT envoie sa propre valeur (la valeur du capteur). Le détail montre le
        calcul du décalage, appliqué à la température de la pièce (voir
        injection.py), et la température corrigée.
        """
        received = vt_send_transform(inputs.requested, inputs.path)
        if inputs.indoor is None:
            # Pas de température de la pièce : rien à corriger.
            return Diagnostic(STATUS_TEMPERATURE_MODE, received, details)
        try:
            correction = corrected_temperature(settings, inputs.mode, inputs.setpoint, inputs.outdoor, inputs.indoor, inputs.scale)
        except CurveError as err:
            details[ATTR_CURVE_ERROR] = err.code
            details[ATTR_CURVE_ERROR_SOURCE] = "indoor" if err.indoor else "outdoor"
            if err.formula_error is not None and err.formula_error.position is not None:
                details[ATTR_CURVE_ERROR_POSITION] = err.formula_error.position
            return Diagnostic(STATUS_INVALID_CURVE, details=details)
        details.update(
            {
                ATTR_GAP: round(correction.gap, 2),
                ATTR_CURVE_OFFSET: round(correction.curve_offset, 3),
                ATTR_INDOOR_FACTOR: round(correction.indoor_factor, 3),
                ATTR_OFFSET: round(correction.offset, 3),
                ATTR_CORRECTED: correction.value,
            }
        )
        return Diagnostic(STATUS_TEMPERATURE_MODE, received, details)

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
            thermostat_runtime.log_result(diagnostic, self.hass.config.units.temperature_unit)
        elif diagnostic.status == STATUS_TEMPERATURE_MODE:
            # Le résultat (la température corrigée) est écrit par injection.py.
            thermostat_runtime.clear_warning()

    def refresh(self, uid: str, thermostat: Any) -> None:
        """Appelé à chaque cycle de VT : tient les capteurs à jour.

        Quand le VTherm est arrêté (ou en ventilation, déshumidification...), VT
        ne demande plus de calcul ; sans cela, le capteur garderait la dernière
        valeur calculée alors qu'elle ne s'applique plus.
        """
        thermostat_runtime = self.thermostats.get(uid)
        if thermostat_runtime is None:
            return
        # La température de la pièce, la température extérieure de VT, la
        # consigne ou le mode ont pu changer : la température corrigée est
        # recalculée à chaque cycle (voir injection.py).
        self.async_update_injection(thermostat_runtime, thermostat)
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
        """Met les capteurs à jour avec un aperçu du nouveau calcul.

        La température corrigée, elle, est recalculée (et envoyée) tout de
        suite : ce n'est pas une consigne, elle ne met pas le climatiseur en
        route.
        """
        thermostat_runtime = self.thermostats.get(uid)
        thermostat = find_vtherm_entity(self.hass, uid)
        if thermostat_runtime is not None:
            self.async_update_injection(thermostat_runtime, thermostat)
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

    # --- arrêt -------------------------------------------------------------

    @callback
    def async_resume(self) -> None:
        """Après un déchargement raté : relance ce que async_shutdown avait arrêté.

        Le suivi de l'entité de température extérieure et le renvoi régulier
        de la température corrigée de chaque thermostat.
        """
        self._listen_to_outdoor_sensor()
        for thermostat_runtime in list(self.thermostats.values()):
            self.async_injection_settings_changed(thermostat_runtime)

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
        if self._cancel_outdoor_listener is not None:
            self._cancel_outdoor_listener()
            self._cancel_outdoor_listener = None
        self.async_stop_injections()
        self._pending.clear()
