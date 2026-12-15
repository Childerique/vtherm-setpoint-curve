"""La température de pièce corrigée (depuis la 0.9, une partie de PluginRuntime).

Le principe
-----------
Par défaut, le plugin décale la consigne que VT envoie au climatiseur. Certains
climatiseurs acceptent aussi qu'on leur donne la température de la pièce, à la
place de celle que mesure leur propre capteur (ESPHome, Tasmota, intégrations
qui exposent une entité « number »...). En mode « température », le plugin ne
touche plus à la consigne : il applique le décalage à cette température.

- chauffage : la consigne décalée serait consigne − décalage ; à la place, la
  température envoyée est pièce + décalage ;
- clim : consigne + décalage ; à la place, pièce − décalage.
Le climatiseur voit le même écart entre sa consigne et « sa » température
qu'avec la consigne décalée (voir algorithm.corrected_temperature).

Où va cette température
-----------------------
1. Le capteur « Courbe température corrigée » de chaque thermostat (sensor.py),
   toujours présent. Un appareil peut s'y abonner (ESPHome : plateforme
   « homeassistant »).
2. Les entités choisies dans le tableau de bord (réglage « temperature_targets »,
   des entités number ou input_number) : le plugin y écrit la valeur avec leur
   service « set_value » chaque fois qu'elle change.
En mode consigne (et quand la correction ne s'applique pas : courbe éteinte,
VTherm arrêté, pas de température extérieure...), c'est la température réelle
de la pièce qui part par ces deux chemins : on peut changer de mode sans rien
rebrancher.

Quand la mesure de la pièce manque
----------------------------------
VT ignore un capteur de pièce indisponible et garde la dernière température
reçue, sans limite de durée pour un VTherm over_climate (VT ne le met jamais
en mode sécurité). Le plugin compare donc lui-même l'âge de cette mesure au
délai de sécurité réglé dans VT (« safety_delay_min », 60 min par défaut).
Au-delà, il n'envoie plus rien (statut « stale_room_temperature ») : le
capteur du plugin passe à « inconnu », et le renvoi régulier n'envoie plus
rien, pour qu'un climatiseur qui sait le faire revienne à son propre capteur.
Les entités de la liste gardent la dernière valeur écrite : il n'y a pas de
bonne valeur à y mettre. L'envoi reprend dès qu'une mesure arrive.
Même chose au démarrage, tant que VT n'a reçu aucune mesure (statut
« no_room_temperature »).
Attention : un capteur qui n'envoie sa mesure que quand elle change peut
rester silencieux plus longtemps que ce délai quand la température est
stable ; il faut alors allonger le délai de sécurité dans VT.

Un seul envoi à la fois par entité
----------------------------------
Pour chaque entité, un envoi attend la fin du précédent ; si plusieurs valeurs
arrivent pendant ce temps, seule la dernière part. La dernière valeur calculée
est donc toujours celle qui arrive en dernier. La comparaison « déjà envoyé »
se fait sur la valeur telle qu'elle est écrite (unité, bornes, arrondi) : une
valeur ramenée à la même borne n'est pas renvoyée.

Le renvoi régulier
------------------
Certains climatiseurs reviennent à leur propre capteur s'ils ne reçoivent plus
rien pendant un moment. Le réglage « temperature_keepalive » (en minutes, 0 =
désactivé) renvoie la valeur aux entités de la liste à intervalle régulier,
même si elle n'a pas changé : le service « set_value » d'une entité number
transmet toujours la commande à l'appareil.
Il n'agit pas sur un appareil abonné au capteur du plugin : Home Assistant ne
transmet à ESPHome que les changements d'état. Le renvoi se règle alors dans
l'appareil lui-même (ESPHome : un bloc « interval: »).

Quand le calcul est refait
--------------------------
- à chaque cycle de VT (VT appelle refresh_state du gestionnaire à chaque
  calcul, en particulier quand la température de la pièce ou la température
  extérieure de VT change, et quand la consigne ou le mode changent) ;
- quand VT calcule la consigne à envoyer (adjust) ;
- quand un réglage change (aperçu immédiat, voir runtime.async_request_update) ;
- quand l'entité de température extérieure choisie dans la configuration du
  plugin change (VT ne la connaît pas : voir runtime.load_options) ;
- au renvoi régulier, juste avant d'envoyer.

Attention : la synchronisation de la température de l'appareil de VT
(« Synchronisation de la température de l'appareil ») écrit elle aussi dans ce
genre d'entité. Il ne faut pas l'utiliser en même temps pour les mêmes
entités : le tableau de bord le rappelle.

Ce n'est pas une classe à utiliser seule : PluginRuntime hérite d'elle (comme
EntitySyncMixin et DashboardMixin), et ses méthodes utilisent les attributs de
PluginRuntime (self.hass, self.thermostats, self.effective...).
"""

