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
from dataclasses import asdict, replace
from typing import Any

from .algorithm import COOL, HEAT, Settings, compute, gap_for
from .changes import ChangeError, apply_changes, curve_change_error
from .const import (
    ATTR_HVAC_MODE,
    ATTR_OUTDOOR,
    ATTR_VTHERM_SETPOINT,
    NUMBER_PARAMS,
    SELECT_PARAMS,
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
