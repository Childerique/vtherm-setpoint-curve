import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createFakeHost, defineHaControlMocks } from "@vtherm/dashboard-sdk/testing";
import type { MockHaElement } from "@vtherm/dashboard-sdk/testing";

import type { CentralCurveCard, ThermostatCurveCard } from "../src/cards.js";
import { PREVIEW_DELAY_MS } from "../src/editor.js";
import { THERMOSTAT_ID, makeHass, makePreview, makeSnapshot, settle, thermostatSettings } from "./helpers.js";

const host = createFakeHost();

beforeAll(async () => {
  defineHaControlMocks();
  host.install();
  await import("../src/main.js");
});

afterEach(() => {
  document.body.innerHTML = "";
});

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function field(card: HTMLElement, key: string): MockHaElement {
  const element = card.shadowRoot?.querySelector(`[data-key="${key}"] ha-selector, [data-key="${key}"] ha-switch`);
  if (element === null || element === undefined) {
    throw new Error(`pas de champ ${key}`);
  }
  return element as unknown as MockHaElement;
}

function buttons(card: HTMLElement): MockHaElement[] {
  return [...(card.shadowRoot?.querySelectorAll(".card-actions ha-button") ?? [])] as unknown as MockHaElement[];
}

async function renderCentral(options: Parameters<typeof makeHass>[0] = {}) {
  const { hass, plugin } = makeHass(options);
  const card = document.createElement("vtherm-setpoint-curve-central") as CentralCurveCard;
  Object.assign(card, { hass, narrow: false, values: {}, errors: {}, proposeChanges: () => undefined, draft: undefined });
  document.body.append(card);
  await settle(card);
  return { card, hass, plugin };
}

async function renderThermostat(options: Parameters<typeof makeHass>[0] = {}) {
  const { hass, plugin } = makeHass(options);
  const card = document.createElement("vtherm-setpoint-curve-config") as ThermostatCurveCard;
  Object.assign(card, { hass, narrow: false, thermostatId: THERMOSTAT_ID, values: {}, centralValues: {}, errors: {} });
  document.body.append(card);
  await settle(card);
  return { card, hass, plugin };
}

