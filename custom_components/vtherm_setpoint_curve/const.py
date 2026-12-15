"""Constantes du plugin « VTherm Setpoint Curve ».

Ce fichier ne contient aucune logique, seulement des noms et des valeurs
partagés par les autres fichiers. Les regrouper ici évite les fautes de frappe
(une même clé écrite de deux façons) et permet de changer une valeur par défaut
à un seul endroit.
"""

from __future__ import annotations

from dataclasses import dataclass

from homeassistant.const import Platform

# ---------------------------------------------------------------------------
# Identité du plugin
# ---------------------------------------------------------------------------

#: Nom technique de l'intégration. Il doit être identique au nom du dossier
#: (custom_components/vtherm_setpoint_curve) et au champ "domain" du manifest.
DOMAIN = "vtherm_setpoint_curve"

#: Nom sous lequel Versatile Thermostat (VT) range notre « gestionnaire » dans
#: chaque thermostat (voir manager.py). Il doit rester le même d'une version à
#: l'autre : VT s'en sert pour savoir qu'un thermostat a déjà notre gestionnaire.
FACTORY_NAME = "setpoint_curve"

#: Identifiant des réglages centraux. Les entités des réglages centraux ont un
#: identifiant unique "central_<clé>" (au lieu de "<identifiant du VTherm>_<clé>")
#: et sont rattachées à un appareil créé par le plugin.
CENTRAL_UID = "central"

#: Version de la bibliothèque vtherm_api (installée avec VT) pour laquelle ce
#: plugin a été écrit. Deux vérifications au chargement (voir __init__.py) :
#: - les fonctions de l'API dont le plugin a besoin doivent exister, sinon le
#:   plugin refuse de se charger avec un message clair ;
#: - si la version est plus ancienne que celle-ci mais que ces fonctions
#:   existent, le plugin se charge, avec un simple avertissement.
MIN_API_VERSION = "0.14.1"

#: Délai (secondes) entre la DERNIÈRE modification d'un réglage et le nouvel
#: envoi de la consigne au climatiseur. Chaque nouvelle modification relance le
#: délai : plusieurs saisies à la suite (les deux valeurs d'un point de la
#: courbe...) donnent un seul envoi, au lieu d'envoyer au climatiseur la
#: consigne d'une courbe intermédiaire. Le capteur de diagnostic, lui, montre tout de suite le
#: nouveau calcul.
APPLY_DELAY_SEC = 10.0

#: Délai (secondes) après le démarrage de HA avant de vérifier que chaque
#: VTherm a bien reçu le gestionnaire du plugin (voir
#: runtime.PluginRuntime.async_schedule_attach_check). Les VTherm démarrent
#: juste après HA ; une minute leur laisse largement le temps.
ATTACH_CHECK_DELAY_SEC = 60.0

#: Version mineure de l'entrée de configuration du plugin. HA appelle une seule
#: fois la mise à jour d'une entrée plus ancienne (async_migrate_entry dans
#: __init__.py) :
#: - 1 → 2 (version 0.5) : l'ancien format des versions 0.2 à 0.4 (migration.py) ;
#: - 2 → 3 (version 0.6.3) : la température extérieure imposée est désormais
#:   enregistrée en °C, comme tous les réglages du plugin (voir units.py).
CONFIG_ENTRY_MINOR_VERSION = 3

# ---------------------------------------------------------------------------
# Fichier de sauvegarde des réglages (voir storage.py)
# ---------------------------------------------------------------------------

#: Nom du fichier, dans le dossier .storage de la configuration de HA.
STORAGE_KEY = f"{DOMAIN}.settings"
#: Version du format du fichier. Version 2 (plugin 0.6) : réglages centraux en
#: plus (voir storage.py pour la mise à jour d'un fichier de la version 1).
STORAGE_VERSION = 2
#: Délai (secondes) avant l'écriture du fichier après une modification : HA
#: regroupe ainsi plusieurs modifications en une seule écriture.
STORAGE_SAVE_DELAY_SEC = 5.0

# ---------------------------------------------------------------------------
# Ce que l'on lit dans Versatile Thermostat
# ---------------------------------------------------------------------------

