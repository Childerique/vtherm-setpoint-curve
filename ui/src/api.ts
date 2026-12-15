/**
 * Les échanges avec le plugin, dans Home Assistant.
 *
 * Le navigateur parle à Home Assistant par une connexion « websocket » qui
 * reste ouverte. Le plugin y déclare trois commandes (voir websocket_api.py) :
 *
 * - get : tous les réglages (centraux et par thermostat), le dernier calcul de
 *   chaque thermostat, les limites des réglages et la liste des fonctions des
 *   formules ;
 * - preview : la courbe que donneraient des réglages pas encore enregistrés
 *   (pour le graphique et la vérification pendant la saisie) ;
 * - save : enregistre des réglages, tous ou aucun.
 *
 * Les réponses contiennent des codes (d'erreur, de statut) : les textes sont
 * traduits ici, dans la langue de l'utilisateur (translations.ts).
 */

import type { Hass } from "@vtherm/dashboard-sdk";

export const WS_GET = "vtherm_setpoint_curve/get";
export const WS_PREVIEW = "vtherm_setpoint_curve/preview";
export const WS_SAVE = "vtherm_setpoint_curve/save";

/** L'identifiant des réglages centraux (les thermostats ont l'identifiant de leur VTherm). */
export const CENTRAL = "central";

/** Le domaine du plugin : ses entités ont cette « plateforme » dans Home Assistant. */
export const PLUGIN_DOMAIN = "vtherm_setpoint_curve";

export type CurveType = "line" | "logistic" | "formula";
export const CURVE_TYPES: readonly CurveType[] = ["logistic", "line", "formula"];

/**
 * Le mode d'action d'un thermostat (depuis la 0.9) : décaler la consigne, ou
 * injecter une température de pièce corrigée (la consigne n'est alors pas
 * modifiée).
 */
export type SendMode = "setpoint" | "temperature";
export const SEND_MODES: readonly SendMode[] = ["setpoint", "temperature"];
/** Les types d'entités qui peuvent recevoir la température corrigée. */
export const TARGET_DOMAINS: readonly string[] = ["number", "input_number"];

/** Les réglages communs aux réglages centraux et à ceux d'un thermostat. */
// Des « type » plutôt que des « interface » : TypeScript les accepte alors là
// où l'on attend un objet quelconque (Readonly<Record<string, unknown>>).
export type CurveSettings = {
  readonly curve_type: CurveType;
  readonly gap_1: number;
  readonly offset_1: number;
  readonly gap_2: number;
  readonly offset_2: number;
  readonly max_offset: number;
  readonly formula: string;
  readonly hysteresis: number;
  readonly indoor_enabled: boolean;
  /** Courbe du facteur intérieur (depuis la 0.8 ; absente avec un plugin plus ancien). */
  readonly indoor_curve_type?: CurveType;
  readonly indoor_gain: number;
  readonly factor_min: number;
  readonly factor_max: number;
  /** Formule du facteur intérieur (x : l'écart intérieur en °C). */
  readonly indoor_formula?: string;
};

/**
 * Les réglages d'un thermostat : les communs, plus ceux qui lui sont propres
 * (ses deux interrupteurs et, depuis la 0.9, le mode d'action).
 */
export type ThermostatSettings = CurveSettings & {
  readonly enabled: boolean;
  readonly use_central: boolean;
  /** Décaler la consigne ou injecter une température (absent avec un plugin plus ancien). */
  readonly send_mode?: SendMode;
  /** Les entités (number, input_number) qui reçoivent la température corrigée. */
  readonly temperature_targets?: readonly string[];
  /** Renvoi régulier de la température corrigée, en minutes (0 : désactivé). */
  readonly temperature_keepalive?: number;
};

/** Le dernier calcul d'un thermostat (le capteur « consigne calculée »). */
export interface Diagnostic {
  readonly value: number | null;
  readonly attributes: Readonly<Record<string, unknown>>;
}

export interface ThermostatSnapshot {
  readonly name: string;
  /** Ses propres réglages (ceux qui servent quand il ne suit pas les réglages centraux). */
  readonly settings: ThermostatSettings;
  /** Les réglages qui servent vraiment (les centraux s'il les suit). */
  readonly effective: ThermostatSettings;
  readonly diagnostic: Diagnostic;
  /**
   * La température de la pièce envoyée au climatiseur (capteur « température
   * corrigée », depuis la 0.9) : corrigée en mode température, réelle sinon.
   */
  readonly injection?: Diagnostic;
  /** L'identifiant de ce capteur (pour s'y abonner depuis un appareil). */
  readonly corrected_entity?: string | null;
}

export interface Limit {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string | null;
}

export interface FormulaHelp {
  readonly variables: readonly string[];
  readonly constants: readonly string[];
  readonly functions: readonly { readonly name: string; readonly signature: string }[];
  readonly operators: readonly string[];
  readonly max_length: number;
}

/** Réponse de « get ». */
export interface Snapshot {
  readonly central: CurveSettings;
  readonly thermostats: Readonly<Record<string, ThermostatSnapshot>>;
  /** Les limites de chaque réglage numérique, par nom de réglage (gap_1...). */
  readonly limits: Readonly<Record<string, Limit>>;
  readonly curve_types: readonly CurveType[];
  /** Les modes d'action et les types d'entités acceptés (depuis la 0.9). */
  readonly send_modes?: readonly SendMode[];
  readonly target_domains?: readonly string[];
  readonly formula_help: FormulaHelp;
  readonly outdoor: { readonly sensor: string | null; readonly forced: number | null };
}