from __future__ import annotations

import logging
import math
from datetime import timedelta
from typing import TYPE_CHECKING, Any

from homeassistant.const import ATTR_ENTITY_ID, ATTR_UNIT_OF_MEASUREMENT, STATE_UNAVAILABLE, UnitOfTemperature
from homeassistant.core import callback
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util.unit_conversion import TemperatureConverter

from .algorithm import COOL, HEAT, corrected_temperature
from .const import (
    ATTR_CURVE_ERROR,
    ATTR_CURVE_OFFSET,
    ATTR_GAP,
    ATTR_HVAC_MODE,
    ATTR_INDOOR,
    ATTR_INDOOR_FACTOR,
    ATTR_KEEPALIVE,
    ATTR_OUTDOOR,
    ATTR_ROOM_MEASURED_AT,
    ATTR_STALE_DELAY,
    ATTR_SEND_MODE,
    ATTR_TARGETS,
    ATTR_TEMPERATURE_OFFSET,
    ATTR_VTHERM_SETPOINT,
    SEND_TEMPERATURE,
    STATUS_CORRECTED,
    STATUS_DISABLED,
    STATUS_INVALID_CURVE,
    STATUS_NO_OUTDOOR,
    STATUS_NO_ROOM,
    STATUS_NOT_HEAT_COOL,
    STATUS_SETPOINT_MODE,
    STATUS_STALE_ROOM,
    STATUS_WAITING,
)
from .curve import CurveError
from .targets import InjectionState, ThermostatRuntime
from .units import temperature_scale
from .vtherm_access import as_number, find_vtherm_entity, hvac_mode_name, room_measure_age

if TYPE_CHECKING:
    from .runtime import PluginRuntime  # seulement pour les annotations (pas d'import circulaire)

_LOGGER = logging.getLogger(__name__)

#: Le service des entités number et input_number qui prend une valeur.
_SERVICE_SET_VALUE = "set_value"
#: Les unités de température que l'on sait convertir.
_TEMPERATURE_UNITS = frozenset(unit.value for unit in UnitOfTemperature)
#: Deux températures plus proches que cela sont « la même » (pas de nouvel envoi).
_SAME_TEMPERATURE = 1e-6


