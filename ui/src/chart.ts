/**
 * Le graphique de la courbe : le décalage (axe vertical) selon l'écart (axe
 * horizontal).
 *
 * Il montre :
 * - la courbe calculée par le plugin (commande « preview ») ; une formule qui
 *   ne se calcule pas pour certains écarts laisse des trous ;
 * - les deux points de la droite ou de la courbe en S, que l'on peut déplacer
 *   à la souris, au doigt ou au clavier (flèches) ;
 * - la situation actuelle de chaque thermostat concerné, une couleur chacun :
 *   un point à son écart du moment, et sa description (décalage, facteur
 *   intérieur, valeur arrondie envoyée) sous le graphique ;
 * - pour un thermostat dont la correction intérieure change le décalage, en
 *   pointillé, la courbe multipliée par son facteur du moment : ce qu'il
 *   reçoit vraiment selon l'écart, avec la température actuelle de sa pièce ;
 * - d'autres courbes pleines (vue d'ensemble : un thermostat qui a ses propres
 *   réglages) ;
 * - le décalage maximal (ligne pointillée), s'il est dans le cadre.
 *
 * Sous le graphique, une légende cliquable affiche ou masque chaque élément ;
 * le choix est retenu par le navigateur.
 *
 * Le dessin est un SVG : il s'adapte à la largeur et utilise les couleurs du
 * thème de Home Assistant. Les calculs (placement, courbes en pointillé) sont
 * des fonctions simples, testées seules.
 */

import { LitElement, css, html, nothing, svg } from "lit";
import type { PropertyValues, SVGTemplateResult, TemplateResult } from "lit";

import type { Marker } from "./api.js";
import { formatNumber, snap } from "./settings.js";
import { t } from "./translations.js";

type Points = readonly (readonly [number, number | null])[];

/** Une autre courbe pleine (vue d'ensemble), par exemple celle d'un thermostat qui a ses propres réglages. */
export interface ChartCurve {
  /** L'identifiant du thermostat à qui elle appartient. */
  readonly id: string;
  readonly label: string;
  readonly points: Points;
}

/** Un thermostat sur le graphique ; curveId : la courbe qu'il suit (absente : la courbe principale). */
export type ChartMarker = Marker & { readonly curveId?: string };

/** Ce que le graphique dessine. */
export interface ChartModel {
  readonly points: Points;
  readonly range: readonly [number, number];
  readonly maxOffset: number;
  readonly handles: readonly (readonly [number, number])[];
  readonly markers: readonly ChartMarker[];
  readonly curves?: readonly ChartCurve[];
  /** Le nom de la courbe principale dans la légende. */
  readonly baseLabel?: string;
  /** Le nom de la ligne du maximum dans la légende. */
  readonly maxLabel?: string;
}

/** Les bornes d'un point que l'on déplace. */
export interface HandleLimits {
  readonly gapMin: number;
  readonly gapMax: number;
  readonly offsetMax: number;
  readonly gapStep: number;
  readonly offsetStep: number;
}

/** Le détail de l'évènement « handle-change » : un point déplacé. */
export interface HandleChange {
  readonly index: number;
  readonly gap: number;
  readonly offset: number;
}

// ---------------------------------------------------------------------------
// Ce qui est dessiné (fonctions simples)
// ---------------------------------------------------------------------------

/** Les couleurs des thermostats, dans l'ordre. La première suit le thème (couleur d'accent). */
export const PALETTE = [
  "var(--accent-color, #ff9800)",
  "#9c27b0",
  "#43a047",
  "#e91e63",
  "#00acc1",
  "#795548",
  "#3f51b5",
  "#ff5722",
] as const;

/** Clés des éléments que la légende affiche ou masque. */
export const KEY_CURVE = "curve";
export const KEY_HANDLES = "handles";
export const KEY_MAX = "max";
export const thermostatKey = (uid: string): string => `t:${uid}`;

export interface DrawnCurve {
  /** L'élément de la légende qui l'affiche ou la masque. */
  readonly key: string;
  readonly color: string;
  readonly points: Points;
  readonly dashed: boolean;
}

