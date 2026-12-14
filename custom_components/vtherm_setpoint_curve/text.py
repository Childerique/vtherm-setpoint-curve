"""Le texte du plugin (entité « text ») : la formule de la courbe.

Elle ne sert que si le type de courbe est « Formule ». Exemple :
    2 - 0.1 * x      (x : l'écart, en °C)
Voir formula.py pour tout ce qu'une formule peut contenir.

Une formule mal écrite est toujours refusée, même si le type de courbe choisi
n'est pas « formule » : HA affiche le message avec la position de l'erreur, et
la dernière formule valide est gardée. Une entité pour les réglages centraux et
une par thermostat.
"""

from __future__ import annotations

from homeassistant.components.text import TextEntity, TextMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .changes import formula_error
from .const import FORMULA_FIELDS, TEXT_PARAMS, TextParam
from .entity import CurveEntity, raise_change_error
from .runtime import PluginRuntime, get_runtime
from .targets import SettingsTarget


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Chargement de la plateforme « text » (même principe que number.py)."""
    del entry
    runtime = get_runtime(hass)
    if runtime is not None:
        runtime.register_platform(Platform.TEXT, async_add_entities, _build_entities)


def _build_entities(
    runtime: PluginRuntime,
    target: SettingsTarget,
    device: dr.DeviceEntry,
) -> list[CurveText]:
    """Les textes d'un ensemble de réglages."""
    return [CurveText(runtime, target, device, param) for param in TEXT_PARAMS]


class CurveText(CurveEntity, TextEntity):
    """Un texte."""

    _attr_entity_category = EntityCategory.CONFIG
    _attr_mode = TextMode.TEXT
    _attr_native_min = 1

    def __init__(
        self,
        runtime: PluginRuntime,
        target: SettingsTarget,
        device: dr.DeviceEntry,
        param: TextParam,
    ) -> None:
        super().__init__(runtime, target, device, param.key)
        self._param = param
        self._attr_icon = param.icon
        self._attr_native_max = param.max_length

    @property
    def native_value(self) -> str:
        """Texte lu directement dans les réglages."""
        return str(getattr(self._target.settings, self._param.field))

    async def async_set_value(self, value: str) -> None:
        """Appelé par HA quand l'utilisateur modifie le texte."""
        if value == self.native_value:
            return
        if self._param.field in FORMULA_FIELDS:
            # Ici, l'utilisateur modifie exactement la formule : on lui dit tout
            # de suite si elle est fausse, plutôt que de garder l'ancienne sans
            # rien dire (ce que fait le tableau de bord quand la formule ne sert
            # pas, voir changes.apply_changes).
            error = formula_error(value, self._param.field)
            if error is not None:
                raise_change_error(self._runtime.hass, error)
        self._apply({self._param.field: value})
