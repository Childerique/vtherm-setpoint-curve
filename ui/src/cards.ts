/**
 * Les deux écrans de réglage :
 *
 * - <vtherm-setpoint-curve-central> : la rubrique « Courbe de consigne » de la
 *   configuration générale. Elle modifie les réglages centraux, suivis par
 *   tous les thermostats qui ont « Utiliser les réglages centraux » allumé.
 *   En tête, un tableau résume le calcul de chacun de ces thermostats.
 *
 * - <vtherm-setpoint-curve-config> : la rubrique « Courbe de consigne » du menu
 *   d'un thermostat. Elle montre l'état du dernier calcul et le tableau résumé
 *   du thermostat, ses deux interrupteurs, puis soit les graphiques et un
 *   résumé des réglages centraux qu'il suit, soit ses propres réglages ; enfin
 *   ses paramètres avancés (fermés par défaut) : décaler la consigne ou
 *   injecter une température de pièce corrigée.
 *
 * Tout le fonctionnement commun (lecture, brouillon, graphique, boutons) est
 * dans editor.ts.
 */

import type { Hass } from "@vtherm/dashboard-sdk";
import { html } from "lit";
import type { PropertyValues, TemplateResult } from "lit";

import { CENTRAL } from "./api.js";
import type { Snapshot } from "./api.js";
import { ADVANCED_FIELDS, CurveCardBase, summaryOf } from "./editor.js";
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
    const values = this.edited(snapshot, saved);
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
      ${this.renderSummaryTable(t("table.title"), this.previewMarkers, values["indoor_enabled"] === true)}
      ${this.renderEditor(hass, snapshot, values, this.canEdit)}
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

  /**
   * Les deux interrupteurs du thermostat, ses réglages s'il ne suit pas les
   * réglages centraux, et ses paramètres avancés quand ils sont ouverts.
   */
  protected override shownFields(values: Values): Set<string> {
    const own = values["use_central"] === true ? [] : [...super.shownFields(values)];
    const advanced = this.advancedOpen ? ADVANCED_FIELDS : [];
    return new Set(["enabled", "use_central", ...own, ...advanced]);
  }

  protected override renderContent(hass: Hass, snapshot: Snapshot, saved: Values): TemplateResult {
    const values = this.edited(snapshot, saved);
    const editable = this.canEdit;
    const central = followsCentral(saved, this.changes);
    // Le résumé suit les réglages affichés : les centraux si le thermostat les suit.
    const shown: Values = central ? snapshot.central : values;
    return html`
      ${this.renderNow(snapshot, this.thermostatId)}
      ${this.renderSummaryTable(t("table.title_thermostat"), this.previewMarkers, shown["indoor_enabled"] === true)}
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
      ${this.renderAdvanced(hass, snapshot, this.thermostatId, values, editable)}
    `;
  }

  /** Le thermostat suit les réglages centraux : le graphique et un résumé, sans modification. */
  private _renderInherited(snapshot: Snapshot): TemplateResult {
    const lines = summaryOf(snapshot.central, (value) => this.format(value));
    return html`
      ${this.renderGeneralProblem()} ${this.renderPanels(snapshot, snapshot.central, false)}
      <p class="intro">${t("central.inherited")}</p>
      <ul class="summary">
        ${lines.map((line) => html`<li>${line}</li>`)}
      </ul>
    `;
  }
}