describe("réglages centraux", () => {
  it("lit l'état puis la courbe, une seule fois", async () => {
    const { card, plugin } = await renderCentral();
    expect(plugin.messages.map((m) => m["type"])).toEqual(["vtherm_setpoint_curve/get", "vtherm_setpoint_curve/preview"]);
    expect(plugin.messages[1]).toMatchObject({ target: "central", changes: {} });
    const chart = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart") as HTMLElement & { model: unknown; editable: boolean };
    expect(chart.model).toBeDefined();
    expect(chart.editable).toBe(true);
    expect(card.shadowRoot?.textContent).toContain("1 thermostat follows them: Salon.");
    expect(field(card, "gap_1").value).toBe(10);
    expect(field(card, "curve_type").value).toBe("line");
  });

  it("une modification va dans le brouillon, le graphique est recalculé, puis Enregistrer", async () => {
    const { card, plugin } = await renderCentral();
    field(card, "offset_1").change(2);
    await settle(card);
    const [discard, save] = buttons(card);
    expect(save?.disabled).toBe(false);
    expect(discard?.disabled).toBe(false);
    expect(card.shadowRoot?.textContent).toContain("Unsaved changes.");
    await wait(PREVIEW_DELAY_MS + 50);
    expect(plugin.messages.at(-1)).toMatchObject({ type: "vtherm_setpoint_curve/preview", changes: { offset_1: 2 } });

    plugin.snapshot = makeSnapshot(thermostatSettings(), { ...plugin.snapshot.central, offset_1: 2 });
    save?.click();
    await settle(card);
    const saved = plugin.messages.find((m) => m["type"] === "vtherm_setpoint_curve/save");
    expect(saved).toMatchObject({ target: "central", changes: { offset_1: 2 } });
    expect(field(card, "offset_1").value).toBe(2);
    expect(buttons(card)[1]?.disabled).toBe(true);
    expect(card.shadowRoot?.textContent).toContain("Saved.");
  });

  it("un refus s'affiche sous le champ et près du bouton", async () => {
    const { card, plugin } = await renderCentral();
    plugin.save = () => ({ ok: false, error: { code: "curve_same_gap", field: null, details: { gap_1: 15 } } });
    field(card, "gap_1").change(15);
    await settle(card);
    buttons(card)[1]?.click();
    await settle(card);
    const alerts = [...(card.shadowRoot?.querySelectorAll("ha-alert") ?? [])].map((a) => a.textContent);
    expect(alerts.filter((text) => text?.includes("same gap"))).toHaveLength(2);
  });

  it("la vérification pendant la saisie : erreur de formule", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = (message) =>
      (message["changes"] as Record<string, unknown>)["formula"] === "2 *"
        ? { error: { code: "curve_formula_unexpected_end", field: "formula", details: { position: 4, text: null } } }
        : makePreview({ curve_type: "formula", handles: [] });
    field(card, "curve_type").change("formula");
    await settle(card);
    field(card, "formula").change("2 *");
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const error = card.shadowRoot?.querySelector('[data-key="formula"] .field-error');
    expect(error?.textContent).toBe("The formula stops too early (position 4).");
    const chart = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart") as HTMLElement & { stale: boolean };
    expect(chart.stale).toBe(true);
    // L'aide des formules : textes traduits, et la signature du plugin pour une fonction inconnue des écrans.
    const help = card.shadowRoot?.querySelector("ha-expansion-panel")?.textContent ?? "";
    expect(help).toContain("max(a, b, …): the largest value");
    expect(help).toContain("Variable: x = the gap in °C");
    expect(help).toContain("2 - 0.1 * x");
    expect(help).toContain("nouvelle(x)");
  });

  it("une erreur disparaît dès qu'elle est corrigée", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = (message) =>
      (message["changes"] as Record<string, unknown>)["gap_2"] === 10
        ? { error: { code: "curve_same_gap", field: null, details: {} } }
        : makePreview();
    field(card, "gap_2").change(10);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    expect(card.shadowRoot?.textContent).toContain("same gap");
    field(card, "gap_2").change(16);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    expect(card.shadowRoot?.textContent).not.toContain("same gap");
    expect(card.shadowRoot?.querySelectorAll("ha-alert")).toHaveLength(0);
  });

  it("formule incorrecte puis retour à la droite : la dernière formule valide est gardée", async () => {
    const { card, plugin } = await renderCentral();
    // Comme le plugin : formule vérifiée seulement si elle sert ; sinon la dernière valide.
    plugin.preview = (message) => {
      const changes = message["changes"] as Record<string, unknown>;
      const type = changes["curve_type"] ?? "line";
      const formula = typeof changes["formula"] === "string" ? changes["formula"] : "2 - 0.1 * x";
      if (type === "formula" && formula === "") {
        return { error: { code: "curve_formula_empty", field: "formula", details: {} } };
      }
      return makePreview({ curve_type: type as "line", formula: type === "formula" || formula !== "" ? formula : "2 - 0.1 * x" });
    };
    field(card, "curve_type").change("formula");
    await settle(card);
    field(card, "formula").change("");
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    expect(card.shadowRoot?.querySelector('[data-key="formula"] .field-error')?.textContent).toBe("The formula is empty.");
    // Retour à la droite : plus d'erreur, graphique à jour, formule valide gardée.
    field(card, "curve_type").change("line");
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    expect(card.shadowRoot?.querySelectorAll("ha-alert")).toHaveLength(0);
    const chart = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart") as HTMLElement & { stale: boolean };
    expect(chart.stale).toBe(false);
    expect(card.shadowRoot?.querySelector(".stored-formula")?.textContent).toContain("2 - 0.1 * x");
    // Rien à enregistrer : on est revenu à l'état enregistré.
    expect(buttons(card)[1]?.disabled).toBe(true);
    // Et la formule revient si l'on choisit de nouveau la formule.
    field(card, "curve_type").change("formula");
    await settle(card);
    expect(field(card, "formula").value).toBe("2 - 0.1 * x");
  });

  it("un refus qui concerne un réglage caché s'affiche en haut, avec son nom", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = (message) =>
      (message["changes"] as Record<string, unknown>)["gap_1"] === 99
        ? { error: { code: "value_out_of_range", field: "gap_1", details: { value: 99, min: -30, max: 50 } } }
        : makePreview();
    field(card, "gap_1").change(99);
    field(card, "curve_type").change("formula");
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const alerts = [...(card.shadowRoot?.querySelectorAll("ha-alert") ?? [])].map((a) => a.textContent);
    expect(alerts).toContain("Point 1: Gap: The value must be between -30 and 50.");
  });

  it("un champ vidé puis caché ne bloque pas l'enregistrement", async () => {
    const { card } = await renderCentral();
    field(card, "gap_1").change(undefined);
    await settle(card);
    expect(buttons(card)[1]?.disabled).toBe(true);
    field(card, "curve_type").change("formula");
    await settle(card);
    expect(buttons(card)[1]?.disabled).toBe(false);
  });

  it("un champ vidé bloque l'enregistrement", async () => {
    const { card } = await renderCentral();
    field(card, "hysteresis").change(undefined);
    await settle(card);
    expect(card.shadowRoot?.querySelector('[data-key="hysteresis"] .field-error')?.textContent).toBe("A value is required.");
    expect(buttons(card)[1]?.disabled).toBe(true);
    // Annuler les modifications : tout revient.
    buttons(card)[0]?.click();
    await settle(card);
    expect(field(card, "hysteresis").value).toBe(0.1);
  });

  it("lecture seule pour un utilisateur qui n'est pas administrateur", async () => {
    const { card } = await renderCentral({ isAdmin: false });
    expect(field(card, "gap_1").disabled).toBe(true);
    expect(buttons(card)).toHaveLength(0);
    expect(card.shadowRoot?.textContent).toContain("Only an administrator");
  });

  it("plugin déchargé : un message et Réessayer", async () => {
    const { hass } = makeHass();
    hass.setWebSocketHandler(() => {
      throw { code: "not_loaded", message: "" };
    });
    const card = document.createElement("vtherm-setpoint-curve-central") as CentralCurveCard;
    Object.assign(card, { hass });
    document.body.append(card);
    await settle(card);
    expect(card.shadowRoot?.textContent).toContain("is not loaded");
  });

  it("relit l'état quand une entité du plugin change ailleurs", async () => {
    const { card, hass, plugin } = await renderCentral();
    const count = plugin.messages.length;
    hass.setState("switch.salon_curve_use_central", "off");
    Object.assign(card, { hass: { ...hass } });
    await wait(500);
    expect(plugin.messages.slice(count).map((m) => m["type"])).toContain("vtherm_setpoint_curve/get");
  });
});

