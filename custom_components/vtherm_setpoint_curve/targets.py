"""Ce que le plugin sait de chaque ensemble de réglages.

- SettingsTarget : un ensemble de réglages modifiable, avec les entités qui
  l'affichent (abonnées à ses changements) ;
- CentralTarget : les réglages centraux ;
- ThermostatRuntime : un VTherm, avec ses réglages, son dernier diagnostic
  (le capteur) et la mémoire de l'hystérésis ;
- Diagnostic : ce que publie le capteur de diagnostic ;
- InjectionState : ce que publie le capteur « température corrigée » (0.9) ;
- memory_conditions / path_from_conditions : les conditions enregistrées avec
  la mémoire de l'hystérésis.

Utilisé par runtime.py (la mémoire du plugin) et par les entités.
"""

from __future__ import annotations

import logging
from collections.abc import Callable, Mapping
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any

from .algorithm import Inputs, SendPath, Settings
from .const import (
    ATTR_CURVE_OFFSET,
    ATTR_GAP,
    ATTR_HELD,
    ATTR_HVAC_MODE,
    ATTR_INDOOR,
    ATTR_INDOOR_FACTOR,
    ATTR_OFFSET,
    ATTR_OUTDOOR,
    ATTR_OUTDOOR_SOURCE,
    ATTR_STATUS,
    ATTR_STEP,
    ATTR_UNROUNDED,
    ATTR_VTHERM_REQUEST,
    ATTR_VTHERM_SETPOINT,
    CENTRAL_UID,
    STATUS_WAITING,
)
from .vtherm_access import VThermInfo

if TYPE_CHECKING:
    from .storage import Memory

_LOGGER = logging.getLogger(__name__)


def memory_conditions(inputs: Inputs) -> tuple[Any, ...]:
    """Les conditions d'un calcul, comparées à celles de la mémoire de l'hystérésis.

    L'hystérésis ne s'applique que si elles n'ont pas changé depuis le calcul
    précédent (voir PluginRuntime.evaluate).
    """
    path = inputs.path
    return (
        inputs.mode,
        inputs.requested,
        inputs.setpoint,
        path.regulation_step,
        path.device_step,
        path.device_min,
        path.device_max,
    )


def path_from_conditions(conditions: tuple[Any, ...]) -> SendPath:
    """Reconstruit le SendPath enregistré dans la mémoire de l'hystérésis."""
    return SendPath(*conditions[3:7])


# ---------------------------------------------------------------------------
# Ce que le plugin sait d'un thermostat
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Diagnostic:
    """Ce que publie le capteur de diagnostic d'un thermostat."""

    status: str  # un des STATUS_* de const.py
    value: float | None = None  # la consigne calculée (état du capteur)
    details: Mapping[str, Any] = field(default_factory=dict)  # attributs du capteur

    def attributes(self) -> dict[str, Any]:
        """Les attributs du capteur, statut en premier."""
        return {ATTR_STATUS: self.status, **self.details}


@dataclass(frozen=True)
class InjectionState:
    """Ce que publie le capteur « température corrigée » d'un thermostat (voir injection.py).

    value : la température envoyée au climatiseur (corrigée en mode
    « température », réelle sinon) ; None si la température de la pièce est
    inconnue ou trop ancienne. status : un des STATUS_* de const.py (STATUS_CORRECTED quand la
    correction est appliquée).
    """

    status: str
    value: float | None = None
    details: Mapping[str, Any] = field(default_factory=dict)

    def attributes(self) -> dict[str, Any]:
        """Les attributs du capteur, statut en premier."""
        return {ATTR_STATUS: self.status, **self.details}


class SettingsTarget:
    """Un ensemble de réglages modifiable : les réglages centraux, ou un thermostat.

    Les entités d'un ensemble de réglages s'abonnent à ses changements
    (add_listener) pour se mettre à jour : un réglage peut changer sans passer
    par elles (tableau de bord, copie des réglages centraux...).
    """

    is_central = False

    def __init__(self, uid: str, name: str, settings: Settings) -> None:
        self.uid = uid
        self.name = name
        self.settings = settings
        self._listeners: list[Callable[[], None]] = []

    def add_listener(self, listener: Callable[[], None]) -> Callable[[], None]:
        """Abonne une entité aux changements. Renvoie de quoi la désabonner."""
        self._listeners.append(listener)

        def _remove() -> None:
            if listener in self._listeners:
                self._listeners.remove(listener)

        return _remove

    def notify(self) -> None:
        """Prévient les entités abonnées qu'il y a du nouveau."""
        for listener in list(self._listeners):
            listener()


class CentralTarget(SettingsTarget):
    """Les réglages centraux, suivis par les thermostats qui le demandent."""

    is_central = True

    def __init__(self, settings: Settings) -> None:
        super().__init__(CENTRAL_UID, "Réglages centraux", settings)


