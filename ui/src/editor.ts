/**
 * La base commune des deux écrans de réglage : réglages centraux, et réglages
 * d'un thermostat.
 *
 * Fonctionnement :
 * 1. À l'ouverture, l'écran demande tout l'état au plugin (commande « get »).
 * 2. Chaque modification va dans un brouillon (rien n'est enregistré). Le
 *    graphique est recalculé par le plugin (commande « preview ») un quart de
 *    seconde après la dernière frappe : il vérifie aussi les valeurs, et
 *    l'erreur éventuelle s'affiche tout de suite sous le bon champ.
 * 3. « Enregistrer » envoie tout le brouillon (commande « save ») : tout est
 *    accepté, ou rien. « Annuler les modifications » vide le brouillon.
 * 4. Quand un réglage change ailleurs (page de l'appareil, automatisation,
 *    autre navigateur...), l'écran relit l'état ; le brouillon est gardé.
 *
 * Le tableau de bord donne aussi à l'écran son propre brouillon (« draft »)
 * et proposeChanges : ils servent aux réglages de Versatile Thermostat, que
 * le plugin ne modifie pas. La contribution déclare donc
 * save_actions: "component" : c'est l'écran qui dessine ses boutons.
 */

import type { Hass } from "@vtherm/dashboard-sdk";
import { LitElement, css, html, nothing } from "lit";
import type { PropertyValues, TemplateResult } from "lit";

import {
  CENTRAL,
  CURVE_TYPES,
  SEND_MODES,
  TARGET_DOMAINS,
  fetchPreview,
  fetchSnapshot,
  isPreview,
  rejectionCode,
  saveChanges,
} from "./api.js";
import type { Changes, CurveSettings, IndoorPreview, Limit, Marker, Preview, Problem, Snapshot } from "./api.js";
import { describeShort } from "./chart.js";
import type { ChartMarker, ChartModel, HandleChange, HandleLimits } from "./chart.js";
import { alert, button, controlStyles, entityListField, inlineSwitch, isDefined, numberField, selectField, textField } from "./controls.js";
import { pluginSignature } from "./entities.js";
import {
  editedValues,
  formatNumber,
  problemText,
  rejectionText,
  statusText,
  updateDraft,
  warningText,
} from "./settings.js";
import type { Values } from "./settings.js";
import { keyOr, messageKey, t, temperatureSymbol, useTemperatureUnit } from "./translations.js";
import type { MessageKey } from "./translations.js";

/** Délai entre la dernière modification et le recalcul du graphique. */
export const PREVIEW_DELAY_MS = 250;
/** Délai avant de relire l'état quand une entité du plugin a changé. */
export const RELOAD_DELAY_MS = 400;
/** Durée d'affichage de « Enregistré. ». */
export const SAVED_DURATION_MS = 2500;

/** Une formule proposée en exemple dans l'aide. */
export interface FormulaExample {
  readonly key: MessageKey;
  readonly formula: string;
}

/** Les formules proposées en exemple dans l'aide (courbe extérieure). */
export const FORMULA_EXAMPLES: readonly FormulaExample[] = [
  { key: "example.line", formula: "2 - 0.1 * x" },
  { key: "example.clamp", formula: "clamp(3 - 0.12 * x, 0.5, 2.5)" },
  { key: "example.sigmoid", formula: "3 * sigmoid((8 - x) / 3)" },
  { key: "example.steps", formula: "si(x < 5, 2, 2 - 0.15 * (x - 5))" },
  { key: "example.exp", formula: "2 * exp(-x / 12)" },
];

/** Les formules proposées en exemple pour le facteur intérieur. */
export const INDOOR_FORMULA_EXAMPLES: readonly FormulaExample[] = [
  { key: "example.indoor_line", formula: "1 - 0.5 * x" },
  { key: "example.indoor_sigmoid", formula: "1 - sigmoid(2 * (x - 1))" },
  { key: "example.indoor_steps", formula: "si(x < 0.5, 1, 0.5)" },
];

/** Ce qui change d'une formule à l'autre : son réglage, l'aide de sa variable, ses exemples. */
interface FormulaKind {
  readonly field: "formula" | "indoor_formula";
  readonly variable: MessageKey;
  readonly examples: readonly FormulaExample[];
}

const OUTDOOR_FORMULA: FormulaKind = { field: "formula", variable: "help.variable", examples: FORMULA_EXAMPLES };
const INDOOR_FORMULA: FormulaKind = { field: "indoor_formula", variable: "help.indoor_variable", examples: INDOOR_FORMULA_EXAMPLES };

/** Les réglages numériques, et la clé de leur nom. */
const NUMBER_LABELS: Readonly<Record<string, MessageKey>> = {
  max_offset: "field.max_offset.label",
  hysteresis: "field.hysteresis.label",
  indoor_gain: "field.indoor_gain.label",
  factor_min: "field.factor_min.label",
  factor_max: "field.factor_max.label",
  temperature_keepalive: "field.temperature_keepalive.label",
};

/** Les réglages de la section « Paramètres avancés » d'un thermostat (depuis la 0.9). */
export const ADVANCED_FIELDS = ["send_mode", "temperature_targets", "temperature_keepalive"] as const;

/**
 * L'écart intérieur d'un thermostat : consigne − pièce en chauffage, pièce −
 * consigne en clim. Donné par le plugin depuis la 0.8 ; calculé ici sinon.
 */
export function indoorGap(marker: Marker): number | undefined {
  if (typeof marker.indoor_gap === "number") {
    return marker.indoor_gap;
  }
  if (typeof marker.setpoint !== "number" || typeof marker.indoor !== "number") {
    return undefined;
  }
  return marker.mode === "cool" ? marker.indoor - marker.setpoint : marker.setpoint - marker.indoor;
}

/** Le graphique du facteur intérieur : la courbe calculée par le plugin, et le point de chaque thermostat. */
export function indoorChartModel(indoor: IndoorPreview, markers: readonly Marker[]): ChartModel {
  const placed = markers.flatMap((marker) => {
    const e = indoorGap(marker);
    return e === undefined || marker.factor === undefined
      ? []
      : [{ uid: marker.uid, name: marker.name, gap: Math.round(e * 100) / 100, offset: marker.factor }];
  });
  return {
    points: indoor.points,
    range: indoor.range,
    maxOffset: indoor.factor_max,
    handles: [],
    markers: placed,
    baseLabel: t("indoor.chart_y"),
    maxLabel: t("field.factor_max.label"),
  };
}

/** Le nom d'un réglage, pour un message qui s'affiche loin de son champ. */
export function fieldLabel(field: string): string | undefined {
  const point = /^(gap|offset)_([12])$/.exec(field);
  if (point !== null) {
    return t("summary.item", {
      label: t(point[2] === "1" ? "field.point_1" : "field.point_2"),
      value: t(point[1] === "gap" ? "field.gap.label" : "field.offset.label"),
    });
  }
  const keys: Readonly<Record<string, MessageKey>> = {
    ...NUMBER_LABELS,
    curve_type: "field.curve_type.label",
    formula: "field.formula.label",
    indoor_enabled: "field.indoor_enabled.label",
    indoor_curve_type: "field.indoor_curve_type.label",
    indoor_formula: "field.indoor_formula.label",
    enabled: "field.enabled.label",
    use_central: "field.use_central.label",
    send_mode: "field.send_mode.label",
    temperature_targets: "field.temperature_targets.label",
  };
  const key = keys[field];
  return key === undefined ? undefined : t(key);
}

/**
 * Une petite flèche cliquable (vers le bas : ouvert ; vers la droite : fermé),
 * à gauche d'un titre. label : ce que fait le clic (lu par les lecteurs
 * d'écran et affiché au survol).
 */