export interface DrawnMarker {
  readonly key: string;
  readonly color: string;
  readonly marker: ChartMarker;
  /** Hauteur du point : le décalage final (après correction intérieure). */
  readonly y: number | null;
}

/** Le facteur intérieur d'un thermostat, s'il change le décalage (sinon undefined). */
export function effectiveFactor(marker: Marker): number | undefined {
  const factor = marker.factor;
  if (typeof factor !== "number" || marker.enabled === false || Math.abs(factor - 1) < 1e-6) {
    return undefined;
  }
  return factor;
}

/** Les courbes et les points à dessiner, avec leurs couleurs. */
export function drawing(model: ChartModel): { curves: DrawnCurve[]; markers: DrawnMarker[] } {
  const colorOf = new Map<string, string>();
  const markers: DrawnMarker[] = model.markers.map((marker, index) => {
    const color = PALETTE[index % PALETTE.length] ?? PALETTE[0];
    colorOf.set(marker.uid, color);
    const final = marker.final_offset ?? marker.offset;
    return { key: thermostatKey(marker.uid), color, marker, y: typeof final === "number" ? final : null };
  });
  const curves: DrawnCurve[] = [{ key: KEY_CURVE, color: "var(--primary-color)", points: model.points, dashed: false }];
  for (const curve of model.curves ?? []) {
    curves.push({ key: thermostatKey(curve.id), color: colorOf.get(curve.id) ?? PALETTE[1], points: curve.points, dashed: false });
  }
  for (const { marker, color, key } of markers) {
    const factor = effectiveFactor(marker);
    if (factor === undefined) {
      continue;
    }
    const source = model.curves?.find((curve) => curve.id === marker.curveId)?.points ?? model.points;
    curves.push({
      key,
      color,
      dashed: true,
      points: source.map(([gap, offset]) => [gap, offset === null ? null : offset * factor] as const),
    });
  }
  return { curves, markers };
}

// ---------------------------------------------------------------------------
// Placement (fonctions simples)
// ---------------------------------------------------------------------------

/**
 * Taille du dessin, en unités du SVG. L'élément mesure sa largeur réelle et
 * dessine à cette largeur : une unité vaut alors un pixel, et les textes
 * gardent leur taille sur un téléphone comme sur un grand écran.
 */
export const SIZE = { width: 640, height: 280 } as const;
export const COMPACT_SIZE = { width: 320, height: 110 } as const;
/** Largeurs extrêmes du dessin. */
const MIN_WIDTH = 260;
const MAX_WIDTH = 1000;

/** La taille du dessin pour une largeur mesurée (undefined : pas encore mesurée). */
export function sizeFor(width: number | undefined, compact: boolean): { width: number; height: number } {
  const base = compact ? COMPACT_SIZE : SIZE;
  if (width === undefined || !Number.isFinite(width) || width <= 0) {
    return { ...base };
  }
  const clamped = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));
  return { width: clamped, height: compact ? base.height : clamped < 500 ? 220 : base.height };
}

export interface Geometry {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
  readonly xMin: number;
  readonly xMax: number;
  readonly yMax: number;
  readonly xTicks: readonly number[];
  readonly yTicks: readonly number[];
  /** La ligne du décalage maximal est-elle dans le cadre ? */
  readonly showMax: boolean;
}

