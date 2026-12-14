"""Les données des écrans du tableau de bord (une partie de PluginRuntime).

DashboardMixin regroupe les méthodes de PluginRuntime (runtime.py) appelées
par les commandes du tableau de bord (websocket_api.py) :
- snapshot : tout ce que les écrans affichent, en une fois ;
- preview : la courbe que donneraient des réglages modifiés, sans rien
  enregistrer, avec la situation de chaque thermostat concerné.

Les valeurs sont données dans l'unité de Home Assistant (les réglages sont
enregistrés en °C, voir units.py).

Ce n'est pas une classe à utiliser seule : PluginRuntime hérite d'elle, et
ses méthodes utilisent les attributs et le calcul de PluginRuntime. Le code
est simplement rangé à part pour que runtime.py reste lisible.
"""

from __future__ import annotations

import logging
import math
from collections.abc import Mapping
from dataclasses import asdict
from typing import Any

from homeassistant.helpers import entity_registry as er

from .algorithm import COOL, HEAT, Settings, compute, corrected_temperature, gap_for, indoor_gap_for, vt_send_transform
from .changes import ChangeError, apply_changes, curve_change_error
from .const import (
    ATTR_HVAC_MODE,
    ATTR_INDOOR,
    ATTR_OUTDOOR,
    ATTR_VTHERM_SETPOINT,
    CORRECTED_SENSOR_KEY,
    CURVE_TYPE_OPTIONS,
    DOMAIN,
    NUMBER_PARAMS,
    SEND_MODE_OPTIONS,
    SEND_TEMPERATURE,
    TEMPERATURE_TARGET_DOMAINS,
)
from .curve import CURVE_FORMULA, CurveError
from .formula import help_catalog
from .storage import shared_record
from .targets import Diagnostic, ThermostatRuntime, memory_conditions
from .units import (
    changes_from_display,
    details_to_display,
    display_step,
    record_to_display,
    temperature_from_celsius,
    temperature_scale,
    to_display,
)
from .vtherm_access import as_number, display_unit, find_vtherm_entity

_LOGGER = logging.getLogger(__name__)


def display_error(err: ChangeError, scale: float) -> dict[str, Any]:
    """Un refus, pour le tableau de bord : ses valeurs dans l'unité de Home Assistant."""
    return {**err.as_dict(), "details": details_to_display(err.field, err.details, scale)}