#: Domaine (nom technique) de l'intégration Versatile Thermostat.
VT_DOMAIN = "versatile_thermostat"

# Clés de la configuration d'un VTherm, telles que VT les enregistre.
VT_CONF_THERMOSTAT_TYPE = "thermostat_type"
VT_THERMOSTAT_OVER_CLIMATE = "thermostat_over_climate"
#: Type de l'entrée « configuration centrale » de VT.
VT_THERMOSTAT_CENTRAL_CONFIG = "thermostat_central_config"
VT_CONF_AUTO_REGULATION_MODE = "auto_regulation_mode"
VT_AUTO_REGULATION_VALVE = "auto_regulation_valve"
VT_CONF_UNDERLYING_LIST = "underlying_entity_ids"

#: Valeur de « command_cause » quand VT recopie un changement fait directement
#: sur l'appareil (télécommande, application du fabricant...). Dans ce cas le
#: plugin ne touche à rien, sinon il se battrait contre l'utilisateur.
VT_CAUSE_UNDERLYING_TRACKING = "underlying_tracking"

#: Attributs d'état d'une entité « climate » de Home Assistant (le climatiseur
#: piloté par VT) : le pas de réglage de la consigne, les consignes min et max.
ATTR_TARGET_TEMP_STEP = "target_temp_step"
ATTR_MIN_TEMP = "min_temp"
ATTR_MAX_TEMP = "max_temp"
#: Température mesurée par le climatiseur lui-même (son propre capteur).
ATTR_CURRENT_TEMPERATURE = "current_temperature"

# ---------------------------------------------------------------------------
# Écran de configuration du plugin (réglages communs à tous les thermostats)
# ---------------------------------------------------------------------------

#: Entité qui fournit la température extérieure (capteur, entrée numérique ou
#: entité météo). Vide = on utilise celle du thermostat VT.
CONF_OUTDOOR_SENSOR = "outdoor_sensor"

#: Température extérieure imposée à la main, pour tester la courbe. Vide = pas
#: de valeur imposée.
CONF_FORCED_OUTDOOR = "forced_outdoor_temperature"

#: Ancienne liste de thermostats (versions 0.3 et 0.4 du plugin). Elle ne sert
#: qu'une fois, lors de la mise à jour vers la 0.5 (voir migration.py).
LEGACY_CONF_ENTITIES = "entities"

# ---------------------------------------------------------------------------
# Types d'entités créées par le plugin
# ---------------------------------------------------------------------------

#: Home Assistant range les entités par « plateforme » : number (une valeur
#: réglable), select (une liste de choix), switch (un interrupteur), text (un
#: texte), sensor (une mesure en lecture seule). Chaque plateforme correspond
#: ici à un fichier : number.py, select.py, switch.py, text.py, sensor.py.
PLATFORMS: list[Platform] = [Platform.NUMBER, Platform.SELECT, Platform.SENSOR, Platform.SWITCH, Platform.TEXT]

# ---------------------------------------------------------------------------
# Valeurs par défaut des paramètres
# ---------------------------------------------------------------------------
# Depuis la 0.6.3, la courbe par défaut est la courbe en S (logistique) qui
# passe par deux points : décalage 1 °C pour un écart de 10 °C, 0,5 °C pour un
# écart de 15 °C. Elle tend vers le décalage maximal (2 °C) pour les petits
# écarts et vers 0 pour les grands, sans les atteindre.
#
# Tous les réglages sont en °C, même si Home Assistant est en °F (voir
# units.py). Ces valeurs par défaut ne servent qu'aux réglages pas encore
# enregistrés (nouvelle installation, nouveau thermostat).