/** Un pas « rond » (1, 2 ou 5 × une puissance de 10) pour environ `count` graduations. */
export function niceStep(span: number, count: number): number {
  if (!(span > 0) || !(count > 0)) {
    return 1;
  }
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/** Les graduations entre min et max, multiples du pas. */
export function ticks(min: number, max: number, step: number): number[] {
  const result: number[] = [];
  if (!(step > 0) || !(max >= min)) {
    return result;
  }
  for (let value = Math.ceil(min / step) * step; value <= max + step * 1e-9; value += step) {
    result.push(Number(value.toFixed(6)));
    if (result.length > 100) {
      break;
    }
  }
  return result;
}

/**
 * Le cadre du graphique.
 *
 * L'axe vertical va de 0 à un peu plus que la plus grande valeur dessinée. Le
 * décalage maximal n'est montré que s'il est proche des valeurs : avec un
 * maximum de 10 °C et une courbe qui ne dépasse pas 2 °C, la courbe serait
 * écrasée en bas du graphique.
 */
export function geometry(model: ChartModel, compact = false, measuredWidth?: number): Geometry {
  const { width, height } = sizeFor(measuredWidth, compact);
  const [xMin, xMax] = model.range[1] > model.range[0] ? model.range : [model.range[0], model.range[0] + 1];
  const drawn = drawing(model);
  const values = [
    ...drawn.curves.flatMap((curve) => curve.points.map(([, offset]) => offset)),
    ...model.handles.map(([, offset]) => offset),
    ...drawn.markers.map((marker) => marker.y),
  ].filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const dataMax = Math.max(0, ...values) || 1;
  const showMax = model.maxOffset > 0 && model.maxOffset <= dataMax * 1.5;
  const top = showMax ? Math.max(model.maxOffset, dataMax) * 1.1 : dataMax * 1.2;
  const yStep = niceStep(top, compact ? 2 : 4);
  const yMax = Math.ceil(top / yStep - 1e-9) * yStep;
  return {
    width,
    height,
    left: compact ? 26 : 46,
    right: width - (compact ? 6 : 14),
    top: compact ? 6 : 14,
    bottom: height - (compact ? 18 : 40),
    xMin,
    xMax,
    yMax,
    // Environ une graduation tous les 70 pixels.
    xTicks: ticks(xMin, xMax, niceStep(xMax - xMin, Math.max(3, Math.round(width / 70)))),
    yTicks: ticks(0, yMax, yStep),
    showMax,
  };
}

/** Position horizontale (en unités du SVG) d'un écart. */
export function xOf(g: Geometry, gap: number): number {
  return g.left + ((gap - g.xMin) / (g.xMax - g.xMin)) * (g.right - g.left);
}

/** Position verticale d'un décalage (0 en bas). */
export function yOf(g: Geometry, offset: number): number {
  return g.bottom - (offset / g.yMax) * (g.bottom - g.top);
}

/** L'écart et le décalage d'une position du SVG (l'inverse de xOf et yOf). */
export function valueAt(g: Geometry, x: number, y: number): [number, number] {
  const gap = g.xMin + ((x - g.left) / (g.right - g.left)) * (g.xMax - g.xMin);
  const offset = ((g.bottom - y) / (g.bottom - g.top)) * g.yMax;
  return [gap, offset];
}

/**
 * Le tracé de la courbe, en morceaux : un trou là où la formule ne se calcule
 * pas. Chaque morceau est un chemin SVG (« M x y L x y ... »).
 */
export function curvePaths(g: Geometry, points: ChartModel["points"]): string[] {
  const paths: string[] = [];
  let current: string[] = [];
  for (const [gap, offset] of points) {
    if (offset === null || !Number.isFinite(offset)) {
      if (current.length > 0) {
        paths.push(current.join(" "));
      }
      current = [];
      continue;
    }
    const x = xOf(g, gap).toFixed(1);
    const y = yOf(g, Math.min(offset, g.yMax)).toFixed(1);
    current.push(`${current.length === 0 ? "M" : "L"}${x} ${y}`);
  }
  if (current.length > 0) {
    paths.push(current.join(" "));
  }
  return paths;
}

/** Garde une valeur entre deux bornes. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

// ---------------------------------------------------------------------------
// L'élément
// ---------------------------------------------------------------------------

/**
 * <vtherm-setpoint-curve-chart> : le graphique.
 *
 * Propriétés : model (ce qu'il faut dessiner, ou rien pendant le chargement),
 * editable (les deux points se déplacent), limits (bornes des points),
 * compact (petit format, pour le widget : ni légende ni textes), stale (la
 * courbe n'est plus à jour : elle est grisée), language (pour écrire les
 * nombres), storageKey (où le navigateur retient les éléments masqués ; sans
 * clé, rien n'est retenu), xTitle et yTitle (titres des axes), describe (texte
 * d'un thermostat sous le graphique, pour un autre usage que la courbe).
 *
 * Quand l'utilisateur déplace un point, l'élément envoie l'évènement
 * « handle-change » avec { index, gap, offset } : c'est l'écran qui modifie
 * son brouillon, puis redonne au graphique le nouveau modèle.
 */
export class SetpointCurveChart extends LitElement {
  static override styles = css`
    :host {
      display: block;
      color: var(--secondary-text-color);
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
      touch-action: none;
      user-select: none;
    }
    .grid {
      stroke: var(--divider-color);
      stroke-width: 1;
    }
    .axis {
      stroke: var(--secondary-text-color);
      stroke-width: 1;
    }
    .label {
      fill: var(--secondary-text-color);
      font-size: 12px;
    }
    .compact .label {
      font-size: 10px;
    }
    .title {
      fill: var(--secondary-text-color);
      font-size: 12px;
    }
    .curve {
      fill: none;
      stroke: var(--primary-color);
      stroke-width: 3;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .compact .curve {
      stroke-width: 2;
    }
    .stale .curve {
      stroke: var(--disabled-text-color, var(--secondary-text-color));
      stroke-dasharray: 6 4;
    }
    .max {
      stroke: var(--secondary-text-color);
      stroke-dasharray: 4 4;
    }
    .marker-line {
      stroke-dasharray: 3 3;
    }
    .marker {
      stroke: var(--card-background-color, #fff);
      stroke-width: 2;
    }
    .dashed {
      fill: none;
      stroke-width: 2;
      stroke-dasharray: 7 5;
      stroke-linecap: round;
    }
    .other {
      fill: none;
      stroke-width: 2.5;
      stroke-linejoin: round;
    }
    .marker-name {
      fill: var(--primary-text-color);
      font-size: 12px;
    }
    .handle {
      fill: var(--card-background-color, #fff);
      stroke: var(--primary-color);
      stroke-width: 3;
      /* Le point est dessiné par-dessus sa zone : c'est la zone qui reçoit le pointeur. */
      pointer-events: none;
    }
    .handle-number {
      fill: var(--primary-color);
      font-size: 11px;
      font-weight: 600;
      pointer-events: none;
    }
    .editable .handle-zone {
      cursor: grab;
    }
    .handle-zone {
      fill: transparent;
    }
    .handle-zone:focus {
      outline: none;
    }
    .handle-zone:focus-visible + .handle,
    .dragging .handle {
      stroke-width: 5;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 6px 0 2px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      font: inherit;
      font-size: 0.8125rem;
      color: var(--primary-text-color);
      background: none;
      border: 1px solid var(--divider-color);
      border-radius: 14px;
      cursor: pointer;
    }
    .chip[aria-pressed="false"] {
      color: var(--secondary-text-color);
      text-decoration: line-through;
      opacity: 0.7;
    }
    .chip:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 1px;
    }
    .swatch {
      display: inline-block;
      width: 14px;
      height: 0;
      border-top: 3px solid currentColor;
    }
    .swatch.dot {
      width: 10px;
      height: 10px;
      border: 0;
      border-radius: 50%;
      background: currentColor;
    }
    .swatch.dash {
      border-top-style: dashed;
    }
    .legend {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
      color: var(--secondary-text-color);
    }
    .legend li::before {
      content: "● ";
      color: var(--marker-color);
    }
    .note {
      font-size: 0.875rem;
      color: var(--secondary-text-color);
      margin: 4px 0 0;
    }
  `;

  static override properties = {
    model: { attribute: false },
    editable: { type: Boolean },
    compact: { type: Boolean },
    stale: { type: Boolean },
    limits: { attribute: false },
    language: { type: String },
    storageKey: { type: String },
    xTitle: { type: String },
    yTitle: { type: String },
    describe: { attribute: false },
    _dragging: { state: true },
    _width: { state: true },
    _hidden: { state: true },
  };

  declare model: ChartModel | undefined;
  declare editable: boolean;
  declare compact: boolean;
  declare stale: boolean;
  declare limits: HandleLimits | undefined;
  declare language: string;
  declare storageKey: string;
  declare xTitle: string;
  declare yTitle: string;
  declare describe: ((marker: ChartMarker) => string) | undefined;
  /** Le point en cours de déplacement à la souris ou au doigt. */
  declare _dragging: number | undefined;
  /** La largeur mesurée de l'élément, en pixels. */
  declare _width: number | undefined;
  /** Les éléments masqués (clés de la légende). */
  declare _hidden: ReadonlySet<string>;
  private _observer: ResizeObserver | undefined;

  /** Pendant un déplacement, le cadre ne bouge pas (sinon le point fuirait sous le doigt). */
  private _frozen: Geometry | undefined;

  constructor() {
    super();
    this.model = undefined;
    this.editable = false;
    this.compact = false;
    this.stale = false;
    this.limits = undefined;
    this.language = "";
    this.storageKey = "";
    this.xTitle = "";
    this.yTitle = "";
    this.describe = undefined;
    this._dragging = undefined;
    this._width = undefined;
    this._hidden = new Set();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver !== "undefined") {
      this._observer = new ResizeObserver((entries) => {
        const width = entries[0]?.contentRect.width;
        // Pas de nouveau dessin pour quelques pixels (barre de défilement...).
        if (width !== undefined && width > 0 && Math.abs(width - (this._width ?? 0)) > 8) {
          this._width = width;
        }
      });
      this._observer.observe(this);
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this._observer?.disconnect();
    this._observer = undefined;
  }

  protected override willUpdate(changed: PropertyValues): void {
    if (changed.has("editable") && !this.editable) {
      this._dragging = undefined;
      this._frozen = undefined;
    }
    if (changed.has("storageKey")) {
      this._hidden = loadHidden(this.storageKey);
    }
  }

  private _format(value: number): string {
    return formatNumber(value, this.language);
  }

  private _shown(key: string): boolean {
    return this.compact || !this._hidden.has(key);
  }

  /** Affiche ou masque un élément, et le retient. */
  private _toggle(key: string): void {
    const hidden = new Set(this._hidden);
    if (hidden.has(key)) {
      hidden.delete(key);
    } else {
      hidden.add(key);
    }
    this._hidden = hidden;
    saveHidden(this.storageKey, hidden);
  }

  protected override render(): TemplateResult {
    const model = this.model;
    if (model === undefined) {
      return html`<p class="note">${t("chart.loading")}</p>`;
    }
    const g = this._frozen ?? geometry(model, this.compact, this._width);
    const drawn = drawing(model);
    const classes = [
      this.compact ? "compact" : "",
      this.stale ? "stale" : "",
      this.editable ? "editable" : "",
      this._dragging === undefined ? "" : "dragging",
    ].join(" ");
    return html`
      <svg
        class=${classes}
        viewBox="0 0 ${g.width} ${g.height}"
        role="group"
        aria-label=${t("chart.label")}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${this._onPointerUp}
      >
        ${this._renderAxes(g)} ${this._shown(KEY_MAX) ? this._renderMax(g, model) : nothing}
        ${drawn.curves.filter((curve) => this._shown(curve.key)).map((curve) => this._renderCurve(g, curve))}
        ${drawn.markers.filter((marker) => this._shown(marker.key)).map((marker) => this._renderMarker(g, marker))}
        ${this._shown(KEY_HANDLES) ? model.handles.map((handle, index) => this._renderHandle(g, handle, index)) : nothing}
      </svg>
      ${this.compact ? nothing : this._renderLegend(g, model, drawn.markers)}
    `;
  }

  private _renderCurve(g: Geometry, curve: DrawnCurve): SVGTemplateResult[] {
    const css = curve.key === KEY_CURVE ? "curve" : curve.dashed ? "dashed" : "other";
    const style = curve.key === KEY_CURVE ? "" : `stroke: ${curve.color}`;
    return curvePaths(g, curve.points).map((path) => svg`<path class=${css} style=${style} d=${path}></path>`);
  }

  private _renderAxes(g: Geometry): SVGTemplateResult {
    const compact = this.compact;
    return svg`
      ${g.yTicks.map(
        (value) => svg`
          <line class="grid" x1=${g.left} x2=${g.right} y1=${yOf(g, value)} y2=${yOf(g, value)}></line>
          <text class="label" x=${g.left - 6} y=${yOf(g, value) + 4} text-anchor="end">${this._format(value)}</text>`,
      )}
      ${g.xTicks.map(
        (value) => svg`
          <line class="grid" x1=${xOf(g, value)} x2=${xOf(g, value)} y1=${g.top} y2=${g.bottom}></line>
          <text class="label" x=${xOf(g, value)} y=${g.bottom + (compact ? 13 : 16)} text-anchor="middle">${this._format(value)}</text>`,
      )}
      <line class="axis" x1=${g.left} x2=${g.right} y1=${g.bottom} y2=${g.bottom}></line>
      <line class="axis" x1=${g.left} x2=${g.left} y1=${g.top} y2=${g.bottom}></line>
      ${
        compact
          ? nothing
          : svg`
            <text class="title" x=${(g.left + g.right) / 2} y=${g.height - 4} text-anchor="middle">${this.xTitle || t("chart.axis.gap")}</text>
            <text class="title" transform="translate(12 ${(g.top + g.bottom) / 2}) rotate(-90)" text-anchor="middle">${this.yTitle || t("chart.axis.offset")}</text>`
      }
    `;
  }

  private _renderMax(g: Geometry, model: ChartModel): SVGTemplateResult | typeof nothing {
    if (!g.showMax) {
      return nothing;
    }
    const y = yOf(g, model.maxOffset);
    return svg`
      <line class="max" x1=${g.left} x2=${g.right} y1=${y} y2=${y}></line>
      ${this.compact ? nothing : svg`<text class="label" x=${g.right - 4} y=${y - 5} text-anchor="end">${t("chart.max", { value: this._format(model.maxOffset) })}</text>`}
    `;
  }

  private _renderMarker(g: Geometry, drawn: DrawnMarker): SVGTemplateResult | typeof nothing {
    const marker = drawn.marker;
    if (marker.gap < g.xMin || marker.gap > g.xMax) {
      return nothing;
    }
    const x = xOf(g, marker.gap);
    const style = `stroke: ${drawn.color}`;
    if (drawn.y === null) {
      return svg`<line class="marker-line" style=${style} x1=${x} x2=${x} y1=${g.top} y2=${g.bottom}></line>`;
    }
    const y = yOf(g, Math.min(drawn.y, g.yMax));
    return svg`
      <line class="marker-line" style=${style} x1=${x} x2=${x} y1=${y} y2=${g.bottom}></line>
      <circle class="marker" style=${`fill: ${drawn.color}`} cx=${x} cy=${y} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(marker)}</title>
      </circle>
      ${
        // Sur un écran étroit, les noms se chevaucheraient : ils restent dans la légende.
        this.compact || g.width < 500 ? nothing : svg`<text class="marker-name" x=${x + 9} y=${y - 9}>${marker.name}</text>`
      }
    `;
  }

  /** La description d'un thermostat : écart, décalage, facteur, valeur arrondie envoyée. */
  private _markerText(marker: ChartMarker): string {
    return this.describe?.(marker) ?? describeMarker(marker, (value) => this._format(value));
  }

  private _renderHandle(g: Geometry, [gap, offset]: readonly [number, number], index: number): SVGTemplateResult {
    const x = xOf(g, clamp(gap, g.xMin, g.xMax));
    const y = yOf(g, clamp(offset, 0, g.yMax));
    const label = t("chart.handle", { index: index + 1, gap: this._format(gap), offset: this._format(offset) });
    // Une zone plus grande que le point, pour l'attraper facilement au doigt.
    const zone = this.editable
      ? svg`<circle class="handle-zone" cx=${x} cy=${y} r="18" tabindex="0" role="button" aria-label=${label}
          @pointerdown=${(event: PointerEvent) => this._onPointerDown(event, index)}
          @keydown=${(event: KeyboardEvent) => this._onKey(event, index)}></circle>`
      : svg`<circle class="handle-zone" cx=${x} cy=${y} r="10"><title>${label}</title></circle>`;
    return svg`
      ${zone}
      <circle class="handle" cx=${x} cy=${y} r=${this.compact ? 4 : 8}></circle>
      ${this.compact ? nothing : svg`<text class="handle-number" x=${x} y=${y + 4} text-anchor="middle">${index + 1}</text>`}
    `;
  }

  /** La légende cliquable, puis la description de chaque thermostat affiché. */
  private _renderLegend(g: Geometry, model: ChartModel, markers: readonly DrawnMarker[]): TemplateResult {
    const chip = (key: string, label: string, swatch: TemplateResult): TemplateResult => html`<button
      class="chip"
      type="button"
      aria-pressed=${this._hidden.has(key) ? "false" : "true"}
      @click=${() => this._toggle(key)}
    >
      ${swatch}${label}
    </button>`;
    const line = (color: string, kind = ""): TemplateResult => html`<span class="swatch ${kind}" style="color: ${color}"></span>`;
    const shownMarkers = markers.filter((marker) => this._shown(marker.key));
    return html`
      <div class="chips" role="group" aria-label=${t("chart.legend.label")}>
        ${model.points.length > 0 ? chip(KEY_CURVE, model.baseLabel ?? t("chart.legend.curve"), line("var(--primary-color)")) : nothing}
        ${model.handles.length > 0 ? chip(KEY_HANDLES, t("chart.legend.handles"), line("var(--primary-color)", "dot")) : nothing}
        ${g.showMax ? chip(KEY_MAX, model.maxLabel ?? t("chart.legend.max"), line("var(--secondary-text-color)", "dash")) : nothing}
        ${markers.map((marker) =>
          chip(marker.key, marker.marker.name, line(marker.color, effectiveFactor(marker.marker) === undefined ? "dot" : "dash")),
        )}
      </div>
      ${shownMarkers.length === 0
        ? nothing
        : html`<ul class="legend">
            ${shownMarkers.map((marker) => html`<li style="--marker-color: ${marker.color}">${this._markerText(marker.marker)}</li>`)}
          </ul>`}
      ${markers.some((marker) => effectiveFactor(marker.marker) !== undefined)
        ? html`<p class="note">${t("chart.dashed_help")}</p>`
        : nothing}
      ${!g.showMax && model.maxOffset > 0
        ? html`<p class="note">${t("chart.max_outside", { value: this._format(model.maxOffset) })}</p>`
        : nothing}
      ${this.stale ? html`<p class="note">${t("chart.stale")}</p>` : nothing}
    `;
  }

  // --- déplacement des points ----------------------------------------------

  private _onPointerDown(event: PointerEvent, index: number): void {
    if (!this.editable || this.model === undefined) {
      return;
    }
    event.preventDefault();
    this._frozen = geometry(this.model, this.compact, this._width);
    this._dragging = index;
    const svgElement = this.renderRoot.querySelector("svg");
    try {
      svgElement?.setPointerCapture(event.pointerId);
    } catch {
      // Le navigateur peut refuser (pointeur déjà relâché) : le déplacement marche quand même.
    }
  }

  private _onPointerMove(event: PointerEvent): void {
    const index = this._dragging;
    const g = this._frozen;
    if (index === undefined || g === undefined) {
      return;
    }
    const point = this._svgPoint(event);
    if (point !== undefined) {
      const [gap, offset] = valueAt(g, point[0], point[1]);
      this._emit(index, gap, offset);
    }
  }

  private _onPointerUp(): void {
    if (this._dragging === undefined) {
      return;
    }
    this._dragging = undefined;
    this._frozen = undefined;
  }

  /** Les flèches déplacent le point d'un pas (de dix pas avec Maj). */
  private _onKey(event: KeyboardEvent, index: number): void {
    const handle = this.model?.handles[index];
    const limits = this.limits;
    if (handle === undefined || limits === undefined) {
      return;
    }
    const factor = event.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-limits.gapStep * factor, 0],
      ArrowRight: [limits.gapStep * factor, 0],
      ArrowUp: [0, limits.offsetStep * factor],
      ArrowDown: [0, -limits.offsetStep * factor],
    };
    const move = moves[event.key];
    if (move === undefined) {
      return;
    }
    event.preventDefault();
    this._emit(index, handle[0] + move[0], handle[1] + move[1]);
  }

  /** Envoie le nouveau point, arrondi aux pas et gardé dans les bornes. */
  private _emit(index: number, gap: number, offset: number): void {
    const limits = this.limits;
    if (limits === undefined) {
      return;
    }
    const detail: HandleChange = {
      index,
      gap: snap(clamp(gap, limits.gapMin, limits.gapMax), limits.gapStep),
      offset: snap(clamp(offset, 0, limits.offsetMax), limits.offsetStep),
    };
    this.dispatchEvent(new CustomEvent<HandleChange>("handle-change", { detail, bubbles: true, composed: true }));
  }

  /** La position du pointeur, en unités du SVG. */
  private _svgPoint(event: PointerEvent): [number, number] | undefined {
    const svgElement = this.renderRoot.querySelector("svg");
    const matrix = svgElement?.getScreenCTM?.();
    if (svgElement === null || svgElement === undefined || matrix === null || matrix === undefined) {
      return undefined;
    }
    const inverse = matrix.inverse();
    return [
      inverse.a * event.clientX + inverse.c * event.clientY + inverse.e,
      inverse.b * event.clientX + inverse.d * event.clientY + inverse.f,
    ];
  }
}