/** Une modification refusée : son code, le réglage concerné et les valeurs du message. */
export interface Problem {
  readonly code: string;
  readonly field: string | null;
  readonly details: Readonly<Record<string, unknown>>;
}

/** Une formule qui ne se calcule pas pour certains écarts (simple avertissement). */
export interface FormulaWarning {
  readonly code: string;
  readonly position: number | null;
  readonly text: string | null;
  /** L'écart où le calcul échoue (null : formule mal écrite, pour le facteur intérieur). */
  readonly gap: number | null;
}

/**
 * La situation actuelle d'un thermostat avec les réglages de l'aperçu. Le
 * plugin refait tout le calcul avec la dernière demande de VT ; sans demande
 * pour l'instant, seuls l'écart et le décalage de la courbe sont connus.
 */
export interface Marker {
  readonly uid: string;
  readonly name: string;
  readonly gap: number;
  /** Décalage donné par la courbe (null : la formule ne se calcule pas). */
  readonly offset: number | null;
  /** La courbe est-elle allumée pour ce thermostat ? */
  readonly enabled?: boolean;
  readonly mode?: "heat" | "cool";
  readonly setpoint?: number;
  readonly outdoor?: number;
  /** Température de la pièce (null si inconnue). */
  readonly indoor?: number | null;
  /** Écart intérieur : consigne − pièce en chauffage, pièce − consigne en clim (null si inconnu). */
  readonly indoor_gap?: number | null;
  readonly requested?: number;
  /** Facteur de la correction intérieure (1 si elle est éteinte). */
  readonly factor?: number;
  /** Décalage après correction intérieure. */
  readonly final_offset?: number;
  /** Valeur avant arrondi. */
  readonly unrounded?: number;
  /** Valeur arrondie que recevrait le climatiseur (null : courbe éteinte, VT envoie sa consigne). */
  readonly sent?: number | null;
  /** Valeur gardée par l'hystérésis d'arrondi. */
  readonly held?: boolean;
  /** Le mode d'action de ce thermostat (depuis la 0.9). */
  readonly send_mode?: SendMode;
  /**
   * La température de la pièce envoyée au climatiseur : corrigée en mode
   * température (pièce + décalage en chauffage, − en clim), réelle sinon.
   */
  readonly corrected?: number | null;
}

/** Réponse de « preview » quand les réglages sont acceptables. */
export interface Preview {
  /** [écart, décalage] ; décalage null là où la formule ne se calcule pas. */
  readonly points: readonly (readonly [number, number | null])[];
  readonly range: readonly [number, number];
  readonly max_offset: number;
  readonly curve_type: CurveType;
  /**
   * La formule qui serait enregistrée. Une formule incorrecte qui ne sert pas
   * (autre type de courbe choisi) est remplacée par la dernière valide.
   */
  readonly formula: string;
  /** Les deux points de la courbe (vide pour une formule). */
  readonly handles: readonly (readonly [number, number])[];
  readonly markers: readonly Marker[];
  readonly error: null;
  readonly warning: FormulaWarning | null;
  /** La courbe du facteur intérieur (depuis la 0.8 ; absente avec un plugin plus ancien). */
  readonly indoor?: IndoorPreview;
}

/** La courbe du facteur intérieur, calculée par le plugin. */
export interface IndoorPreview {
  /** [écart intérieur, facteur] ; facteur null là où la formule ne se calcule pas. */
  readonly points: readonly (readonly [number, number | null])[];
  readonly range: readonly [number, number];
  readonly factor_min: number;
  readonly factor_max: number;
  readonly curve_type: CurveType;
  /** La formule du facteur qui serait enregistrée (voir formula ci-dessus). */
  readonly formula: string;
  readonly warning: FormulaWarning | null;
}

/** Réponse de « preview » : la courbe, ou seulement l'erreur. */
export type PreviewResult = Preview | { readonly error: Problem };

/** Réponse de « save ». */
export type SaveResult =
  | { readonly ok: true; readonly snapshot: Snapshot }
  | { readonly ok: false; readonly error: Problem };

/** Des réglages modifiés, par nom de réglage. */
export type Changes = Readonly<Record<string, unknown>>;

export function fetchSnapshot(hass: Hass): Promise<Snapshot> {
  return hass.callWS<Snapshot>({ type: WS_GET });
}

export function fetchPreview(hass: Hass, target: string, changes: Changes): Promise<PreviewResult> {
  return hass.callWS<PreviewResult>({ type: WS_PREVIEW, target, changes });
}

export function saveChanges(hass: Hass, target: string, changes: Changes): Promise<SaveResult> {
  return hass.callWS<SaveResult>({ type: WS_SAVE, target, changes });
}

/** La réponse de « preview » contient-elle une courbe ? */
export function isPreview(result: PreviewResult): result is Preview {
  return "points" in result && Array.isArray(result.points);
}

/**
 * Le code d'une commande refusée par Home Assistant (« not_loaded »,
 * « unauthorized »...). Home Assistant rejette avec un objet { code, message } ;
 * une connexion perdue rejette autrement.
 */
export function rejectionCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const code = (error as Record<string, unknown>)["code"];
    // « unknown_command » : le plugin n'a pas été chargé depuis le démarrage
    // de Home Assistant, ses commandes n'existent donc pas.
    if (code === "unknown_command") {
      return "not_loaded";
    }
    if (typeof code === "string" && code !== "") {
      return code;
    }
  }
  return "connection";
}
