/**
 * Le graphique de la courbe : le décalage (axe vertical) selon l'écart (axe
 * horizontal).
 *
 * Il montre :
 * - la courbe calculée par le plugin (commande « preview ») ; une formule qui
 *   ne se calcule pas pour certains écarts laisse des trous ;
 * - les deux points de la droite ou de la courbe en S, que l'on peut déplacer
 *   à la souris, au doigt ou au clavier (flèches) ;
 * - la situation actuelle de chaque thermostat concerné (un point sur la
 *   courbe, à son écart du moment) ;
 * - le décalage maximal (ligne pointillée), s'il est dans le cadre.
 *
 * Le dessin est un SVG : il s'adapte à la largeur et utilise les couleurs du
 * thème de Home Assistant. Les calculs de placement (geometry) sont des
 * fonctions simples, testées seules.
 */

import { LitElement, css, html, nothing, svg } from "lit";
import type { PropertyValues, SVGTemplateResult, TemplateResult } from "lit";

import type { Marker } from "./api.js";
import { formatNumber, snap } from "./settings.js";
import { t } from "./translations.js";

/** Ce que le graphique dessine. */
export interface ChartModel {
  readonly points: readonly (readonly [number, number | null])[];
  readonly range: readonly [number, number];
  readonly maxOffset: number;
  readonly handles: readonly (readonly [number, number])[];
  readonly markers: readonly Marker[];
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
  const values = [
    ...model.points.map(([, offset]) => offset).filter((offset): offset is number => offset !== null),
    ...model.handles.map(([, offset]) => offset),
    ...model.markers.map((marker) => marker.offset).filter((offset): offset is number => offset !== null),
  ].filter((value) => Number.isFinite(value));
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
 * compact (petit format, pour le widget), stale (la courbe n'est plus à jour :
 * elle est grisée), language (pour écrire les nombres).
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
      stroke: var(--accent-color, var(--primary-color));
      stroke-dasharray: 3 3;
    }
    .marker {
      fill: var(--accent-color, var(--primary-color));
      stroke: var(--card-background-color, #fff);
      stroke-width: 2;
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
    .legend {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
      color: var(--secondary-text-color);
    }
    .legend li::before {
      content: "● ";
      color: var(--accent-color, var(--primary-color));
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
    _dragging: { state: true },
    _width: { state: true },
  };

  declare model: ChartModel | undefined;
  declare editable: boolean;
  declare compact: boolean;
  declare stale: boolean;
  declare limits: HandleLimits | undefined;
  declare language: string;
  /** Le point en cours de déplacement à la souris ou au doigt. */
  declare _dragging: number | undefined;
  /** La largeur mesurée de l'élément, en pixels. */
  declare _width: number | undefined;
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
    this._dragging = undefined;
    this._width = undefined;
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
  }

  private _format(value: number): string {
    return formatNumber(value, this.language);
  }

  protected override render(): TemplateResult {
    const model = this.model;
    if (model === undefined) {
      return html`<p class="note">${t("chart.loading")}</p>`;
    }
    const g = this._frozen ?? geometry(model, this.compact, this._width);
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
        ${this._renderAxes(g)} ${this._renderMax(g, model)}
        ${curvePaths(g, model.points).map((path) => svg`<path class="curve" d=${path}></path>`)}
        ${model.markers.map((marker) => this._renderMarker(g, marker))}
        ${model.handles.map((handle, index) => this._renderHandle(g, handle, index))}
      </svg>
      ${this.compact ? nothing : this._renderLegend(g, model)}
    `;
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
            <text class="title" x=${(g.left + g.right) / 2} y=${g.height - 4} text-anchor="middle">${t("chart.axis.gap")}</text>
            <text class="title" transform="translate(12 ${(g.top + g.bottom) / 2}) rotate(-90)" text-anchor="middle">${t("chart.axis.offset")}</text>`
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

  private _renderMarker(g: Geometry, marker: Marker): SVGTemplateResult | typeof nothing {
    if (marker.gap < g.xMin || marker.gap > g.xMax) {
      return nothing;
    }
    const x = xOf(g, marker.gap);
    const offset = marker.offset;
    if (offset === null) {
      return svg`<line class="marker-line" x1=${x} x2=${x} y1=${g.top} y2=${g.bottom}></line>`;
    }
    const y = yOf(g, Math.min(offset, g.yMax));
    return svg`
      <line class="marker-line" x1=${x} x2=${x} y1=${y} y2=${g.bottom}></line>
      <circle class="marker" cx=${x} cy=${y} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(marker)}</title>
      </circle>
      ${
        // Sur un écran étroit, les noms se chevaucheraient : ils restent dans la légende.
        this.compact || g.width < 500 ? nothing : svg`<text class="marker-name" x=${x + 9} y=${y - 9}>${marker.name}</text>`
      }
    `;
  }

  private _markerText(marker: Marker): string {
    const gap = this._format(marker.gap);
    return marker.offset === null
      ? t("chart.marker_no_value", { name: marker.name, gap })
      : t("chart.marker", { name: marker.name, gap, offset: this._format(marker.offset) });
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

  private _renderLegend(g: Geometry, model: ChartModel): TemplateResult {
    return html`
      ${model.markers.length === 0
        ? nothing
        : html`<ul class="legend">
            ${model.markers.map((marker) => html`<li>${this._markerText(marker)}</li>`)}
          </ul>`}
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