DEFAULT_ENABLED = True
#: Un nouveau thermostat suit les réglages centraux.
DEFAULT_USE_CENTRAL = True
DEFAULT_CURVE_TYPE = "logistic"
#: Une formule de départ quand on choisit le type « formule » : la droite qui
#: passe par les deux points par défaut (x : l'écart en °C).
DEFAULT_FORMULA = "2 - 0.1 * x"
DEFAULT_GAP_1 = 10.0
DEFAULT_OFFSET_1 = 1.0
DEFAULT_GAP_2 = 15.0
DEFAULT_OFFSET_2 = 0.5
DEFAULT_MAX_OFFSET = 2.0
#: Hystérésis d'arrondi : évite d'envoyer trop souvent des changements de
#: consigne au climatiseur, qui le mettraient en route pour rien (voir
#: algorithm.pick_with_hysteresis). 0 = pas d'hystérésis (arrondi simple).
DEFAULT_HYSTERESIS = 0.1
# Correction par la température intérieure : désactivée par défaut, pour tester
# d'abord la courbe seule. Les valeurs ci-dessous servent quand on l'active.
DEFAULT_INDOOR_ENABLED = False
#: Courbe du facteur intérieur (depuis la 0.8) : la droite 1 − gain × écart
#: intérieur, comme avant la 0.8 (voir curve.py, fin du fichier).
DEFAULT_INDOOR_CURVE_TYPE = "line"
DEFAULT_INDOOR_GAIN = 0.5
DEFAULT_FACTOR_MIN = 0.0
#: Depuis la 0.8 : 1 (au lieu de 1,5). Le facteur ne fait alors que diminuer le
#: décalage quand la pièce n'a pas atteint la consigne.
DEFAULT_FACTOR_MAX = 1.0
#: Une formule de départ pour le facteur : la droite par défaut
#: (x : l'écart intérieur en °C).
DEFAULT_INDOOR_FORMULA = "1 - 0.5 * x"

# ---------------------------------------------------------------------------
# Mode d'action (depuis la 0.9) : décaler la consigne, ou injecter une
# température de pièce corrigée
# ---------------------------------------------------------------------------
# Par défaut, le plugin décale la consigne envoyée au climatiseur (comme avant
# la 0.9). En mode « température », la consigne n'est plus modifiée : le plugin
# calcule une température de pièce corrigée (pièce + décalage en chauffage,
# pièce − décalage en clim), que le climatiseur utilise à la place de sa propre
# mesure (voir injection.py). Le climatiseur voit alors le même écart entre sa
# consigne et « sa » température qu'avec la consigne décalée.
#
# Ces trois réglages sont propres à chaque thermostat (jamais centraux) : ils
# dépendent du climatiseur et de la façon dont il reçoit la température.

#: Les deux modes d'action, dans l'ordre de la liste.
SEND_SETPOINT = "setpoint"
SEND_TEMPERATURE = "temperature"
SEND_MODE_OPTIONS: tuple[str, ...] = (SEND_SETPOINT, SEND_TEMPERATURE)
DEFAULT_SEND_MODE = SEND_SETPOINT
#: Renvoi régulier de la température aux entités de la liste, en minutes.
#: 0 = désactivé (la valeur n'est envoyée que quand elle change).
DEFAULT_TEMPERATURE_KEEPALIVE = 0.0
#: Les types d'entités auxquelles le plugin peut écrire la température :
#: celles qui ont un service « set_value » qui prend un nombre.
TEMPERATURE_TARGET_DOMAINS: tuple[str, ...] = ("number", "input_number")
#: Nombre maximal d'entités dans la liste (largement assez : une par climatiseur).
MAX_TEMPERATURE_TARGETS = 20
#: Décimales de la température corrigée (0,1 °C ou 0,1 °F suffit largement ;
#: cela évite aussi des envois pour des différences invisibles).
CORRECTED_TEMPERATURE_DECIMALS = 1

# ---------------------------------------------------------------------------
# Description des entités, une par paramètre et par thermostat
# ---------------------------------------------------------------------------
# Chaque entité a une « clé » (key). Elle sert :
#   - à construire son identifiant unique : "<identifiant du VTherm>_<clé>" ;
#   - de clé de traduction : le nom affiché vient de translations/fr.json,
#     rubrique entity -> number|switch|sensor -> <clé>.
# Le champ « field » est le nom du réglage correspondant dans algorithm.Settings.


