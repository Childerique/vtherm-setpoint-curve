"""Vérification des modifications de réglages, avant de les accepter.

Les réglages peuvent être modifiés de deux façons :
- par une entité (une valeur à la fois, depuis la page de l'appareil, une
  automatisation...) ;
- par le tableau de bord VTherm (plusieurs valeurs d'un coup, bouton
  « Enregistrer »).
Les deux passent par apply_changes : les mêmes règles s'appliquent partout, et
une modification refusée ne laisse rien à moitié enregistré.

Ce fichier ne dépend pas de Home Assistant.
"""

from __future__ import annotations

import math
import re
from collections.abc import Mapping
from dataclasses import replace
from typing import Any

from .algorithm import Settings
from .const import (
    ENTITY_LIST_FIELDS,
    FORMULA_FIELDS,
    MAX_TEMPERATURE_TARGETS,
    NUMBER_PARAMS,
    SELECT_PARAMS,
    SWITCH_PARAMS,
    TEXT_PARAMS,
    THERMOSTAT_ONLY_FIELDS,
)
from .curve import CURVE_FORMULA
from .formula import FormulaError, compile_formula

#: Codes d'erreur (traduits dans translations/*.json, rubrique « exceptions »,
#: et dans le tableau de bord).
ERROR_UNKNOWN_FIELD = "unknown_field"
ERROR_WRONG_TYPE = "wrong_type"
ERROR_OUT_OF_RANGE = "value_out_of_range"
ERROR_TOO_LONG = "text_too_long"
ERROR_NOT_FOR_CENTRAL = "not_for_central"
ERROR_INVALID_ENTITY = "invalid_entity"
ERROR_TOO_MANY_ENTITIES = "too_many_entities"

#: Un identifiant d'entité de Home Assistant : « domaine.nom », en minuscules,
#: chiffres et _ (par exemple number.clim_salon_temperature).
_ENTITY_ID = re.compile(r"^([a-z0-9_]+)\.[a-z0-9_]+$")

_NUMBERS = {p.field: p for p in NUMBER_PARAMS}
_BOOLEANS = {p.field for p in SWITCH_PARAMS}
_TEXTS = {p.field: p.max_length for p in TEXT_PARAMS}
_SELECTS = {p.field: p.options for p in SELECT_PARAMS}


class ChangeError(ValueError):
    """Une modification refusée.

    code : le code de l'erreur ; field : le réglage concerné (ou None) ;
    details : les valeurs à insérer dans le message (minimum, maximum...).
    Pour une courbe invalide, code vaut « curve_<code> » (voir curve.py) et
    details peut contenir la position de l'erreur dans la formule.
    """

    def __init__(self, code: str, field: str | None = None, details: Mapping[str, Any] | None = None) -> None:
        super().__init__(code)
        self.code = code
        self.field = field
        self.details = dict(details or {})

    def as_dict(self) -> dict[str, Any]:
        """Pour le tableau de bord (le message est traduit dans le navigateur)."""
        return {"code": self.code, "field": self.field, "details": self.details}


def _check_value(name: str, value: Any) -> Any:
    """La valeur, convertie si besoin. Lève ChangeError si elle n'est pas acceptable."""
    if name in _NUMBERS:
        param = _NUMBERS[name]
        if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value):
            raise ChangeError(ERROR_WRONG_TYPE, name)
        if not param.minimum <= value <= param.maximum:
            raise ChangeError(ERROR_OUT_OF_RANGE, name, {"value": value, "min": param.minimum, "max": param.maximum})
        return float(value)
    if name in _BOOLEANS:
        if not isinstance(value, bool):
            raise ChangeError(ERROR_WRONG_TYPE, name)
        return value
    if name in _SELECTS:
        if value not in _SELECTS[name]:
            raise ChangeError(ERROR_WRONG_TYPE, name)
        return value
    if name in _TEXTS:
        if not isinstance(value, str):
            raise ChangeError(ERROR_WRONG_TYPE, name)
        if len(value) > _TEXTS[name]:
            raise ChangeError(ERROR_TOO_LONG, name, {"max": _TEXTS[name]})
        return value
    if name in ENTITY_LIST_FIELDS:
        return entity_list(name, value)
    raise ChangeError(ERROR_UNKNOWN_FIELD, name)


