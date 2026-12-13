"""L'écran de configuration du plugin.

Home Assistant l'affiche quand on ajoute l'intégration (« config flow »), puis
quand on clique sur « Configurer » (« options flow »). Il ne contient que les
réglages communs à tous les thermostats : d'où vient la température extérieure.
Les réglages de la courbe sont des entités, sur la page de chaque VTherm.

Les textes affichés (titres, libellés, aides) sont dans translations/*.json,
rubriques config et options.
"""

from __future__ import annotations

from typing import Any

import voluptuous as vol
from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import CONF_FORCED_OUTDOOR, CONF_OUTDOOR_SENSOR, CONFIG_ENTRY_MINOR_VERSION, DOMAIN

#: Titre de l'entrée de configuration dans Paramètres → Appareils et services.
TITLE = "VTherm Setpoint Curve"


def _schema(current: dict[str, Any], unit: str) -> vol.Schema:
    """Le formulaire. current : les valeurs actuelles, pré-remplies.

    Les deux champs sont facultatifs. On pré-remplit avec « suggested_value »
    plutôt qu'avec une valeur par défaut : ainsi, si l'utilisateur vide un
    champ, il reste vraiment vide (une valeur par défaut reviendrait toute
    seule).
    """
    return vol.Schema(
        {
            vol.Optional(
                CONF_OUTDOOR_SENSOR,
                description={"suggested_value": current.get(CONF_OUTDOOR_SENSOR)},
            ): selector.EntitySelector(
                selector.EntitySelectorConfig(domain=["sensor", "input_number", "number", "weather"])
            ),
            vol.Optional(
                CONF_FORCED_OUTDOOR,
                description={"suggested_value": current.get(CONF_FORCED_OUTDOOR)},
            ): selector.NumberSelector(
                selector.NumberSelectorConfig(
                    min=-50,
                    max=60,
                    step=0.1,
                    # L'unité de Home Assistant (°C ou °F) : celle des consignes de VT.
                    unit_of_measurement=unit,
                    mode=selector.NumberSelectorMode.BOX,
                )
            ),
        }
    )


def _clean(user_input: dict[str, Any]) -> dict[str, Any]:
    """Les valeurs saisies, avec None pour un champ laissé vide."""
    sensor = user_input.get(CONF_OUTDOOR_SENSOR) or None
    forced = user_input.get(CONF_FORCED_OUTDOOR)
    return {
        CONF_OUTDOOR_SENSOR: sensor,
        CONF_FORCED_OUTDOOR: float(forced) if forced is not None else None,
    }


class SetpointCurveConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    """Ajout de l'intégration (une seule fois : voir « single_config_entry »
    dans manifest.json)."""

    # Version du format des données enregistrées : 1.2 depuis la 0.5. Une entrée
    # plus ancienne (1.1) est mise à jour une fois par HA (voir migration.py).
    VERSION = 1
    MINOR_VERSION = CONFIG_ENTRY_MINOR_VERSION

    async def async_step_user(self, user_input: dict[str, Any] | None = None):
        """Première étape (et seule) de l'ajout de l'intégration."""
        if user_input is not None:
            return self.async_create_entry(title=TITLE, data=_clean(user_input))
        return self.async_show_form(step_id="user", data_schema=_schema({}, self.hass.config.units.temperature_unit))

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: config_entries.ConfigEntry):
        """Indique à HA quel formulaire ouvrir avec le bouton « Configurer »."""
        del config_entry
        return SetpointCurveOptionsFlow()


class SetpointCurveOptionsFlow(config_entries.OptionsFlow):
    """Modification des réglages communs (bouton « Configurer »)."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None):
        """Le formulaire, pré-rempli avec les valeurs actuelles."""
        if user_input is not None:
            # Les nouvelles valeurs vont dans les « options » de l'entrée ; le
            # plugin est prévenu (voir _async_options_updated dans __init__.py).
            return self.async_create_entry(data=_clean(user_input))
        current = {**self.config_entry.data, **self.config_entry.options}
        return self.async_show_form(step_id="init", data_schema=_schema(current, self.hass.config.units.temperature_unit))
