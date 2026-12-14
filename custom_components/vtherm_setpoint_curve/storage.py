"""Sauvegarde des réglages de chaque thermostat dans un fichier de Home Assistant.

Les réglages (points de la courbe, hystérésis, interrupteurs...) sont enregistrés
dans le dossier de configuration de HA, fichier .storage/vtherm_setpoint_curve.settings.
C'est un fichier JSON que HA gère lui-même : écritures regroupées, écriture
garantie à l'arrêt de HA, fichier inclus dans les sauvegardes de HA.

Pourquoi un fichier plutôt que la mémoire des entités (RestoreEntity) ?
- une entité que l'utilisateur désactive (pour alléger la page de l'appareil)
  n'est plus chargée par HA : sa valeur serait perdue ;
- HA oublie la mémoire d'une entité absente depuis plus de 7 jours (un VTherm
  désactivé pendant l'été, par exemple). Ce fichier ne s'efface pas tout seul.
Les entités ne font donc qu'afficher et modifier les réglages enregistrés ici.

Le fichier garde aussi la « mémoire » de l'hystérésis d'arrondi (la dernière
valeur envoyée et les conditions du calcul) : ainsi, une valeur gardée par
l'hystérésis le reste après un rechargement du plugin ou un redémarrage de HA.

Contenu du fichier (version 2) :
    {
      "central": {"curve_type": "line", "gap_1": 10.0, ...},
      "thermostats": {"<identifiant du VTherm>": {"enabled": true, "use_central": true, "gap_1": 10.0, ...}},
      "rounding_memory": {"<identifiant du VTherm>": {"conditions": [...], "value": 16.5}}
    }

Depuis la 0.9, les réglages d'un thermostat contiennent aussi son mode
d'action (send_mode), la liste des entités qui reçoivent la température
corrigée (temperature_targets) et le renvoi régulier (temperature_keepalive).
Un fichier plus ancien ne les a pas : ils prennent leur valeur par défaut
(décaler la consigne, comme avant), sans changer la version du fichier.

Quand un thermostat suit les réglages centraux, ses propres réglages de
courbe ne servent pas. Quand il cesse de les suivre, il part d'une copie des
réglages centraux du moment (voir changes.apply_changes) : la courbe ne change
donc pas brusquement, et on l'ajuste ensuite pour ce thermostat seul.

La version 1 du fichier (plugin 0.5) n'avait pas de réglages centraux. HA
appelle une seule fois _async_migrate_func pour la mettre à jour (voir
SettingsFile).
"""

from __future__ import annotations

import math
from collections.abc import Mapping
from dataclasses import asdict, replace
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.storage import Store

from .algorithm import Settings
from .changes import ChangeError, entity_list
from .const import (
    ENTITY_LIST_FIELDS,
    FORMULA_FIELDS,
    NUMBER_PARAMS,
    SELECT_PARAMS,
    STORAGE_KEY,
    STORAGE_SAVE_DELAY_SEC,
    STORAGE_VERSION,
    SWITCH_PARAMS,
    TEXT_PARAMS,
    THERMOSTAT_ONLY_FIELDS,
)
from .formula import upgrade_legacy_formula

#: Plage autorisée de chaque réglage numérique (les mêmes que celles des entités).
_NUMBER_RANGES: dict[str, tuple[float, float]] = {p.field: (p.minimum, p.maximum) for p in NUMBER_PARAMS}
#: Les réglages qui sont des interrupteurs (vrai / faux).
_BOOLEAN_FIELDS: frozenset[str] = frozenset(p.field for p in SWITCH_PARAMS)
#: Les réglages texte, avec leur longueur maximale.
_TEXT_FIELDS: dict[str, int] = {p.field: p.max_length for p in TEXT_PARAMS}
#: Les réglages à choix (types de courbe), avec leurs choix possibles.
_SELECT_FIELDS: dict[str, tuple[str, ...]] = {p.field: p.options for p in SELECT_PARAMS}

#: Mémoire de l'hystérésis : (conditions du calcul, valeur reçue par le
#: climatiseur). Les conditions sont (mode, demande de VT, consigne, pas de
#: régulation de VT, pas du climatiseur, consigne min du climatiseur, consigne
#: max du climatiseur) ; les quatre dernières peuvent être None (inconnues).
Memory = tuple[tuple[Any, ...], float]

#: Nombre d'éléments des conditions (une mémoire d'une autre forme, par exemple
#: d'une version de test du plugin, est ignorée).
_CONDITIONS_LENGTH = 7