describe("calcul et correction intérieure", () => {
  it("la configuration centrale montre le calcul de chaque thermostat, valeur arrondie comprise", async () => {
    const { card } = await renderCentral();
    const rows = [...(card.shadowRoot?.querySelectorAll("tbody tr") ?? [])].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim()),
    );
    expect(rows).toEqual([["Salon", "9.5", "1.05", "1", "1.05", "16.45", "16.5"]]);
    const legend = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart")?.shadowRoot?.querySelector(".legend")?.textContent ?? "";
    expect(legend).toContain("Salon: gap 9.5 °C → shift 1.05 °C → 16.45 °C → rounded and sent: 16.5 °C");
  });

  it("correction intérieure : l'exemple chiffré et le graphique du facteur", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = () =>
      makePreview({
        markers: [
          { uid: THERMOSTAT_ID, name: "Salon", enabled: true, gap: 9.5, mode: "heat", setpoint: 18.5, outdoor: 9, indoor: 17.1,
            requested: 18.5, offset: 1.05, factor: 0.3, final_offset: 0.315, unrounded: 18.185, sent: 18, held: false },
        ],
      });
    field(card, "indoor_enabled").change(true);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const text = card.shadowRoot?.textContent ?? "";
    expect(text).toContain(
      "Salon: setpoint 18.5 °C, room 17.1 °C → indoor gap (setpoint − room) = 1.4 °C → factor 1 − 1 × 1.4 = -0.4, kept between 0 and 2: 0.3 → shift 1.05 × 0.3 = 0.32 °C",
    );
    const charts = [...(card.shadowRoot?.querySelectorAll("vtherm-setpoint-curve-chart") ?? [])] as (HTMLElement & {
      model: { markers: { gap: number; offset: number }[]; maxOffset: number };
    })[];
    expect(charts).toHaveLength(2);
    expect(charts[1]?.model.markers[0]).toMatchObject({ gap: 1.4, offset: 0.3 });
    expect(charts[1]?.model.maxOffset).toBe(2);
    // Sur le graphique principal : la courbe en pointillé du thermostat.
    await settle(charts[0] as unknown as { updateComplete: Promise<unknown> });
    expect(charts[0]?.shadowRoot?.querySelectorAll("path.dashed").length).toBeGreaterThan(0);
  });
});