@dataclass(frozen=True)
class NumberParam:
    """Une valeur réglable (entité « number »)."""

    key: str  # clé de l'entité (identifiant unique et traduction)
    field: str  # nom du réglage dans algorithm.Settings
    minimum: float
    maximum: float
    step: float  # pas proposé dans l'interface
    unit: str | None
    icon: str
    in_curve: bool  # True si la valeur fait partie de la courbe (validée avec les autres)
    thermostat_only: bool = False  # True si le réglage n'existe pas dans les réglages centraux


@dataclass(frozen=True)
class SwitchParam:
    """Un interrupteur (entité « switch »)."""

    key: str
    field: str
    icon: str
    thermostat_only: bool = False


@dataclass(frozen=True)
class SelectParam:
    """Une liste de choix (entité « select »)."""

    key: str
    field: str
    icon: str
    options: tuple[str, ...]
    thermostat_only: bool = False


@dataclass(frozen=True)
class TextParam:
    """Un texte (entité « text »)."""

    key: str
    field: str
    icon: str
    max_length: int
    thermostat_only: bool = False


NUMBER_PARAMS: tuple[NumberParam, ...] = (
    NumberParam("curve_gap_1", "gap_1", -30.0, 50.0, 0.1, "°C", "mdi:numeric-1-circle-outline", True),
    NumberParam("curve_offset_1", "offset_1", 0.0, 20.0, 0.05, "°C", "mdi:numeric-1-circle", True),
    NumberParam("curve_gap_2", "gap_2", -30.0, 50.0, 0.1, "°C", "mdi:numeric-2-circle-outline", True),
    NumberParam("curve_offset_2", "offset_2", 0.0, 20.0, 0.05, "°C", "mdi:numeric-2-circle", True),
    NumberParam("curve_max_offset", "max_offset", 0.1, 20.0, 0.1, "°C", "mdi:arrow-collapse-up", True),
    NumberParam("curve_rounding_hysteresis", "hysteresis", 0.0, 1.0, 0.05, "°C", "mdi:sine-wave", False),
    NumberParam("curve_indoor_gain", "indoor_gain", 0.0, 5.0, 0.05, "/°C", "mdi:home-thermometer-outline", False),
    NumberParam("curve_indoor_factor_min", "factor_min", 0.0, 1.0, 0.05, None, "mdi:arrow-collapse-down", False),
    NumberParam("curve_indoor_factor_max", "factor_max", 1.0, 5.0, 0.05, None, "mdi:arrow-collapse-up", False),
    # Depuis la 0.9 : renvoi régulier de la température corrigée (minutes, 0 =
    # désactivé). Jusqu'à 24 heures.
    NumberParam(
        "curve_temperature_keepalive",
        "temperature_keepalive",
        0.0,
        1440.0,
        1.0,
        "min",
        "mdi:timer-refresh-outline",
        False,
        thermostat_only=True,
    ),
)

SWITCH_PARAMS: tuple[SwitchParam, ...] = (
    SwitchParam("curve_enabled", "enabled", "mdi:chart-bell-curve", thermostat_only=True),
    SwitchParam("curve_use_central", "use_central", "mdi:link-variant", thermostat_only=True),
    SwitchParam("curve_indoor_correction", "indoor_enabled", "mdi:home-thermometer"),
)

#: Les types de courbe, dans l'ordre de la liste (les valeurs sont dans curve.py).
CURVE_TYPE_OPTIONS: tuple[str, ...] = ("logistic", "line", "formula")

SELECT_PARAMS: tuple[SelectParam, ...] = (
    SelectParam("curve_type", "curve_type", "mdi:chart-line", CURVE_TYPE_OPTIONS),
    # Depuis la 0.8 : la courbe du facteur intérieur (mêmes types).
    SelectParam("curve_indoor_type", "indoor_curve_type", "mdi:home-analytics", CURVE_TYPE_OPTIONS),
    # Depuis la 0.9 : décaler la consigne ou injecter une température (propre au thermostat).
    SelectParam("curve_send_mode", "send_mode", "mdi:swap-horizontal", SEND_MODE_OPTIONS, thermostat_only=True),
)

