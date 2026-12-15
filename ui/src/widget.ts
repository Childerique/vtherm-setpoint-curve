/**
 * Le widget de la vue d'ensemble d'un thermostat : la consigne envoyée au
 * climatiseur, l'écart et le décalage du moment (en mode température, aussi la
 * température de pièce envoyée), et la courbe en petit avec la position
 * actuelle du thermostat.
 *
 * Les chiffres viennent du capteur « consigne calculée » du thermostat (déjà
 * connu du navigateur). La courbe est demandée au plugin (commande
 * « preview » sans modification), puis redemandée quand le capteur change.
 */

import type { Hass } from "@vtherm/dashboard-sdk";
import { LitElement, css, html, nothing } from "lit";
import type { PropertyValues, TemplateResult } from "lit";

import { fetchPreview, isPreview } from "./api.js";
import type { Preview } from "./api.js";
import type { ChartModel } from "./chart.js";
import { KEY_SENSOR, KEY_USE_CENTRAL, entityOf, stateOf } from "./entities.js";
import { formatNumber, statusText } from "./settings.js";
import { t, useTemperatureUnit } from "./translations.js";

export class SetpointCurveWidget extends LitElement {
  static override styles = css`
    :host {
      display: block;
      height: 100%;
      box-sizing: border-box;
      padding: 12px 16px;
      color: var(--primary-text-color);
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
    }
    .title {
      font-weight: 500;
    }
    .source {
      color: var(--secondary-text-color);
      font-size: 0.75rem;
    }
    .value {
      font-size: 1.5rem;
      font-weight: 500;
      margin: 4px 0 0;
    }
    .detail,
    .status {
      color: var(--secondary-text-color);
      font-size: 0.875rem;
    }
    vtherm-setpoint-curve-chart {
      margin-top: 6px;
    }
  `;

  static override properties = {
    hass: { attribute: false },
    narrow: { attribute: false },
    thermostatId: { type: String },
    _preview: { state: true },
  };

  declare hass: Hass | undefined;
  declare narrow: boolean;
  declare thermostatId: string;
  declare _preview: Preview | undefined;

  /** La dernière mise à jour du capteur : la courbe est redemandée quand elle change. */
  private _sensorStamp: string | undefined;
  private _request = 0;

  constructor() {
    super();
    this.hass = undefined;
    this.narrow = false;
    this.thermostatId = "";
    this._preview = undefined;
  }

  protected override updated(changed: PropertyValues): void {
    if (!changed.has("hass") && !changed.has("thermostatId")) {
      return;
    }
    if (changed.has("thermostatId") && changed.get("thermostatId") !== undefined) {
      // Un autre thermostat : pas de courbe du précédent en attendant la sienne.
      this._preview = undefined;
      this._sensorStamp = undefined;
    }
    const hass = this.hass;
    if (hass === undefined || this.thermostatId === "") {
      return;
    }
    const sensor = entityOf(hass, this.thermostatId, KEY_SENSOR);
    const stamp = sensor === undefined ? "" : `${hass.states[sensor]?.last_updated ?? ""}`;
    if (stamp !== this._sensorStamp) {
      this._sensorStamp = stamp;
      this._load(hass);
    }
  }

  private _load(hass: Hass): void {
    const request = ++this._request;
    fetchPreview(hass, this.thermostatId, {}).then(
      (result) => {
        if (request === this._request && isPreview(result)) {
          this._preview = result;
        }
      },
      () => {
        // Pas de courbe (plugin en cours de rechargement...) : les chiffres restent affichés.
      },
    );
  }

  private _format(value: unknown): string {
    const language = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof value === "number" ? formatNumber(value, language) : "—";
  }

  protected override render(): TemplateResult {
    useTemperatureUnit(this.hass);
    const hass = this.hass;
    if (hass === undefined) {
      return html``;
    }
    const sensor = entityOf(hass, this.thermostatId, KEY_SENSOR);
    const state = sensor === undefined ? undefined : hass.states[sensor];
    const attributes = state?.attributes ?? {};
    const status = attributes["status"];
    const value = state === undefined ? Number.NaN : Number(state.state);
    const central = stateOf(hass, this.thermostatId, KEY_USE_CENTRAL) === "on";
    const preview = this._preview;
    const model: ChartModel | undefined =
      preview === undefined
        ? undefined
        : {
            points: preview.points,
            range: preview.range,
            maxOffset: preview.max_offset,
            handles: [],
            markers: preview.markers,
            // Comme dans la configuration : décalages en négatif.
            inverted: true,
          };
    const language = hass.locale?.language ?? hass.language;
    return html`
      <div class="head">
        <span class="title">${t("widget.title")}</span>
        <span class="source">${t(central ? "widget.central" : "widget.own")}</span>
      </div>
      ${Number.isFinite(value) ? html`<div class="value">${t("widget.sent", { value: this._format(value) })}</div>` : nothing}
      ${status === "ok" || status === "temperature_mode"
        ? html`<div class="detail">
            ${t("widget.detail", { gap: this._format(attributes["gap"]), offset: this._format(attributes["offset"]) })}
          </div>`
        : html`<div class="status">${statusText(status)}</div>`}
      ${
        // Mode température (0.9) : la température de pièce envoyée.
        typeof attributes["corrected_temperature"] === "number"
          ? html`<div class="detail">${t("widget.corrected", { value: this._format(attributes["corrected_temperature"]) })}</div>`
          : nothing
      }
      ${model === undefined
        ? nothing
        : html`<vtherm-setpoint-curve-chart compact .model=${model} .language=${language}></vtherm-setpoint-curve-chart>`}
    `;
  }
}