describe("réglages d'un thermostat", () => {
  it("suit les réglages centraux : résumé, graphique en lecture seule", async () => {
    const { card, plugin } = await renderThermostat();
    expect(plugin.messages[1]).toMatchObject({ type: "vtherm_setpoint_curve/preview", target: THERMOSTAT_ID });
    const text = card.shadowRoot?.textContent ?? "";
    expect(text).toContain("This thermostat uses the central settings");
    expect(text).toContain("Setpoint 17.5 °C, outdoor 8 °C → gap 9.5 °C → shift 1.05 °C → 16.45 °C → rounded and sent: 16.5 °C");
    expect(card.shadowRoot?.querySelector('[data-key="gap_1"]')).toBeNull();
    const chart = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart") as HTMLElement & { editable: boolean };
    expect(chart.editable).toBe(false);
  });

  it("plusieurs climatiseurs qui ne reçoivent pas la même valeur", async () => {
    const { hass, plugin } = makeHass();
    const snapshot = makeSnapshot();
    const salon = snapshot.thermostats[THERMOSTAT_ID]!;
    plugin.snapshot = {
      ...snapshot,
      thermostats: {
        [THERMOSTAT_ID]: {
          ...salon,
          diagnostic: {
            ...salon.diagnostic,
            attributes: { ...salon.diagnostic.attributes, sent_per_device: { "climate.a": 16.5, "climate.b": 17 } },
          },
        },
      },
    };
    hass.setState("climate.a", "heat", { friendly_name: "Clim A" });
    const card = document.createElement("vtherm-setpoint-curve-config") as ThermostatCurveCard;
    Object.assign(card, { hass, thermostatId: THERMOSTAT_ID });
    document.body.append(card);
    await settle(card);
    expect(card.shadowRoot?.textContent).toContain("Received by each air conditioner: Clim A 16.5 °C, climate.b 17 °C.");
  });

  it("quitter les réglages centraux montre l'éditeur, parti des réglages centraux", async () => {
    const { card, plugin } = await renderThermostat();
    plugin.snapshot = makeSnapshot(thermostatSettings({ use_central: true, gap_1: 3 }), { ...plugin.snapshot.central, gap_1: 12 });
    await (card as unknown as { _load(): Promise<void> })._load();
    await settle(card);
    field(card, "use_central").change(false);
    await settle(card);
    expect(field(card, "gap_1").value).toBe(12);
    buttons(card)[1]?.click();
    await settle(card);
    expect(plugin.messages.find((m) => m["type"] === "vtherm_setpoint_curve/save")).toMatchObject({
      target: THERMOSTAT_ID,
      changes: { use_central: false },
    });
  });

  it("passer à un autre thermostat oublie le brouillon du précédent", async () => {
    const { card, plugin } = await renderThermostat({ useCentral: false });
    field(card, "gap_1").change(12);
    await settle(card);
    expect(buttons(card)[1]?.disabled).toBe(false);
    const count = plugin.messages.length;
    Object.assign(card, { thermostatId: "autre" });
    await settle(card);
    expect(plugin.messages.slice(count).map((m) => m["type"])).toEqual([
      "vtherm_setpoint_curve/get",
      "vtherm_setpoint_curve/preview",
    ]);
    expect(plugin.messages.at(-1)).toMatchObject({ target: "autre", changes: {} });
    expect(card.shadowRoot?.textContent).toContain("not managed by the plugin");
    Object.assign(card, { thermostatId: THERMOSTAT_ID });
    await settle(card);
    expect(field(card, "gap_1").value).toBe(10);
  });

  it("thermostat inconnu du plugin", async () => {
    const { hass } = makeHass();
    const card = document.createElement("vtherm-setpoint-curve-config") as ThermostatCurveCard;
    Object.assign(card, { hass, thermostatId: "autre" });
    document.body.append(card);
    await settle(card);
    expect(card.shadowRoot?.textContent).toContain("not managed by the plugin");
  });
});

describe("widget", () => {
  it("montre la consigne envoyée et la courbe en petit", async () => {
    const { hass, plugin } = makeHass({ language: "fr" });
    const widget = document.createElement("vtherm-setpoint-curve-widget") as HTMLElement & { updateComplete: Promise<unknown> };
    Object.assign(widget, { hass, thermostatId: THERMOSTAT_ID });
    document.body.append(widget);
    await settle(widget);
    const text = widget.shadowRoot?.textContent ?? "";
    expect(plugin.messages).toEqual([{ type: "vtherm_setpoint_curve/preview", target: THERMOSTAT_ID, changes: {} }]);
    expect(widget.shadowRoot?.querySelector("vtherm-setpoint-curve-chart")).not.toBeNull();
    expect(text).toMatch(/16[.,]5/);
  });
});
