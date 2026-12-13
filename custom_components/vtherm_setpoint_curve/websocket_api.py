"""Les commandes que les écrans du tableau de bord VTherm envoient au plugin.

Le tableau de bord tourne dans le navigateur. Pour parler à Home Assistant, il
envoie des messages par la connexion « websocket » que l'interface de HA garde
ouverte. Chaque intégration peut déclarer ses propres types de messages : on
les appelle des « commandes ». Le plugin en déclare trois :

- vtherm_setpoint_curve/get : tous les réglages (centraux et par thermostat),
  le dernier calcul de chaque thermostat, les limites de chaque réglage et
  l'aide des formules. Les écrans l'appellent à l'ouverture et quand une entité
  du plugin change.
- vtherm_setpoint_curve/preview : la courbe que donneraient des réglages pas
  encore enregistrés, pour le graphique (et la vérification de la formule
  pendant la saisie). Rien n'est enregistré.
- vtherm_setpoint_curve/save : enregistre des réglages (bouton « Enregistrer »).
  Réservé aux administrateurs de HA, comme les autres écrans de configuration.

Les réponses sont des données (codes d'erreur compris) : les textes sont
traduits dans le navigateur, dans la langue de l'utilisateur.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .changes import ChangeError
from .const import DOMAIN, WS_GET, WS_PREVIEW, WS_SAVE
from .dashboard_data import display_error
from .runtime import get_runtime
from .units import changes_from_display, temperature_scale

#: Code d'erreur quand le plugin n'est pas chargé (désactivé, en rechargement...).
ERROR_NOT_LOADED = "not_loaded"
#: Code d'erreur pour un ensemble de réglages qui n'existe pas.
ERROR_NOT_FOUND = "not_found"

_REGISTERED = f"{DOMAIN}_websocket_registered"


@callback
def async_register_commands(hass: HomeAssistant) -> None:
    """Déclare les commandes auprès de HA (une seule fois par démarrage de HA).

    HA ne permet pas de retirer une commande : elles restent déclarées même si
    le plugin est déchargé. Elles répondent alors « not_loaded ».
    """
    if hass.data.get(_REGISTERED):
        return
    hass.data[_REGISTERED] = True
    websocket_api.async_register_command(hass, ws_get)
    websocket_api.async_register_command(hass, ws_preview)
    websocket_api.async_register_command(hass, ws_save)


@websocket_api.websocket_command({vol.Required("type"): WS_GET})
@callback
def ws_get(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Tous les réglages et le dernier calcul de chaque thermostat."""
    runtime = get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], ERROR_NOT_LOADED, "Le plugin VTherm Setpoint Curve n'est pas chargé")
        return
    connection.send_result(msg["id"], runtime.snapshot())


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_PREVIEW,
        # "central" ou l'identifiant d'un VTherm (son entrée de configuration).
        vol.Required("target"): str,
        # Les réglages modifiés dans l'écran, pas encore enregistrés.
        vol.Optional("changes", default={}): dict,
    }
)
@callback
def ws_preview(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """La courbe que donneraient ces réglages (rien n'est enregistré)."""
    runtime = get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], ERROR_NOT_LOADED, "Le plugin VTherm Setpoint Curve n'est pas chargé")
        return
    connection.send_result(msg["id"], runtime.preview(msg["target"], msg["changes"]))


@websocket_api.require_admin
@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SAVE,
        vol.Required("target"): str,
        vol.Required("changes"): dict,
    }
)
@callback
def ws_save(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]) -> None:
    """Enregistre des réglages, tous ensemble ou aucun.

    Réponse : {"ok": true, "snapshot": ...} (l'état complet, à jour), ou
    {"ok": false, "error": {"code", "field", "details"}} si une valeur est
    refusée (rien n'est alors enregistré).
    """
    runtime = get_runtime(hass)
    if runtime is None:
        connection.send_error(msg["id"], ERROR_NOT_LOADED, "Le plugin VTherm Setpoint Curve n'est pas chargé")
        return
    target = runtime.target(msg["target"])
    if target is None:
        connection.send_result(msg["id"], {"ok": False, "error": ChangeError(ERROR_NOT_FOUND).as_dict()})
        return
    # Le tableau de bord travaille dans l'unité de Home Assistant ; les
    # réglages sont enregistrés en °C (voir units.py).
    scale = temperature_scale(hass)
    try:
        runtime.async_change_settings(target, changes_from_display(msg["changes"], scale))
    except ChangeError as err:
        connection.send_result(msg["id"], {"ok": False, "error": display_error(err, scale)})
        return
    connection.send_result(msg["id"], {"ok": True, "snapshot": runtime.snapshot()})
