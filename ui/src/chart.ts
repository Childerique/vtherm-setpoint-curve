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
 * - quand la correction intérieure est activée, en pointillé, la courbe de
 *   chaque thermostat multipliée par son facteur du moment : ce qu'il reçoit
 *   vraiment selon l'écart, avec la température actuelle de sa pièce. Ces
 *   courbes sont dessinées sous la courbe principale : masquer celle-ci (ou
 *   une autre courbe) laisse voir celles du dessous. Une note sous le
 *   graphique dit quelles courbes ont exactement le même tracé ;
 * - d'autres courbes pleines (un thermostat qui a ses propres réglages) ;
 * - le décalage maximal (ligne pointillée), s'il est dans le cadre.
 *
 * Le graphique de la courbe extérieure est « inversé » (inverted) : les
 * décalages y sont dessinés vers le bas, en négatif, pour montrer qu'ils sont
 * retirés de la consigne (en chauffage).
 *
 * Les noms des thermostats sont placés à côté de leur point sans se
 * chevaucher, même quand plusieurs points sont au même endroit.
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
  /** Décalages dessinés vers le bas, en négatif (courbe extérieure). */
  readonly inverted?: boolean;
  /**
   * Dessiner la courbe de chaque thermostat (multipliée par son facteur
   * intérieur), même quand son facteur vaut 1 : la correction intérieure est
   * activée. Sinon, seuls les thermostats dont le facteur change le décalage
   * ont leur courbe.
   */
  readonly thermostatCurves?: boolean;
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

/** Deux tracés identiques (mêmes points, mêmes trous) ? */
function samePoints(a: Points, b: Points): boolean {
  return (
    a.length === b.length &&
    a.every(([gap, offset], index) => {
      const other = b[index];
      if (other === undefined || Math.abs(other[0] - gap) > 1e-9) {
        return false;
      }
      return offset === null || other[1] === null ? offset === other[1] : Math.abs(other[1] - offset) < 1e-9;
    })
  );
}

/**
 * Les groupes de courbes qui ont exactement le même tracé (au moins deux
 * courbes par groupe), dans l'ordre des courbes. Sert à le dire sous le
 * graphique : une courbe dessinée sous une autre identique ne se voit pas.
 */
export function sameCurves(curves: readonly DrawnCurve[]): DrawnCurve[][] {
  const groups: DrawnCurve[][] = [];
  for (const curve of curves) {
    const group = groups.find((existing) => existing[0] !== undefined && samePoints(existing[0].points, curve.points));
    if (group === undefined) {
      groups.push([curve]);
    } else {
      group.push(curve);
    }
  }
  return groups.filter((group) => group.length > 1);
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

/** Le facteur avec lequel dessiner la courbe d'un thermostat (undefined : pas de courbe à lui). */
function drawnFactor(model: ChartModel, marker: Marker): number | undefined {
  if (model.thermostatCurves === true) {
    return typeof marker.factor === "number" && marker.enabled !== false ? marker.factor : undefined;
  }
  return effectiveFactor(marker);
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
    const factor = drawnFactor(model, marker);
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
  /** Décalages vers le bas (0 en haut), affichés en négatif. */
  readonly inverted: boolean;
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
 * écrasée en bas du graphique. Graphique inversé : 0 en haut, les valeurs
 * vers le bas.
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
    inverted: model.inverted === true,
  };
}

/** Position horizontale (en unités du SVG) d'un écart. */
export function xOf(g: Geometry, gap: number): number {
  return g.left + ((gap - g.xMin) / (g.xMax - g.xMin)) * (g.right - g.left);
}

/** Position verticale d'un décalage (0 en bas ; 0 en haut si le graphique est inversé). */
export function yOf(g: Geometry, offset: number): number {
  const share = (offset / g.yMax) * (g.bottom - g.top);
  return g.inverted ? g.top + share : g.bottom - share;
}

/** L'écart et le décalage d'une position du SVG (l'inverse de xOf et yOf). */
export function valueAt(g: Geometry, x: number, y: number): [number, number] {
  const gap = g.xMin + ((x - g.left) / (g.right - g.left)) * (g.xMax - g.xMin);
  const offset = ((g.inverted ? y - g.top : g.bottom - y) / (g.bottom - g.top)) * g.yMax;
  return [gap, offset];
}

