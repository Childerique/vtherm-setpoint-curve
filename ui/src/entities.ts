/**
 * Ce que les écrans lisent directement dans l'état de Home Assistant.
 *
 * Le tableau de bord demande au plugin si une rubrique est visible et quel
 * statut afficher dans le menu (« Central », « Désactivé »...). Ces questions
 * sont posées très souvent : on y répond sans rien demander au serveur, avec
 * les entités du plugin que le navigateur connaît déjà (hass.entities et
 * hass.states).
 *
 * Les entités d'un thermostat sont sur l'appareil de son VTherm ; on les
 * retrouve par leur « translation_key » (la clé de leur nom traduit), qui est
 * la même pour tous les thermostats : curve_enabled, curve_use_central...
 */

import { getEntryEntities } from "@vtherm/dashboard-sdk";
import type { Hass, SectionStatus } from "@vtherm/dashboard-sdk";

import { PLUGIN_DOMAIN } from "./api.js";

export const KEY_ENABLED = "curve_enabled";
export const KEY_USE_CENTRAL = "curve_use_central";
export const KEY_SENSOR = "curve_calculated_setpoint";

/** L'entité du plugin qui a cette clé sur l'appareil de ce VTherm, s'il y en a une. */
export function entityOf(hass: Hass, thermostatId: string, key: string): string | undefined {
  try {
    return getEntryEntities(hass, thermostatId).byKey[key];
  } catch {
    return undefined;
  }
}

/** L'état d'une entité du plugin pour ce VTherm (« on », « off », « 16.5 »...). */
export function stateOf(hass: Hass, thermostatId: string, key: string): string | undefined {
  const entityId = entityOf(hass, thermostatId, key);
  return entityId === undefined ? undefined : hass.states[entityId]?.state;
}

/**
 * Le plugin gère-t-il ce thermostat ? Oui s'il a créé ses entités sur son
 * appareil (le plugin ne gère que les VTherm « over_climate » qui ne régulent
 * pas par vanne).
 */
export function covered(hass: Hass, thermostatId: string): boolean {
  return entityOf(hass, thermostatId, KEY_ENABLED) !== undefined;
}

/**
 * Le plugin gère-t-il au moins un thermostat ? (Page « Courbes de consigne ».)
 * Sans registre des entités (ancienne version de HA), on répond oui.
 */
export function anyCovered(hass: Hass): boolean {
  const entities = hass.entities;
  if (entities === undefined) {
    return true;
  }
  return Object.values(entities).some((entry) => entry.platform === PLUGIN_DOMAIN && entry.translation_key === KEY_ENABLED);
}

/**
 * Le statut de la rubrique dans le menu d'un thermostat :
 * - « Désactivé » quand la courbe est éteinte pour ce thermostat ;
 * - « Central » quand il suit les réglages centraux ;
 * - une coche sinon.
 * Rien (undefined) si le plugin ne gère pas ce thermostat.
 */
export function thermostatStatus(hass: Hass, thermostatId: string): SectionStatus | undefined {
  try {
    const enabled = stateOf(hass, thermostatId, KEY_ENABLED);
    if (enabled === undefined) {
      return undefined;
    }
    if (enabled === "off") {
      return { kind: "off" };
    }
    if (stateOf(hass, thermostatId, KEY_USE_CENTRAL) === "on") {
      return { kind: "inherited" };
    }
    return { kind: "complete" };
  } catch {
    return undefined;
  }
}

/**
 * Une « empreinte » de l'état des entités du plugin : elle change dès qu'un
 * réglage ou un calcul change (depuis une automatisation, la page de
 * l'appareil, un autre navigateur...). Les écrans relisent alors les réglages.
 */
export function pluginSignature(hass: Hass): string {
  const entities = hass.entities;
  if (entities === undefined) {
    return "";
  }
  const parts: string[] = [];
  for (const entry of Object.values(entities)) {
    if (entry.platform !== PLUGIN_DOMAIN) {
      continue;
    }
    const state = hass.states[entry.entity_id];
    parts.push(`${entry.entity_id}=${state?.state ?? ""}@${state?.last_updated ?? ""}`);
  }
  return parts.sort().join("|");
}