TEXT_PARAMS: tuple[TextParam, ...] = (
    # 255 caractères : la limite des entités « texte » de HA (et de formula.py).
    TextParam("curve_formula", "formula", "mdi:function-variant", 255),
    TextParam("curve_indoor_formula", "indoor_formula", "mdi:home-percent", 255),
)

#: Les réglages qui sont des formules, et le type de courbe qui les utilise.
FORMULA_FIELDS: dict[str, str] = {"formula": "curve_type", "indoor_formula": "indoor_curve_type"}

#: Les réglages qui sont des listes d'entités, avec les types d'entités
#: acceptés. Ils n'ont pas d'entité Home Assistant : ils se règlent dans le
#: tableau de bord. Depuis la 0.9 : les entités qui reçoivent la température
#: corrigée.
ENTITY_LIST_FIELDS: dict[str, tuple[str, ...]] = {"temperature_targets": TEMPERATURE_TARGET_DOMAINS}

#: Les réglages propres à un thermostat : ils ne sont jamais repris des
#: réglages centraux. Tous les autres le sont quand le thermostat suit les
#: réglages centraux.
THERMOSTAT_ONLY_FIELDS: frozenset[str] = frozenset(
    {
        *(p.field for p in (*NUMBER_PARAMS, *SWITCH_PARAMS, *SELECT_PARAMS, *TEXT_PARAMS) if p.thermostat_only),
        *ENTITY_LIST_FIELDS,
    }
)

#: Clé du capteur de diagnostic (la consigne calculée et le détail du calcul).
SENSOR_KEY = "curve_calculated_setpoint"
#: Depuis la 0.9 : clé du capteur « température corrigée » (voir injection.py).
CORRECTED_SENSOR_KEY = "curve_corrected_temperature"

#: Toutes les clés d'entités. Sert à retrouver, à partir de l'identifiant unique
#: d'une entité, le VTherm auquel elle appartient (pour le ménage).
ALL_ENTITY_KEYS: tuple[str, ...] = (
    *(p.key for p in NUMBER_PARAMS),
    *(p.key for p in SWITCH_PARAMS),
    *(p.key for p in SELECT_PARAMS),
    *(p.key for p in TEXT_PARAMS),
    SENSOR_KEY,
    CORRECTED_SENSOR_KEY,
)

# ---------------------------------------------------------------------------
# Capteur de diagnostic : état du calcul et noms des attributs
# ---------------------------------------------------------------------------
# Les attributs ont des noms techniques en anglais ; leur nom affiché (et la
# traduction des statuts) est dans translations/fr.json.

STATUS_WAITING = "waiting"  # aucun calcul pour l'instant
STATUS_OK = "ok"  # la courbe est appliquée
STATUS_DISABLED = "disabled"  # interrupteur « Courbe de consigne » éteint
STATUS_NOT_HEAT_COOL = "not_heating_or_cooling"  # VTherm arrêté ou dans un autre mode
STATUS_NO_OUTDOOR = "no_outdoor_temperature"  # aucune température extérieure disponible
STATUS_INVALID_CURVE = "invalid_curve"  # réglages de la courbe incohérents
STATUS_DEVICE_CHANGE = "device_change"  # changement fait sur l'appareil, recopié tel quel
#: Depuis la 0.9 : mode « température » ; la consigne n'est pas modifiée, le
#: décalage est appliqué à la température injectée (voir injection.py).
STATUS_TEMPERATURE_MODE = "temperature_mode"
# Statuts du capteur « température corrigée » (en plus de STATUS_DISABLED,
# STATUS_NOT_HEAT_COOL, STATUS_WAITING, STATUS_NO_OUTDOOR et
# STATUS_INVALID_CURVE, qui gardent leur sens) :
STATUS_CORRECTED = "corrected"  # température de la pièce corrigée par le décalage
STATUS_SETPOINT_MODE = "setpoint_mode"  # mode consigne : la température réelle de la pièce
STATUS_NO_ROOM = "no_room_temperature"  # température de la pièce inconnue : rien à envoyer
STATUS_STALE_ROOM = "stale_room_temperature"  # plus de mesure de la pièce depuis le délai de sécurité de VT

