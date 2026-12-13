"""Mise à jour depuis les versions 0.2 à 0.4 du plugin.

Avant la 0.5, tous les réglages étaient dans l'écran de configuration du plugin
(son entrée de configuration) : une seule courbe pour tous les thermostats, et
une liste des thermostats concernés (vide = tous). Depuis la 0.5, chaque
thermostat a ses propres réglages, enregistrés dans un fichier (storage.py) et
modifiables avec des entités.

Home Assistant fait cette mise à jour une seule fois, automatiquement, au
premier démarrage de la 0.5 (ou d'une version plus récente) : l'entrée de
configuration passe de la version 1.1 à la version 1.2 (voir
async_migrate_entry dans __init__.py).

L'ancienne courbe était la même pour tous les thermostats : elle devient les
réglages centraux (depuis la 0.6), et chaque thermostat les suit. Pour chaque
VTherm over_climate qui existe à ce moment-là :
- « Courbe de consigne » est allumée s'il était dans l'ancienne liste, ou si
  la liste était vide ;
- les deux points et le décalage maximal sont repris de l'ancienne
  configuration si tu les avais modifiés ; sinon ce sont les valeurs par
  défaut actuelles (10 → 1 et 15 → 0,5) ;
- le type de courbe et tout ce qui n'était pas enregistré prennent les valeurs
  par défaut actuelles (depuis la 0.6.3 : courbe en S, décalage maximal 2 °C) ;
- la correction intérieure démarre éteinte (pour tester d'abord la courbe
  seule), avec l'ancien gain et les anciens facteurs.
Ensuite les anciennes clés sont retirées de l'entrée de configuration : un
VTherm créé plus tard démarre avec les réglages par défaut.
"""

from __future__ import annotations

import logging
from collections.abc import Mapping
from dataclasses import replace
from typing import Any

from homeassistant.core import HomeAssistant

from .algorithm import Settings
from .const import CONF_FORCED_OUTDOOR, CONF_OUTDOOR_SENSOR, LEGACY_CONF_ENTITIES
from .storage import SettingsStore, settings_from_record
from .vtherm_access import VThermInfo, as_number, known_vtherms

_LOGGER = logging.getLogger(__name__)

#: Valeurs par défaut de la courbe dans les versions 0.2 à 0.4.
LEGACY_CURVE_DEFAULTS: dict[str, float] = {
    "gap_1": 5.0,
    "offset_1": 1.0,
    "gap_2": 10.0,
    "offset_2": 0.5,
    "max_offset": 10.0,
}
#: Réglages de la correction intérieure dans les versions 0.3 et 0.4.
LEGACY_INDOOR_KEYS = ("indoor_gain", "factor_min", "factor_max")


def legacy_settings(conf: Mapping[str, Any], info: VThermInfo) -> Settings:
    """Réglages de départ d'un VTherm, à partir de l'ancienne configuration."""
    legacy_list = conf.get(LEGACY_CONF_ENTITIES)
    entities = [e for e in legacy_list if isinstance(e, str)] if isinstance(legacy_list, list) else []
    values: dict[str, Any] = {
        "enabled": not entities or info.entity_id in entities,
        "indoor_enabled": False,
    }

    # La courbe : reprise seulement si elle avait été modifiée et qu'elle est valide.
    curve = {key: as_number(conf.get(key)) for key in LEGACY_CURVE_DEFAULTS}
    customized = all(v is not None for v in curve.values()) and any(
        abs(curve[key] - default) > 1e-9 for key, default in LEGACY_CURVE_DEFAULTS.items()
    )
    if customized:
        candidate = settings_from_record(curve, Settings())
        if candidate.curve_error() is None and all(
            getattr(candidate, key) == value for key, value in curve.items()
        ):
            values.update(curve)
        else:
            # Courbe modifiée mais impossible à reprendre (valeur hors des plages
            # des nouvelles entités, ou courbe incohérente) : on le signale
            # clairement, avec les anciennes valeurs pour pouvoir les ressaisir.
            _LOGGER.warning(
                "%s : l'ancienne courbe (écart %s → décalage %s, écart %s → décalage %s, maximum %s) "
                "ne peut pas être reprise telle quelle ; la courbe par défaut est utilisée. "
                "Ajuste les entités « Courbe … » de ce thermostat.",
                info.title,
                curve["gap_1"],
                curve["offset_1"],
                curve["gap_2"],
                curve["offset_2"],
                curve["max_offset"],
            )

    for key in LEGACY_INDOOR_KEYS:
        if (number := as_number(conf.get(key))) is not None:
            values[key] = number
    # settings_from_record vérifie chaque valeur (type et plage autorisée).
    return settings_from_record(values, Settings())


async def async_migrate_legacy_entry(hass: HomeAssistant, conf: Mapping[str, Any]) -> dict[str, Any]:
    """Crée les réglages de départ des VTherm existants et renvoie les nouvelles données.

    conf : les anciennes données de l'entrée (data et options fusionnées).
    """
    store = SettingsStore(hass)
    await store.async_load()
    if not store.uids():
        # L'ancienne courbe devient les réglages centraux (une seule courbe pour
        # tous les thermostats, comme avant).
        central_info = VThermInfo(uid="", entity_id="", device_id="", title="Réglages centraux", disabled=False)
        store.set_central(legacy_settings(conf, central_info))
    for uid, info in known_vtherms(hass).items():
        if store.has(uid):
            continue  # déjà des réglages (mise à jour déjà faite) : on n'y touche pas
        # use_central : le thermostat suit les réglages centraux (l'ancienne courbe).
        settings = replace(legacy_settings(conf, info), use_central=True)
        store.set(uid, settings)
        _LOGGER.info(
            "%s : réglages de départ de la courbe (courbe %s, points %s → %s et %s → %s, maximum %s)",
            info.title,
            "activée" if settings.enabled else "désactivée",
            settings.gap_1,
            settings.offset_1,
            settings.gap_2,
            settings.offset_2,
            settings.max_offset,
        )
    await store.async_save_now()

    sensor = conf.get(CONF_OUTDOOR_SENSOR)
    return {
        CONF_OUTDOOR_SENSOR: sensor if isinstance(sensor, str) and sensor else None,
        CONF_FORCED_OUTDOOR: as_number(conf.get(CONF_FORCED_OUTDOOR)),
    }
