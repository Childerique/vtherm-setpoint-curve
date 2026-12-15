"""VTherm Setpoint Curve : plugin pour Versatile Thermostat (VTherm over_climate).

Le plugin décale la consigne envoyée au climatiseur selon l'écart entre la
consigne et la température extérieure, avec une courbe (droite, logistique ou
formule) réglée de façon centrale ou par thermostat.

Ce fichier contient ce que Home Assistant appelle :

- async_migrate_entry : une seule fois, pour mettre à jour une ancienne entrée
  de configuration (versions 0.2 à 0.4 du plugin) ;
- async_setup_entry : quand HA démarre, ou quand on ajoute / recharge le plugin ;
- async_unload_entry : quand on recharge ou supprime le plugin ;
- async_remove_entry : quand on supprime le plugin.

Pour comprendre le reste :
- runtime.py   : la mémoire du plugin et le lien entre les entités, VT et le calcul ;
  ses parties : entity_sync.py (création des entités), dashboard_data.py
  (données du tableau de bord), targets.py (réglages et mémoire de chaque
  thermostat), vtherm_access.py (lecture de VT et de HA) ;
- manager.py   : ce que VT appelle avant d'envoyer une consigne ;
- algorithm.py et curve.py : le calcul lui-même (sans Home Assistant) ;
- formula.py   : la lecture et le calcul des formules de l'utilisateur ;
- changes.py   : la vérification des réglages modifiés ;
- storage.py   : le fichier où sont enregistrés les réglages ;
- entity.py, number.py, select.py, switch.py, text.py, sensor.py : les entités ;
- websocket_api.py : les commandes des écrans du tableau de bord VTherm ;
- www/         : les écrans du tableau de bord (construits depuis le dossier ui/) ;
- config_flow.py : l'écran de configuration (température extérieure) ;
- migration.py : la mise à jour depuis les anciennes versions.
"""

from __future__ import annotations

import logging
from importlib.metadata import PackageNotFoundError
from importlib.metadata import version as package_version
from pathlib import Path
from typing import Any

from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EVENT_CORE_CONFIG_UPDATE
from homeassistant.core import CoreState, Event, HomeAssistant, callback
from homeassistant.exceptions import ConfigEntryError, ConfigEntryNotReady
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.start import async_at_started
from homeassistant.loader import async_get_integration

from .const import (
    CONF_FORCED_OUTDOOR,
    DASHBOARD_DOMAIN,
    DASHBOARD_VERSION,
    DOMAIN,
    FACTORY_NAME,
    MIN_API_VERSION,
    PLATFORMS,
    STATIC_URL,
    UI_MODULE,
    VT_DOMAIN,
)
from .manager import SetpointCurveFactory
from .migration import async_migrate_legacy_entry
from .runtime import PluginRuntime, get_runtime
from .storage import SettingsStore
from .units import temperature_to_celsius
from .vtherm_access import as_number, async_ask_vtherm_to_recalculate, find_vtherm_entity, known_vtherms
from .websocket_api import async_register_commands

_LOGGER = logging.getLogger(__name__)

#: Le dossier des écrans du tableau de bord (fichiers JavaScript construits).
_WWW_DIR = Path(__file__).parent / "www"
#: Marque, dans hass.data, que HA sert déjà ce dossier (on ne peut le déclarer
#: qu'une fois par démarrage de HA).
_STATIC_REGISTERED = f"{DOMAIN}_static_registered"