export function chevron(down: boolean, label: string, onClick: () => void, className: string): TemplateResult {
  return html`<button type="button" class="chevron ${className} ${down ? "down" : "right"}" title=${label} aria-label=${label} @click=${onClick}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z"></path></svg>
  </button>`;
}

/**
 * Le bouton qui agrandit un panneau (↔ : flèches vers l'extérieur) ou le
 * ramène à la demi-largeur (→← : flèches vers l'intérieur).
 */
function widthButton(wide: boolean, label: string, onClick: () => void): TemplateResult {
  const path = wide ? "M2 12h6M5 9l3 3-3 3M22 12h-6M19 9l-3 3 3 3M12 5v14" : "M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4";
  return html`<button type="button" class="width-button layout-wide" title=${label} aria-label=${label} @click=${onClick}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${path}></path></svg>
  </button>`;
}

/** La disposition des panneaux, retenue par le navigateur. */
export interface Layout {
  /** Les panneaux agrandis sur toute la largeur (« outdoor », « indoor »). */
  readonly wide: readonly string[];
  /** Les panneaux dont les réglages sont masqués. */
  readonly hidden: readonly string[];
  /** Les sections fermées par défaut que l'on a ouvertes (« advanced »). */
  readonly open: readonly string[];
}

/** La disposition retenue par le navigateur (rien de particulier s'il refuse ou n'a rien retenu). */
export function loadLayout(key: string): Layout {
  try {
    const raw = window.localStorage.getItem(`vtherm-setpoint-curve:layout:${key}`);
    const parsed: unknown = raw === null ? {} : JSON.parse(raw);
    const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
    const record = typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : {};
    return { wide: list(record["wide"]), hidden: list(record["hidden"]), open: list(record["open"]) };
  } catch {
    return { wide: [], hidden: [], open: [] };
  }
}

function saveLayout(key: string, layout: Layout): void {
  try {
    window.localStorage.setItem(`vtherm-setpoint-curve:layout:${key}`, JSON.stringify(layout));
  } catch {
    // Navigation privée, stockage bloqué... : le choix vaut pour cette page seulement.
  }
}

/** Limites de secours, si le plugin n'en donne pas (ancienne version...). */
const DEFAULT_LIMIT: Limit = { min: -1000, max: 1000, step: 0.05, unit: null };

export abstract class CurveCardBase extends LitElement {
  static override styles = [
    controlStyles,
    css`
      :host {
        display: block;
        padding: 16px;
        color: var(--primary-text-color);
      }
      ha-card,
      .card {
        display: block;
        max-width: 1240px;
      }
      /* Quand ha-card n'est pas défini : un cadre simple. */
      .card {
        background-color: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: var(--ha-card-border-radius, 12px);
      }
      .card h2 {
        margin: 0;
        padding: 16px 16px 0;
        font-size: 20px;
        font-weight: 500;
      }
      .card-content {
        padding: 0 16px 16px;
      }
      .intro {
        color: var(--secondary-text-color);
        margin: 0 0 12px;
      }
      h3 {
        font-size: 1rem;
        font-weight: 500;
        margin: 20px 0 8px;
      }
      .points {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0 16px;
      }
      .point-title {
        grid-column: 1 / -1;
        font-weight: 500;
        color: var(--secondary-text-color);
        margin: 4px 0 4px;
      }
      .chart {
        margin: 8px 0 16px;
      }
      /* Deux panneaux côte à côte (un seul par ligne sur un écran étroit). */
      .panels {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
        gap: 8px 24px;
        align-items: start;
        margin-top: 8px;
      }
      .panel {
        min-width: 0;
      }
      .panel.wide {
        grid-column: 1 / -1;
      }
      /* Trop étroit pour deux panneaux côte à côte : « Agrandir » ne sert à rien. */
      .panels {
        container-type: inline-size;
      }
      @container (max-width: 863px) {
        .layout-wide {
          display: none;
        }
      }
      /* Titre du panneau, avec sa flèche à gauche. */
      .panel-head,
      .panel-settings-head {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .panel-head {
        justify-content: space-between;
        border-bottom: 1px solid var(--divider-color);
        margin: 8px 0 4px;
      }
      /* Le bouton ↔ par-dessus le graphique, dans son coin en haut à droite. */
      .panel-top {
        position: relative;
      }
      .panel-top > .width-button {
        position: absolute;
        top: 0;
        right: 0;
        z-index: 1;
        background: var(--card-background-color);
        opacity: 0.9;
      }
      .width-button {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: none;
        color: var(--primary-color);
        cursor: pointer;
      }
      .width-button:hover {
        background: var(--secondary-background-color);
      }
      .width-button:focus-visible {
        outline: 2px solid var(--primary-color);
      }
      .width-button svg {
        width: 20px;
        height: 20px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .panel-head h3 {
        margin: 8px 0;
        font-size: 1.1rem;
      }
      /* « Réglages » : un niveau en dessous du titre du panneau. */
      .panel-settings-head {
        margin: 12px 0 4px;
      }
      .panel-settings-head h4 {
        margin: 0;
        font-size: 0.95rem;
        font-weight: 500;
        color: var(--secondary-text-color);
      }
      .panel-settings {
        padding-left: 12px;
        border-left: 2px solid var(--divider-color);
        margin-left: 13px;
      }
      .chevron {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        color: var(--primary-color);
        cursor: pointer;
      }
      .chevron:hover {
        background: var(--secondary-background-color);
      }
      .chevron:focus-visible {
        outline: 2px solid var(--primary-color);
      }
      .chevron svg {
        width: 24px;
        height: 24px;
        fill: currentColor;
        transition: transform 0.15s;
      }
      .chevron.down svg {
        transform: rotate(90deg);
      }
      .panel .chart {
        margin: 4px 0 8px;
      }
      /* Paramètres avancés : fermés par défaut, sous les panneaux. */
      .advanced {
        margin-top: 16px;
        border-top: 1px solid var(--divider-color);
      }
      .advanced-head {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .advanced-head h3 {
        margin: 8px 0;
      }
      .advanced-body {
        padding-left: 12px;
        border-left: 2px solid var(--divider-color);
        margin-left: 13px;
      }
      .advanced-help p {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
        margin: 0 0 8px;
      }
      .advanced-help code {
        font-family: var(--code-font-family, monospace);
        overflow-wrap: anywhere;
      }
      .summary-table .groups th {
        text-align: center;
        color: var(--primary-text-color);
        border-bottom: 0;
        padding-bottom: 0;
      }
      .summary-table th.group-start,
      .summary-table td.group-start {
        border-left: 1px solid var(--divider-color);
      }
      .summary-table td strong {
        font-weight: 600;
      }
      .table-note {
        color: var(--secondary-text-color);
        font-size: 0.8125rem;
        margin: 4px 0 8px;
      }
      .gap-help {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
        margin: 4px 0 0;
      }
      .now {
        margin: 0 0 16px;
        padding: 12px;
        border-radius: 8px;
        background: var(--secondary-background-color);
      }
      .now .title {
        font-weight: 500;
        margin-bottom: 4px;
      }
      .now .detail {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
      }
      .summary {
        margin: 0;
        padding: 0;
        list-style: none;
        color: var(--secondary-text-color);
      }
      .summary li {
        margin: 2px 0;
      }
      .summary code,
      .help code {
        font-family: var(--code-font-family, monospace);
      }
      ha-alert,
      .plain-alert {
        display: block;
        margin: 8px 0;
      }
      .help ul {
        margin: 4px 0 8px;
        padding-left: 20px;
      }
      .help li {
        margin: 2px 0;
      }
      .example {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      details.help {
        margin: 8px 0;
      }
      details.help > summary {
        cursor: pointer;
        font-weight: 500;
      }
      .footer {
        border-top: 1px solid var(--divider-color);
      }
      .messages {
        padding: 8px 16px 0;
      }
      .unsaved,
      .saved {
        color: var(--secondary-text-color);
      }
      .card-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 8px 16px 16px;
      }
      .stored-formula {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
        margin: 4px 0 12px;
      }
      .stored-formula code {
        font-family: var(--code-font-family, monospace);
      }
      .table-wrap {
        overflow-x: auto;
      }
      table {
        border-collapse: collapse;
        width: 100%;
        font-size: 0.875rem;
      }
      th,
      td {
        padding: 6px 8px;
        text-align: right;
        border-bottom: 1px solid var(--divider-color);
        white-space: nowrap;
      }
      th:first-child,
      td:first-child {
        text-align: left;
      }
      th {
        color: var(--secondary-text-color);
        font-weight: 500;
      }
      .helper {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
      }
      .read-only {
        color: var(--secondary-text-color);
        padding: 12px 16px;
      }
    `,
  ];

