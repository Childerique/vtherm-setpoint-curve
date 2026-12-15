"""Les capteurs du plugin (entités « sensor »), deux par thermostat.

1. Le capteur de diagnostic, « Courbe consigne calculée ».

État : la consigne calculée par le plugin, celle qu'il demande à VT d'envoyer.
Attributs : le détail du calcul (température extérieure et sa provenance,
écart, décalage de la courbe, facteur intérieur, valeur avant arrondi, pas
utilisé, effet de l'hystérésis) et un statut qui explique pourquoi le plugin
n'agit pas (désactivé, VTherm arrêté, pas de température extérieure...).

Il est dans la catégorie « Diagnostic » de la page de l'appareil. Pour voir les
attributs : cliquer sur le capteur, puis sur « Attributs ».

2. Depuis la 0.9, « Courbe température corrigée » (voir injection.py).

État : la température de la pièce que le climatiseur doit utiliser. En mode
« température », la température corrigée par le décalage ; en mode consigne
(ou quand la correction ne s'applique pas : courbe éteinte, VTherm arrêté...),
la température réelle de la pièce. Un appareil peut s'y abonner (ESPHome :
plateforme « homeassistant ») ; le plugin l'écrit aussi dans les entités
choisies dans le tableau de bord. Attributs : statut, mode, température réelle,
décalage appliqué, entités qui la reçoivent, renvoi régulier.
"""

from __future__ import annotations

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorStateClass,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory, Platform
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import CORRECTED_SENSOR_KEY, SENSOR_KEY
from .entity import CurveEntity
from .runtime import PluginRuntime, get_runtime
from .targets import SettingsTarget, ThermostatRuntime


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Chargement de la plateforme « sensor » (même principe que number.py)."""
    del entry
    runtime = get_runtime(hass)
    if runtime is not None:
        runtime.register_platform(Platform.SENSOR, async_add_entities, _build_entities)


def _build_entities(
    runtime: PluginRuntime,
    target: SettingsTarget,
    device: dr.DeviceEntry,
) -> list[SensorEntity]:
    """Les deux capteurs d'un thermostat (aucun pour les réglages centraux)."""
    if not isinstance(target, ThermostatRuntime):
        return []
    return [
        CurveSetpointSensor(runtime, target, device, SENSOR_KEY),
        CorrectedTemperatureSensor(runtime, target, device, CORRECTED_SENSOR_KEY),
    ]


class CurveSetpointSensor(CurveEntity, SensorEntity):
    """La consigne calculée par le plugin, et le détail du calcul."""

    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_suggested_display_precision = 1
    # Le capteur est toujours disponible, même quand le thermostat suit les
    # réglages centraux.
    _follows_central = False

    @property
    def native_unit_of_measurement(self) -> str:
        """L'unité de Home Assistant : la valeur est la consigne envoyée par VT,
        dans cette unité (°C ou °F). Le plugin se recharge si elle change."""
        return self.hass.config.units.temperature_unit

    async def async_added_to_hass(self) -> None:
        """S'abonne aux résultats du calcul de ce thermostat (voir entity.py)."""
        self._update_from_diagnostic()
        await super().async_added_to_hass()

    def _update_from_diagnostic(self) -> None:
        diagnostic = self._target.diagnostic  # type: ignore[attr-defined]
        self._attr_native_value = diagnostic.value
        self._attr_extra_state_attributes = diagnostic.attributes()

    @callback
    def _handle_target_update(self) -> None:
        """Nouveau résultat (ou nouveaux réglages) : on met à jour l'état affiché."""
        self._update_from_diagnostic()
        self.async_write_ha_state()


class CorrectedTemperatureSensor(CurveEntity, SensorEntity):
    """La température de la pièce à envoyer au climatiseur (voir injection.py).

    Pas de catégorie « Diagnostic » : c'est une vraie mesure, à laquelle un
    appareil peut s'abonner.
    """

    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_suggested_display_precision = 1
    _attr_icon = "mdi:home-thermometer"
    _follows_central = False

    @property
    def native_unit_of_measurement(self) -> str:
        """L'unité de Home Assistant (celle de la température de la pièce dans VT)."""
        return self.hass.config.units.temperature_unit

    async def async_added_to_hass(self) -> None:
        """S'abonne aux calculs de ce thermostat (voir entity.py)."""
        self._update_from_state()
        await super().async_added_to_hass()

    def _update_from_state(self) -> None:
        state = self._target.injection  # type: ignore[attr-defined]
        self._attr_native_value = state.value
        self._attr_extra_state_attributes = state.attributes()

    @callback
    def _handle_target_update(self) -> None:
        """Nouveau calcul (ou nouveaux réglages) : on met à jour l'état affiché."""
        self._update_from_state()
        self.async_write_ha_state()