async def async_migrate_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Mise à jour d'une ancienne entrée de configuration.

    HA l'appelle avant async_setup_entry quand la version de l'entrée est plus
    ancienne que celle du plugin (voir CONFIG_ENTRY_MINOR_VERSION). Les étapes
    s'enchaînent : une entrée 1.1 passe par 1.2 puis 1.3.
    """
    if entry.version != 1:
        return True
    if entry.minor_version < 2:
        # Versions 0.2 à 0.4 : voir migration.py.
        conf = {**entry.data, **entry.options}
        new_data = await async_migrate_legacy_entry(hass, conf)
        hass.config_entries.async_update_entry(entry, data=new_data, options={}, minor_version=2)
        _LOGGER.info("Configuration du plugin mise à jour pour la version 0.5")
    if entry.minor_version < 3:
        # Avant la 0.6.3, la température extérieure imposée était enregistrée
        # dans l'unité de Home Assistant ; elle l'est maintenant en °C. Elle a
        # forcément été saisie dans l'unité actuelle de HA : on la convertit
        # depuis celle-ci (rien ne change en °C).
        data = {**entry.data, **entry.options}
        forced = as_number(data.get(CONF_FORCED_OUTDOOR))
        if forced is not None:
            data[CONF_FORCED_OUTDOOR] = temperature_to_celsius(hass, forced)
        hass.config_entries.async_update_entry(entry, data=data, options={}, minor_version=3)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Chargement du plugin.

    Ordre des étapes, et pourquoi :
    1. vérifier que Versatile Thermostat est là ;
    2. lire le fichier des réglages et créer la mémoire du plugin (encore « pas
       prête » : le plugin ne modifie aucune consigne) ;
    3. charger les plateformes : HA crée les entités de chaque VTherm ;
    4. seulement ensuite, se déclarer prêt et s'enregistrer auprès de VT ;
    5. programmer une vérification de sécurité, une minute après le démarrage ;
    6. déclarer les écrans du tableau de bord VTherm, s'il est installé.
    """
    # 1. VT doit être chargé avant le plugin. Le manifest le demande déjà
    # (« dependencies ») ; on vérifie quand même pour un message clair.
    if VT_DOMAIN not in hass.config.components:
        raise ConfigEntryNotReady("Versatile Thermostat n'est pas encore chargé")
    try:
        # vtherm_api est la bibliothèque de VT pour les plugins (installée avec VT).
        from vtherm_api import VThermAPI  # noqa: PLC0415 - import seulement si VT est là
    except ImportError as err:
        raise ConfigEntryNotReady(
            "La bibliothèque vtherm-api est absente : installe Versatile Thermostat 12 ou plus récent"
        ) from err
    _warn_if_api_too_old()
    api = _existing_vtherm_api(hass, VThermAPI)
    if api is None:
        # VT n'a pas d'API tant qu'aucun VTherm n'existe (ou après la suppression
        # du dernier). HA réessaiera de charger le plugin un peu plus tard.
        raise ConfigEntryNotReady("L'API de Versatile Thermostat n'existe pas encore (aucun VTherm chargé)")
    # Une API trop ancienne n'a pas les fonctions dont le plugin a besoin : on
    # s'arrête avec un message clair, plutôt qu'avec une erreur Python plus loin.
    missing = [name for name in _REQUIRED_API_METHODS if not callable(getattr(api, name, None))]
    if missing:
        raise ConfigEntryError(
            f"vtherm-api est trop ancienne (il manque {', '.join(missing)}) : "
            f"mets à jour Versatile Thermostat (version 12 ou plus récente, vtherm-api {MIN_API_VERSION} ou plus récente)"
        )

    # 2. Le fichier des réglages, puis la mémoire du plugin, rangée dans
    # hass.data pour que tous les fichiers (et les gestionnaires attachés aux
    # VTherm) puissent la retrouver.
    store = SettingsStore(hass)
    await store.async_load()
    # Aucun réglage enregistré : c'est le premier ajout du plugin (ou un nouvel
    # ajout après l'avoir supprimé).
    first_install = not store.uids()
    runtime = PluginRuntime(hass, entry, store)
    hass.data[DOMAIN] = runtime

    # 3. Chargement des plateformes number, sensor et switch (voir les fichiers
    # du même nom). HA attend que les entités soient ajoutées.
    try:
        await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    except Exception:
        # Plus d'abonnement ni de renvoi régulier (voir injection.py).
        runtime.async_shutdown()
        hass.data.pop(DOMAIN, None)
        raise

    # Suivre la création et la suppression des VTherm pendant que HA tourne.
    # entry.async_on_unload : HA annulera l'abonnement au déchargement.
    entry.async_on_unload(
        hass.bus.async_listen(er.EVENT_ENTITY_REGISTRY_UPDATED, runtime.async_handle_registry_event)
    )
    # Suivre la création et la suppression de la configuration centrale de VT
    # (son appareil), où sont rattachés les réglages centraux du plugin.
    entry.async_on_unload(hass.bus.async_listen(dr.EVENT_DEVICE_REGISTRY_UPDATED, runtime.async_handle_device_event))
    # Être prévenu quand l'utilisateur modifie la configuration du plugin.
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    # L'unité des températures de HA (°C / °F) est lue au chargement par les
    # entités (affichage des réglages, voir units.py) : si elle change, on
    # recharge le plugin. Les réglages, enregistrés en °C, ne changent pas.
    unit_at_setup = hass.config.units.temperature_unit

    @callback
    def _core_config_updated(_event: Event) -> None:
        if hass.config.units.temperature_unit != unit_at_setup:
            _LOGGER.info("Unité des températures de Home Assistant changée : rechargement du plugin")
            hass.config_entries.async_schedule_reload(entry.entry_id)

    entry.async_on_unload(hass.bus.async_listen(EVENT_CORE_CONFIG_UPDATE, _core_config_updated))

    # 4. Prêt : on s'enregistre auprès de VT. VT attache alors un gestionnaire
    # (manager.py) à chaque VTherm over_climate, y compris à ceux qui tournent
    # déjà.
    runtime.ready = True
    api.register_feature_manager(SetpointCurveFactory())
    _LOGGER.info("Courbe de consigne enregistrée auprès de Versatile Thermostat")

    # Si HA tourne déjà, on demande à chaque VTherm de recalculer : tout de
    # suite au premier ajout du plugin ; selon les règles de VT lors d'un
    # rechargement (il n'envoie alors rien si la consigne ne change pas). Au
    # démarrage de HA, VT s'en charge lui-même.
    if hass.state is CoreState.running:
        await runtime.async_recalculate_all(force=first_install)

    # 5. Filet de sécurité : une minute après le démarrage de HA (ou après
    # l'ajout du plugin si HA tourne déjà), on vérifie que chaque VTherm a bien
    # reçu le gestionnaire du plugin. async_at_started appelle la fonction dès
    # que HA a fini de démarrer, ou tout de suite s'il tourne déjà ; la valeur
    # renvoyée annule l'attente si le plugin est déchargé avant.
    entry.async_on_unload(async_at_started(hass, runtime.async_schedule_attach_check))

    # 6. Les commandes et les écrans du tableau de bord VTherm.
    async_register_commands(hass)
    await _async_register_dashboard(hass, api)
    return True