  static override properties = {
    hass: { attribute: false },
    narrow: { attribute: false },
    values: { attribute: false },
    errors: { attribute: false },
    draft: { attribute: false },
    _snapshot: { state: true },
    _changes: { state: true },
    _preview: { state: true },
    _previewProblem: { state: true },
    _loadError: { state: true },
    _saving: { state: true },
    _saveProblem: { state: true },
    _saved: { state: true },
    _empty: { state: true },
    _layout: { state: true },
  };

  declare hass: Hass | undefined;
  declare narrow: boolean;
  /** Donnés par le tableau de bord (réglages de VT) : non utilisés, voir l'en-tête. */
  declare values: Values;
  declare errors: Readonly<Record<string, string>>;
  declare draft: unknown;

  /** Tout l'état lu dans le plugin (undefined pendant le chargement). */
  declare _snapshot: Snapshot | undefined;
  /** Le brouillon : les réglages modifiés, par nom. */
  declare _changes: Changes;
  /** La dernière courbe calculée par le plugin pour le brouillon. */
  declare _preview: Preview | undefined;
  /** Le brouillon a une valeur refusée (le graphique montre alors la dernière courbe valide). */
  declare _previewProblem: Problem | undefined;
  /** L'état n'a pas pu être lu (code d'erreur). */
  declare _loadError: string | undefined;
  declare _saving: boolean;
  /** L'enregistrement a été refusé. */
  declare _saveProblem: Problem | undefined;
  declare _saved: boolean;
  /** Les champs numériques vidés par l'utilisateur (Enregistrer est bloqué). */
  declare _empty: ReadonlySet<string>;
  /** La disposition choisie : panneaux agrandis, panneaux dont les réglages sont masqués. */
  declare _layout: Layout;

  private _signature = "";
  private _previewTimer: ReturnType<typeof setTimeout> | undefined;
  private _reloadTimer: ReturnType<typeof setTimeout> | undefined;
  private _savedTimer: ReturnType<typeof setTimeout> | undefined;
  /** Numéro de la dernière demande de courbe : une réponse plus ancienne est ignorée. */
  private _previewRequest = 0;
  private _loadRequest = 0;

  constructor() {
    super();
    this.hass = undefined;
    this.narrow = false;
    this.values = {};
    this.errors = {};
    this.draft = undefined;
    this._snapshot = undefined;
    this._changes = {};
    this._preview = undefined;
    this._previewProblem = undefined;
    this._loadError = undefined;
    this._saving = false;
    this._saveProblem = undefined;
    this._saved = false;
    this._empty = new Set();
    this._layout = { wide: [], hidden: [], open: [] };
  }

  // --- ce que chaque écran précise -----------------------------------------

  /** « central », ou l'identifiant du VTherm. */
  protected abstract get target(): string;

  /** Les réglages enregistrés de cet écran (undefined si inconnus). */
  protected abstract savedValues(snapshot: Snapshot): Values | undefined;

  /** Le contenu de la carte, une fois l'état lu. */
  protected abstract renderContent(hass: Hass, snapshot: Snapshot, saved: Values): TemplateResult;

  /** Le titre de la carte. */
  protected abstract get cardTitle(): string;

  // --- cycle de vie --------------------------------------------------------

  override connectedCallback(): void {
    super.connectedCallback();
    this._layout = loadLayout(this._layoutKey);
    // Remis dans la page après en avoir été retiré : l'état a pu changer
    // entre-temps. (La première fois, c'est updated() qui lit l'état.)
    if (this.hasUpdated && this.hass !== undefined) {
      void this._load();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._previewTimer);
    clearTimeout(this._reloadTimer);
    clearTimeout(this._savedTimer);
  }

  protected override updated(changed: PropertyValues): void {
    if (!changed.has("hass") || this.hass === undefined) {
      return;
    }
    const signature = pluginSignature(this.hass);
    const first = changed.get("hass") === undefined;
    if (first) {
      this._signature = signature;
      void this._load();
      return;
    }
    if (signature !== this._signature) {
      this._signature = signature;
      clearTimeout(this._reloadTimer);
      this._reloadTimer = setTimeout(() => void this._load(), RELOAD_DELAY_MS);
    }
  }

  /**
   * L'écran montre un autre ensemble de réglages (le tableau de bord garde le
   * même élément quand on passe d'un thermostat à l'autre) : on oublie tout
   * ce qui concernait le précédent, puis on relit l'état.
   */
  protected resetForNewTarget(): void {
    clearTimeout(this._previewTimer);
    clearTimeout(this._savedTimer);
    this._changes = {};
    this._empty = new Set();
    this._preview = undefined;
    this._previewProblem = undefined;
    this._saveProblem = undefined;
    this._saved = false;
    // Une réponse encore attendue pour l'ancien thermostat sera ignorée.
    this._previewRequest += 1;
    void this._load();
  }

  /** Lit tout l'état, puis recalcule le graphique. Le brouillon est gardé. */
  protected async _load(): Promise<void> {
    const hass = this.hass;
    if (hass === undefined) {
      return;
    }
    const request = ++this._loadRequest;
    try {
      const snapshot = await fetchSnapshot(hass);
      if (request !== this._loadRequest) {
        return;
      }
      this._snapshot = snapshot;
      this._loadError = undefined;
      this._requestPreview();
    } catch (error) {
      if (request === this._loadRequest) {
        this._loadError = rejectionCode(error);
      }
    }
  }

  // --- valeurs -------------------------------------------------------------

  protected get language(): string {
    return this.hass?.locale?.language ?? this.hass?.language ?? "en";
  }

  protected format(value: unknown, digits = 2): string {
    return typeof value === "number" ? formatNumber(value, this.language, digits) : "—";
  }

  /** Les réglages centraux, pour un thermostat qui cesse de les suivre. */
  protected centralFor(snapshot: Snapshot): CurveSettings | undefined {
    return this.target === CENTRAL ? undefined : snapshot.central;
  }

  /** Les valeurs affichées : enregistrées, avec le brouillon par-dessus. */
  protected edited(snapshot: Snapshot, saved: Values): Values {
    return editedValues(saved, this._changes, this.centralFor(snapshot));
  }

  /** L'utilisateur peut-il modifier ? Les administrateurs seulement (comme la commande « save »). */
  protected get canEdit(): boolean {
    return this.hass?.user?.is_admin !== false;
  }

  protected limit(snapshot: Snapshot, field: string): Limit {
    return snapshot.limits[field] ?? DEFAULT_LIMIT;
  }

  // --- brouillon -----------------------------------------------------------

  /** Ajoute des modifications au brouillon, puis recalcule le graphique. */
  protected propose(changes: Changes): void {
    const snapshot = this._snapshot;
    const saved = snapshot === undefined ? undefined : this.savedValues(snapshot);
    if (snapshot === undefined || saved === undefined) {
      return;
    }
    this._changes = updateDraft(saved, this._changes, changes, this.centralFor(snapshot));
    this._saveProblem = undefined;
    this._saved = false;
    // Un champ vidé puis caché (autre type de courbe, correction intérieure
    // éteinte...) ne doit pas bloquer l'enregistrement sans qu'on le voie : il
    // reprend sa valeur.
    const shown = this.shownFields(this.edited(snapshot, saved));
    if ([...this._empty].some((field) => !shown.has(field))) {
      this._empty = new Set([...this._empty].filter((field) => shown.has(field)));
    }
    this._schedulePreview();
  }

