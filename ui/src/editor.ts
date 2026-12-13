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
  fetchPreview,
  fetchSnapshot,
  isPreview,
  rejectionCode,
  saveChanges,
} from "./api.js";
import type { Changes, CurveSettings, Limit, Marker, Preview, Problem, Snapshot } from "./api.js";
import type { ChartMarker, ChartModel, HandleChange, HandleLimits } from "./chart.js";
import { alert, button, controlStyles, isDefined, numberField, selectField, switchField, textField } from "./controls.js";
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

/** Les formules proposées en exemple dans l'aide. */
export const FORMULA_EXAMPLES: readonly { readonly key: MessageKey; readonly formula: string }[] = [
  { key: "example.line", formula: "2 - 0.1 * x" },
  { key: "example.clamp", formula: "clamp(3 - 0.12 * x, 0.5, 2.5)" },
  { key: "example.sigmoid", formula: "3 * sigmoid((8 - x) / 3)" },
  { key: "example.steps", formula: "si(x < 5, 2, 2 - 0.15 * (x - 5))" },
  { key: "example.exp", formula: "2 * exp(-x / 12)" },
];

/** Les réglages numériques, et la clé de leur nom. */
const NUMBER_LABELS: Readonly<Record<string, MessageKey>> = {
  max_offset: "field.max_offset.label",
  hysteresis: "field.hysteresis.label",
  indoor_gain: "field.indoor_gain.label",
  factor_min: "field.factor_min.label",
  factor_max: "field.factor_max.label",
};

/** L'écart intérieur d'un thermostat : consigne − pièce en chauffage, pièce − consigne en clim. */
export function indoorGap(marker: Marker): number | undefined {
  if (typeof marker.setpoint !== "number" || typeof marker.indoor !== "number") {
    return undefined;
  }
  return marker.mode === "cool" ? marker.indoor - marker.setpoint : marker.setpoint - marker.indoor;
}

