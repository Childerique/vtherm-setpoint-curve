/**
 * La page « Courbes de consigne » de l'onglet Tableau de bord : une vue
 * d'ensemble, en lecture seule.
 *
 * - Un seul graphique superpose les courbes de tous les thermostats gérés par
 *   le plugin : la courbe des réglages centraux, celle de chaque thermostat qui
 *   a ses propres réglages, et en pointillé l'effet de la correction intérieure
 *   de chacun. Chaque thermostat a sa couleur et son point à son écart du
 *   moment ; la légende cliquable affiche ou masque chaque élément.
 * - Un tableau récapitule le calcul de chaque thermostat.
 *
 * Les données viennent du plugin : « get » (la liste des thermostats), puis
 * « preview » sans modification pour les réglages centraux et pour chaque
 * thermostat qui a ses propres réglages. Elles sont relues quand une entité du
 * plugin change.
 */

import type { Hass } from "@vtherm/dashboard-sdk";
import { LitElement, css, html, nothing } from "lit";
import type { PropertyValues, TemplateResult } from "lit";

import { CENTRAL, fetchPreview, fetchSnapshot, isPreview, rejectionCode } from "./api.js";
import type { Marker, Preview, Snapshot } from "./api.js";
import type { ChartMarker, ChartModel } from "./chart.js";
import { alert, controlStyles, isDefined } from "./controls.js";
import { pluginSignature } from "./entities.js";
import { RELOAD_DELAY_MS } from "./editor.js";
import { formatNumber, rejectionText, statusText } from "./settings.js";
import { t, useTemperatureUnit } from "./translations.js";

/** Ce que la page a lu : l'état, l'aperçu des réglages centraux et ceux des réglages propres. */
export interface OverviewData {
  readonly snapshot: Snapshot;
  readonly central: Preview | undefined;
  readonly own: Readonly<Record<string, Preview>>;
}

/** Le graphique de toutes les courbes. */
export function overviewModel(data: OverviewData): ChartModel | undefined {
  const central = data.central;
  const owns = Object.entries(data.own);
  const base = central ?? owns[0]?.[1];
  if (base === undefined) {
    return undefined;
  }
  const markers: ChartMarker[] = [...(central?.markers ?? [])];
  const curves = owns.map(([uid, preview]) => {
    for (const marker of preview.markers) {
      markers.push({ ...marker, curveId: uid });
    }
    return { id: uid, label: data.snapshot.thermostats[uid]?.name ?? uid, points: preview.points };
  });
  const all = [central, ...owns.map(([, preview]) => preview)].filter((item): item is Preview => item !== undefined);
  return {
    points: central?.points ?? [],
    range: [Math.min(...all.map((item) => item.range[0])), Math.max(...all.map((item) => item.range[1]))],
    maxOffset: Math.max(...all.map((item) => item.max_offset)),
    handles: [],
    markers,
    curves,
    baseLabel: t("page.central"),
  };
}