  /**
   * Les réglages affichés dans l'écran, pour ces valeurs. Un refus qui
   * concerne un réglage caché est affiché en haut, avec le nom du réglage.
   */
  protected shownFields(values: Values): Set<string> {
    // « curve » : l'erreur de la courbe entière, sous le graphique (toujours visible).
    const fields = ["curve"];
    // Les réglages d'un panneau masqué ne sont pas à l'écran : un refus qui les
    // concerne s'affiche alors en haut.
    if (!this._layout.hidden.includes("outdoor")) {
      fields.push("curve_type", "max_offset", "hysteresis");
      if (values["curve_type"] === "formula") {
        fields.push("formula");
      } else {
        fields.push("gap_1", "offset_1", "gap_2", "offset_2");
      }
    }
    if (values["indoor_enabled"] === true && !this._layout.hidden.includes("indoor")) {
      fields.push("indoor_curve_type", "factor_min", "factor_max");
      fields.push(values["indoor_curve_type"] === "formula" ? "indoor_formula" : "indoor_gain");
    }
    return new Set(fields);
  }

  /** Les réglages affichés en ce moment (aucun avant la lecture de l'état). */
  private _currentShown(): Set<string> {
    const snapshot = this._snapshot;
    const saved = snapshot === undefined ? undefined : this.savedValues(snapshot);
    return snapshot === undefined || saved === undefined ? new Set() : this.shownFields(this.edited(snapshot, saved));
  }

  /** Un champ numérique a changé ; vide, il bloque l'enregistrement. */
  protected proposeNumber(field: string, value: number | undefined): void {
    const empty = new Set(this._empty);
    if (value === undefined) {
      empty.add(field);
      this._empty = empty;
      return;
    }
    empty.delete(field);
    this._empty = empty;
    this.propose({ [field]: value });
  }

  private _schedulePreview(): void {
    clearTimeout(this._previewTimer);
    this._previewTimer = setTimeout(() => this._requestPreview(), PREVIEW_DELAY_MS);
  }

  /** Demande au plugin la courbe du brouillon. */
  protected _requestPreview(): void {
    const hass = this.hass;
    if (hass === undefined) {
      return;
    }
    clearTimeout(this._previewTimer);
    const request = ++this._previewRequest;
    fetchPreview(hass, this.target, this._changes).then(
      (result) => {
        if (request !== this._previewRequest) {
          return;
        }
        if (isPreview(result)) {
          this._preview = result;
          this._previewProblem = undefined;
          this._dropDiscardedFormula(result);
        } else {
          this._previewProblem = result.error;
        }
      },
      (error: unknown) => {
        if (request === this._previewRequest) {
          this._previewProblem = { code: rejectionCode(error), field: null, details: {} };
        }
      },
    );
  }

  /**
   * Une formule incorrecte écrite puis abandonnée pour un autre type de courbe
   * ne serait pas enregistrée : le plugin garde la dernière formule valide (il
   * le dit dans sa réponse). On l'enlève donc du brouillon : l'écran montre la
   * formule qui sera vraiment gardée, et la retrouve si l'on revient au type
   * « formule ». Même chose pour la formule du facteur intérieur.
   */
  private _dropDiscardedFormula(preview: Preview): void {
    const kept: Record<string, string> = {};
    const drafted = this._changes["formula"];
    if (preview.curve_type !== "formula" && typeof drafted === "string" && typeof preview.formula === "string" && drafted !== preview.formula) {
      kept["formula"] = preview.formula;
    }
    const indoor = preview.indoor;
    const draftedIndoor = this._changes["indoor_formula"];
    const indoorUsed = indoor?.curve_type === "formula" && this._indoorEnabled();
    if (indoor !== undefined && !indoorUsed && typeof draftedIndoor === "string" && draftedIndoor !== indoor.formula) {
      kept["indoor_formula"] = indoor.formula;
    }
    if (Object.keys(kept).length > 0) {
      this.propose(kept);
    }
  }

  /** La correction intérieure est-elle activée dans les valeurs affichées ? */
  private _indoorEnabled(): boolean {
    const snapshot = this._snapshot;
    const saved = snapshot === undefined ? undefined : this.savedValues(snapshot);
    return snapshot !== undefined && saved !== undefined && this.edited(snapshot, saved)["indoor_enabled"] === true;
  }

  /** La situation de chaque thermostat concerné, d'après le dernier aperçu. */
  protected get previewMarkers(): readonly Marker[] {
    return this._preview?.markers ?? [];
  }

  /** Le brouillon (lecture seule pour les écrans). */
  protected get changes(): Changes {
    return this._changes;
  }

  protected get dirty(): boolean {
    return Object.keys(this._changes).length > 0 || this._empty.size > 0;
  }

  private async _save(): Promise<void> {
    const hass = this.hass;
    if (hass === undefined || this._saving || !this.dirty || this._empty.size > 0) {
      return;
    }
    this._saving = true;
    this._saveProblem = undefined;
    try {
      const result = await saveChanges(hass, this.target, this._changes);
      if (result.ok) {
        this._snapshot = result.snapshot;
        this._changes = {};
        this._saved = true;
        clearTimeout(this._savedTimer);
        this._savedTimer = setTimeout(() => (this._saved = false), SAVED_DURATION_MS);
        this._requestPreview();
      } else {
        this._saveProblem = result.error;
      }
    } catch (error) {
      this._saveProblem = { code: rejectionCode(error), field: null, details: {} };
    } finally {
      this._saving = false;
    }
  }

  private _discard(): void {
    this._changes = {};
    this._empty = new Set();
    this._saveProblem = undefined;
    this._previewProblem = undefined;
    this._requestPreview();
  }

  // --- dessin --------------------------------------------------------------

  protected override render(): TemplateResult {
    useTemperatureUnit(this.hass);
    const hass = this.hass;
    if (hass === undefined) {
      return html``;
    }
    return this._frame(this._renderInside(hass));
  }

  private _renderInside(hass: Hass): TemplateResult {
    const snapshot = this._snapshot;
    if (snapshot === undefined) {
      if (this._loadError !== undefined) {
        return html`<div class="card-content">
          ${alert("error", rejectionText(this._loadError))} ${button(t("action.retry"), () => void this._load())}
        </div>`;
      }
      return html`<div class="card-content"><p class="intro">${t("chart.loading")}</p></div>`;
    }
    const saved = this.savedValues(snapshot);
    if (saved === undefined) {
      return html`<div class="card-content">${alert("warning", t("error.not_found"))}</div>`;
    }
    return html`<div class="card-content">${this.renderContent(hass, snapshot, saved)}</div>
      ${this._renderFooter()}`;
  }

  /** Le cadre de la carte : ha-card, ou un cadre simple. */
  private _frame(content: TemplateResult): TemplateResult {
    if (isDefined("ha-card")) {
      return html`<ha-card .header=${this.cardTitle}>${content}</ha-card>`;
    }
    return html`<div class="card"><h2>${this.cardTitle}</h2>${content}</div>`;
  }

