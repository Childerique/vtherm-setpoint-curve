"""Le « gestionnaire » que Versatile Thermostat attache à chaque thermostat.

Comment VT utilise les plugins (bibliothèque vtherm_api, fournie avec VT) :

1. Au chargement, le plugin enregistre une « fabrique » (SetpointCurveFactory)
   auprès de VT (voir __init__.py).
2. Pour chaque VTherm, VT demande à la fabrique si elle le prend en charge
   (supports), puis lui demande de créer un gestionnaire (create).
3. VT appelle ensuite le gestionnaire à des moments précis :
   - adjust_regulated_temperature : juste avant d'envoyer une consigne au
     climatiseur. C'est là que le plugin applique sa courbe ;
   - refresh_state : à chaque cycle de VT (toutes les quelques minutes) ;
   - les autres méthodes (post_init, start_listening, stop_listening,
     restore_state, add_listener) font partie du contrat que VT impose à tous
     les gestionnaires ; ici elles n'ont presque rien à faire.

Le gestionnaire ne garde aucun réglage : à chaque appel, il va chercher la
mémoire du plugin (runtime.py) dans hass.data. Pourquoi ? VT garde ses
gestionnaires jusqu'au rechargement du thermostat ; si l'on recharge le plugin
seul, VT continue d'utiliser les anciens gestionnaires. En allant toujours
chercher la mémoire actuelle, ils continuent de fonctionner (et ne font plus
rien quand le plugin est supprimé).
"""

from __future__ import annotations

import logging
from typing import Any

from homeassistant.core import HomeAssistant

from .const import (
    FACTORY_NAME,
    VT_AUTO_REGULATION_VALVE,
    VT_CONF_AUTO_REGULATION_MODE,
    VT_CONF_THERMOSTAT_TYPE,
    VT_THERMOSTAT_OVER_CLIMATE,
)
from .runtime import get_runtime
from .targets import ThermostatRuntime

_LOGGER = logging.getLogger(__name__)


