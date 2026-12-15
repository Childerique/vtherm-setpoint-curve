"""Les listes de choix du plugin (entités « select »).

- le type de la courbe extérieure, et celui de la courbe du facteur intérieur :
  « Courbe en S » (par défaut pour la courbe extérieure), « Droite » ou
  « Formule » (la formule saisie dans l'entité « formule » correspondante) ;
- depuis la 0.9, le mode d'action d'un thermostat : décaler la consigne, ou
  injecter une température corrigée (voir injection.py). Ce choix est propre
  au thermostat : il n'existe pas dans les réglages centraux.

Le nom de chaque choix vient des traductions (translations/fr.json, rubrique
entity → select → <clé> → state).
"""

from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import SELECT_PARAMS, SelectParam
from .entity import CurveEntity
from .runtime import PluginRuntime, get_runtime
from .targets import SettingsTarget


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Chargement de la plateforme « select » (même principe que number.py)."""
    del entry
    runtime = get_runtime(hass)
    if runtime is not None:
        runtime.register_platform(Platform.SELECT, async_add_entities, _build_entities)


def _build_entities(
    runtime: PluginRuntime,
    target: SettingsTarget,
    device: dr.DeviceEntry,
) -> list[CurveSelect]:
    """Les listes de choix d'un ensemble de réglages."""
    return [
        CurveSelect(runtime, target, device, param)
        for param in SELECT_PARAMS
        if not (target.is_central and param.thermostat_only)
    ]


class CurveSelect(CurveEntity, SelectEntity):
    """Une liste de choix."""

    _attr_entity_category = EntityCategory.CONFIG

    def __init__(
        self,
        runtime: PluginRuntime,
        target: SettingsTarget,
        device: dr.DeviceEntry,
        param: SelectParam,
    ) -> None:
        super().__init__(runtime, target, device, param.key)
        self._param = param
        # Le mode d'action reste réglable même quand le thermostat suit les
        # réglages centraux (voir entity.py).
        self._follows_central = not param.thermostat_only
        self._attr_icon = param.icon
        self._attr_options = list(param.options)

    @property
    def current_option(self) -> str:
        """Choix lu directement dans les réglages."""
        return str(getattr(self._target.settings, self._param.field))

    async def async_select_option(self, option: str) -> None:
        """Appelé par HA quand l'utilisateur choisit une option.

        Passer à « Formule » avec une formule mal écrite est refusé (message de
        HA) : il faut d'abord corriger la formule.
        """
        if option != self.current_option:
            self._apply({self._param.field: option})