  /** Les boutons Annuler / Enregistrer, et les messages au-dessus. */
  private _renderFooter(): TemplateResult {
    if (!this.canEdit) {
      return html`<div class="footer"><div class="read-only">${t("draft.read_only")}</div></div>`;
    }
    // Un refus est aussi affiché sous le champ concerné ; on le répète ici,
    // près du bouton, car ce champ peut être hors de l'écran.
    const problem = this._saveProblem;
    const messages = [
      this.dirty ? html`<div class="unsaved">${t("draft.unsaved")}</div>` : nothing,
      this._saved ? html`<div class="saved" role="status">${t("draft.saved")}</div>` : nothing,
      problem === undefined ? nothing : alert("error", this.labelledProblem(problem)),
    ];
    const blocked = !this.dirty || this._saving || this._empty.size > 0;
    return html`<div class="footer">
      <div class="messages">${messages}</div>
      <div class="card-actions">
        ${button(t("draft.discard"), () => this._discard(), { disabled: !this.dirty || this._saving, className: "discard" })}
        ${button(t(this._saving ? "draft.saving" : "draft.save"), () => void this._save(), {
          disabled: blocked,
          primary: true,
          className: "save",
        })}
      </div>
    </div>`;
  }

  /** Le réglage concerné par un refus (« curve » : la courbe entière), ou undefined. */
  private _problemTarget(problem: Problem): string | undefined {
    return problem.field ?? (problem.code.startsWith("curve_") ? "curve" : undefined);
  }

  /**
   * Le refus en cours : celui du dernier aperçu (il suit chaque
   * modification), ou à défaut celui du dernier enregistrement (effacé dès la
   * modification suivante).
   */
  private get _problem(): Problem | undefined {
    return this._previewProblem ?? this._saveProblem;
  }

  /** Le message d'erreur à afficher sous un champ (ou sous la courbe : field « curve »). */
  protected problemFor(field: string): string | undefined {
    if (this._empty.has(field)) {
      return t("draft.required");
    }
    const problem = this._problem;
    if (problem === undefined) {
      return undefined;
    }
    return this._problemTarget(problem) === field ? problemText(problem, this.language) : undefined;
  }

  /** Le texte d'un refus, précédé du nom du réglage quand il est connu. */
  protected labelledProblem(problem: Problem): string {
    const text = problemText(problem, this.language);
    const label = problem.field === null ? undefined : fieldLabel(problem.field);
    return label === undefined ? text : t("summary.item", { label, value: text });
  }

  /**
   * Le refus qui ne peut pas s'afficher sous un champ : plugin déchargé, ou
   * réglage qui n'est pas à l'écran (point d'une droite alors que la formule
   * est choisie...). Sans cela, le graphique et l'enregistrement seraient
   * bloqués sans explication visible.
   */
  protected renderGeneralProblem(): TemplateResult | typeof nothing {
    const problem = this._previewProblem;
    if (problem === undefined) {
      return nothing;
    }
    const target = this._problemTarget(problem);
    if (target !== undefined && this._currentShown().has(target)) {
      return nothing;
    }
    return alert("error", this.labelledProblem(problem));
  }

  // --- le graphique ---------------------------------------------------------

  /** Le modèle du graphique : la courbe calculée et les points des réglages affichés. */
  protected chartModel(curve: Values): ChartModel | undefined {
    const preview = this._preview;
    if (preview === undefined) {
      return undefined;
    }
    const type = curve["curve_type"];
    const handles: (readonly [number, number])[] = [];
    if (type !== "formula") {
      for (const index of [1, 2]) {
        const gap = curve[`gap_${index}`];
        const offset = curve[`offset_${index}`];
        if (typeof gap === "number" && typeof offset === "number") {
          handles.push([gap, offset]);
        }
      }
    }
    const maxOffset = curve["max_offset"];
    return {
      points: preview.points,
      range: preview.range,
      maxOffset: typeof maxOffset === "number" ? maxOffset : preview.max_offset,
      handles,
      markers: preview.markers,
      // Décalages en négatif : ils sont retirés de la consigne (chauffage).
      inverted: true,
      // Correction intérieure activée : la courbe de chaque thermostat, même
      // avec un facteur de 1 (sinon elle se confondrait avec la courbe).
      thermostatCurves: curve["indoor_enabled"] === true,
    };
  }

  /**
   * Les deux panneaux, côte à côte (l'un sous l'autre sur un écran étroit) :
   * la courbe extérieure, et la correction intérieure. Chacun a son graphique
   * au-dessus de ses réglages, un bouton pour l'agrandir sur toute la largeur
   * et un bouton pour afficher ou masquer ses réglages (choix retenus par le
   * navigateur). settings : les réglages de chaque panneau (rien : le
   * thermostat suit les réglages centraux, graphiques seuls).
   */
  protected renderPanels(
    snapshot: Snapshot,
    curve: Values,
    chartEditable: boolean,
    settings?: { readonly outdoor: TemplateResult; readonly indoor: TemplateResult; readonly indoorSwitch: TemplateResult },
  ): TemplateResult {
    const indoorOn = curve["indoor_enabled"] === true;
    return html`<div class="panels">
      ${this._panel("outdoor", t("panel.outdoor"), this.renderChart(snapshot, curve, chartEditable), settings?.outdoor)}
      ${settings === undefined && !indoorOn
        ? nothing
        : this._panel(
            "indoor",
            t("section.indoor"),
            // Éteinte : pas de graphique, ce que fait la correction.
            indoorOn ? this.renderIndoorChart() : html`<p class="helper">${t("field.indoor_enabled.helper")}</p>`,
            indoorOn ? settings?.indoor : undefined,
            settings?.indoorSwitch,
            indoorOn,
          )}
    </div>`;
  }

  /**
   * Un panneau : le titre, et en haut à droite un bouton ↔ qui l'agrandit
   * sur toute la largeur (→← pour revenir à la demi-largeur) ; le graphique ;
   * puis « Réglages » avec sa flèche (vers le bas : réglages affichés ; vers
   * la droite : masqués).
   */
  private _panel(
    key: string,
    title: string,
    top: TemplateResult | typeof nothing,
    settings: TemplateResult | undefined,
    headExtra: TemplateResult | undefined = undefined,
    withChart = true,
  ): TemplateResult {
    // Sans graphique (correction intérieure éteinte), pas de bouton ↔ : le
    // panneau reste donc en demi-largeur, même s'il avait été agrandi.
    const wide = withChart && this._layout.wide.includes(key);
    const hidden = this._layout.hidden.includes(key);
    return html`<section class="panel ${wide ? "wide" : ""}" data-panel=${key}>
      <div class="panel-head">
        <h3>${title}</h3>
        ${headExtra ?? nothing}
      </div>
      <div class="panel-body">
        <div class="panel-top">
          ${withChart ? widthButton(wide, t(wide ? "layout.shrink" : "layout.expand"), () => this._toggleLayout("wide", key)) : nothing}
          ${top}
        </div>
        ${settings === undefined
          ? nothing
          : html`<div class="panel-settings-head">
                ${chevron(!hidden, t(hidden ? "layout.show_settings" : "layout.hide_settings"), () => this._toggleLayout("hidden", key), "layout-settings")}
                <h4>${t("layout.settings")}</h4>
              </div>
              ${hidden ? nothing : html`<div class="panel-settings">${settings}</div>`}`}
      </div>
    </section>`;
  }

  /**
   * Agrandit / réduit un panneau, affiche / masque ses réglages, ouvre / ferme
   * une section fermée par défaut ; le navigateur le retient.
   */
  protected _toggleLayout(kind: "wide" | "hidden" | "open", key: string): void {
    const list = this._layout[kind];
    const next = list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
    this._layout = { ...this._layout, [kind]: next };
    saveLayout(this._layoutKey, this._layout);
  }

  /** Où le navigateur retient la disposition : une pour les réglages centraux, une pour les thermostats. */
  private get _layoutKey(): string {
    return this.target === CENTRAL ? "central" : "thermostat";
  }