def _memory_from_record(record: Any) -> Memory | None:
    """Mémoire lue dans le fichier, ou None si elle est absente ou abîmée."""
    if not isinstance(record, Mapping):
        return None
    conditions = record.get("conditions")
    value = record.get("value")
    if (
        not isinstance(conditions, list)
        or len(conditions) != _CONDITIONS_LENGTH
        or not isinstance(conditions[0], str)
        or not all(_is_number(v) for v in conditions[1:3])
        or not all(v is None or _is_number(v) for v in conditions[3:])
        or not _is_number(value)
    ):
        return None
    return (
        conditions[0],
        *(float(v) for v in conditions[1:3]),
        *(None if v is None else float(v) for v in conditions[3:]),
    ), float(value)


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def settings_from_record(record: Any, base: Settings) -> Settings:
    """Réglages lus dans le fichier.

    Chaque valeur est vérifiée (type et plage) : une valeur absente ou invalide
    (fichier modifié à la main, ancienne version...) garde celle de « base ».
    """
    if not isinstance(record, Mapping):
        return base
    values: dict[str, Any] = {}
    for name, value in record.items():
        if name in _BOOLEAN_FIELDS and isinstance(value, bool):
            values[name] = value
        elif name in _SELECT_FIELDS and value in _SELECT_FIELDS[name]:
            values[name] = value
        elif name in _TEXT_FIELDS and isinstance(value, str) and len(value) <= _TEXT_FIELDS[name]:
            # Une formule de la 0.6.0 peut appeler la variable « ecart » : elle
            # est réécrite avec x (voir formula.upgrade_legacy_formula). Une
            # formule mal écrite est gardée telle quelle : la courbe est alors
            # signalée invalide, et l'utilisateur la corrige.
            values[name] = upgrade_legacy_formula(value) if name in FORMULA_FIELDS else value
        elif name in ENTITY_LIST_FIELDS:
            # Liste d'entités (depuis la 0.9) : gardée seulement si elle est
            # valide en entier.
            try:
                values[name] = entity_list(name, value)
            except ChangeError:
                pass
        elif (
            name in _NUMBER_RANGES
            and isinstance(value, (int, float))
            and not isinstance(value, bool)
            and math.isfinite(value)
            and _NUMBER_RANGES[name][0] <= value <= _NUMBER_RANGES[name][1]
        ):
            values[name] = float(value)
    return replace(base, **values)


def shared_record(settings: Settings) -> dict[str, Any]:
    """Les réglages qui peuvent être centraux (sans ceux propres au thermostat)."""
    return {name: value for name, value in asdict(settings).items() if name not in THERMOSTAT_ONLY_FIELDS}


def migrate_v1(data: Any) -> dict[str, Any]:
    """Met à jour un fichier de la version 1 (plugin 0.5) vers la version 2.

    La version 1 n'avait que des réglages par thermostat. Règle choisie :
    - si tous les thermostats ont les mêmes réglages de courbe, ces réglages
      deviennent les réglages centraux, et chaque thermostat les suit ;
    - sinon, chaque thermostat garde ses propres réglages (il ne suit pas les
      réglages centraux), et les réglages centraux partent des valeurs par
      défaut.
    Rien n'est perdu dans les deux cas. Le type de courbe n'était pas
    enregistré : comme tout réglage absent, il prend la valeur par défaut
    actuelle (depuis la 0.6.3 : courbe en S, décalage maximal 2 °C). Choix
    voulu : une mise à jour depuis la 0.5 démarre sur les réglages par défaut
    du moment pour ce qui n'était pas enregistré.
    """
    if not isinstance(data, Mapping):
        return {}
    thermostats = data.get("thermostats")
    records: dict[str, dict[str, Any]] = {}
    if isinstance(thermostats, Mapping):
        records = {uid: dict(record) for uid, record in thermostats.items() if isinstance(uid, str) and isinstance(record, Mapping)}
    shared = [shared_record(settings_from_record(record, Settings())) for record in records.values()]
    same = bool(shared) and all(item == shared[0] for item in shared)
    central = shared[0] if same else shared_record(Settings())
    for record in records.values():
        record["use_central"] = same
    return {"central": central, "thermostats": records, "rounding_memory": data.get("rounding_memory", {})}


