"""Les interrupteurs du plugin (entités « switch »).

Pour chaque thermostat :
- « Courbe de consigne » : active ou désactive le plugin pour ce thermostat.
  Éteint, VT envoie sa consigne sans modification ;
- « Utiliser les réglages centraux » : allumé (par défaut), le thermostat suit
  les réglages centraux et ses propres réglages de courbe sont indisponibles.
  En l'éteignant, le thermostat part d'une copie des réglages centraux, que
  l'on peut ensuite modifier pour lui seul.

Pour les réglages centraux et pour chaque thermostat :
- « Correction intérieure » : active la modulation du décalage par la
  température de la pièce. Éteint par défaut, pour tester d'abord la courbe seule.

Comme les entités « number », ils affichent et modifient les réglages
enregistrés dans le fichier du plugin (storage.py).
"""

from __future__ import annotations

from typing import Any

from homeassistant.components.switch import SwitchEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import SWITCH_PARAMS, SwitchParam
from .entity import CurveEntity
from .runtime import PluginRuntime, get_runtime
from .targets import SettingsTarget


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Chargement de la plateforme « switch » (même principe que number.py)."""
    del entry
    runtime = get_runtime(hass)
    if runtime is not None:
        runtime.register_platform(Platform.SWITCH, async_add_entities, _build_entities)


def _build_entities(
    runtime: PluginRuntime,
    target: SettingsTarget,
    device: dr.DeviceEntry,
) -> list[CurveSwitch]:
    """Les interrupteurs d'un ensemble de réglages."""
    return [
        CurveSwitch(runtime, target, device, param)
        for param in SWITCH_PARAMS
        if not (target.is_central and param.thermostat_only)
    ]


class CurveSwitch(CurveEntity, SwitchEntity):
    """Un interrupteur."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(
        self,
        runtime: PluginRuntime,
        target: SettingsTarget,
        device: dr.DeviceEntry,
        param: SwitchParam,
    ) -> None:
        super().__init__(runtime, target, device, param.key)
        self._param = param
        self._follows_central = not param.thermostat_only
        self._attr_icon = param.icon

    @property
    def is_on(self) -> bool:
        """État lu directement dans les réglages."""
        return bool(getattr(self._target.settings, self._param.field))

    async def async_turn_on(self, **kwargs: Any) -> None:
        """Appelé par HA quand l'utilisateur allume l'interrupteur."""
        self._set(True)

    async def async_turn_off(self, **kwargs: Any) -> None:
        """Appelé par HA quand l'utilisateur éteint l'interrupteur."""
        self._set(False)

    def _set(self, value: bool) -> None:
        if self.is_on != value:
            self._apply({self._param.field: value})