  protected renderChart(snapshot: Snapshot, curve: Values, editable: boolean): TemplateResult {
    const gap = this.limit(snapshot, "gap_1");
    const offset = this.limit(snapshot, "offset_1");
    const maxOffset = typeof curve["max_offset"] === "number" ? curve["max_offset"] : offset.max;
    const limits: HandleLimits = {
      gapMin: gap.min,
      gapMax: gap.max,
      offsetMax: Math.min(offset.max, maxOffset),
      gapStep: gap.step,
      offsetStep: offset.step,
    };
    const warning = this._previewProblem === undefined ? this._preview?.warning : undefined;
    return html`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${this.chartModel(curve)}
        .editable=${editable}
        .limits=${limits}
        .stale=${this._previewProblem !== undefined}
        .language=${this.language}
        .storageKey=${this.target === CENTRAL ? "central" : "thermostat"}
        .describe=${(marker: ChartMarker) => describeShort(marker, (value) => this.format(value))}
        .notes=${[t("chart.gap_help")]}
        @handle-change=${(event: CustomEvent<HandleChange>) => this._onHandle(event.detail)}
      ></vtherm-setpoint-curve-chart>
      ${warning === undefined || warning === null ? nothing : alert("warning", warningText(warning, this.language))}
    </div>`;
  }

  /** Le graphique du facteur intérieur (courbe calculée par le plugin), sous celui de la courbe. */
  protected renderIndoorChart(): TemplateResult | typeof nothing {
    const indoor = this._preview?.indoor;
    if (indoor === undefined) {
      return nothing;
    }
    const warning = this._previewProblem === undefined ? indoor.warning : null;
    return html`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${indoorChartModel(indoor, this.previewMarkers)}
        .stale=${this._previewProblem !== undefined}
        .language=${this.language}
        .xTitle=${t("indoor.chart_x")}
        .yTitle=${t("indoor.chart_y")}
        .describe=${(marker: ChartMarker) =>
          t("indoor.marker", { name: marker.name, e: this.format(marker.gap), factor: this.format(marker.offset) })}
        .notes=${[t("field.indoor_enabled.helper"), t("indoor.gap_help"), t("indoor.help")]}
        storageKey="indoor"
      ></vtherm-setpoint-curve-chart>
      ${warning === null ? nothing : alert("warning", warningText(warning, this.language, true))}
    </div>`;
  }

  private _onHandle(change: HandleChange): void {
    const index = change.index + 1;
    const empty = new Set(this._empty);
    empty.delete(`gap_${index}`);
    empty.delete(`offset_${index}`);
    this._empty = empty;
    this.propose({ [`gap_${index}`]: change.gap, [`offset_${index}`]: change.offset });
  }

  // --- l'éditeur des réglages communs ---------------------------------------

  /** Valeur numérique d'un champ (vide s'il a été vidé). */
  private _numberValue(values: Values, field: string): number | undefined {
    if (this._empty.has(field)) {
      return undefined;
    }
    const value = values[field];
    return typeof value === "number" ? value : undefined;
  }

  protected renderNumber(
    hass: Hass,
    snapshot: Snapshot,
    values: Values,
    field: string,
    label: string,
    editable: boolean,
    helper?: string,
  ): TemplateResult {
    const limit = this.limit(snapshot, field);
    return numberField({
      hass,
      key: field,
      label,
      helper,
      disabled: !editable,
      error: this.problemFor(field),
      value: this._numberValue(values, field),
      min: limit.min,
      max: limit.max,
      step: limit.step,
      unit: limit.unit ?? undefined,
      onChange: (value) => this.proposeNumber(field, value),
    });
  }

  /**
   * Les deux panneaux (courbe extérieure, correction intérieure), chacun avec
   * son graphique au-dessus de ses réglages.
   */
  protected renderEditor(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean): TemplateResult {
    const type = values["curve_type"];
    return html`
      ${this.renderGeneralProblem()}
      ${this.renderPanels(snapshot, values, editable && type !== "formula", {
        outdoor: this._renderOutdoorSettings(hass, snapshot, values, editable),
        indoor: this._renderIndoorSettings(hass, snapshot, values, editable),
        indoorSwitch: this._renderIndoorSwitch(values, editable),
      })}
    `;
  }

  /** La courbe extérieure (type, points ou formule, maximum) et l'arrondi. */
  private _renderOutdoorSettings(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean): TemplateResult {
    const type = values["curve_type"];
    return html`
      ${selectField({
        hass,
        key: "curve_type",
        label: t("field.curve_type.label"),
        helper: typeof type === "string" ? t(keyOr(`curve_type.${type}.helper`, "curve_type.line.helper")) : undefined,
        disabled: !editable,
        error: this.problemFor("curve_type"),
        value: typeof type === "string" ? type : "line",
        options: (snapshot.curve_types.length > 0 ? snapshot.curve_types : CURVE_TYPES).map((value) => ({
          value,
          label: t(keyOr(`curve_type.${value}`, "curve_type.line")),
        })),
        onChange: (value) => this.propose({ curve_type: value }),
      })}
      ${type === "formula"
        ? this._renderFormula(hass, snapshot, values, editable, OUTDOOR_FORMULA)
        : this._renderPoints(hass, snapshot, values, editable)}
      ${this.renderNumber(hass, snapshot, values, "max_offset", t("field.max_offset.label"), editable, t("field.max_offset.helper"))}

      <h3>${t("section.rounding")}</h3>
      ${this.renderNumber(hass, snapshot, values, "hysteresis", t("field.hysteresis.label"), editable, t("field.hysteresis.helper"))}
    `;
  }

  /** L'interrupteur de la correction intérieure (toujours visible dans son panneau). */
  private _renderIndoorSwitch(values: Values, editable: boolean): TemplateResult {
    // Dans la ligne du titre « Correction intérieure ». Un refus (rare) est
    // affiché en haut de l'écran (voir shownFields).
    return inlineSwitch({
      key: "indoor_enabled",
      label: t("field.indoor_enabled.label"),
      disabled: !editable,
      checked: values["indoor_enabled"] === true,
      onChange: (value) => this.propose({ indoor_enabled: value }),
    });
  }

  /** Les réglages de la correction intérieure : courbe du facteur et ses réglages. */
  private _renderIndoorSettings(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean): TemplateResult {
    const type = typeof values["indoor_curve_type"] === "string" ? values["indoor_curve_type"] : "line";
    return html`
      ${values["indoor_enabled"] === true
        ? html`
            ${"indoor_curve_type" in values
              ? selectField({
                  hass,
                  key: "indoor_curve_type",
                  label: t("field.indoor_curve_type.label"),
                  helper: t(keyOr(`indoor_type.${type}.helper`, "indoor_type.line.helper")),
                  disabled: !editable,
                  error: this.problemFor("indoor_curve_type"),
                  value: type,
                  options: (snapshot.curve_types.length > 0 ? snapshot.curve_types : CURVE_TYPES).map((value) => ({
                    value,
                    label: t(keyOr(`indoor_type.${value}`, "indoor_type.line")),
                  })),
                  onChange: (value) => this.propose({ indoor_curve_type: value }),
                })
              : nothing}
            ${type === "formula"
              ? this._renderFormula(hass, snapshot, values, editable, INDOOR_FORMULA)
              : this.renderNumber(hass, snapshot, values, "indoor_gain", t("field.indoor_gain.label"), editable, t("field.indoor_gain.helper"))}
            ${(["factor_min", "factor_max"] as const).map((field) =>
              this.renderNumber(hass, snapshot, values, field, t(NUMBER_LABELS[field] ?? "field.factor_min.label"), editable),
            )}
            ${type === "formula" ? nothing : this._renderStoredFormula(values, INDOOR_FORMULA)}
          `
        : nothing}
    `;
  }