export class SetpointCurveOverview extends LitElement {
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
      }
      .table-wrap {
        overflow-x: auto;
        margin-top: 12px;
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
      td:first-child,
      th:nth-child(2),
      td:nth-child(2),
      td:last-child,
      th:last-child {
        text-align: left;
      }
      th {
        color: var(--secondary-text-color);
        font-weight: 500;
      }
    `,
  ];

  static override properties = {
    hass: { attribute: false },
    narrow: { attribute: false },
    _data: { state: true },
    _error: { state: true },
  };

  declare hass: Hass | undefined;
  declare narrow: boolean;
  declare _data: OverviewData | undefined;
  declare _error: string | undefined;

  private _signature = "";
  private _timer: ReturnType<typeof setTimeout> | undefined;
  private _request = 0;

  constructor() {
    super();
    this.hass = undefined;
    this.narrow = false;
    this._data = undefined;
    this._error = undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  protected override updated(changed: PropertyValues): void {
    if (!changed.has("hass") || this.hass === undefined) {
      return;
    }
    const signature = pluginSignature(this.hass);
    if (changed.get("hass") === undefined) {
      this._signature = signature;
      void this._load();
    } else if (signature !== this._signature) {
      this._signature = signature;
      clearTimeout(this._timer);
      this._timer = setTimeout(() => void this._load(), RELOAD_DELAY_MS);
    }
  }

  /** Lit l'état, puis la courbe des réglages centraux et celle de chaque thermostat qui a ses propres réglages. */
  private async _load(): Promise<void> {
    const hass = this.hass;
    if (hass === undefined) {
      return;
    }
    const request = ++this._request;
    try {
      const snapshot = await fetchSnapshot(hass);
      const ownIds = Object.entries(snapshot.thermostats)
        .filter(([, thermostat]) => !thermostat.settings.use_central)
        .map(([uid]) => uid);
      const followers = Object.values(snapshot.thermostats).some((thermostat) => thermostat.settings.use_central);
      const [central, ...owns] = await Promise.all([
        followers ? fetchPreview(hass, CENTRAL, {}) : Promise.resolve(undefined),
        ...ownIds.map((uid) => fetchPreview(hass, uid, {})),
      ]);
      if (request !== this._request) {
        return;
      }
      const own: Record<string, Preview> = {};
      owns.forEach((result, index) => {
        const uid = ownIds[index];
        if (uid !== undefined && result !== undefined && isPreview(result)) {
          own[uid] = result;
        }
      });
      this._data = { snapshot, central: central !== undefined && isPreview(central) ? central : undefined, own };
      this._error = undefined;
    } catch (error) {
      if (request === this._request) {
        this._error = rejectionCode(error);
      }
    }
  }

  private _format(value: unknown): string {
    const language = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof value === "number" ? formatNumber(value, language) : t("table.none");
  }

  protected override render(): TemplateResult {
    useTemperatureUnit(this.hass);
    const hass = this.hass;
    if (hass === undefined) {
      return html``;
    }
    const content = this._renderContent();
    if (isDefined("ha-card")) {
      return html`<ha-card .header=${t("page.title")}><div class="card-content">${content}</div></ha-card>`;
    }
    return html`<div class="card"><h2>${t("page.title")}</h2><div class="card-content">${content}</div></div>`;
  }

  private _renderContent(): TemplateResult {
    if (this._error !== undefined) {
      return alert("error", rejectionText(this._error));
    }
    const data = this._data;
    if (data === undefined) {
      return html`<p class="intro">${t("chart.loading")}</p>`;
    }
    if (Object.keys(data.snapshot.thermostats).length === 0) {
      return html`<p class="intro">${t("page.none")}</p>`;
    }
    const model = overviewModel(data);
    const language = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    const markers: Marker[] = [...(data.central?.markers ?? []), ...Object.values(data.own).flatMap((preview) => preview.markers)];
    return html`
      <p class="intro">${t("page.intro")}</p>
      ${model === undefined
        ? nothing
        : html`<vtherm-setpoint-curve-chart .model=${model} .language=${language} storageKey="overview"></vtherm-setpoint-curve-chart>`}
      ${this._renderTable(data, markers)}
    `;
  }

  private _renderTable(data: OverviewData, markers: readonly Marker[]): TemplateResult {
    const byUid = new Map(markers.map((marker) => [marker.uid, marker]));
    return html`<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>${t("table.thermostat")}</th>
            <th>${t("table.settings")}</th>
            <th>${t("table.gap")}</th>
            <th>${t("table.curve")}</th>
            <th>${t("table.factor")}</th>
            <th>${t("table.final")}</th>
            <th>${t("table.unrounded")}</th>
            <th>${t("table.sent")}</th>
            <th>${t("now.title")}</th>
          </tr>
        </thead>
        <tbody>
          ${Object.entries(data.snapshot.thermostats).map(([uid, thermostat]) => {
            const marker = byUid.get(uid);
            return html`<tr>
              <td>${thermostat.name}</td>
              <td>${t(thermostat.settings.use_central ? "table.central" : "table.own")}</td>
              <td>${this._format(marker?.gap)}</td>
              <td>${this._format(marker?.offset)}</td>
              <td>${this._format(marker?.factor)}</td>
              <td>${this._format(marker?.final_offset)}</td>
              <td>${this._format(marker?.unrounded)}</td>
              <td>${marker?.enabled === false ? t("table.off") : this._format(marker?.sent)}</td>
              <td>${statusText(thermostat.diagnostic.attributes["status"])}</td>
            </tr>`;
          })}
        </tbody>
      </table>
    </div>`;
  }
}