/** Le graphique du facteur intérieur : 1 − gain × écart, gardé entre le minimum et le maximum. */
export function factorModel(gain: number, low: number, high: number, markers: readonly Marker[]): ChartModel {
  const placed = markers.flatMap((marker) => {
    const e = indoorGap(marker);
    return e === undefined || marker.factor === undefined
      ? []
      : [{ uid: marker.uid, name: marker.name, gap: Math.round(e * 100) / 100, offset: marker.factor }];
  });
  const gaps = placed.map((marker) => marker.gap);
  const from = Math.floor(Math.min(-3, ...gaps) - 1);
  const to = Math.ceil(Math.max(3, ...gaps) + 1);
  const points: [number, number][] = [];
  for (let index = 0; index <= 120; index += 1) {
    const e = from + ((to - from) * index) / 120;
    points.push([e, Math.min(high, Math.max(low, 1 - gain * e))]);
  }
  return {
    points,
    range: [from, to],
    maxOffset: high,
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
    enabled: "field.enabled.label",
    use_central: "field.use_central.label",
  };
  const key = keys[field];
  return key === undefined ? undefined : t(key);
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
    const fields = ["curve", "curve_type", "max_offset", "hysteresis", "indoor_enabled"];
    if (values["curve_type"] === "formula") {
      fields.push("formula");
    } else {
      fields.push("gap_1", "offset_1", "gap_2", "offset_2");
    }
    if (values["indoor_enabled"] === true) {
      fields.push("indoor_gain", "factor_min", "factor_max");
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
   * « formule ».
   */
  private _dropDiscardedFormula(preview: Preview): void {
    const drafted = this._changes["formula"];
    if (preview.curve_type === "formula" || typeof drafted !== "string" || typeof preview.formula !== "string") {
      return;
    }
    if (drafted !== preview.formula) {
      this.propose({ formula: preview.formula });
    }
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
    };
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
        @handle-change=${(event: CustomEvent<HandleChange>) => this._onHandle(event.detail)}
      ></vtherm-setpoint-curve-chart>
      <p class="gap-help">${t("chart.gap_help")}</p>
      ${warning === undefined || warning === null ? nothing : alert("warning", warningText(warning, this.language))}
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

  /** Le graphique et tous les réglages communs (courbe, arrondi, correction intérieure). */
  protected renderEditor(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean): TemplateResult {
    const type = values["curve_type"];
    return html`
      ${this.renderChart(snapshot, values, editable && type !== "formula")} ${this.renderGeneralProblem()}
      <h3>${t("section.curve")}</h3>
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
      ${type === "formula" ? this._renderFormula(hass, snapshot, values, editable) : this._renderPoints(hass, snapshot, values, editable)}
      ${this.renderNumber(hass, snapshot, values, "max_offset", t("field.max_offset.label"), editable, t("field.max_offset.helper"))}

      <h3>${t("section.rounding")}</h3>
      ${this.renderNumber(hass, snapshot, values, "hysteresis", t("field.hysteresis.label"), editable, t("field.hysteresis.helper"))}

      <h3>${t("section.indoor")}</h3>
      ${switchField({
        key: "indoor_enabled",
        label: t("field.indoor_enabled.label"),
        helper: t("field.indoor_enabled.helper"),
        disabled: !editable,
        error: this.problemFor("indoor_enabled"),
        checked: values["indoor_enabled"] === true,
        onChange: (value) => this.propose({ indoor_enabled: value }),
      })}
      ${values["indoor_enabled"] === true
        ? html`${(["indoor_gain", "factor_min", "factor_max"] as const).map((field) =>
            this.renderNumber(hass, snapshot, values, field, t(NUMBER_LABELS[field] ?? "field.indoor_gain.label"), editable),
          )}
          ${this.renderIndoorExplanation(values)}`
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
      ${curveProblem === undefined ? nothing : alert("error", curveProblem)} ${this._renderStoredFormula(values)}
    `;
  }

  /** La formule gardée pour plus tard, en grisé, quand un autre type de courbe est choisi. */
  private _renderStoredFormula(values: Values): TemplateResult | typeof nothing {
    const formula = values["formula"];
    if (typeof formula !== "string" || formula.trim() === "") {
      return nothing;
    }
    return html`<p class="stored-formula">${t("field.formula.stored")} <code>${formula}</code></p>`;
  }

  private _renderFormula(hass: Hass, snapshot: Snapshot, values: Values, editable: boolean): TemplateResult {
    const formula = typeof values["formula"] === "string" ? values["formula"] : "";
    const curveProblem = this.problemFor("curve");
    return html`
      ${textField({
        hass,
        key: "formula",
        label: t("field.formula.label"),
        helper: t("field.formula.helper"),
        disabled: !editable,
        error: this.problemFor("formula"),
        value: formula,
        maxLength: snapshot.formula_help.max_length,
        onInput: (value) => this.propose({ formula: value }),
      })}
      ${curveProblem === undefined ? nothing : alert("error", curveProblem)} ${this._renderHelp(snapshot, editable)}
    `;
  }

  /** L'aide des formules : variable, opérations, fonctions et exemples. */
  private _renderHelp(snapshot: Snapshot, editable: boolean): TemplateResult {
    const help = snapshot.formula_help;
    const content = html`<div class="help">
      <p>${t("help.variable")}</p>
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
        ${FORMULA_EXAMPLES.map(
          (example) => html`<li class="example">
            <span>${t("summary.item", { label: t(example.key), value: "" })}<code>${example.formula}</code></span>
            ${editable ? button(t("help.use"), () => this.propose({ formula: example.formula })) : nothing}
          </li>`,
        )}
      </ul>
    </div>`;
    if (isDefined("ha-expansion-panel")) {
      return html`<ha-expansion-panel outlined .header=${t("help.title")}>${content}</ha-expansion-panel>`;
    }
    return html`<details class="help"><summary>${t("help.title")}</summary>${content}</details>`;
  }

  // --- le calcul de chaque thermostat ------------------------------------------

  /** Un tableau : le calcul de chaque thermostat avec les réglages affichés (aperçu du plugin). */
  protected renderMarkersTable(title: string, markers: readonly Marker[]): TemplateResult | typeof nothing {
    if (markers.length === 0) {
      return nothing;
    }
    const cell = (value: unknown): string => (typeof value === "number" ? this.format(value) : t("table.none"));
    return html`
      <h3>${title}</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${t("table.thermostat")}</th>
              <th>${t("table.gap")}</th>
              <th>${t("table.curve")}</th>
              <th>${t("table.factor")}</th>
              <th>${t("table.final")}</th>
              <th>${t("table.unrounded")}</th>
              <th>${t("table.sent")}</th>
            </tr>
          </thead>
          <tbody>
            ${markers.map(
              (marker) => html`<tr>
                <td>${marker.name}</td>
                <td>${cell(marker.gap)}</td>
                <td>${cell(marker.offset)}</td>
                <td>${cell(marker.factor)}</td>
                <td>${cell(marker.final_offset)}</td>
                <td>${cell(marker.unrounded)}</td>
                <td>${marker.enabled === false ? t("table.off") : cell(marker.sent)}</td>
              </tr>`,
            )}
          </tbody>
        </table>
      </div>
    `;
  }

  // --- la correction intérieure, expliquée -----------------------------------

  /**
   * Ce que fait la correction intérieure, avec les chiffres de chaque
   * thermostat (calculés par le plugin avec ces réglages), et le graphique du
   * facteur selon l'écart intérieur.
   */
  protected renderIndoorExplanation(values: Values): TemplateResult {
    const gain = Number(values["indoor_gain"]);
    const low = Number(values["factor_min"]);
    const high = Number(values["factor_max"]);
    const markers = this._preview?.markers ?? [];
    const lines = markers.map((marker) => {
      const e = indoorGap(marker);
      if (e === undefined || marker.factor === undefined) {
        return t("indoor.no_room", { name: marker.name });
      }
      return t("indoor.example", {
        name: marker.name,
        setpoint: this.format(marker.setpoint),
        indoor: this.format(marker.indoor),
        gap_label: t(marker.mode === "cool" ? "indoor.gap_cool" : "indoor.gap_heat"),
        e: this.format(e),
        gain: this.format(gain),
        raw: this.format(1 - gain * e),
        min: this.format(low),
        max: this.format(high),
        factor: this.format(marker.factor),
        offset: this.format(marker.offset),
        final: this.format(marker.final_offset),
      });
    });
    return html`
      <p class="helper">${t("indoor.help")}</p>
      ${lines.length === 0 ? nothing : html`<ul class="summary">${lines.map((line) => html`<li>${line}</li>`)}</ul>`}
      <div class="chart">
        <vtherm-setpoint-curve-chart
          .model=${factorModel(gain, low, high, markers)}
          .language=${this.language}
          .xTitle=${t("indoor.chart_x")}
          .yTitle=${t("indoor.chart_y")}
          .describe=${(marker: ChartMarker) =>
            t("indoor.marker", { name: marker.name, e: this.format(marker.gap), factor: this.format(marker.offset) })}
          storageKey="indoor"
        ></vtherm-setpoint-curve-chart>
      </div>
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
      const factor = attributes["indoor_factor"];
      const shift =
        typeof factor === "number" && Math.abs(factor - 1) > 1e-6
          ? t("chart.shift_factor", {
              offset: this.format(attributes["curve_offset"]),
              factor: this.format(factor),
              final: this.format(attributes["offset"]),
            })
          : t("chart.shift", { offset: this.format(attributes["offset"]) });
      details.push(html`<div class="detail">
        ${t("now.flow", {
          setpoint: this.format(attributes["vtherm_setpoint"]),
          outdoor: this.format(attributes["outdoor_temperature"]),
          gap: this.format(attributes["gap"]),
          shift,
          unrounded: this.format(attributes["unrounded_setpoint"]),
          sent: this.format(diagnostic.value),
        })}
      </div>`);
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
        ? t("summary.indoor", {
            gain: format(values["indoor_gain"]),
            min: format(values["factor_min"]),
            max: format(values["factor_max"]),
          })
        : t("summary.off"),
    ),
  );
  return lines;
}
