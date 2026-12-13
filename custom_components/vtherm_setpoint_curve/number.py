"""Les valeurs réglables du plugin (entités « number »).

Une entité par paramètre, pour les réglages centraux et pour chaque
thermostat : les deux points de la courbe, le décalage maximal, l'hystérésis
d'arrondi et les trois réglages de la correction intérieure.

Ces entités sont dans la catégorie « Configuration » de la page de l'appareil.
Elles ne gardent aucune valeur elles-mêmes : elles affichent et modifient les
réglages enregistrés dans le fichier du plugin (storage.py).
"""

from __future__ import annotations

from homeassistant.components.number import NumberEntity, NumberMode
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import NUMBER_PARAMS, NumberParam
from .entity import CurveEntity
from .runtime import PluginRuntime, SettingsTarget, display_unit, get_runtime


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Chargement de la plateforme « number » (appelé par HA, voir __init__.py).

    HA fournit async_add_entities, la fonction qui ajoute des entités. On la
    confie à la mémoire du plugin, avec notre fabrique d'entités : c'est elle qui
    crée les entités des réglages centraux et de chaque VTherm, maintenant ou
    plus tard (nouveau VTherm).
    """
    del entry
    runtime = get_runtime(hass)
    if runtime is not None:
        runtime.register_platform(Platform.NUMBER, async_add_entities, _build_entities)


def _build_entities(
    runtime: PluginRuntime,
    target: SettingsTarget,
    device: dr.DeviceEntry,
) -> list[CurveNumber]:
    """Les entités « number » d'un ensemble de réglages."""
    return [
        CurveNumber(runtime, target, device, param)
        for param in NUMBER_PARAMS
        if not (target.is_central and param.thermostat_only)
    ]


class CurveNumber(CurveEntity, NumberEntity):
    """Un paramètre numérique."""

    _attr_entity_category = EntityCategory.CONFIG
    # Saisie dans une case (BOX) plutôt qu'avec un curseur.
    _attr_mode = NumberMode.BOX

    def __init__(
        self,
        runtime: PluginRuntime,
        target: SettingsTarget,
        device: dr.DeviceEntry,
        param: NumberParam,
    ) -> None:
        super().__init__(runtime, target, device, param.key)
        self._param = param
        self._follows_central = not param.thermostat_only
        self._attr_native_min_value = param.minimum
        self._attr_native_max_value = param.maximum
        self._attr_native_step = param.step
        # Unité de Home Assistant (°C ou °F), celle des consignes de VT.
        self._attr_native_unit_of_measurement = display_unit(runtime.hass, param.unit)
        self._attr_icon = param.icon

    @property
    def native_value(self) -> float:
        """Valeur lue directement dans les réglages."""
        return float(getattr(self._target.settings, self._param.field))

    async def async_set_native_value(self, value: float) -> None:
        """Appelé par HA quand l'utilisateur modifie la valeur.

        La valeur est vérifiée avec les autres réglages (changes.py) : si elle
        rendrait la courbe impossible, HA affiche un message et l'ancienne
        valeur est gardée.
        """
        self._apply({self._param.field: float(value)})
