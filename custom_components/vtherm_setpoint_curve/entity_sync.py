"""Créer et supprimer les entités du plugin (une partie de PluginRuntime).

EntitySyncMixin regroupe les méthodes de PluginRuntime (runtime.py) qui
mettent les entités et les appareils du plugin en accord avec la liste des
VTherm : création des entités d'un nouveau VTherm, des réglages centraux (sur
l'appareil de la configuration centrale de VT, ou sur un appareil du plugin),
ménage quand un VTherm disparaît, réaction aux registres des entités et des
appareils.

Ce n'est pas une classe à utiliser seule : PluginRuntime hérite d'elle, et
ses méthodes utilisent les attributs de PluginRuntime (self.hass,
self.thermostats, self.store...). Le code est simplement rangé à part pour
que runtime.py reste lisible.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Mapping
from typing import TYPE_CHECKING, Any

from homeassistant.components.climate import DOMAIN as CLIMATE_DOMAIN
from homeassistant.const import Platform
from homeassistant.core import Event, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.event import async_call_later

from .algorithm import Settings
from .const import (
    CENTRAL_UID,
    CORRECTED_SENSOR_KEY,
    DOMAIN,
    NUMBER_PARAMS,
    PLATFORMS,
    SELECT_PARAMS,
    SENSOR_KEY,
    SWITCH_PARAMS,
    TEXT_PARAMS,
    VT_DOMAIN,
)
from .entity import central_device_info
from .targets import SettingsTarget, ThermostatRuntime
from .vtherm_access import VThermInfo, known_vtherms, vt_central_device

if TYPE_CHECKING:
    from homeassistant.helpers.entity import Entity
    from homeassistant.helpers.entity_platform import AddEntitiesCallback

    from .runtime import PluginRuntime  # seulement pour les annotations (pas d'import circulaire)


_LOGGER = logging.getLogger(__name__)

#: Les clés d'entités, rangées par plateforme (utile pour le ménage).
_KEYS_BY_PLATFORM: dict[Platform, tuple[str, ...]] = {
    Platform.NUMBER: tuple(p.key for p in NUMBER_PARAMS),
    Platform.SWITCH: tuple(p.key for p in SWITCH_PARAMS),
    Platform.SELECT: tuple(p.key for p in SELECT_PARAMS),
    Platform.TEXT: tuple(p.key for p in TEXT_PARAMS),
    Platform.SENSOR: (SENSOR_KEY, CORRECTED_SENSOR_KEY),
}


# Une « fabrique d'entités » : la fonction qu'une plateforme (number, switch...)
# fournit pour créer ses entités pour un ensemble de réglages donné. L'appareil
# est celui du VTherm, ou None pour les réglages centraux (les entités
# décrivent alors elles-mêmes leur appareil, créé par le plugin).
EntityBuilder = Callable[["PluginRuntime", SettingsTarget, "dr.DeviceEntry"], "list[Entity]"]


def uid_from_unique_id(unique_id: str) -> str | None:
    """Retrouve l'identifiant du VTherm dans l'identifiant unique d'une entité.

    Les entités du plugin ont pour identifiant "<identifiant du VTherm>_<clé>",
    ou "central_<clé>" pour les réglages centraux (renvoie alors CENTRAL_UID).

    Les clés les plus longues sont essayées d'abord : une clé peut finir comme
    une autre (« curve_type » est la fin de « …_curve_type »), et c'est la plus
    longue qui est la bonne.
    """
    keys = sorted((key for keys in _KEYS_BY_PLATFORM.values() for key in keys), key=len, reverse=True)
    for key in keys:
        suffix = f"_{key}"
        if unique_id.endswith(suffix):
            return unique_id[: -len(suffix)]
    return None


class EntitySyncMixin:
    """Les méthodes de PluginRuntime qui créent et suppriment les entités (voir plus haut)."""

    # --- création et suppression des entités -------------------------------

    @callback
    def register_platform(self, platform: Platform, add_entities: AddEntitiesCallback, builder: EntityBuilder) -> None:
        """Appelé par chaque plateforme (number.py...) lors de son chargement."""
        self._platforms[platform] = (add_entities, builder)
        self.async_sync_thermostats()

    @callback
    def async_sync_thermostats(self) -> None:
        """Met les entités du plugin en accord avec la liste des VTherm.

        - crée les entités des VTherm over_climate qui n'en ont pas encore ;
        - supprime les entités (et les réglages enregistrés) des VTherm qui
          n'existent plus.
        Peut être appelée autant de fois que l'on veut : elle ne fait que ce qui
        manque.
        """
        if self.closing or len(self._platforms) < len(PLATFORMS):
            return  # déchargement en cours, ou plateformes pas toutes chargées
        if self._syncing:
            # Appelée de nouveau pendant qu'elle tourne (une suppression ou une
            # création qu'elle fait prévient aussitôt le plugin) : on refera un
            # tour à la fin, plutôt que de tout mélanger.
            self._sync_again = True
            return
        self._syncing = True
        try:
            self._sync_again = True
            while self._sync_again:
                self._sync_again = False
                self._sync_once()
        finally:
            self._syncing = False

    @callback
    def _sync_once(self) -> None:
        """Un tour de async_sync_thermostats."""
        known = known_vtherms(self.hass)
        self._remove_orphans(known)

        self._sync_central_entities()

        device_registry = dr.async_get(self.hass)
        for uid, info in known.items():
            if uid in self.thermostats or info.disabled:
                continue
            device = device_registry.async_get(info.device_id)
            if device is None:
                continue
            if not self.store.has(uid):
                # Nouveau VTherm : il démarre avec les réglages par défaut,
                # enregistrés tout de suite.
                self.store.set(uid, Settings())
            thermostat_runtime = ThermostatRuntime(info, self.store.get(uid, Settings()), self.store.get_memory(uid))
            self.thermostats[uid] = thermostat_runtime
            for add_entities, builder in self._platforms.values():
                add_entities(builder(self, thermostat_runtime, device))
            # Température corrigée (voir injection.py) : premier calcul, et
            # renvoi régulier s'il est demandé.
            self.async_injection_settings_changed(thermostat_runtime)
            _LOGGER.info("%s : entités de la courbe de consigne ajoutées", info.title)

    def _central_device(self) -> dr.DeviceEntry:
        """L'appareil des réglages centraux.

        Celui de la configuration centrale de VT s'il existe ; sinon un appareil
        du plugin, « Courbe de consigne – réglages centraux » (créé s'il manque).
        """
        device = vt_central_device(self.hass)
        if device is not None:
            return device
        return dr.async_get(self.hass).async_get_or_create(config_entry_id=self.entry_id, **central_device_info())

    def _central_registry_entries(self) -> list[er.RegistryEntry]:
        """Les entités des réglages centraux connues du registre de HA."""
        registry = er.async_get(self.hass)
        return [
            entry
            for entry in er.async_entries_for_config_entry(registry, self.entry_id)
            if uid_from_unique_id(entry.unique_id) == CENTRAL_UID
        ]

    @callback
    def _sync_central_entities(self) -> None:
        """Crée les entités des réglages centraux, et les garde sur le bon appareil.

        - première fois : création, sur l'appareil de la configuration centrale
          de VT, ou sur celui du plugin s'il n'y en a pas ;
        - configuration centrale de VT créée ou supprimée ensuite : les entités
          changent d'appareil (même identifiant, donc même historique et mêmes
          noms personnalisés ; les réglages sont enregistrés à part) ;
        - si HA a supprimé ces entités avec l'appareil de VT, elles sont recréées
          sur celui du plugin.
        L'appareil du plugin est supprimé quand il n'a plus d'entité.
        """
        device = self._central_device()
        entries = self._central_registry_entries()
        self._central_entity_ids = {entry.entity_id for entry in entries}
        registered = bool(entries)
        # Recréées seulement si elles ont été inscrites puis supprimées par HA
        # (pas pendant leur inscription, qui suit de peu leur création).
        removed_by_ha = self._central_registered and not registered
        self._central_registered = registered
        if not self._central_entities_added or removed_by_ha:
            self._central_entities_added = True
            self._central_registered = False
            for add_entities, builder in self._platforms.values():
                add_entities(builder(self, self.central, device))
        elif any(entry.device_id != device.id for entry in entries):
            # Nouvel appareil, ou appareil supprimé (HA a alors retiré le lien).
            registry = er.async_get(self.hass)
            for entry in entries:
                if entry.device_id != device.id:
                    registry.async_update_entity(entry.entity_id, device_id=device.id)
            _LOGGER.info("Réglages centraux de la courbe de consigne déplacés sur l'appareil « %s »", device.name)
        self._remove_empty_plugin_device(device.id)

    @callback
    def _remove_empty_plugin_device(self, used_device_id: str) -> None:
        """Supprime l'appareil des réglages centraux du plugin s'il ne sert plus."""
        device_registry = dr.async_get(self.hass)
        own = device_registry.async_get_device_by_identifier((DOMAIN, CENTRAL_UID), self.entry_id)
        if own is None or own.id == used_device_id:
            return
        if er.async_entries_for_device(er.async_get(self.hass), own.id, include_disabled_entities=True):
            return
        device_registry.async_remove_device(own.id)

    def _remove_orphans(self, known: Mapping[str, VThermInfo]) -> None:
        """Fait le ménage pour les VTherm que le plugin ne gère plus.

        - Les entités sont supprimées dès que le VTherm n'est plus géré : VTherm
          supprimé, ou passé en régulation par vanne (le plugin n'aurait plus
          d'effet sur lui).
        - Les réglages enregistrés ne sont supprimés que si le VTherm lui-même
          n'existe plus. Un VTherm repassé de la régulation par vanne à un autre
          mode retrouve ainsi ses réglages.
        """
        registry = er.async_get(self.hass)
        for registry_entry in er.async_entries_for_config_entry(registry, self.entry_id):
            uid = uid_from_unique_id(registry_entry.unique_id)
            if uid is not None and uid != CENTRAL_UID and uid not in known:
                _LOGGER.info("Suppression de %s : son VTherm n'est plus géré par le plugin", registry_entry.entity_id)
                registry.async_remove(registry_entry.entity_id)
        existing_vtherms = {entry.entry_id for entry in self.hass.config_entries.async_entries(VT_DOMAIN)}
        for uid in self.store.uids():
            if uid not in existing_vtherms:
                self.store.remove(uid)
        # La mémoire de calcul des VTherm qui ne sont plus gérés, ou dont
        # l'entrée de VT est désactivée : ils n'apparaissent plus sur le tableau
        # de bord. Leurs réglages restent enregistrés ; réactivé, le VTherm
        # repart de ces réglages (voir _sync_once).
        for uid in [uid for uid in self.thermostats if uid not in known or known[uid].disabled]:
            self.thermostats.pop(uid).stop_keepalive()
            self._pending.discard(uid)

    @callback
    def async_handle_registry_event(self, event: Event[er.EventEntityRegistryUpdatedData]) -> None:
        """Réagit à l'ajout, à la modification ou à la suppression d'une entité.

        - une entité climate : un VTherm créé ou supprimé ajoute ou retire son
          entité climate dans le registre ;
        - une entité des réglages centraux supprimée par HA : c'est ce qui se
          passe quand on supprime la configuration centrale de VT (HA supprime
          les entités de son appareil). On les recrée alors sur l'appareil du
          plugin, une seconde plus tard, quand HA a fini de les retirer.
        """
        entity_id = event.data["entity_id"]
        action = event.data["action"]
        if entity_id.startswith(f"{CLIMATE_DOMAIN}."):
            self.async_sync_thermostats()
            return
        if action == "create":
            entry = er.async_get(self.hass).async_get(entity_id)
            if entry is not None and entry.config_entry_id == self.entry_id and uid_from_unique_id(entry.unique_id) == CENTRAL_UID:
                self._central_entity_ids.add(entity_id)
        elif action == "remove" and entity_id in self._central_entity_ids:
            self._central_entity_ids.discard(entity_id)
            if not self._central_entity_ids and not self.closing:
                self._sync_later()

    @callback
    def _sync_later(self) -> None:
        """Synchronise dans une seconde (une seule fois, même si on le demande plusieurs fois)."""
        if self._cancel_sync_later is not None:
            return

        @callback
        def _run(_now: Any) -> None:
            self._cancel_sync_later = None
            self.async_sync_thermostats()

        self._cancel_sync_later = async_call_later(self.hass, 1, _run)

    @callback
    def async_handle_device_event(self, event: Event[dr.EventDeviceRegistryUpdatedData]) -> None:
        """Réagit à la création ou à la suppression d'un appareil.

        C'est peut-être la configuration centrale de VT : les réglages centraux
        du plugin changent alors d'appareil. Pour une suppression, on attend une
        seconde que HA ait fini de défaire les liens vers cet appareil.
        """
        action = event.data["action"]
        if action == "create":
            self.async_sync_thermostats()
        elif action == "remove" and not self.closing:
            self._sync_later()
