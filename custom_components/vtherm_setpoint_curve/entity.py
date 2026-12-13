"""Base commune des entités du plugin.

Une « entité » Home Assistant est un objet qui a un état visible dans HA : une
valeur réglable (number), une liste de choix (select), un interrupteur
(switch), un texte (text), une mesure (sensor)...

Les entités du plugin appartiennent à un ensemble de réglages (targets.py) :

- les réglages d'un VTherm : identifiant unique "<identifiant du VTherm>_<clé>",
  rattachées à l'appareil existant du VTherm. Elles apparaissent donc sur la
  page de cet appareil (Paramètres → Appareils et services → Versatile
  Thermostat → le thermostat), comme le fait le plugin auto-start/stop ;
- les réglages centraux : identifiant unique "central_<clé>", rattachées à
  l'appareil de la configuration centrale de Versatile Thermostat (avec le
  reste de la configuration centrale) ; sans configuration centrale VT, à un
  appareil créé par le plugin, « Courbe de consigne – réglages centraux »
  (voir PluginRuntime._sync_central_entities).

L'identifiant unique est enregistré par HA dans son registre des entités : c'est
ce qui permet à HA de retrouver l'entité (son nom personnalisé, son historique...)
d'un redémarrage à l'autre.

Quand un thermostat suit les réglages centraux, ses entités de réglage de la
courbe sont « indisponibles » : on règle alors la courbe sur l'appareil des
réglages centraux. Seuls « Courbe de consigne » et « Utiliser les réglages
centraux » restent disponibles.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import TYPE_CHECKING, Any, NoReturn

from homeassistant.core import HomeAssistant, callback
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.device_registry import DeviceEntryType
from homeassistant.helpers.entity import Entity

from .changes import ChangeError
from .const import CENTRAL_UID, DOMAIN
from .units import details_to_display, temperature_scale

if TYPE_CHECKING:
    from .runtime import PluginRuntime
    from .targets import SettingsTarget

#: Nom de l'appareil des réglages centraux (créé par le plugin).
CENTRAL_DEVICE_NAME = "Courbe de consigne – réglages centraux"


def central_device_info() -> dict[str, Any]:
    """La description de l'appareil des réglages centraux du plugin.

    Il ne sert que s'il n'y a pas de configuration centrale dans VT. Il est
    créé au nom de l'entrée de configuration du plugin (voir
    PluginRuntime._central_device) : il disparaît avec le plugin. Ce sont les
    arguments de DeviceRegistry.async_get_or_create.
    """
    return {
        "identifiers": {(DOMAIN, CENTRAL_UID)},
        # Nom traduit (translations/*.json, rubrique « device ») ; à défaut, le nom français.
        "translation_key": CENTRAL_UID,
        "name": CENTRAL_DEVICE_NAME,
        "manufacturer": "VTherm Setpoint Curve",
        "model": "Réglages centraux",
        "entry_type": DeviceEntryType.SERVICE,
    }


class CurveEntity(Entity):
    """Ce que toutes les entités du plugin ont en commun."""

    # Le nom affiché est « nom de l'appareil + nom de l'entité » ; le nom de
    # l'entité vient des traductions (translations/fr.json), d'après la clé.
    _attr_has_entity_name = True
    # HA n'a pas besoin d'interroger ces entités régulièrement : elles
    # préviennent elles-mêmes HA quand leur état change.
    _attr_should_poll = False
    # True pour un réglage de la courbe (qui peut venir des réglages centraux),
    # False pour un réglage propre au thermostat (marche / arrêt, suivre les
    # réglages centraux) et pour le capteur.
    _follows_central = True

    def __init__(
        self,
        runtime: PluginRuntime,
        target: SettingsTarget,
        device: dr.DeviceEntry,
        key: str,
    ) -> None:
        self._runtime = runtime
        self._target = target
        self._key = key
        self._attr_unique_id = f"{target.uid}_{key}"
        self._attr_translation_key = key
        # Rattachement à un appareil existant (celui du VTherm, ou celui des
        # réglages centraux). On donne directement l'appareil (device_entry) au
        # lieu de le décrire (device_info) : HA relie alors l'entité à cet
        # appareil sans en créer un nouveau, et sans inscrire le plugin comme
        # « propriétaire » d'un appareil de VT.
        self.device_entry = device

    @property
    def available(self) -> bool:
        """Indisponible si le thermostat suit les réglages centraux (voir en-tête)."""
        if self._follows_central and not self._target.is_central:
            return not self._target.settings.use_central
        return True

    async def async_added_to_hass(self) -> None:
        """S'abonne aux changements de son ensemble de réglages.

        Un réglage peut changer sans passer par cette entité (tableau de bord,
        copie des réglages centraux...) : l'entité doit alors se mettre à jour.
        async_on_remove : le désabonnement se fera tout seul quand l'entité sera
        retirée de HA.
        """
        await super().async_added_to_hass()
        self.async_on_remove(self._target.add_listener(self._handle_target_update))

    @callback
    def _handle_target_update(self) -> None:
        """Les réglages ont changé : on met à jour l'état affiché dans HA."""
        self.async_write_ha_state()

    def _apply(self, changes: Mapping[str, Any]) -> None:
        """Applique une modification, ou la refuse avec un message lisible.

        ServiceValidationError : HA affiche le message (traduit, voir
        translations/fr.json, rubrique « exceptions ») dans une bulle, et
        l'ancienne valeur est gardée.
        """
        try:
            self._runtime.async_change_settings(self._target, changes)
        except ChangeError as err:
            raise_change_error(self._runtime.hass, err)


def raise_change_error(hass: HomeAssistant, err: ChangeError) -> NoReturn:
    """Refuse une modification avec un message lisible (ServiceValidationError).

    Les valeurs du message sont données dans l'unité de Home Assistant (les
    réglages sont enregistrés en °C, voir units.py) ; {unit} est cette unité.
    """
    details = details_to_display(err.field, err.details, temperature_scale(hass))
    placeholders = {name: _fmt(value) for name, value in details.items()}
    placeholders["unit"] = "°F" if temperature_scale(hass) != 1.0 else "°C"
    raise ServiceValidationError(
        translation_domain=DOMAIN,
        translation_key=err.code,
        translation_placeholders=placeholders,
    ) from err


def _fmt(value: Any) -> str:
    """Valeur lisible pour un message : 10.0 → "10", 0.5 → "0.5"."""
    if isinstance(value, float):
        return f"{value:g}"
    return "" if value is None else str(value)