class InjectionMixin:
    """Les méthodes de PluginRuntime pour la température corrigée (voir plus haut)."""

    # --- le calcul ----------------------------------------------------------

    @callback
    def async_update_injection(
        self: PluginRuntime, thermostat_runtime: ThermostatRuntime, thermostat: Any = None, *, force: bool = False
    ) -> None:
        """Refait le calcul de la température corrigée, la publie, et l'envoie si elle a changé.

        thermostat : l'objet Python du VTherm s'il est déjà connu (sinon il est
        cherché). force=True (renvoi régulier) : envoyée à toutes les entités,
        même inchangée. Ne fait rien pendant le déchargement du plugin.
        """
        if self.closing:
            return
        if thermostat is None:
            thermostat = find_vtherm_entity(self.hass, thermostat_runtime.uid)
        state = self.injection_state(thermostat_runtime, thermostat)
        if thermostat_runtime.publish_injection(state):
            _LOGGER.debug(
                "%s : température envoyée %s (%s, pièce %s)",
                thermostat_runtime.name,
                state.value,
                state.status,
                state.details.get(ATTR_INDOOR),
            )
        self._send_injection(thermostat_runtime, force=force)

    def injection_state(self: PluginRuntime, thermostat_runtime: ThermostatRuntime, thermostat: Any) -> InjectionState:
        """Ce que doit montrer le capteur « température corrigée » en ce moment.

        La température réelle de la pièce, sauf en mode « température » quand
        la correction peut être calculée : la température corrigée.
        """
        own = thermostat_runtime.settings
        details: dict[str, Any] = {
            ATTR_SEND_MODE: own.send_mode,
            ATTR_TARGETS: list(own.temperature_targets),
            ATTR_KEEPALIVE: own.temperature_keepalive,
        }
        room = as_number(getattr(thermostat, "current_temperature", None)) if thermostat is not None else None
        details[ATTR_INDOOR] = room
        if room is None:
            return InjectionState(STATUS_NO_ROOM, None, details)
        measured, age, delay = room_measure_age(thermostat)
        if age is not None and delay is not None and age > delay:
            # VT garde la dernière mesure : elle n'est plus fiable, rien à
            # envoyer, ni corrigé ni réel (voir plus haut).
            details[ATTR_ROOM_MEASURED_AT] = measured.isoformat() if measured is not None else None
            details[ATTR_STALE_DELAY] = delay
            return InjectionState(STATUS_STALE_ROOM, None, details)
        if own.send_mode != SEND_TEMPERATURE:
            return InjectionState(STATUS_SETPOINT_MODE, room, details)

        settings = self.effective(thermostat_runtime)
        if not settings.enabled:
            return InjectionState(STATUS_DISABLED, room, details)
        mode = hvac_mode_name(getattr(thermostat, "vtherm_hvac_mode", None))
        details[ATTR_HVAC_MODE] = mode or None
        if mode not in (HEAT, COOL):
            return InjectionState(STATUS_NOT_HEAT_COOL, room, details)
        setpoint = as_number(getattr(thermostat, "target_temperature", None))
        details[ATTR_VTHERM_SETPOINT] = setpoint
        if setpoint is None:
            return InjectionState(STATUS_WAITING, room, details)
        outdoor, _source = self.outdoor_temperature(thermostat)
        details[ATTR_OUTDOOR] = outdoor
        if outdoor is None:
            return InjectionState(STATUS_NO_OUTDOOR, room, details)
        try:
            correction = corrected_temperature(settings, mode, setpoint, outdoor, room, temperature_scale(self.hass))
        except CurveError as err:
            details[ATTR_CURVE_ERROR] = err.code
            return InjectionState(STATUS_INVALID_CURVE, room, details)
        details.update(
            {
                ATTR_GAP: round(correction.gap, 2),
                ATTR_CURVE_OFFSET: round(correction.curve_offset, 3),
                ATTR_INDOOR_FACTOR: round(correction.indoor_factor, 3),
                # Le décalage tel qu'il est appliqué à la pièce : + en chauffage,
                # − en clim (l'inverse de la consigne).
                ATTR_TEMPERATURE_OFFSET: round(correction.offset if mode == HEAT else -correction.offset, 3),
            }
        )
        return InjectionState(STATUS_CORRECTED, correction.value, details)

    # --- réglages modifiés --------------------------------------------------

    @callback
    def async_injection_settings_changed(self: PluginRuntime, thermostat_runtime: ThermostatRuntime) -> None:
        """Les réglages d'un thermostat ont changé (ou il vient d'être créé).

        - le renvoi régulier est relancé si sa durée a changé ;
        - les entités retirées de la liste sont oubliées ; les nouvelles
          reçoivent la valeur tout de suite ;
        - le calcul est refait (le mode a peut-être changé).
        """
        minutes = thermostat_runtime.settings.temperature_keepalive
        if minutes != thermostat_runtime.keepalive_minutes or (minutes > 0 and thermostat_runtime.cancel_keepalive is None):
            thermostat_runtime.stop_keepalive()
            if minutes > 0 and not self.closing:
                thermostat_runtime.keepalive_minutes = minutes

                @callback
                def _tick(_now: Any) -> None:
                    # Recalculé d'abord : la valeur renvoyée est toujours à jour.
                    self.async_update_injection(thermostat_runtime, force=True)

                thermostat_runtime.cancel_keepalive = async_track_time_interval(self.hass, _tick, timedelta(minutes=minutes))
        self.async_update_injection(thermostat_runtime)

    @callback
    def async_update_all_injections(self: PluginRuntime) -> None:
        """Refait le calcul pour tous les thermostats (température extérieure changée...)."""
        for thermostat_runtime in list(self.thermostats.values()):
            self.async_update_injection(thermostat_runtime)

    @callback
    def async_stop_injections(self: PluginRuntime) -> None:
        """Déchargement du plugin : plus de renvoi régulier, plus d'envoi en attente."""
        for thermostat_runtime in self.thermostats.values():
            thermostat_runtime.stop_injection()

    # --- l'envoi aux entités de la liste ------------------------------------

    def _send_injection(self: PluginRuntime, thermostat_runtime: ThermostatRuntime, *, force: bool) -> None:
        """Envoie la température aux entités de la liste.

        force=False : seulement aux entités qui n'ont pas encore reçu cette
        valeur (comparée telle qu'elle est écrite). force=True (renvoi
        régulier) : à toutes. Rien tant que le plugin n'est pas prêt, ni quand
        la température de la pièce est inconnue ou trop ancienne.
        """
        if not self.ready or self.closing:
            return
        targets = thermostat_runtime.settings.temperature_targets
        sent = thermostat_runtime.injection_sent
        queued = thermostat_runtime.injection_queued
        for entity_id in [entity_id for entity_id in (*sent, *queued) if entity_id not in targets]:
            sent.pop(entity_id, None)
            queued.pop(entity_id, None)
        value = thermostat_runtime.injection.value
        if value is None:
            return
        for entity_id in targets:
            state = self.hass.states.get(entity_id)
            if state is None or state.state == STATE_UNAVAILABLE:
                # Rien de noté : elle recevra la valeur au prochain calcul.
                sent.pop(entity_id, None)
                self._warn_target(thermostat_runtime, entity_id, "introuvable ou indisponible")
                continue
            written = self._value_for_target(state, value)
            previous = sent.get(entity_id)
            if not force and previous is not None and math.isclose(previous, written, abs_tol=_SAME_TEMPERATURE):
                continue
            # Noté avant l'envoi : un nouveau calcul pendant l'envoi ne le refait pas.
            sent[entity_id] = written
            queued[entity_id] = written
            if entity_id not in thermostat_runtime.injection_busy:
                thermostat_runtime.injection_busy.add(entity_id)
                self.hass.async_create_task(
                    self._async_write_queue(thermostat_runtime, entity_id),
                    f"vtherm_setpoint_curve {entity_id}",
                )

    async def _async_write_queue(self: PluginRuntime, thermostat_runtime: ThermostatRuntime, entity_id: str) -> None:
        """Écrit les valeurs d'une entité l'une après l'autre, jusqu'à la dernière.

        Une seule tâche par entité : une valeur arrivée pendant un envoi attend
        sa fin, et remplace celle qui attendait déjà.
        """
        try:
            while not self.closing and (written := thermostat_runtime.injection_queued.pop(entity_id, None)) is not None:
                await self._async_write_target(thermostat_runtime, entity_id, written)
        finally:
            thermostat_runtime.injection_busy.discard(entity_id)

    async def _async_write_target(self: PluginRuntime, thermostat_runtime: ThermostatRuntime, entity_id: str, written: float) -> None:
        """Écrit la valeur (déjà dans l'unité et les bornes de l'entité). Un échec est signalé une fois dans le journal.

        En cas d'échec, la valeur est oubliée pour cette entité : elle sera
        renvoyée au prochain calcul (au prochain cycle de VT au plus tard).
        """
        domain = entity_id.split(".", 1)[0]
        try:
            await self.hass.services.async_call(
                domain,
                _SERVICE_SET_VALUE,
                {ATTR_ENTITY_ID: entity_id, "value": written},
                blocking=True,
            )
        except Exception as err:  # noqa: BLE001 - une entité qui refuse ne doit pas casser le plugin
            # Service absent, valeur refusée (hors bornes, vérification du
            # service...), appareil injoignable...
            self._forget_sent(thermostat_runtime, entity_id, written)
            self._warn_target(thermostat_runtime, entity_id, f"refus ({err})")
            return
        if entity_id in thermostat_runtime.injection_warned:
            thermostat_runtime.injection_warned.discard(entity_id)
            _LOGGER.info("%s : température de nouveau envoyée à %s", thermostat_runtime.name, entity_id)
        _LOGGER.debug("%s : %s envoyé à %s", thermostat_runtime.name, written, entity_id)

    def _value_for_target(self: PluginRuntime, state: Any, value: float) -> float:
        """La valeur à écrire : dans l'unité de l'entité, et dans ses bornes.

        La température est dans l'unité de Home Assistant. Une entité qui
        affiche une autre unité de température (input_number en °C avec Home
        Assistant en °F...) reçoit la valeur convertie. Une valeur hors des
        bornes de l'entité (attributs min et max) serait refusée : elle est
        ramenée à la borne. Pas d'arrondi au pas de l'entité : le service ne
        l'exige pas, et la valeur garde sa précision.
        """
        unit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT)
        home_unit = self.hass.config.units.temperature_unit
        if unit in _TEMPERATURE_UNITS and unit != home_unit:
            value = TemperatureConverter.convert(value, home_unit, unit)
        low = as_number(state.attributes.get("min"))
        high = as_number(state.attributes.get("max"))
        if low is not None and value < low:
            value = low
        if high is not None and value > high:
            value = high
        return round(value, 2)

    @staticmethod
    def _forget_sent(thermostat_runtime: ThermostatRuntime, entity_id: str, value: float) -> None:
        """Oublie l'envoi raté (sauf si une autre valeur est partie entre-temps)."""
        previous = thermostat_runtime.injection_sent.get(entity_id)
        if previous is not None and math.isclose(previous, value, abs_tol=_SAME_TEMPERATURE):
            del thermostat_runtime.injection_sent[entity_id]

    @staticmethod
    def _warn_target(thermostat_runtime: ThermostatRuntime, entity_id: str, reason: str) -> None:
        """Avertissement dans le journal, une seule fois par entité tant que le problème dure."""
        if entity_id in thermostat_runtime.injection_warned:
            return
        thermostat_runtime.injection_warned.add(entity_id)
        _LOGGER.warning(
            "%s : la température corrigée n'a pas pu être envoyée à %s : %s",
            thermostat_runtime.name,
            entity_id,
            reason,
        )