class SettingsFile(Store[dict[str, Any]]):
    """Le fichier .storage du plugin, avec la mise à jour des anciennes versions.

    HA compare la version enregistrée dans le fichier à STORAGE_VERSION. Si elle
    est plus ancienne, il appelle _async_migrate_func avant de rendre les
    données, puis réécrit le fichier dans la nouvelle version.
    """

    async def _async_migrate_func(self, old_major_version: int, old_minor_version: int, old_data: Any) -> dict[str, Any]:
        del old_minor_version
        if old_major_version == 1:
            return migrate_v1(old_data)
        return old_data if isinstance(old_data, dict) else {}


class SettingsStore:
    """Les réglages centraux, ceux de tous les thermostats, et leur fichier."""

    def __init__(self, hass: HomeAssistant) -> None:
        # Store : l'outil de HA pour lire et écrire un fichier dans .storage.
        self._store = SettingsFile(hass, STORAGE_VERSION, STORAGE_KEY)
        self._central: dict[str, Any] = {}
        self._records: dict[str, dict[str, Any]] = {}
        self._memories: dict[str, dict[str, Any]] = {}

    async def async_load(self) -> None:
        """Lit le fichier (au chargement du plugin). Fichier absent = aucun réglage."""
        data = await self._store.async_load()
        if not isinstance(data, Mapping):
            data = {}
        thermostats = data.get("thermostats")
        memories = data.get("rounding_memory")
        central = data.get("central")
        self._central = dict(central) if isinstance(central, Mapping) else {}
        self._records = {}
        self._memories = {}
        if isinstance(thermostats, Mapping):
            for uid, record in thermostats.items():
                if isinstance(uid, str) and isinstance(record, Mapping):
                    self._records[uid] = dict(record)
        if isinstance(memories, Mapping):
            for uid, record in memories.items():
                if isinstance(uid, str) and _memory_from_record(record) is not None:
                    self._memories[uid] = dict(record)

    def get_central(self) -> Settings:
        """Les réglages centraux (valeurs par défaut s'il n'y en a pas)."""
        return settings_from_record(self._central, Settings())

    @callback
    def set_central(self, settings: Settings) -> None:
        """Enregistre les réglages centraux (écriture quelques secondes plus tard)."""
        self._central = shared_record(settings)
        self._schedule_save()

    def uids(self) -> list[str]:
        """Les identifiants des VTherm qui ont des réglages enregistrés."""
        return list(self._records)

    def has(self, uid: str) -> bool:
        """True si ce VTherm a des réglages enregistrés."""
        return uid in self._records

    def get(self, uid: str, base: Settings) -> Settings:
        """Les réglages enregistrés d'un VTherm (ou « base » s'il n'en a pas)."""
        return settings_from_record(self._records.get(uid), base)

    @callback
    def set(self, uid: str, settings: Settings) -> None:
        """Enregistre les réglages d'un VTherm (écriture quelques secondes plus tard).

        Les listes (entités de la température corrigée) sont enregistrées comme
        des listes JSON.
        """
        self._records[uid] = {name: list(value) if isinstance(value, tuple) else value for name, value in asdict(settings).items()}
        self._schedule_save()

    @callback
    def remove(self, uid: str) -> None:
        """Oublie les réglages (et la mémoire d'arrondi) d'un VTherm supprimé."""
        removed = self._records.pop(uid, None) is not None
        removed = self._memories.pop(uid, None) is not None or removed
        if removed:
            self._schedule_save()

    def get_memory(self, uid: str) -> Memory | None:
        """La mémoire de l'hystérésis enregistrée pour un VTherm."""
        return _memory_from_record(self._memories.get(uid))

    @callback
    def set_memory(self, uid: str, memory: Memory | None) -> None:
        """Enregistre (ou efface, avec None) la mémoire de l'hystérésis d'un VTherm."""
        if memory is None:
            if self._memories.pop(uid, None) is not None:
                self._schedule_save()
            return
        conditions, value = memory
        self._memories[uid] = {"conditions": list(conditions), "value": value}
        self._schedule_save()

    async def async_save_now(self) -> None:
        """Écrit le fichier tout de suite (au déchargement du plugin)."""
        await self._store.async_save(self._data())

    async def async_remove_file(self) -> None:
        """Supprime le fichier (quand on supprime le plugin de HA)."""
        await self._store.async_remove()

    def _schedule_save(self) -> None:
        # HA écrit le fichier STORAGE_SAVE_DELAY_SEC secondes plus tard, et en
        # tout cas avant de s'arrêter.
        self._store.async_delay_save(self._data, STORAGE_SAVE_DELAY_SEC)

    def _data(self) -> dict[str, Any]:
        return {"central": self._central, "thermostats": self._records, "rounding_memory": self._memories}