  private _renderPoints(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean): TemplateResult {
    const curveProblem = this.problemFor("curve");
    return html`
      <div class="points">
        ${[1, 2].map(
          (index) => html`
            <div class="point-title">${t(index === 1 ? "field.point_1" : "field.point_2")}</div>
            ${this.renderNumber(hass, snapshot, values, `gap_${index}`, t("field.gap.label"), editable)}
            ${this.renderNumber(hass, snapshot, values, `offset_${index}`, t("field.offset.label"), editable)}
          `,
        )}
      </div>
      ${curveProblem === undefined ? nothing : alert("error", curveProblem)} ${this._renderStoredFormula(values, OUTDOOR_FORMULA)}
    `;
  }

  /** La formule gardée pour plus tard, en grisé, quand un autre type de courbe est choisi. */
  private _renderStoredFormula(values: Values, kind: FormulaKind): TemplateResult | typeof nothing {
    const formula = values[kind.field];
    if (typeof formula !== "string" || formula.trim() === "") {
      return nothing;
    }
    const text = kind.field === "formula" ? t("field.formula.stored") : t("field.indoor_formula.stored");
    return html`<p class="stored-formula">${text} <code>${formula}</code></p>`;
  }

  private _renderFormula(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean, kind: FormulaKind): TemplateResult {
    const formula = typeof values[kind.field] === "string" ? (values[kind.field] as string) : "";
    const outdoor = kind.field === "formula";
    const curveProblem = outdoor ? this.problemFor("curve") : undefined;
    return html`
      ${textField({
        hass,
        key: kind.field,
        label: t(outdoor ? "field.formula.label" : "field.indoor_formula.label"),
        helper: t(outdoor ? "field.formula.helper" : "field.indoor_formula.helper"),
        disabled: !editable,
        error: this.problemFor(kind.field),
        value: formula,
        maxLength: snapshot.formula_help.max_length,
        onInput: (value) => this.propose({ [kind.field]: value }),
      })}
      ${
        // Home Assistant en °F : la formule, elle, s'écrit en °C (le plugin convertit).
        temperatureSymbol() === "°F"
          ? alert("warning", t(outdoor ? "formula.fahrenheit_warning" : "formula.fahrenheit_warning_indoor"))
          : nothing
      }
      ${curveProblem === undefined ? nothing : alert("error", curveProblem)} ${this._renderHelp(snapshot, editable, kind)}
    `;
  }

  /** L'aide des formules : variable, opérations, fonctions et exemples. */
  private _renderHelp(snapshot: Snapshot, editable: boolean, kind: FormulaKind): TemplateResult {
    const help = snapshot.formula_help;
    const content = html`<div class="help">
      <p>${t(kind.variable)}</p>
      ${temperatureSymbol() === "°F" ? html`<p>${t("help.fahrenheit")}</p>` : nothing}
      <p>${t("help.constants")}</p>
      <p>${t("help.operators")}</p>
      <strong>${t("help.functions")}</strong>
      <ul>
        ${help.functions.map((fn) => {
          // Le texte d'aide traduit ; pour une fonction plus récente que ces
          // écrans, la signature donnée par le plugin.
          const key = messageKey(`fn.${fn.name}`);
          return html`<li><code>${key === undefined ? fn.signature : t(key)}</code></li>`;
        })}
      </ul>
      <strong>${t("help.examples")}</strong>
      <ul>
        ${kind.examples.map(
          (example) => html`<li class="example">
            <span>${t("summary.item", { label: t(example.key), value: "" })}<code>${example.formula}</code></span>
            ${editable ? button(t("help.use"), () => this.propose({ [kind.field]: example.formula })) : nothing}
          </li>`,
        )}
      </ul>
    </div>`;
    if (isDefined("ha-expansion-panel")) {
      return html`<ha-expansion-panel outlined .header=${t("help.title")}>${content}</ha-expansion-panel>`;
    }
    return html`<details class="help"><summary>${t("help.title")}</summary>${content}</details>`;
  }

  // --- les paramètres avancés d'un thermostat (depuis la 0.9) ---------------------

  /** Les paramètres avancés sont-ils ouverts ? (Fermés par défaut ; le navigateur s'en souvient.) */
  protected get advancedOpen(): boolean {
    return this._layout.open.includes("advanced");
  }

  /**
   * La section « Paramètres avancés » d'un thermostat, fermée par défaut :
   * décaler la consigne ou injecter une température de pièce corrigée, les
   * entités qui reçoivent cette température, le renvoi régulier, et une aide
   * courte. Ces réglages sont propres au thermostat : modifiables même quand
   * il suit les réglages centraux.
   */
  protected renderAdvanced(hass: Hass, snapshot: Snapshot, uid: string, values: Values, editable: boolean): TemplateResult {
    const open = this.advancedOpen;
    return html`<section class="advanced" data-section="advanced">
      <div class="advanced-head">
        ${chevron(open, t(open ? "advanced.hide" : "advanced.show"), () => this._toggleLayout("open", "advanced"), "layout-advanced")}
        <h3>${t("advanced.title")}</h3>
      </div>
      ${open ? html`<div class="advanced-body">${this._renderAdvancedBody(hass, snapshot, uid, values, editable)}</div>` : nothing}
    </section>`;
  }

  private _renderAdvancedBody(hass: Hass, snapshot: Snapshot, uid: string, values: Values, editable: boolean): TemplateResult {
    const mode = values["send_mode"] === "temperature" ? "temperature" : "setpoint";
    const saved = values["temperature_targets"];
    const targets = Array.isArray(saved) ? saved.filter((item): item is string => typeof item === "string") : [];
    // Le capteur auquel un appareil peut s'abonner : son identifiant, en code.
    const entity = snapshot.thermostats[uid]?.corrected_entity;
    const sensor = typeof entity === "string" && entity !== "" ? html`<code>${entity}</code>` : t("advanced.sensor_name");
    const marker = "\u0001";
    const [before = "", after = ""] = t("advanced.help.how", { entity: marker }).split(marker);
    return html`
      <div class="advanced-help">
        <p>${t("advanced.help.principle")}</p>
        <p>${before}${sensor}${after}</p>
        <p>${t("advanced.help.real")}</p>
      </div>
      ${selectField({
        hass,
        key: "send_mode",
        label: t("field.send_mode.label"),
        helper: t(keyOr(`send_mode.${mode}.helper`, "send_mode.setpoint.helper")),
        disabled: !editable,
        error: this.problemFor("send_mode"),
        value: mode,
        options: (snapshot.send_modes ?? SEND_MODES).map((value) => ({ value, label: t(keyOr(`send_mode.${value}`, "send_mode.setpoint")) })),
        onChange: (value) => this.propose({ send_mode: value }),
      })}
      ${entityListField({
        hass,
        key: "temperature_targets",
        label: t("field.temperature_targets.label"),
        helper: t("field.temperature_targets.helper"),
        disabled: !editable,
        error: this.problemFor("temperature_targets"),
        value: targets,
        domains: snapshot.target_domains ?? TARGET_DOMAINS,
        onChange: (value) => this.propose({ temperature_targets: value }),
      })}
      ${this.renderNumber(
        hass,
        snapshot,
        values,
        "temperature_keepalive",
        t("field.temperature_keepalive.label"),
        editable,
        t("field.temperature_keepalive.helper"),
      )}
      <div class="advanced-help">
        <p>${t("advanced.help.keepalive")}</p>
        <p>${t("advanced.help.vt_sync")}</p>
      </div>
    `;
  }

  // --- le résumé de chaque thermostat ------------------------------------------

