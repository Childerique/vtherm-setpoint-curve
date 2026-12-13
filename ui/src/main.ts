/**
 * Les écrans du plugin dans le tableau de bord VTherm (vtherm_dashboard).
 *
 * Ce fichier est le point d'entrée du module JavaScript que le plugin déclare
 * au tableau de bord (voir _async_register_dashboard dans __init__.py). Il
 * définit les éléments, puis indique au tableau de bord où les placer :
 *
 * - general_config : une rubrique « Courbe de consigne » dans la configuration
 *   générale (groupe « Fonctions »), pour les réglages centraux ;
 * - thermostat_config : une rubrique « Courbe de consigne » dans le menu de
 *   chaque thermostat géré par le plugin (VTherm over_climate), avec son
 *   statut dans le menu : désactivé, central ou réglages propres ;
 * - thermostat_widget : un widget dans la vue d'ensemble de ces thermostats ;
 * - global_page : une page « Courbes de consigne » dans l'onglet Tableau de
 *   bord, avec toutes les courbes et le calcul de chaque thermostat.
 *
 * Les rubriques se placent après celles de Versatile Thermostat qui leur
 * ressemblent (détection de panne de chauffe, auto start/stop) ; si elles
 * n'existent pas, à la fin (on_missing: "last").
 */

import { CORE_MENU_GROUPS, registerUiPlugin } from "@vtherm/dashboard-sdk";
import type { Hass, UiPluginDefinition } from "@vtherm/dashboard-sdk";

import { PLUGIN_DOMAIN } from "./api.js";
import { CentralCurveCard, ThermostatCurveCard } from "./cards.js";
import { SetpointCurveChart } from "./chart.js";
import { anyCovered, covered, thermostatStatus } from "./entities.js";
import { SetpointCurveOverview } from "./overview.js";
import { translations } from "./translations.js";
import { SetpointCurveWidget } from "./widget.js";

export const TAG_CENTRAL = "vtherm-setpoint-curve-central";
export const TAG_THERMOSTAT = "vtherm-setpoint-curve-config";
export const TAG_WIDGET = "vtherm-setpoint-curve-widget";
export const TAG_CHART = "vtherm-setpoint-curve-chart";
export const TAG_OVERVIEW = "vtherm-setpoint-curve-overview";

/** Définit un élément une seule fois (le module peut être chargé deux fois). */
function define(tag: string, element: CustomElementConstructor): void {
  if (customElements.get(tag) === undefined) {
    customElements.define(tag, element);
  }
}

define(TAG_CHART, SetpointCurveChart);
define(TAG_CENTRAL, CentralCurveCard);
define(TAG_THERMOSTAT, ThermostatCurveCard);
define(TAG_WIDGET, SetpointCurveWidget);
define(TAG_OVERVIEW, SetpointCurveOverview);

/** La rubrique et le widget d'un thermostat ne s'affichent que pour un VTherm géré par le plugin. */
function managed({ hass, thermostatId, thermostatType }: { hass: Hass; thermostatId: string; thermostatType: string }): boolean {
  return thermostatType === "over_climate" && covered(hass, thermostatId);
}

export const definition: UiPluginDefinition = {
  id: PLUGIN_DOMAIN,
  translations,
  contributions: {
    global_page: [
      {
        id: `${PLUGIN_DOMAIN}.page.curves`,
        title: "page.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: TAG_OVERVIEW,
        placement: { last: true },
        visible: ({ hass }) => anyCovered(hass),
      },
    ],
    general_config: [
      {
        id: `${PLUGIN_DOMAIN}.general.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: TAG_CENTRAL,
        placement: { after: "core_heating_failure.general.main" },
        on_missing: "last",
        group: CORE_MENU_GROUPS.features,
        save_actions: "component",
      },
    ],
    thermostat_config: [
      {
        id: `${PLUGIN_DOMAIN}.tab.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: TAG_THERMOSTAT,
        placement: { after: "core_auto_start_stop.tab.main" },
        on_missing: "last",
        group: CORE_MENU_GROUPS.features,
        save_actions: "component",
        visible: managed,
        status: ({ hass, thermostatId }) => thermostatStatus(hass, thermostatId),
      },
    ],
    thermostat_widget: [
      {
        id: `${PLUGIN_DOMAIN}.widget.main`,
        component: TAG_WIDGET,
        size: { columns: 1, rows: 2 },
        placement: { after: "core_auto_start_stop.widget.auto_start_stop" },
        on_missing: "last",
        visible: managed,
      },
    ],
  },
};

registerUiPlugin(definition);