def entity_list(name: str, value: Any) -> tuple[str, ...]:
    """Une liste d'entités vérifiée (sans doublon, dans l'ordre), ou ChangeError.

    Chaque entité doit être d'un des types acceptés pour ce réglage
    (ENTITY_LIST_FIELDS) : pour la température corrigée, number ou
    input_number. Une entité qui n'existe pas (encore) est acceptée : elle peut
    apparaître plus tard (appareil ESPHome pas encore démarré...) ; le plugin
    le signale dans le journal au moment de l'envoi.
    """
    if not isinstance(value, (list, tuple)) or not all(isinstance(item, str) for item in value):
        raise ChangeError(ERROR_WRONG_TYPE, name)
    domains = ENTITY_LIST_FIELDS[name]
    result: list[str] = []
    for item in value:
        entity_id = item.strip()
        match = _ENTITY_ID.match(entity_id)
        if match is None or match.group(1) not in domains:
            raise ChangeError(ERROR_INVALID_ENTITY, name, {"entity": entity_id, "domains": ", ".join(domains)})
        if entity_id not in result:
            result.append(entity_id)
    if len(result) > MAX_TEMPERATURE_TARGETS:
        raise ChangeError(ERROR_TOO_MANY_ENTITIES, name, {"max": MAX_TEMPERATURE_TARGETS})
    return tuple(result)


def curve_change_error(settings: Settings) -> ChangeError | None:
    """L'erreur de courbe de ces réglages, présentée comme une modification refusée."""
    error = settings.curve_error()
    if error is None:
        return None
    # Les points de la courbe extérieure n'ont rien à voir avec une erreur de
    # la courbe du facteur intérieur : seuls les détails de sa formule.
    details: dict[str, Any] = (
        {}
        if error.indoor
        else {
            "gap_1": settings.gap_1,
            "offset_1": settings.offset_1,
            "gap_2": settings.gap_2,
            "offset_2": settings.offset_2,
            "max_offset": settings.max_offset,
        }
    )
    if error.formula_error is not None:
        details.update(error.formula_error.as_dict())
    field = None
    if error.formula_error is not None:
        field = "indoor_formula" if error.indoor else "formula"
    return ChangeError(f"curve_{error.code}", field, details)


def apply_changes(
    settings: Settings,
    changes: Mapping[str, Any],
    *,
    central: bool,
    central_settings: Settings | None = None,
) -> Settings:
    """Les nouveaux réglages, ou ChangeError si une modification est refusée.

    settings : les réglages actuels (centraux, ou propres au thermostat).
    central : True pour les réglages centraux (enabled et use_central n'y
    existent pas).
    central_settings : pour un thermostat, les réglages centraux actuels. Quand
    le thermostat cesse de suivre les réglages centraux, ses réglages partent
    d'une copie des réglages centraux (pour que rien ne change à ce moment-là),
    puis les autres modifications s'appliquent.

    La courbe n'est vérifiée que si elle sert : réglages centraux, ou
    thermostat qui ne suit pas les réglages centraux ; une formule seulement si
    le type de courbe choisi est « formule » ; et la courbe du facteur
    intérieur seulement si la correction intérieure est activée.

    Une formule incorrecte (ou vide) envoyée alors qu'elle ne sert pas (autre
    type de courbe choisi, ou correction intérieure éteinte pour la formule du
    facteur) n'est pas enregistrée : la dernière formule valide est gardée.
    C'est le cas quand on écrit une formule dans le tableau de bord, puis qu'on
    revient à la droite sans la corriger. (Les entités « formule », elles,
    refusent une formule incorrecte avec un message : voir text.py.)
    """
    values: dict[str, Any] = {}
    for name, value in changes.items():
        if central and name in THERMOSTAT_ONLY_FIELDS:
            raise ChangeError(ERROR_NOT_FOR_CENTRAL, name)
        values[name] = _check_value(name, value)

    base = settings
    leaving_central = not central and settings.use_central and values.get("use_central") is False
    if leaving_central and central_settings is not None:
        # Copie des réglages centraux, avec les réglages propres au thermostat
        # (interrupteur « Courbe de consigne », mode d'action...).
        base = replace(central_settings, **{**settings.own_values(), "use_central": False})
    new = replace(base, **values)

    if central or not new.use_central:
        error = curve_change_error(new)
        if error is not None:
            raise error
    for field, type_field in FORMULA_FIELDS.items():
        used = getattr(new, type_field) == CURVE_FORMULA and (field != "indoor_formula" or new.indoor_enabled)
        if field in values and not used and formula_error(getattr(new, field)) is not None:
            # Formule incorrecte, et qui ne sert pas : on garde la précédente.
            new = replace(new, **{field: getattr(base, field)})
    return new


def formula_error(text: str, field: str = "formula") -> ChangeError | None:
    """L'erreur d'écriture d'une formule (présentée comme un refus), ou None.

    field : le réglage qui contient la formule (« formula » pour la courbe
    extérieure, « indoor_formula » pour le facteur intérieur).
    """
    try:
        compile_formula(text)
    except FormulaError as err:
        return ChangeError(f"curve_formula_{err.code}", field, err.as_dict())
    return None