class SetpointCurveManager:
    """Le gestionnaire d'un VTherm over_climate.

    Respecte deux contrats de vtherm_api : InterfaceFeatureManager (commun à
    tous les gestionnaires) et InterfaceSetpointModifier (la méthode
    adjust_regulated_temperature, qui modifie la consigne envoyée).
    """

    def __init__(self, thermostat: Any) -> None:
        # thermostat : l'objet Python du VTherm (une entité climate de VT).
        self._thermostat = thermostat
        self._hass: HomeAssistant = thermostat.hass
        # Identifiant unique du VTherm : la clé qui relie ce gestionnaire aux
        # entités du plugin pour ce thermostat.
        self._uid: str = thermostat.unique_id

    def _thermostat_runtime(self) -> ThermostatRuntime | None:
        """Les réglages de ce thermostat, si le plugin est chargé et prêt."""
        runtime = get_runtime(self._hass)
        if runtime is None or not runtime.ready:
            return None
        return runtime.thermostats.get(self._uid)

    # --- contrat InterfaceFeatureManager -----------------------------------

    @property
    def name(self) -> str:
        """Nom du gestionnaire (VT l'affiche dans ses journaux)."""
        return FACTORY_NAME

    @property
    def hass(self) -> HomeAssistant:
        """L'objet central de Home Assistant."""
        return self._hass

    @property
    def is_configured(self) -> bool:
        """True quand le plugin doit agir sur ce thermostat.

        VT n'appelle adjust_regulated_temperature que si c'est True. On renvoie
        False si le plugin n'est pas chargé, si les entités de ce thermostat
        n'existent pas encore ou si l'interrupteur « Courbe de consigne » est
        éteint.
        """
        thermostat_runtime = self._thermostat_runtime()
        return thermostat_runtime is not None and thermostat_runtime.settings.enabled

    @property
    def is_detected(self) -> bool:
        """Les autres gestionnaires détectent une situation (fenêtre ouverte...).

        Celui-ci ne détecte rien : il modifie seulement une consigne.
        """
        return False

    def post_init(self, entry_infos: dict[str, Any]) -> None:
        """Appelé par VT juste après la création du gestionnaire.

        On en profite pour créer les entités de ce thermostat si elles
        n'existent pas encore (cas d'un VTherm tout juste créé).
        """
        del entry_infos  # la configuration du VTherm n'est pas utilisée ici
        runtime = get_runtime(self._hass)
        if runtime is not None:
            runtime.async_sync_thermostats()
        _LOGGER.info("Courbe de consigne rattachée au VTherm %s", self._thermostat.name)

    async def start_listening(self, force: bool = False) -> None:
        """Rien à écouter : VT nous appelle quand il a besoin de nous."""
        del force

    def stop_listening(self) -> None:
        """Rien à arrêter (appelé quand VT décharge le thermostat)."""

    async def refresh_state(self) -> bool:
        """Appelé à chaque cycle de VT.

        Met à jour le capteur de diagnostic quand le VTherm ne chauffe ni ne
        refroidit. Renvoie False : ce gestionnaire ne change pas l'état du
        thermostat.
        """
        runtime = get_runtime(self._hass)
        if runtime is not None and runtime.ready:
            runtime.refresh(self._uid, self._thermostat)
        return False

    def restore_state(self, old_state: Any) -> None:
        """Rien à restaurer : les réglages sont dans le fichier du plugin (storage.py)."""
        del old_state

    def add_listener(self, func: Any) -> None:
        """Contrat VT : un abonnement à annuler à l'arrêt. Non utilisé ici."""
        del func

    # --- contrat InterfaceSetpointModifier ---------------------------------

    def adjust_regulated_temperature(
        self,
        desired: float,
        regulation_step: float,
        command_cause: str | None,
    ) -> float | None:
        """Consigne à envoyer au climatiseur, ou None pour garder celle de VT.

        - desired : la valeur que VT s'apprête à envoyer (la consigne, ou la
          consigne corrigée par l'auto-régulation de VT si elle est activée) ;
        - regulation_step : le pas auquel VT arrondit la valeur ensuite ;
        - command_cause : None pour un calcul normal, "underlying_tracking" quand
          VT recopie un changement fait sur l'appareil lui-même.

        Cette méthode doit être rapide et ne jamais attendre (VT l'appelle au
        milieu de son calcul). Une erreur ici est attrapée par VT, qui garde
        alors sa propre valeur.
        """
        runtime = get_runtime(self._hass)
        if runtime is None:
            return None
        return runtime.adjust(self._uid, self._thermostat, desired, regulation_step, command_cause)


class SetpointCurveFactory:
    """La fabrique que le plugin enregistre auprès de VT.

    Contrat InterfaceFeatureManagerFactory de vtherm_api : un nom, une méthode
    supports et une méthode create.
    """

    @property
    def name(self) -> str:
        """Nom stable : VT range le gestionnaire de chaque thermostat sous ce nom."""
        return FACTORY_NAME

    def supports(self, thermostat: Any) -> bool:
        """True pour un VTherm over_climate sans régulation par vanne.

        Les autres types (over_switch, over_valve) n'envoient pas de consigne à
        un climatiseur ; la régulation par vanne ne passe pas par le crochet
        utilisé par le plugin.
        """
        try:
            infos = thermostat.entry_infos or {}
            if infos.get(VT_CONF_THERMOSTAT_TYPE) != VT_THERMOSTAT_OVER_CLIMATE:
                return False
            if infos.get(VT_CONF_AUTO_REGULATION_MODE) == VT_AUTO_REGULATION_VALVE:
                return False
            return not bool(getattr(thermostat, "has_valve_regulation", False))
        except Exception:  # noqa: BLE001 - ne jamais bloquer la création d'un thermostat
            _LOGGER.exception("Impossible de lire le type du VTherm")
            return False

    def create(self, thermostat: Any) -> SetpointCurveManager:
        """Crée le gestionnaire d'un thermostat."""
        return SetpointCurveManager(thermostat)