/**
 * La description d'un thermostat sur la courbe, par exemple :
 * « Salon : écart 9,5 °C → décalage 1,05 °C × 0,3 = 0,32 °C → envoyé 17 °C ».
 * La valeur envoyée est la valeur arrondie au pas du climatiseur.
 */
export function describeMarker(marker: Marker, format: (value: number) => string): string {
  const gap = format(marker.gap);
  if (marker.offset === null) {
    return t("chart.marker_no_value", { name: marker.name, gap });
  }
  const factor = effectiveFactor(marker);
  const shift =
    factor === undefined || marker.final_offset === undefined
      ? t("chart.shift", { offset: format(marker.offset) })
      : t("chart.shift_factor", { offset: format(marker.offset), factor: format(factor), final: format(marker.final_offset) });
  let text = t("chart.marker", { name: marker.name, gap, shift });
  if (marker.enabled === false) {
    text += t("chart.marker_off");
  } else if (typeof marker.sent === "number") {
    text +=
      typeof marker.unrounded === "number"
        ? t("chart.marker_sent", { unrounded: format(marker.unrounded), sent: format(marker.sent) })
        : t("chart.marker_sent_only", { sent: format(marker.sent) });
    if (marker.held === true) {
      text += t("chart.marker_held");
    }
  }
  return text;
}

/** Les éléments masqués retenus par le navigateur (rien si le navigateur refuse). */
export function loadHidden(storageKey: string): ReadonlySet<string> {
  if (storageKey === "") {
    return new Set();
  }
  try {
    const raw = window.localStorage.getItem(`vtherm-setpoint-curve:${storageKey}`);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set();
  }
}

function saveHidden(storageKey: string, hidden: ReadonlySet<string>): void {
  if (storageKey === "") {
    return;
  }
  try {
    window.localStorage.setItem(`vtherm-setpoint-curve:${storageKey}`, JSON.stringify([...hidden]));
  } catch {
    // Navigation privée, stockage bloqué... : le choix vaut pour cette page seulement.
  }
}