class DashboardMixin:
    """Les méthodes de PluginRuntime utilisées par le tableau de bord (voir plus haut)."""

    # --- données pour le tableau de bord (websocket_api.py) ------------------

    def snapshot(self) -> dict[str, Any]:
        """Tout ce que les écrans du tableau de bord affichent, en une fois.

        Les réglages et leurs limites sont donnés dans l'unité de Home
        Assistant (ils sont enregistrés en °C, voir units.py).
        """
        scale = temperature_scale(self.hass)
        registry = er.async_get(self.hass)
        thermostats: dict[str, Any] = {}
        for uid, tr in self.thermostats.items():
            diagnostic = tr.diagnostic
            thermostats[uid] = {
                "name": tr.name,
                "settings": record_to_display(asdict(tr.settings), scale),
                "effective": record_to_display(asdict(self.effective(tr)), scale),
                "diagnostic": {"value": diagnostic.value, "attributes": diagnostic.attributes()},
                # Depuis la 0.9 : la température corrigée (voir injection.py), et
                # l'identifiant de son capteur (pour s'y abonner depuis un appareil).
                "injection": {"value": tr.injection.value, "attributes": tr.injection.attributes()},
                "corrected_entity": registry.async_get_entity_id("sensor", DOMAIN, f"{uid}_{CORRECTED_SENSOR_KEY}"),
            }
        limits: dict[str, Any] = {}
        for p in NUMBER_PARAMS:
            low, high = to_display(p.field, p.minimum, scale), to_display(p.field, p.maximum, scale)
            limits[p.field] = {"min": min(low, high), "max": max(low, high), "step": display_step(p.field, p.step, scale), "unit": display_unit(self.hass, p.unit)}
        return {
            "central": record_to_display(shared_record(self.central.settings), scale),
            "thermostats": thermostats,
            "limits": limits,
            "curve_types": list(CURVE_TYPE_OPTIONS),
            "send_modes": list(SEND_MODE_OPTIONS),
            "target_domains": list(TEMPERATURE_TARGET_DOMAINS),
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
        - formula : la formule qui serait enregistrée ;
        - indoor : la courbe du facteur intérieur (voir _indoor_preview).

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

        # Les écarts intérieurs du moment, ramenés en °C comme la courbe du facteur.
        indoor_gaps = [e / scale for e in (self._current_indoor_gap(tr) for tr in concerned) if e is not None]
        markers = []
        for tr in concerned:
            if not isinstance(tr, ThermostatRuntime):
                continue
            # Réglages de ce thermostat avec cet aperçu (ses réglages propres à
            # lui : interrupteur, mode d'action...).
            marker = self._preview_marker(tr, tr.settings.with_central(settings) if target.is_central else settings)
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
            "indoor": self._indoor_preview(settings, indoor_gaps, scale),
        }

    def _current_indoor_gap(self, thermostat_runtime: Any) -> float | None:
        """L'écart intérieur du moment d'un thermostat (d'après son dernier calcul)."""
        if not isinstance(thermostat_runtime, ThermostatRuntime):
            return None
        details = thermostat_runtime.diagnostic.details
        mode = details.get(ATTR_HVAC_MODE)
        setpoint = as_number(details.get(ATTR_VTHERM_SETPOINT))
        indoor = as_number(details.get(ATTR_INDOOR))
        if mode not in (HEAT, COOL) or setpoint is None or indoor is None:
            return None
        return indoor_gap_for(mode, setpoint, indoor)

    def _indoor_preview(self, settings: Settings, indoor_gaps: list[float], scale: float) -> dict[str, Any]:
        """La courbe du facteur intérieur, pour son graphique.

        indoor_gaps : les écarts intérieurs du moment des thermostats concernés
        (en °C), pour que la plage affichée les contienne.

        Renvoie points ([écart intérieur, facteur], facteur None là où une
        formule ne peut pas être calculée), range (la plage des écarts), les
        bornes du facteur, le type de courbe, la formule qui serait enregistrée
        et warning (la formule ne se calcule pas pour certains écarts). Les
        écarts sont dans l'unité de Home Assistant ; la courbe est calculée en
        °C. Une formule mal écrite (correction éteinte : elle n'est pas
        vérifiée) donne une courbe vide et l'erreur dans warning.
        """
        result: dict[str, Any] = {
            "points": [],
            "range": [-4.0 * scale, 4.0 * scale],
            "factor_min": settings.factor_min,
            "factor_max": settings.factor_max,
            "curve_type": settings.indoor_curve_type,
            "formula": settings.indoor_formula,
            "warning": None,
        }
        try:
            curve = settings.indoor_curve()
        except CurveError as err:
            if err.formula_error is not None:
                result["warning"] = {**err.formula_error.as_dict(), "gap": None}
            return result
        # La plage : au moins −4 à 4 °C, les écarts du moment, et les endroits où
        # la droite atteint ses bornes (limités à ±20 °C).
        interesting = [*indoor_gaps]
        if settings.indoor_gain > 0:
            interesting += [max(-20.0, min(20.0, (1.0 - bound) / settings.indoor_gain)) for bound in (settings.factor_min, settings.factor_max)]
        low = math.floor(min([-4.0, *interesting]) - 1)
        high = math.ceil(max([4.0, *interesting]) + 1)
        count = 160
        points: list[list[float | None]] = []
        for index in range(count + 1):
            error = low + (high - low) * index / count  # en °C
            try:
                points.append([round(error * scale, 3), round(curve(error), 4)])
            except CurveError as err:
                points.append([round(error * scale, 3), None])
                if result["warning"] is None and err.formula_error is not None:
                    result["warning"] = {**err.formula_error.as_dict(), "gap": round(error * scale, 2)}
        result["points"] = points
        result["range"] = [round(low * scale, 3), round(high * scale, 3)]
        return result

    def _preview_marker(self, thermostat_runtime: ThermostatRuntime, settings: Settings) -> dict[str, Any] | None:
        """La situation d'un thermostat avec ces réglages, pour le graphique.

        On refait tout le calcul avec la dernière demande de VT : écart,
        décalage de la courbe, facteur de la correction intérieure, décalage
        final et valeur que recevrait le climatiseur (arrondie, avec la même
        mémoire de l'hystérésis que le vrai calcul). Rien n'est enregistré.
        Sans demande de VT pour l'instant, seul l'écart du dernier calcul est
        connu. None si l'écart n'est pas connu non plus.
        """
        base: dict[str, Any] = {
            "uid": thermostat_runtime.uid,
            "name": thermostat_runtime.name,
            "enabled": settings.enabled,
            "send_mode": settings.send_mode,
        }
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
            "indoor_gap": round(indoor_gap_for(inputs.mode, inputs.setpoint, inputs.indoor), 2) if inputs.indoor is not None else None,
            "requested": inputs.requested,
            # La température de la pièce envoyée au climatiseur (capteur
            # « température corrigée ») : la réelle en mode consigne.
            "corrected": inputs.indoor,
        }
        if settings.send_mode == SEND_TEMPERATURE:
            return self._temperature_marker(settings, inputs, details)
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

    def _temperature_marker(self, settings: Settings, inputs: Any, details: dict[str, Any]) -> dict[str, Any]:
        """La situation d'un thermostat en mode « température » (voir injection.py).

        La consigne n'est pas modifiée : le climatiseur reçoit la valeur de VT.
        Le décalage s'applique à la température de la pièce envoyée (corrected).
        Courbe éteinte pour ce thermostat : la température réelle.
        """
        scale = inputs.scale
        try:
            curve_offset = settings.curve()(gap_for(inputs.mode, inputs.setpoint, inputs.outdoor) / scale) * scale
            correction = (
                corrected_temperature(settings, inputs.mode, inputs.setpoint, inputs.outdoor, inputs.indoor, scale)
                if inputs.indoor is not None
                else None
            )
        except CurveError:
            return {**details, "offset": None}
        factor = correction.indoor_factor if correction is not None else 1.0
        return {
            **details,
            "offset": round(curve_offset, 4),
            "factor": round(factor, 4),
            "final_offset": round(curve_offset * factor, 4),
            "sent": vt_send_transform(inputs.requested, inputs.path) if settings.enabled else None,
            "held": False,
            "corrected": correction.value if correction is not None and settings.enabled else inputs.indoor,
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