ATTR_STATUS = "status"
ATTR_HVAC_MODE = "hvac_mode"
ATTR_VTHERM_SETPOINT = "vtherm_setpoint"
ATTR_VTHERM_REQUEST = "vtherm_request"
ATTR_OUTDOOR = "outdoor_temperature"
ATTR_OUTDOOR_SOURCE = "outdoor_source"
ATTR_INDOOR = "indoor_temperature"
ATTR_ROOM_MEASURED_AT = "room_measured_at"  # date de la dernière mesure de la pièce reçue par VT
ATTR_STALE_DELAY = "stale_after_min"  # délai de sécurité de VT, en minutes
ATTR_GAP = "gap"
ATTR_CURVE_OFFSET = "curve_offset"
ATTR_INDOOR_FACTOR = "indoor_factor"
ATTR_OFFSET = "offset"
ATTR_UNROUNDED = "unrounded_setpoint"
ATTR_STEP = "rounding_step"
ATTR_VT_STEP = "vtherm_rounding_step"
ATTR_DEVICE_OFFSET = "vtherm_device_offset"
ATTR_STEP_SOURCE = "rounding_step_source"
ATTR_HELD = "held_by_hysteresis"
#: Avec plusieurs climatiseurs sur un VTherm : la valeur que reçoit chacun.
ATTR_SENT_PER_DEVICE = "sent_per_device"
ATTR_CURVE_ERROR = "curve_error"
ATTR_CURVE_ERROR_POSITION = "curve_error_position"  # position de l'erreur dans la formule
ATTR_CURVE_TYPE = "curve_type"
ATTR_USE_CENTRAL = "use_central"
#: Depuis la 0.8 : écart intérieur (consigne − pièce en chauffage), type de la
#: courbe du facteur (si la correction intérieure est activée), et courbe en
#: cause quand une courbe ne peut pas être calculée (« outdoor » ou « indoor »).
ATTR_INDOOR_GAP = "indoor_gap"
ATTR_INDOOR_CURVE_TYPE = "indoor_curve_type"
ATTR_CURVE_ERROR_SOURCE = "curve_error_source"
#: Depuis la 0.9 : le mode d'action, et la température corrigée (mode
#: « température »). Capteur « température corrigée » : le décalage appliqué à
#: la température de la pièce (+ en chauffage, − en clim), les entités qui la
#: reçoivent et le renvoi régulier.
ATTR_SEND_MODE = "send_mode"
ATTR_CORRECTED = "corrected_temperature"
ATTR_TEMPERATURE_OFFSET = "temperature_offset"
ATTR_TARGETS = "target_entities"
ATTR_KEEPALIVE = "keepalive_minutes"

#: Valeurs possibles de l'attribut « source de la température extérieure »
#: quand ce n'est pas un identifiant d'entité.
SOURCE_FORCED = "forced"
SOURCE_VTHERM = "vtherm"

# ---------------------------------------------------------------------------
# Tableau de bord VTherm (intégration « vtherm_dashboard », facultative)
# ---------------------------------------------------------------------------
# Quand le tableau de bord est installé, le plugin lui ajoute ses écrans : une
# section dans la configuration générale (réglages centraux), une section dans
# la configuration de chaque thermostat et un résumé sur la fiche du thermostat.
# Ces écrans sont un module JavaScript (dossier www/, construit depuis ui/).

#: Domaine de l'intégration du tableau de bord.
DASHBOARD_DOMAIN = "vtherm_dashboard"
#: Versions du tableau de bord avec lesquelles les écrans fonctionnent.
DASHBOARD_VERSION = ">=0.4.0,<1.0"
#: Adresse sous laquelle Home Assistant sert le dossier www/ du plugin.
STATIC_URL = f"/{DOMAIN}_static"
#: Nom du fichier du module (dans www/).
UI_MODULE = "vtherm-setpoint-curve.js"

# Commandes « websocket » : les messages que les écrans du tableau de bord
# envoient au plugin (voir websocket_api.py).
WS_GET = f"{DOMAIN}/get"
WS_PREVIEW = f"{DOMAIN}/preview"
WS_SAVE = f"{DOMAIN}/save"
