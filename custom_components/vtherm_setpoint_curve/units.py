"""Les unités : les réglages du plugin sont toujours en °C.

Home Assistant peut travailler en °C ou en °F (Paramètres → Système →
Général). Les consignes et les températures de Versatile Thermostat sont dans
cette unité. Les réglages du plugin, eux, sont toujours enregistrés en °C :
changer l'unité de Home Assistant ne change donc pas la courbe.

Avec Home Assistant en °F, on convertit seulement à l'entrée et à la sortie :
- les entités et le tableau de bord montrent les réglages en °F, et ce qu'on
  y saisit est ramené en °C avant d'être vérifié et enregistré ;
- le calcul ramène l'écart en °C pour la courbe, puis remet le décalage en °F
  (voir algorithm.compute).

Les écarts, décalages et l'hystérésis sont des différences de températures :
1 °C d'écart vaut 1,8 °F d'écart (sans le décalage de 32 des températures).
Le gain intérieur est « par degré » : 0,5 par °C vaut 0,5 / 1,8 par °F. Les
facteurs minimal et maximal n'ont pas d'unité.

La température extérieure imposée (configuration du plugin) est elle aussi
enregistrée en °C ; c'est une température, pas un écart : elle se convertit
avec le décalage de 32 (temperature_to_celsius / temperature_from_celsius).

Exception : les formules sont écrites en °C (x est l'écart en °C, le
résultat un décalage en °C), quelle que soit l'unité de Home Assistant.

Ce fichier ne fait que des calculs : il ne lit pas Home Assistant, sauf
temperature_scale.
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from homeassistant.const import UnitOfTemperature
from homeassistant.core import HomeAssistant
from homeassistant.util.unit_conversion import TemperatureConverter

#: Différences de températures (en °C dans les réglages).
DELTA_FIELDS = frozenset({"gap_1", "gap_2", "offset_1", "offset_2", "max_offset", "hysteresis"})
#: Valeurs « par degré ».
PER_DEGREE_FIELDS = frozenset({"indoor_gain"})
#: Dans les messages d'erreur : les valeurs des points et du maximum.
_DETAIL_DELTAS = frozenset({"gap_1", "gap_2", "offset_1", "offset_2", "max_offset", "gap"})


def temperature_scale(hass: HomeAssistant) -> float:
    """Degrés de l'unité de Home Assistant pour 1 °C d'écart : 1 en °C, 1,8 en °F."""
    return 1.8 if hass.config.units.temperature_unit == UnitOfTemperature.FAHRENHEIT else 1.0


def temperature_to_celsius(hass: HomeAssistant, value: float) -> float:
    """Une température saisie dans l'unité de Home Assistant → °C (pour l'enregistrer)."""
    unit = hass.config.units.temperature_unit
    if unit == UnitOfTemperature.CELSIUS:
        return value
    return round(TemperatureConverter.convert(value, unit, UnitOfTemperature.CELSIUS), 10)


def temperature_from_celsius(hass: HomeAssistant, value: float) -> float:
    """Une température enregistrée en °C → unité de Home Assistant (pour l'utiliser ou l'afficher)."""
    unit = hass.config.units.temperature_unit
    if unit == UnitOfTemperature.CELSIUS:
        return value
    return round(TemperatureConverter.convert(value, UnitOfTemperature.CELSIUS, unit), 4)


def field_factor(field: str | None, scale: float) -> float:
    """Ce par quoi on multiplie la valeur enregistrée (°C) d'un réglage pour l'afficher."""
    if field in DELTA_FIELDS:
        return scale
    if field in PER_DEGREE_FIELDS:
        return 1.0 / scale
    return 1.0


def to_display(field: str | None, value: float, scale: float) -> float:
    """Valeur enregistrée (°C) → valeur affichée (unité de Home Assistant)."""
    factor = field_factor(field, scale)
    return value if factor == 1.0 else round(value * factor, 4)


def from_display(field: str | None, value: float, scale: float) -> float:
    """Valeur saisie (unité de Home Assistant) → valeur enregistrée (°C).

    L'arrondi à 10 décimales enlève seulement le « bruit » des calculs en
    virgule flottante (0,18 / 1,8 donnerait 0,09999999999999999 au lieu de
    0,1) : la valeur reste aussi précise que ce qui a été saisi.
    """
    factor = field_factor(field, scale)
    return value if factor == 1.0 else round(value / factor, 10)


def display_step(field: str | None, step: float, scale: float) -> float:
    """Le pas proposé dans l'interface pour ce réglage.

    En °C, c'est le pas prévu (0,1 ; 0,05...). En °F, les valeurs converties
    ne tombent plus sur ce pas (0,1 °C d'hystérésis = 0,18 °F) : un pas plus
    fin évite que l'interface trouve la valeur affichée « invalide ».
    """
    factor = field_factor(field, scale)
    if factor == 1.0:
        return step
    return 0.01 if field in DELTA_FIELDS else 0.0001


def record_to_display(record: Mapping[str, Any], scale: float) -> dict[str, Any]:
    """Des réglages (dictionnaire) convertis pour l'affichage."""
    return {
        name: to_display(name, value, scale) if _is_number(value) else value for name, value in record.items()
    }


def changes_from_display(changes: Mapping[str, Any], scale: float) -> dict[str, Any]:
    """Des modifications saisies, ramenées en °C. Les valeurs qui ne sont pas des nombres
    passent telles quelles : elles seront refusées ensuite, avec le bon message."""
    return {
        name: from_display(name, value, scale) if _is_number(value) else value for name, value in changes.items()
    }


def details_to_display(field: str | None, details: Mapping[str, Any], scale: float) -> dict[str, Any]:
    """Les valeurs d'un message d'erreur, dans l'unité de Home Assistant.

    « value », « min » et « max » sont celles du réglage concerné ; les points
    de la courbe et le maximum sont des écarts ou des décalages.
    """
    result: dict[str, Any] = {}
    for name, value in details.items():
        if not _is_number(value):
            result[name] = value
        elif name in ("value", "min", "max"):
            result[name] = to_display(field, value, scale)
        elif name in _DETAIL_DELTAS:
            result[name] = round(value * scale, 4)
        else:
            result[name] = value
    return result


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)
