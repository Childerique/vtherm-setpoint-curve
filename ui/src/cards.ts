/**
 * Les deux écrans de réglage :
 *
 * - <vtherm-setpoint-curve-central> : la rubrique « Courbe de consigne » de la
 *   configuration générale. Elle modifie les réglages centraux, suivis par
 *   tous les thermostats qui ont « Utiliser les réglages centraux » allumé.
 *
 * - <vtherm-setpoint-curve-config> : la rubrique « Courbe de consigne » du menu
 *   d'un thermostat. Elle montre ce qu'il se passe en ce moment, les deux
 *   interrupteurs du thermostat, puis soit un résumé des réglages centraux
 *   qu'il suit, soit ses propres réglages.
 *
 * Tout le fonctionnement commun (lecture, brouillon, graphique, boutons) est
 * dans editor.ts.
 */

import type { Hass } from "@vtherm/dashboard-sdk";
import { html } from "lit";
import type { PropertyValues, TemplateResult } from "lit";

import { CENTRAL } from "./api.js";
import type { Snapshot } from "./api.js";
import { CurveCardBase, summaryOf } from "./editor.js";
import { switchField } from "./controls.js";
import { followsCentral } from "./settings.js";
import type { Values } from "./settings.js";
import { t } from "./translations.js";

/** La rubrique de la configuration générale. */
export class CentralCurveCard extends CurveCardBase {
  protected override get target(): string {
    return CENTRAL;
  }

  protected override get cardTitle(): string {
    return t("central.title");
  }

  protected override savedValues(snapshot: Snapshot): Values {
    return snapshot.central;
  }

  protected override renderContent(hass: Hass, snapshot: Snapshot, saved: Values): TemplateResult {
    const followers = Object.values(snapshot.thermostats)
      .filter((thermostat) => thermostat.settings.use_central)
      .map((thermostat) => thermostat.name);
    return html`
      <p class="intro">${t("central.intro")}</p>
      <p class="intro">
        ${followers.length === 0
          ? t("central.no_followers")
          : t("central.followers", { count: followers.length, names: followers.join(", ") })}
      </p>
      ${this.renderEditor(hass, snapshot, this.edited(snapshot, saved), this.canEdit)}
      ${this.renderMarkersTable(t("table.title"), this.previewMarkers)}
    `;
  }
}

/** La rubrique du menu d'un thermostat. */
export class ThermostatCurveCard extends CurveCardBase {
  static override properties = {
    ...CurveCardBase.properties,
    thermostatId: { type: String },
    centralValues: { attribute: false },
  };

  /** L'identifiant de l'entrée de configuration du VTherm (donné par le tableau de bord). */
  declare thermostatId: string;
  /** Les réglages centraux de VT (donnés par le tableau de bord) : non utilisés. */
  declare centralValues: Values;

  constructor() {
    super();
    this.thermostatId = "";
    this.centralValues = {};
  }

  protected override get target(): string {
    return this.thermostatId;
  }

  protected override updated(changed: PropertyValues): void {
    super.updated(changed);
    // Un autre thermostat dans le même élément (changement dans le menu).
    if (changed.has("thermostatId") && changed.get("thermostatId") !== undefined && this.hass !== undefined) {
      this.resetForNewTarget();
    }
  }

  protected override get cardTitle(): string {
    return t("thermostat.title");
  }

  protected override savedValues(snapshot: Snapshot): Values | undefined {
    return snapshot.thermostats[this.thermostatId]?.settings;
  }

  /** Les deux interrupteurs du thermostat, puis ses réglages s'il ne suit pas les réglages centraux. */
  protected override shownFields(values: Values): Set<string> {
    const own = values["use_central"] === true ? [] : [...super.shownFields(values)];
    return new Set(["enabled", "use_central", ...own]);
  }

  protected override renderContent(hass: Hass, snapshot: Snapshot, saved: Values): TemplateResult {
    const values = this.edited(snapshot, saved);
    const editable = this.canEdit;
    const central = followsCentral(saved, this.changes);
    return html`
      ${this.renderNow(snapshot, this.thermostatId)}
      ${switchField({
        key: "enabled",
        label: t("field.enabled.label"),
        helper: t("field.enabled.helper"),
        disabled: !editable,
        error: this.problemFor("enabled"),
        checked: values["enabled"] === true,
        onChange: (value) => this.propose({ enabled: value }),
      })}
      ${switchField({
        key: "use_central",
        label: t("field.use_central.label"),
        helper: t("field.use_central.helper"),
        disabled: !editable,
        error: this.problemFor("use_central"),
        checked: central,
        onChange: (value) => this.propose({ use_central: value }),
      })}
      ${central ? this._renderInherited(snapshot) : this.renderEditor(hass, snapshot, values, editable)}
    `;
  }

  /** Le thermostat suit les réglages centraux : le graphique et un résumé, sans modification. */
  private _renderInherited(snapshot: Snapshot): TemplateResult {
    const lines = summaryOf(snapshot.central, (value) => this.format(value));
    return html`
      ${this.renderChart(snapshot, snapshot.central, false)} ${this.renderGeneralProblem()}
      <p class="intro">${t("central.inherited")}</p>
      <ul class="summary">
        ${lines.map((line) => html`<li>${line}</li>`)}
      </ul>
    `;
  }
}