async def _async_register_dashboard(hass: HomeAssistant, api: Any) -> None:
    """Déclare les écrans du plugin au tableau de bord VTherm, s'il est installé.

    Le tableau de bord charge un module JavaScript par plugin. On lui donne :
    - l'adresse du module : HA sert le dossier www/ du plugin sous STATIC_URL ;
      « ?v=<version> » oblige le navigateur à recharger le module après une
      mise à jour du plugin ;
    - les versions du tableau de bord avec lesquelles les écrans fonctionnent ;
      en dehors, le tableau de bord ne charge pas le module et dit pourquoi
      (Configuration → Plugins).
    Sans tableau de bord, rien n'est déclaré : le plugin fonctionne avec ses
    entités seules.
    """
    if DASHBOARD_DOMAIN not in hass.config.components:
        return
    register = getattr(api, "register_ui_plugin", None)
    unregister = getattr(api, "unregister_ui_plugin", None)
    if not callable(register) or not callable(unregister):
        _LOGGER.warning("vtherm-api est trop ancienne pour les écrans du tableau de bord : mets à jour Versatile Thermostat")
        return
    if not (_WWW_DIR / UI_MODULE).is_file():
        _LOGGER.warning("Écrans du tableau de bord introuvables (%s) : réinstalle le plugin", _WWW_DIR / UI_MODULE)
        return
    if not hass.data.get(_STATIC_REGISTERED):
        await hass.http.async_register_static_paths([StaticPathConfig(STATIC_URL, str(_WWW_DIR), cache_headers=False)])
        hass.data[_STATIC_REGISTERED] = True
    integration = await async_get_integration(hass, DOMAIN)
    # Déjà déclaré (rechargement du plugin) : on remplace la déclaration.
    unregister(DOMAIN)
    try:
        register(DOMAIN, f"{STATIC_URL}/{UI_MODULE}?v={integration.version}", DASHBOARD_VERSION, requires=["core"])
    except ValueError as err:
        _LOGGER.warning("Écrans du tableau de bord non déclarés : %s", err)
        return
    _LOGGER.info("Écrans de la courbe de consigne ajoutés au tableau de bord VTherm")


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """L'utilisateur a modifié la configuration du plugin (température extérieure)."""
    runtime = get_runtime(hass)
    if runtime is None:
        return
    runtime.load_options(entry)
    runtime.async_request_update()


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Déchargement du plugin (rechargement ou suppression de l'intégration).

    Les gestionnaires déjà attachés aux VTherm restent chez VT jusqu'au
    rechargement de chaque thermostat. Ils ne trouvent plus la mémoire du plugin
    et ne modifient donc plus rien.

    On ne fait rien renvoyer au climatiseur ici : lors d'un simple rechargement,
    le plugin revient aussitôt avec les mêmes réglages : un envoi serait un
    ordre inutile au climatiseur. (Si le plugin est désactivé, VT renvoie sa
    consigne normale à son prochain calcul.)
    """
    runtime = get_runtime(hass)
    if runtime is not None:
        runtime.async_shutdown()

    if not await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        if runtime is not None:
            runtime.closing = False
            runtime.ready = True  # échec : le plugin reste en place
            # async_shutdown a annulé les envois en attente : on les redemande
            # (rien n'est envoyé si la consigne ne change pas).
            runtime.async_request_update()
            # Elle a aussi annulé la vérification de sécurité, le suivi de la
            # température extérieure et le renvoi régulier de la température
            # corrigée : on les relance.
            runtime.async_schedule_attach_check(hass)
            runtime.async_resume()
        return False

    try:
        from vtherm_api import VThermAPI  # noqa: PLC0415

        api = _existing_vtherm_api(hass, VThermAPI)
    except ImportError:
        api = None
    if api is not None:
        api.unregister_feature_manager(FACTORY_NAME)
        # Le tableau de bord ne propose plus les écrans du plugin.
        unregister_ui = getattr(api, "unregister_ui_plugin", None)
        if callable(unregister_ui):
            unregister_ui(DOMAIN)

    hass.data.pop(DOMAIN, None)
    if runtime is not None:
        # Écrit tout de suite les réglages qui étaient en attente d'écriture.
        await runtime.store.async_save_now()
    return True


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Suppression du plugin (après son déchargement).

    - le fichier des réglages est supprimé ;
    - chaque VTherm est invité à recalculer : sans le plugin, il renvoie sa
      consigne normale (tout de suite, ou à la fin de sa période de régulation).
    """
    del entry
    await SettingsStore(hass).async_remove_file()
    for uid, info in known_vtherms(hass).items():
        thermostat = find_vtherm_entity(hass, uid)
        if thermostat is not None:
            await async_ask_vtherm_to_recalculate(thermostat, info.title, force=False)


def _existing_vtherm_api(hass: HomeAssistant, api_class: Any) -> Any | None:
    """L'API que VT a créée, ou None si elle n'existe pas.

    Attention : VThermAPI.get_vtherm_api CRÉE une API vide quand elle n'existe
    pas. VT ne crée la sienne (plus complète) que si aucune n'existe ; si le
    plugin créait la sienne en premier, VT ne pourrait plus démarrer ses
    thermostats. On vérifie donc d'abord qu'elle existe déjà, à l'endroit où VT
    la range (hass.data["versatile_thermostat"]["vtherm_api"]).
    """
    try:
        from vtherm_api.const import VTHERM_API_NAME  # noqa: PLC0415
    except ImportError:
        return None
    vt_data = hass.data.get(VT_DOMAIN)
    if not isinstance(vt_data, dict) or vt_data.get(VTHERM_API_NAME) is None:
        return None
    # L'API existe : get_vtherm_api la renvoie sans rien créer.
    return api_class.get_vtherm_api(hass)


#: Les fonctions de l'API de VT dont le plugin a besoin.
_REQUIRED_API_METHODS = ("register_feature_manager", "unregister_feature_manager")


def _warn_if_api_too_old() -> None:
    """Avertissement (jamais une erreur) si vtherm-api est plus ancienne que prévu.

    Ce n'est qu'un avertissement : ce qui compte, c'est que les fonctions
    nécessaires existent (_REQUIRED_API_METHODS), vérifié dans
    async_setup_entry.
    """
    try:
        installed = package_version("vtherm-api")
    except PackageNotFoundError:
        return
    try:
        from packaging.version import Version  # noqa: PLC0415

        too_old = Version(installed) < Version(MIN_API_VERSION)
    except Exception:  # noqa: BLE001 - numéro de version illisible : on ne vérifie pas
        return
    if too_old:
        _LOGGER.warning(
            "vtherm-api %s est installée, le plugin a été écrit pour la version %s ou plus récente. "
            "Mets à jour Versatile Thermostat si la consigne n'est pas modifiée.",
            installed,
            MIN_API_VERSION,
        )