  /**
   * Le tableau résumé, en tête de page : pour chaque thermostat, les
   * températures (demandée, pièce, extérieur), le calcul (écart, courbe, et
   * avec la correction intérieure l'écart intérieur et le facteur, puis le
   * décalage) et ce qu'il envoie au climatiseur (consigne avant arrondi,
   * consigne envoyée, et depuis la 0.9 la température de pièce envoyée).
   * Calculé par le plugin avec les réglages affichés (aperçu). Les décalages
   * sont signés : − retiré de la consigne (chauffage), + ajouté (clim) ; en
   * mode température, ils s'appliquent à la pièce, dans l'autre sens.
   */
  protected renderSummaryTable(title: string, markers: readonly Marker[], indoor: boolean): TemplateResult | typeof nothing {
    if (markers.length === 0) {
      return nothing;
    }
    const cell = (value: unknown): string => (typeof value === "number" ? this.format(value) : t("table.none"));
    const temperatureMode = (marker: Marker): boolean => marker.send_mode === "temperature";
    const signed = (value: unknown, marker: Marker): string => {
      if (typeof value !== "number") {
        return t("table.none");
      }
      if (Math.abs(value) < 0.005) {
        return this.format(0);
      }
      // Consigne : − en chauffage, + en clim. Température de la pièce (mode
      // température) : l'inverse.
      const minus = (marker.mode === "cool") === temperatureMode(marker);
      return `${minus ? "−" : "+"}${this.format(Math.abs(value))}`;
    };
    const sent = (marker: Marker): string => {
      if (marker.enabled === false) {
        return t("table.off");
      }
      return `${cell(marker.sent)}${marker.held === true ? "*" : ""}`;
    };
    const held = markers.some((marker) => marker.enabled !== false && marker.held === true);
    const anyTemperatureMode = markers.some(temperatureMode);
    return html`
      <h3>${title}</h3>
      <div class="table-wrap">
        <table class="summary-table">
          <thead>
            <tr class="groups">
              <th></th>
              <th colspan="3">${t("table.group.temperatures")}</th>
              <th colspan=${indoor ? 5 : 3} class="group-start">${t("table.group.calculation")}</th>
              <th colspan="3" class="group-start">${t("table.group.result")}</th>
            </tr>
            <tr>
              <th>${t("table.thermostat")}</th>
              <th>${t("table.setpoint")}</th>
              <th>${t("table.room")}</th>
              <th>${t("table.outdoor")}</th>
              <th class="group-start">${t("table.gap")}</th>
              <th>${t("table.curve")}</th>
              ${indoor ? html`<th>${t("table.indoor_gap")}</th><th>${t("table.factor")}</th>` : nothing}
              <th>${t("table.final")}</th>
              <th class="group-start">${t("table.unrounded")}</th>
              <th>${t("table.sent")}</th>
              <th>${t("table.sent_room")}</th>
            </tr>
          </thead>
          <tbody>
            ${markers.map(
              (marker) => html`<tr>
                <td>${marker.name}</td>
                <td>${cell(marker.setpoint)}</td>
                <td>${cell(marker.indoor)}</td>
                <td>${cell(marker.outdoor)}</td>
                <td class="group-start">${cell(marker.gap)}</td>
                <td>${signed(marker.offset, marker)}</td>
                ${indoor ? html`<td>${cell(indoorGap(marker))}</td><td>${cell(marker.factor)}</td>` : nothing}
                <td><strong>${signed(marker.final_offset, marker)}</strong></td>
                <td class="group-start">${cell(marker.unrounded)}</td>
                <td><strong>${sent(marker)}</strong></td>
                <td>${temperatureMode(marker) ? html`<strong>${cell(marker.corrected)}</strong>` : cell(marker.corrected)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
      <p class="table-note">
        ${t("table.sign_note")}${anyTemperatureMode ? html`<br />${t("table.temperature_note")}` : nothing}${held
          ? html`<br />${t("table.held_note")}`
          : nothing}
      </p>
    `;
  }

  // --- la situation actuelle d'un thermostat --------------------------------

  protected renderNow(snapshot: Snapshot, uid: string): TemplateResult | typeof nothing {
    const diagnostic = snapshot.thermostats[uid]?.diagnostic;
    if (diagnostic === undefined) {
      return nothing;
    }
    const attributes = diagnostic.attributes;
    const status = attributes["status"];
    const details: TemplateResult[] = [];
    if (status === "ok") {
      // Le détail du calcul est dans le tableau résumé ; ici, la valeur envoyée.
      details.push(html`<div class="detail">${t("now.sent", { value: this.format(diagnostic.value) })}</div>`);
      if (attributes["held_by_hysteresis"] === true) {
        details.push(html`<div class="detail">${t("now.held")}</div>`);
      }
      if (attributes["outdoor_source"] === "forced") {
        details.push(html`<div class="detail">${t("now.outdoor_forced")}</div>`);
      }
      // Plusieurs climatiseurs qui ne reçoivent pas la même valeur.
      const perDevice = attributes["sent_per_device"];
      if (typeof perDevice === "object" && perDevice !== null) {
        const entries = Object.entries(perDevice as Record<string, unknown>);
        const values = new Set(entries.map(([, value]) => value));
        if (values.size > 1) {
          const names = entries.map(([entityId, value]) => {
            const name = this.hass?.states[entityId]?.attributes["friendly_name"];
            return `${typeof name === "string" ? name : entityId} ${this.format(value)} ${temperatureSymbol()}`;
          });
          details.push(html`<div class="detail">${t("now.per_device", { values: names.join(", ") })}</div>`);
        }
      }
    } else if (typeof diagnostic.value === "number") {
      details.push(html`<div class="detail">${t("now.sent", { value: this.format(diagnostic.value) })}</div>`);
    }
    // La température de pièce envoyée (0.9) : en mode température, ou quand des
    // entités la reçoivent.
    const injection = snapshot.thermostats[uid]?.injection;
    if (injection !== undefined && typeof injection.value === "number") {
      const extra = injection.attributes;
      const targets = extra["target_entities"];
      if (extra["status"] === "corrected") {
        details.push(
          html`<div class="detail">${t("now.corrected", { value: this.format(injection.value), room: this.format(extra["indoor_temperature"]) })}</div>`,
        );
      } else if (extra["send_mode"] === "temperature" || (Array.isArray(targets) && targets.length > 0)) {
        details.push(html`<div class="detail">${t("now.real", { value: this.format(injection.value) })}</div>`);
      }
    }
    return html`<div class="now">
      <div class="title">${t("now.title")} · ${statusText(status)}</div>
      ${details}
    </div>`;
  }
}

/** Les réglages, en quelques lignes de texte (résumé en lecture seule). */
export function summaryOf(values: Values, format: (value: unknown) => string): string[] {
  const item = (label: string, value: string): string => t("summary.item", { label, value });
  const lines: string[] = [];
  const type = values["curve_type"];
  lines.push(item(t("field.curve_type.label"), t(keyOr(`curve_type.${String(type)}`, "curve_type.line"))));
  if (type === "formula") {
    lines.push(item(t("field.formula.label"), String(values["formula"] ?? "")));
  } else {
    for (const index of [1, 2]) {
      lines.push(
        item(
          t(index === 1 ? "field.point_1" : "field.point_2"),
          t("summary.point", { gap: format(values[`gap_${index}`]), offset: format(values[`offset_${index}`]) }),
        ),
      );
    }
  }
  lines.push(item(t("field.max_offset.label"), `${format(values["max_offset"])} ${temperatureSymbol()}`));
  lines.push(item(t("field.hysteresis.label"), `${format(values["hysteresis"])} ${temperatureSymbol()}`));
  lines.push(
    item(
      t("section.indoor"),
      values["indoor_enabled"] === true
        ? values["indoor_curve_type"] === "formula"
          ? t("summary.indoor_formula", {
              formula: String(values["indoor_formula"] ?? ""),
              min: format(values["factor_min"]),
              max: format(values["factor_max"]),
            })
          : t("summary.indoor", {
              type: t(keyOr(`indoor_type.${String(values["indoor_curve_type"] ?? "line")}`, "indoor_type.line")),
              gain: format(values["indoor_gain"]),
              min: format(values["factor_min"]),
              max: format(values["factor_max"]),
            })
        : t("summary.off"),
    ),
  );
  return lines;
}