/** Hauteur d'une ligne de nom de thermostat, et largeur moyenne d'une lettre (police de 12 px). */
const LABEL_HEIGHT = 14;
const LABEL_CHAR_WIDTH = 6.8;

/** Un nom à placer près de son point (x, y : le point, en unités du SVG). */
export interface LabelRequest {
  readonly x: number;
  readonly y: number;
  readonly text: string;
}

/** Où écrire le nom (x, y : début de la ligne de base du texte) et de quel côté du point. */
export interface LabelPlace {
  readonly x: number;
  readonly y: number;
  readonly anchor: "start" | "end";
}

/**
 * La place de chaque nom de thermostat : en haut à droite de son point, ou
 * plus haut (puis plus bas) s'il chevaucherait un nom déjà placé. Les points
 * au même endroit ont ainsi leurs noms l'un au-dessus de l'autre. Près du bord
 * droit, le nom passe à gauche du point.
 */
export function placeLabels(g: Geometry, requests: readonly LabelRequest[]): LabelPlace[] {
  const placed: { left: number; right: number; top: number; bottom: number }[] = [];
  const result: LabelPlace[] = new Array<LabelPlace>(requests.length);
  // De gauche à droite, puis de haut en bas : un ordre stable d'un dessin à l'autre.
  const order = requests.map((_, index) => index).sort((a, b) => {
    const ra = requests[a];
    const rb = requests[b];
    return ra === undefined || rb === undefined ? 0 : ra.x - rb.x || ra.y - rb.y || a - b;
  });
  for (const index of order) {
    const request = requests[index];
    if (request === undefined) {
      continue;
    }
    const width = request.text.length * LABEL_CHAR_WIDTH;
    const toLeft = request.x + 9 + width > g.right;
    const left = toLeft ? request.x - 9 - width : request.x + 9;
    const box = (baseline: number) => ({ left, right: left + width, top: baseline - 11, bottom: baseline + 3 });
    const overlaps = (candidate: ReturnType<typeof box>) =>
      placed.some((other) => candidate.left < other.right && other.left < candidate.right && candidate.top < other.bottom && other.top < candidate.bottom);
    // Au-dessus du point, de plus en plus haut ; puis en dessous, de plus en plus bas.
    const candidates: number[] = [];
    for (let step = 0; step < 8; step += 1) {
      candidates.push(request.y - 9 - step * LABEL_HEIGHT);
    }
    for (let step = 0; step < 8; step += 1) {
      candidates.push(request.y + 20 + step * LABEL_HEIGHT);
    }
    const inside = candidates.filter((baseline) => baseline - 11 >= 0 && baseline + 3 <= g.height);
    const baseline = inside.find((candidate) => !overlaps(box(candidate))) ?? inside[0] ?? request.y - 9;
    placed.push(box(baseline));
    result[index] = { x: toLeft ? request.x - 9 : request.x + 9, y: baseline, anchor: toLeft ? "end" : "start" };
  }
  return result;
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
    details.help {
      margin: 4px 0 0;
      font-size: 0.875rem;
    }
    details.help > summary {
      cursor: pointer;
      color: var(--primary-color);
      width: fit-content;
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
    notes: { attribute: false },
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
  /** Des explications de l'écran, ajoutées à celles du graphique (repliées sous « Lire le graphique »). */
  declare notes: readonly string[];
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
    this.notes = [];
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
        ${this._renderCurves(g, drawn.curves.filter((curve) => this._shown(curve.key)))}
        ${this._renderMarkers(g, drawn.markers.filter((marker) => this._shown(marker.key)))}
        ${this._shown(KEY_HANDLES) ? model.handles.map((handle, index) => this._renderHandle(g, handle, index)) : nothing}
      </svg>
      ${this.compact ? nothing : this._renderLegend(g, model, drawn.markers, drawn.curves)}
    `;
  }

  /**
   * Les courbes affichées. La courbe principale est dessinée en dernier, donc
   * par-dessus : une courbe de thermostat identique est cachée dessous, et
   * réapparaît quand on masque la courbe principale.
   */
  private _renderCurves(g: Geometry, curves: readonly DrawnCurve[]): SVGTemplateResult[] {
    const ordered = [...curves.filter((curve) => curve.key !== KEY_CURVE), ...curves.filter((curve) => curve.key === KEY_CURVE)];
    return ordered.flatMap((curve) => {
      const css = curve.key === KEY_CURVE ? "curve" : curve.dashed ? "dashed" : "other";
      const style = curve.key === KEY_CURVE ? "" : `stroke: ${curve.color}`;
      return curvePaths(g, curve.points).map((path) => svg`<path class=${css} style=${style} d=${path}></path>`);
    });
  }

  /** Les points des thermostats, puis leurs noms (placés sans se chevaucher). */
  private _renderMarkers(g: Geometry, markers: readonly DrawnMarker[]): SVGTemplateResult[] {
    const visible = markers.filter((drawn) => drawn.marker.gap >= g.xMin && drawn.marker.gap <= g.xMax);
    const position = (drawn: DrawnMarker): [number, number] => [
      xOf(g, drawn.marker.gap),
      drawn.y === null ? g.top : yOf(g, Math.min(drawn.y, g.yMax)),
    ];
    // Sur un écran étroit, les noms se chevaucheraient trop : ils restent dans la légende.
    const named = this.compact || g.width < 500 ? [] : visible.filter((drawn) => drawn.y !== null);
    const places = placeLabels(
      g,
      named.map((drawn) => {
        const [x, y] = position(drawn);
        return { x, y, text: drawn.marker.name };
      }),
    );
    return [
      ...visible.map((drawn) => this._renderMarker(g, drawn, position(drawn))),
      ...named.map((drawn, index) => {
        const place = places[index];
        return place === undefined
          ? svg``
          : svg`<text class="marker-name" x=${place.x} y=${place.y} text-anchor=${place.anchor}>${drawn.marker.name}</text>`;
      }),
    ];
  }

  private _renderAxes(g: Geometry): SVGTemplateResult {
    const compact = this.compact;
    return svg`
      ${g.yTicks.map(
        (value) => svg`
          <line class="grid" x1=${g.left} x2=${g.right} y1=${yOf(g, value)} y2=${yOf(g, value)}></line>
          <text class="label" x=${g.left - 6} y=${yOf(g, value) + 4} text-anchor="end">${this._signed(value, g)}</text>`,
      )}
      ${g.xTicks.map(
        (value) => svg`
          <line class="grid" x1=${xOf(g, value)} x2=${xOf(g, value)} y1=${g.top} y2=${g.bottom}></line>
          <text class="label" x=${xOf(g, value)} y=${g.bottom + (compact ? 13 : 16)} text-anchor="middle">${this._format(value)}</text>`,
      )}
      <line class="axis" x1=${g.left} x2=${g.right} y1=${g.bottom} y2=${g.bottom}></line>
      ${g.inverted ? svg`<line class="axis" x1=${g.left} x2=${g.right} y1=${g.top} y2=${g.top}></line>` : nothing}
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
    // Inversé : la ligne est en bas, le texte passe sous elle.
    const textY = g.inverted ? y + 14 : y - 5;
    return svg`
      <line class="max" x1=${g.left} x2=${g.right} y1=${y} y2=${y}></line>
      ${this.compact ? nothing : svg`<text class="label" x=${g.right - 4} y=${textY} text-anchor="end">${t("chart.max", { value: this._signed(model.maxOffset, g) })}</text>`}
    `;
  }

  /** Une valeur de l'axe vertical : en négatif si le graphique est inversé (sans « −0 »). */
  private _signed(value: number, g: Geometry): string {
    return this._format(g.inverted && value !== 0 ? -value : value);
  }

  private _renderMarker(g: Geometry, drawn: DrawnMarker, [x, y]: [number, number]): SVGTemplateResult {
    const style = `stroke: ${drawn.color}`;
    if (drawn.y === null) {
      return svg`<line class="marker-line" style=${style} x1=${x} x2=${x} y1=${g.top} y2=${g.bottom}></line>`;
    }
    return svg`
      <line class="marker-line" style=${style} x1=${x} x2=${x} y1=${y} y2=${g.bottom}></line>
      <circle class="marker" style=${`fill: ${drawn.color}`} cx=${x} cy=${y} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(drawn.marker)}</title>
      </circle>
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

  /** Les explications du graphique, repliées pour garder l'écran compact. */
  private _renderHelp(texts: readonly string[]): TemplateResult | typeof nothing {
    if (texts.length === 0) {
      return nothing;
    }
    return html`<details class="help">
      <summary>${t("chart.help")}</summary>
      ${texts.map((text) => html`<p class="note">${text}</p>`)}
    </details>`;
  }

  /** Les courbes affichées qui ont le même tracé (l'une cache l'autre) : dit lesquelles. */
  private _renderSameCurves(model: ChartModel, curves: readonly DrawnCurve[]): TemplateResult | typeof nothing {
    const names = new Map(model.markers.map((marker) => [thermostatKey(marker.uid), marker.name]));
    const label = (curve: DrawnCurve): string =>
      curve.key === KEY_CURVE ? (model.baseLabel ?? t("chart.legend.curve")) : (names.get(curve.key) ?? curve.key);
    const groups = sameCurves(curves.filter((curve) => this._shown(curve.key)));
    if (groups.length === 0) {
      return nothing;
    }
    const text = groups.map((group) => group.map(label).join(t("chart.same_curves_and"))).join(t("chart.same_curves_sep"));
    return html`<p class="note">${t("chart.same_curves", { groups: text })}</p>`;
  }

  /** La légende cliquable, puis la description de chaque thermostat affiché. */
  private _renderLegend(g: Geometry, model: ChartModel, markers: readonly DrawnMarker[], curves: readonly DrawnCurve[]): TemplateResult {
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
    const withCurve = (marker: DrawnMarker): boolean => drawnFactor(model, marker.marker) !== undefined;
    return html`
      <div class="chips" role="group" aria-label=${t("chart.legend.label")}>
        ${model.points.length > 0 ? chip(KEY_CURVE, model.baseLabel ?? t("chart.legend.curve"), line("var(--primary-color)")) : nothing}
        ${model.handles.length > 0 ? chip(KEY_HANDLES, t("chart.legend.handles"), line("var(--primary-color)", "dot")) : nothing}
        ${g.showMax ? chip(KEY_MAX, model.maxLabel ?? t("chart.legend.max"), line("var(--secondary-text-color)", "dash")) : nothing}
        ${markers.map((marker) =>
          chip(marker.key, marker.marker.name, line(marker.color, withCurve(marker) ? "dash" : "dot")),
        )}
      </div>
      ${shownMarkers.length === 0
        ? nothing
        : html`<ul class="legend">
            ${shownMarkers.map((marker) => html`<li style="--marker-color: ${marker.color}">${this._markerText(marker.marker)}</li>`)}
          </ul>`}
      ${this._renderSameCurves(model, curves)}
      ${this._renderHelp([
        ...(markers.some(withCurve) ? [t("chart.dashed_help")] : []),
        ...(model.inverted === true ? [t("chart.inverted_help")] : []),
        ...this.notes,
      ])}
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
    // Graphique inversé : le décalage grandit vers le bas.
    const up = this.model?.inverted === true ? -1 : 1;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-limits.gapStep * factor, 0],
      ArrowRight: [limits.gapStep * factor, 0],
      ArrowUp: [0, limits.offsetStep * factor * up],
      ArrowDown: [0, -limits.offsetStep * factor * up],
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

/**
 * La description courte d'un thermostat sous le graphique, par exemple :
 * « Salon : écart 8,3 °C → décalage 0,78 °C ». Le décalage est le décalage
 * final (après correction intérieure) ; le détail est dans le tableau résumé.
 */
export function describeShort(marker: Marker, format: (value: number) => string): string {
  const gap = format(marker.gap);
  const offset = marker.final_offset ?? marker.offset;
  if (offset === null) {
    return t("chart.marker_no_value", { name: marker.name, gap });
  }
  const text = t("chart.marker_short", { name: marker.name, gap, offset: format(offset) });
  return marker.enabled === false ? text + t("chart.marker_off") : text;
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