class ThermostatRuntime(SettingsTarget):
    """Les réglages et la mémoire du calcul pour un VTherm.

    Un objet par VTherm over_climate. self.settings contient les réglages
    PROPRES au thermostat ; le calcul utilise PluginRuntime.effective (les
    réglages centraux si le thermostat les suit).
    """

    def __init__(self, info: VThermInfo, settings: Settings, memory: Memory | None = None) -> None:
        super().__init__(info.uid, info.title, settings)
        # Mémoire de l'hystérésis : (conditions du calcul, valeur envoyée). Elle
        # est enregistrée dans le fichier (storage.py) pour survivre à un
        # rechargement du plugin ou à un redémarrage de HA.
        self.memory: Memory | None = memory
        # Dernière demande de VT : (valeur demandée, pas de régulation). Sert à
        # calculer un aperçu quand un réglage change.
        self.last_request: tuple[float, Any] | None = None
        # Valeur que VT envoie au climatiseur, d'après ce que le plugin sait.
        self.sent_value: float | None = None
        self.diagnostic = Diagnostic(STATUS_WAITING)
        self._last_logged: float | None = None
        self._warned: str | None = None  # dernier avertissement écrit (pour ne pas le répéter)
        # Mode « température » (0.9, voir injection.py) :
        # - le dernier calcul de la température corrigée ;
        # - la dernière valeur écrite dans chaque entité de la liste, telle
        #   qu'elle est écrite (unité de l'entité, bornes, arrondi) ;
        # - la valeur qui attend son tour pour chaque entité, et les entités
        #   dont un envoi est en cours (un seul envoi à la fois par entité) ;
        # - les entités dont un problème d'envoi a déjà été signalé dans le
        #   journal ;
        # - de quoi arrêter le renvoi régulier (et sa durée, pour ne le relancer
        #   que si elle change).
        self.injection = InjectionState(STATUS_WAITING)
        self.injection_sent: dict[str, float] = {}
        self.injection_queued: dict[str, float] = {}
        self.injection_busy: set[str] = set()
        self.injection_warned: set[str] = set()
        self.cancel_keepalive: Callable[[], None] | None = None
        self.keepalive_minutes = 0.0

    # --- capteur de diagnostic -------------------------------------------

    def publish(self, diagnostic: Diagnostic) -> None:
        """Mémorise le dernier diagnostic et prévient les entités s'il a changé."""
        if diagnostic == self.diagnostic:
            return
        self.diagnostic = diagnostic
        self.notify()

    def publish_injection(self, state: InjectionState) -> bool:
        """Mémorise la température corrigée ; prévient les entités et renvoie True si elle a changé."""
        if state == self.injection:
            return False
        self.injection = state
        self.notify()
        return True

    def stop_keepalive(self) -> None:
        """Arrête le renvoi régulier de la température corrigée."""
        if self.cancel_keepalive is not None:
            self.cancel_keepalive()
            self.cancel_keepalive = None
        self.keepalive_minutes = 0.0

    def stop_injection(self) -> None:
        """Arrête tout ce qui tourne pour la température corrigée (déchargement, VTherm retiré)."""
        self.stop_keepalive()
        self.injection_queued.clear()

    # --- journal -----------------------------------------------------------

    def warn_once(self, code: str, message: str, *args: Any) -> None:
        """Écrit un avertissement, mais pas deux fois de suite le même."""
        if self._warned != code:
            self._warned = code
            _LOGGER.warning(message, *args)

    def clear_warning(self) -> None:
        """Le problème signalé a disparu : on pourra le signaler à nouveau."""
        self._warned = None

    def log_result(self, diagnostic: Diagnostic, unit: str) -> None:
        """Journal : niveau INFO quand la valeur envoyée change, DEBUG sinon.

        unit : l'unité des températures de Home Assistant (°C ou °F), celle
        des valeurs du diagnostic.
        """
        details = diagnostic.details
        level = logging.INFO if diagnostic.value != self._last_logged else logging.DEBUG
        self._last_logged = diagnostic.value
        _LOGGER.log(
            level,
            "%s : %s, consigne %s, VT demande %s, extérieur %s %s (%s), intérieur %s, "
            "écart %s → courbe %s × facteur %s = décalage %s → %s avant arrondi → %s "
            "(pas %s, gardé par l'hystérésis : %s)",
            self.name,
            details.get(ATTR_HVAC_MODE),
            details.get(ATTR_VTHERM_SETPOINT),
            details.get(ATTR_VTHERM_REQUEST),
            details.get(ATTR_OUTDOOR),
            unit,
            details.get(ATTR_OUTDOOR_SOURCE),
            details.get(ATTR_INDOOR),
            details.get(ATTR_GAP),
            details.get(ATTR_CURVE_OFFSET),
            details.get(ATTR_INDOOR_FACTOR),
            details.get(ATTR_OFFSET),
            details.get(ATTR_UNROUNDED),
            diagnostic.value,
            details.get(ATTR_STEP),
            "oui" if details.get(ATTR_HELD) else "non",
        )

