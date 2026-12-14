/**
 * Le brouillon des réglages, et la traduction des messages du plugin.
 *
 * Un écran garde les modifications de l'utilisateur dans un « brouillon » :
 * seulement les réglages modifiés, par nom (par exemple { gap_1: 12 }). Rien
 * n'est enregistré avant le bouton Enregistrer. Les valeurs affichées sont les
 * réglages enregistrés, avec le brouillon par-dessus.
 *
 * Ces fonctions ne dessinent rien : elles sont testées seules.
 */

import type { Changes, CurveSettings, FormulaWarning, Problem } from "./api.js";
import { keyOr, t } from "./translations.js";

/** Les réglages communs (centraux ou propres à un thermostat), dans l'ordre de l'écran. */
export const SHARED_FIELDS = [
  "curve_type",
  "gap_1",
  "offset_1",
  "gap_2",
  "offset_2",
  "max_offset",
  "formula",
  "hysteresis",
  "indoor_enabled",
  "indoor_curve_type",
  "indoor_gain",
  "factor_min",
  "factor_max",
  "indoor_formula",
] as const;

/**
 * Les réglages qui n'existent que pour un thermostat : ses deux interrupteurs
 * et, depuis la 0.9, le mode d'action (mode, entités, renvoi régulier). Ils
 * restent les siens même quand il suit les réglages centraux.
 */
export const THERMOSTAT_FIELDS = ["enabled", "use_central", "send_mode", "temperature_targets", "temperature_keepalive"] as const;

export type Values = Readonly<Record<string, unknown>>;

/**
 * Les valeurs de départ d'un écran, sous le brouillon.
 *
 * Cas particulier : un thermostat qui suit les réglages centraux et que le
 * brouillon en détache. Le plugin lui donnera alors une copie des réglages
 * centraux (voir changes.py) : l'écran part donc des réglages centraux, pour
 * montrer ce qui sera enregistré.
 */
export function baseValues(saved: Values, draft: Changes, central?: CurveSettings): Values {
  if (central !== undefined && saved["use_central"] === true && draft["use_central"] === false) {
    const own: Record<string, unknown> = {};
    for (const field of THERMOSTAT_FIELDS) {
      if (field in saved) {
        own[field] = saved[field];
      }
    }
    return { ...central, ...own, use_central: false };
  }
  return saved;
}

/** Deux valeurs de réglage égales ? (Les listes d'entités sont comparées élément par élément.) */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }
  return a === b;
}

/** Les valeurs affichées : les réglages enregistrés, avec le brouillon par-dessus. */
export function editedValues(saved: Values, draft: Changes, central?: CurveSettings): Values {
  return { ...baseValues(saved, draft, central), ...draft };
}

/**
 * Le brouillon après une modification, sans les valeurs revenues à leur valeur
 * de départ (le brouillon vide veut dire « rien à enregistrer »).
 */
export function updateDraft(saved: Values, draft: Changes, changes: Changes, central?: CurveSettings): Changes {
  const next: Record<string, unknown> = { ...draft, ...changes };
  if (followsCentral(saved, next)) {
    // Un thermostat qui suit les réglages centraux n'utilise pas ses propres
    // réglages de courbe : les modifier n'aurait aucun effet visible.
    for (const key of SHARED_FIELDS) {
      delete next[key];
    }
  }
  const base = baseValues(saved, next, central);
  for (const [key, value] of Object.entries(next)) {
    if (key !== "use_central" && sameValue(base[key], value)) {
      delete next[key];
    }
  }
  if (next["use_central"] === saved["use_central"]) {
    delete next["use_central"];
  }
  return next;
}

/**
 * Un thermostat suit-il les réglages centraux, brouillon compris ? Toujours
 * faux pour les réglages centraux eux-mêmes (ils n'ont pas ce réglage).
 */
export function followsCentral(saved: Values, draft: Changes): boolean {
  const value = draft["use_central"] ?? saved["use_central"];
  return value === true;
}

// ---------------------------------------------------------------------------
// Nombres
// ---------------------------------------------------------------------------

/**
 * Un nombre lisible dans la langue de l'utilisateur : 1.05 → « 1,05 » en
 * français. Au plus `digits` chiffres après la virgule, sans zéros inutiles.
 */
export function formatNumber(value: number, language: string, digits = 2): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  try {
    return new Intl.NumberFormat(language || "en", { maximumFractionDigits: digits }).format(value);
  } catch {
    return String(Math.round(value * 10 ** digits) / 10 ** digits);
  }
}

/** Arrondit au pas donné (0,1, 0,05...), sans les restes de calcul (0,30000000000000004). */
export function snap(value: number, step: number): number {
  if (!(step > 0)) {
    return value;
  }
  const decimals = Math.max(0, Math.ceil(-Math.log10(step)) + 1);
  return Number((Math.round(value / step) * step).toFixed(decimals));
}

// ---------------------------------------------------------------------------
// Messages du plugin
// ---------------------------------------------------------------------------

/** Les valeurs d'un message, en texte (les nombres dans la langue de l'utilisateur). */
function params(details: Readonly<Record<string, unknown>>, language: string): Record<string, string | number> {
  const result: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(details)) {
    if (typeof value === "number") {
      result[key] = key === "position" ? value : formatNumber(value, language);
    } else if (typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}

/**
 * Le texte d'une modification refusée.
 *
 * Les erreurs de formule arrivent avec le code « curve_formula_<code> » et la
 * position de l'erreur dans le texte.
 */
export function problemText(problem: Problem, language: string): string {
  const values = params(problem.details, language);
  if (problem.code.startsWith("curve_formula_")) {
    return formulaText(problem.code.slice("curve_formula_".length), values);
  }
  return t(keyOr(`error.${problem.code}`, "error.unknown"), values);
}

function formulaText(code: string, values: Record<string, string | number>): string {
  const filled = { position: "?", text: "", ...values };
  return t(keyOr(`error.formula.${code}`, "error.formula.unknown"), filled);
}

/** Le texte de l'avertissement d'une formule qui ne se calcule pas pour certains écarts. */
export function warningText(warning: FormulaWarning, language: string, indoor = false): string {
  const reason = formulaText(warning.code, { position: warning.position ?? "?", text: warning.text ?? "" });
  if (warning.gap === null) {
    return t("warning.formula_invalid", { reason });
  }
  return t(indoor ? "warning.indoor_formula" : "warning.formula", { gap: formatNumber(warning.gap, language), reason });
}

/** Le texte d'une commande refusée par Home Assistant (plugin déchargé, droits...). */
export function rejectionText(code: string): string {
  return t(keyOr(`error.${code}`, "error.connection"));
}

/** Le texte du statut du dernier calcul (« ok », « no_outdoor_temperature »...). */
export function statusText(status: unknown): string {
  return typeof status === "string" ? t(keyOr(`status.${status}`, "status.unknown")) : t("status.unknown");
}
