import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createFakeHost, defineHaControlMocks } from "@vtherm/dashboard-sdk/testing";
import type { MockHaElement } from "@vtherm/dashboard-sdk/testing";

import type { CentralCurveCard, ThermostatCurveCard } from "../src/cards.js";
import { PREVIEW_DELAY_MS } from "../src/editor.js";
import { THERMOSTAT_ID, makeHass, makeIndoorPreview, makePreview, makeSnapshot, settle, thermostatSettings } from "./helpers.js";
import { useTemperatureUnit } from "../src/translations.js";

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
  it("la configuration centrale commence par le tableau résumé de chaque thermostat", async () => {
    const { card } = await renderCentral();
    const table = card.shadowRoot?.querySelector("table.summary-table");
    expect(table).not.toBeNull();
    // Le tableau est avant les graphiques.
    const chart = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart");
    expect(table!.compareDocumentPosition(chart!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const rows = [...(table?.querySelectorAll("tbody tr") ?? [])].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim()),
    );
    // Correction intérieure éteinte : pas de colonnes écart intérieur et facteur.
    // Décalages signés : − retiré de la consigne en chauffage.
    // Dernière colonne : la température de pièce envoyée (la réelle en mode consigne).
    expect(rows).toEqual([["Salon", "17.5", "17.5", "8", "9.5", "−1.05", "−1.05", "16.45", "16.5", "17.5"]]);
    // Sous le graphique, la description courte.
    const legend = card.shadowRoot?.querySelector("vtherm-setpoint-curve-chart")?.shadowRoot?.querySelector(".legend")?.textContent ?? "";
    expect(legend).toContain("Salon: gap 9.5 °C → shift 1.05 °C");
    expect(legend).not.toContain("rounded");
  });

  it("le tableau : climatisation (+), valeur gardée par l'hystérésis, courbe éteinte", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = () =>
      makePreview({
        markers: [
          { uid: THERMOSTAT_ID, name: "Salon", enabled: true, gap: 6, mode: "cool", setpoint: 25, outdoor: 31, indoor: 26,
            indoor_gap: 1, requested: 25, offset: 1.2, factor: 1, final_offset: 1.2, unrounded: 26.2, sent: 26, held: true },
          { uid: "b", name: "Chambre", enabled: false, gap: 9.5, mode: "heat", setpoint: 19, outdoor: 9.5, indoor: null,
            requested: 19, offset: 1, factor: 1, final_offset: 1, unrounded: 18, sent: null, held: false },
        ],
      });
    field(card, "hysteresis").change(0.2);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const rows = [...(card.shadowRoot?.querySelectorAll("table.summary-table tbody tr") ?? [])].map((row) =>
      [...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim()),
    );
    // Plugin plus ancien que la 0.9 : pas de température de pièce envoyée.
    expect(rows[0]).toEqual(["Salon", "25", "26", "31", "6", "+1.2", "+1.2", "26.2", "26*", "—"]);
    expect(rows[1]).toEqual(["Chambre", "19", "—", "9.5", "9.5", "−1", "−1", "18", "off", "—"]);
    expect(card.shadowRoot?.querySelector(".table-note")?.textContent).toContain("* kept by the rounding hysteresis");
  });

  it("correction intérieure : colonnes en plus, graphique du facteur calculé par le plugin, sous le premier", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = () =>
      makePreview({
        markers: [
          { uid: THERMOSTAT_ID, name: "Salon", enabled: true, gap: 9.5, mode: "heat", setpoint: 18.5, outdoor: 9, indoor: 17.1,
            indoor_gap: 1.4, requested: 18.5, offset: 1.05, factor: 0.3, final_offset: 0.315, unrounded: 18.185, sent: 18, held: false },
        ],
        indoor: { ...makeIndoorPreview(1, 0, 2), curve_type: "logistic" },
      });
    field(card, "indoor_enabled").change(true);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const row = [...(card.shadowRoot?.querySelectorAll("table.summary-table tbody td") ?? [])].map((cell) => cell.textContent?.trim());
    expect(row).toEqual(["Salon", "18.5", "17.1", "9", "9.5", "−1.05", "1.4", "0.3", "−0.32", "18.19", "18", "—"]);
    // L'ancien bloc d'explication a disparu.
    expect(card.shadowRoot?.textContent).not.toContain("kept between 0 and 2: 0.3");
    const charts = [...(card.shadowRoot?.querySelectorAll("vtherm-setpoint-curve-chart") ?? [])] as (HTMLElement & {
      model: { markers: { gap: number; offset: number }[]; maxOffset: number; points: unknown[]; inverted?: boolean };
    })[];
    expect(charts).toHaveLength(2);
    // Chaque graphique dans son panneau, au-dessus de ses réglages.
    const outdoor = card.shadowRoot?.querySelector('[data-panel="outdoor"]');
    const indoorPanel = card.shadowRoot?.querySelector('[data-panel="indoor"]');
    expect(outdoor?.contains(charts[0]!)).toBe(true);
    expect(indoorPanel?.contains(charts[1]!)).toBe(true);
    const outdoorSettings = outdoor?.querySelector(".panel-settings");
    expect(charts[0]!.compareDocumentPosition(outdoorSettings!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(charts[0]?.model.inverted).toBe(true);
    expect(charts[1]?.model.inverted).not.toBe(true);
    expect(charts[1]?.model.markers[0]).toMatchObject({ gap: 1.4, offset: 0.3 });
    expect(charts[1]?.model.maxOffset).toBe(2);
    // La courbe du facteur vient du plugin.
    expect(charts[1]?.model.points).toEqual(makeIndoorPreview(1, 0, 2).points);
    // Sur le graphique principal : la courbe en pointillé du thermostat.
    await settle(charts[0] as unknown as { updateComplete: Promise<unknown> });
    expect(charts[0]?.shadowRoot?.querySelectorAll("path.dashed").length).toBeGreaterThan(0);
    // Les réglages de chaque panneau : courbe extérieure, correction intérieure.
    expect(outdoor?.querySelector('.panel-settings [data-key="curve_type"]')).not.toBeNull();
    expect(indoorPanel?.querySelector('.panel-settings [data-key="indoor_curve_type"]')).not.toBeNull();
    expect(indoorPanel?.querySelector('.panel-settings [data-key="indoor_gain"]')).not.toBeNull();
  });

  it("facteur intérieur en formule : champ formule, sans gain, avec son aide", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = (message) => makePreview({ indoor: { ...makeIndoorPreview(), curve_type: "formula", formula: String((message["changes"] as Record<string, unknown>)["indoor_formula"] ?? "1 - 0.5 * x") } });
    field(card, "indoor_enabled").change(true);
    await settle(card);
    field(card, "indoor_curve_type").change("formula");
    await settle(card);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const indoorPanel = card.shadowRoot?.querySelector('[data-panel="indoor"]');
    expect(indoorPanel?.querySelector('[data-key="indoor_formula"]')).not.toBeNull();
    expect(indoorPanel?.querySelector('[data-key="indoor_gain"]')).toBeNull();
    expect(indoorPanel?.textContent).toContain("x = the indoor gap in °C");
    expect(indoorPanel?.textContent).toContain("1 - sigmoid(2 * (x - 1))");
    field(card, "indoor_formula").change("0.5");
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const last = plugin.messages.at(-1) as { changes: Record<string, unknown> };
    expect(last.changes).toMatchObject({ indoor_enabled: true, indoor_curve_type: "formula", indoor_formula: "0.5" });
  });

  it("une formule du facteur refusée s'affiche sous son champ", async () => {
    const { card, plugin } = await renderCentral();
    plugin.preview = (message) =>
      (message["changes"] as Record<string, unknown>)["indoor_formula"] === "1 -"
        ? { error: { code: "curve_formula_unexpected_end", field: "indoor_formula", details: { position: 4 } } }
        : makePreview();
    field(card, "indoor_enabled").change(true);
    await settle(card);
    field(card, "indoor_curve_type").change("formula");
    await settle(card);
    field(card, "indoor_formula").change("1 -");
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const error = card.shadowRoot?.querySelector('[data-key="indoor_formula"] .field-error');
    expect(error?.textContent).toBe("The formula stops too early (position 4).");
    // Pas sous la formule de la courbe extérieure.
    expect(card.shadowRoot?.querySelector('[data-key="formula"] .field-error')).toBeNull();
  });

  it("Home Assistant en °F : avertissement près de chaque formule, et mention dans l'aide", async () => {
    const { card } = await renderCentral();
    (card.hass as unknown as { config: Record<string, unknown> }).config = {
      ...(card.hass as unknown as { config: Record<string, unknown> }).config,
      unit_system: { temperature: "°F" },
    };
    field(card, "curve_type").change("formula");
    field(card, "indoor_enabled").change(true);
    await settle(card);
    field(card, "indoor_curve_type").change("formula");
    await settle(card);
    card.requestUpdate();
    await settle(card);
    const text = card.shadowRoot?.textContent ?? "";
    expect(text).toContain("Home Assistant uses °F, but the formula is written in °C: x is the gap in °C");
    expect(text).toContain("Home Assistant uses °F, but the formula is written in °C: x is the indoor gap in °C");
    expect(text).toContain("Formulas are always written in °C, even if Home Assistant uses °F");
    useTemperatureUnit(undefined);
  });

  it("en °C, ni avertissement ni mention des °F", async () => {
    const { card } = await renderCentral();
    field(card, "curve_type").change("formula");
    await settle(card);
    const text = card.shadowRoot?.textContent ?? "";
    expect(text).not.toContain("°F");
  });
});

describe("disposition : panneaux", () => {
  const panelButton = (card: HTMLElement, panel: string, className: string) =>
    card.shadowRoot?.querySelector(`[data-panel="${panel}"] .${className}`) as unknown as MockHaElement & { click(): void };

  it("agrandir un panneau et masquer ses réglages ; le navigateur le retient", async () => {
    window.localStorage.clear();
    const { card } = await renderCentral();
    const outdoor = () => card.shadowRoot?.querySelector('[data-panel="outdoor"]');
    expect(outdoor()?.classList.contains("wide")).toBe(false);
    expect(outdoor()?.querySelector(".panel-settings")).not.toBeNull();
    panelButton(card, "outdoor", "layout-wide").click();
    panelButton(card, "outdoor", "layout-settings").click();
    await settle(card);
    expect(outdoor()?.classList.contains("wide")).toBe(true);
    expect(outdoor()?.querySelector(".panel-settings")).toBeNull();
    // Le graphique reste.
    expect(outdoor()?.querySelector("vtherm-setpoint-curve-chart")).not.toBeNull();
    expect(JSON.parse(window.localStorage.getItem("vtherm-setpoint-curve:layout:central") ?? "{}")).toEqual({
      wide: ["outdoor"],
      hidden: ["outdoor"],
      open: [],
    });
    // Un autre écran des réglages centraux reprend la disposition.
    const { card: other } = await renderCentral();
    expect(other.shadowRoot?.querySelector('[data-panel="outdoor"]')?.classList.contains("wide")).toBe(true);
    expect(other.shadowRoot?.querySelector('[data-panel="outdoor"] .panel-settings')).toBeNull();
    window.localStorage.clear();
  });

  it("un refus sur un réglage masqué s'affiche en haut, avec son nom", async () => {
    window.localStorage.clear();
    const { card, plugin } = await renderCentral();
    plugin.preview = (message) =>
      (message["changes"] as Record<string, unknown>)["max_offset"] === 0.2
        ? { error: { code: "value_out_of_range", field: "max_offset", details: { value: 0.2, min: 0.5, max: 20 } } }
        : makePreview();
    field(card, "max_offset").change(0.2);
    panelButton(card, "outdoor", "layout-settings").click();
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    expect(card.shadowRoot?.querySelector(".card-content > ha-alert, .card-content > .plain-alert")?.textContent).toContain(
      "Maximum shift: The value must be between 0.5 and 20.",
    );
    window.localStorage.clear();
  });

  it("panneau intérieur agrandi puis correction éteinte : il revient en demi-largeur", async () => {
    window.localStorage.clear();
    const { card } = await renderCentral();
    field(card, "indoor_enabled").change(true);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    panelButton(card, "indoor", "layout-wide").click();
    await settle(card);
    const indoor = () => card.shadowRoot?.querySelector('[data-panel="indoor"]');
    expect(indoor()?.classList.contains("wide")).toBe(true);
    field(card, "indoor_enabled").change(false);
    await settle(card);
    expect(indoor()?.classList.contains("wide")).toBe(false);
    // Rallumée : agrandi comme avant (le choix est gardé).
    field(card, "indoor_enabled").change(true);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    expect(indoor()?.classList.contains("wide")).toBe(true);
    window.localStorage.clear();
  });

  it("correction intérieure éteinte : le panneau ne montre que son interrupteur", async () => {
    const { card } = await renderCentral();
    const indoor = card.shadowRoot?.querySelector('[data-panel="indoor"]');
    expect(indoor?.querySelector('[data-key="indoor_enabled"]')).not.toBeNull();
    expect(indoor?.querySelector("vtherm-setpoint-curve-chart")).toBeNull();
    expect(indoor?.querySelector(".layout-settings")).toBeNull();
    // L'interrupteur est dans la ligne du titre ; sans graphique, pas de bouton ↔.
    expect(indoor?.querySelector('.panel-head [data-key="indoor_enabled"]')).not.toBeNull();
    expect(indoor?.querySelector(".layout-wide")).toBeNull();
    // Le bouton ↔ du panneau extérieur est par-dessus son graphique.
    const outdoorTop = card.shadowRoot?.querySelector('[data-panel="outdoor"] .panel-top');
    expect(outdoorTop?.querySelector(".layout-wide")).not.toBeNull();
    expect(outdoorTop?.querySelector("vtherm-setpoint-curve-chart")).not.toBeNull();
  });
});

describe("réglages d'un thermostat", () => {
  it("suit les réglages centraux : résumé, graphique en lecture seule", async () => {
    const { card, plugin } = await renderThermostat();
    expect(plugin.messages[1]).toMatchObject({ type: "vtherm_setpoint_curve/preview", target: THERMOSTAT_ID });
    const text = card.shadowRoot?.textContent ?? "";
    expect(text).toContain("This thermostat uses the central settings");
    expect(text).toContain("Sent to the air conditioner: 16.5 °C");
    // Le tableau résumé du thermostat, en tête.
    const row = [...(card.shadowRoot?.querySelectorAll("table.summary-table tbody td") ?? [])].map((cell) => cell.textContent?.trim());
    expect(row).toEqual(["Salon", "17.5", "17.5", "8", "9.5", "−1.05", "−1.05", "16.45", "16.5", "17.5"]);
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

describe("paramètres avancés : décaler la consigne ou injecter une température (0.9)", () => {
  afterEach(() => window.localStorage.clear());

  const advanced = (card: HTMLElement) => card.shadowRoot?.querySelector('[data-section="advanced"]');

  it("fermés par défaut, sous les réglages ; ouverts, avec l'aide et le capteur à suivre ; le navigateur s'en souvient", async () => {
    window.localStorage.clear();
    const { card } = await renderThermostat();
    const section = advanced(card);
    expect(section?.textContent).toContain("Advanced settings");
    expect(section?.querySelector('[data-key="send_mode"]')).toBeNull();
    (section?.querySelector(".layout-advanced") as HTMLElement).click();
    await settle(card);
    const text = advanced(card)?.textContent ?? "";
    expect(text).toContain("subscribes to the sensor sensor.salon_curve_corrected_temperature");
    expect(advanced(card)?.querySelector("code")?.textContent).toBe("sensor.salon_curve_corrected_temperature");
    expect(text).toContain("Synchronize device temperature");
    expect(text).toContain("ESPHome: an interval block");
    expect(field(card, "send_mode").value).toBe("setpoint");
    expect(field(card, "temperature_targets").value).toEqual([]);
    expect(field(card, "temperature_keepalive").value).toBe(0);
    // Le sélecteur d'entités ne propose que number et input_number.
    expect(field(card, "temperature_targets").selector).toEqual({
      entity: { multiple: true, reorder: false, filter: [{ domain: ["number", "input_number"] }] },
    });
    expect(JSON.parse(window.localStorage.getItem("vtherm-setpoint-curve:layout:thermostat") ?? "{}")).toMatchObject({ open: ["advanced"] });
    const { card: other } = await renderThermostat();
    expect(advanced(other)?.querySelector('[data-key="send_mode"]')).not.toBeNull();
  });

  it("modifiables même quand le thermostat suit les réglages centraux, puis enregistrés", async () => {
    window.localStorage.setItem("vtherm-setpoint-curve:layout:thermostat", JSON.stringify({ open: ["advanced"] }));
    const { card, plugin } = await renderThermostat();
    field(card, "send_mode").change("temperature");
    field(card, "temperature_targets").change(["number.clim_salon_temp"]);
    field(card, "temperature_keepalive").change(5);
    await settle(card);
    expect((field(card, "send_mode") as unknown as { helper: string }).helper).toContain("The setpoint is not changed, so no hysteresis is needed");
    await wait(PREVIEW_DELAY_MS + 50);
    expect(plugin.messages.at(-1)).toMatchObject({
      type: "vtherm_setpoint_curve/preview",
      changes: { send_mode: "temperature", temperature_targets: ["number.clim_salon_temp"], temperature_keepalive: 5 },
    });
    // La même liste qu'enregistrée : plus rien à enregistrer.
    field(card, "temperature_targets").change([]);
    await settle(card);
    buttons(card)[1]?.click();
    await settle(card);
    expect(plugin.messages.find((m) => m["type"] === "vtherm_setpoint_curve/save")).toMatchObject({
      changes: { send_mode: "temperature", temperature_keepalive: 5 },
    });
    expect((plugin.messages.find((m) => m["type"] === "vtherm_setpoint_curve/save")?.["changes"] as object) ?? {}).not.toHaveProperty(
      "temperature_targets",
    );
  });

  it("une entité refusée : le message sous la liste, ou en haut quand la section est fermée", async () => {
    const { card, plugin } = await renderThermostat();
    plugin.preview = () => ({
      error: { code: "invalid_entity", field: "temperature_targets", details: { entity: "climate.salon", domains: "number, input_number" } },
    });
    (advanced(card)?.querySelector(".layout-advanced") as HTMLElement).click();
    await settle(card);
    field(card, "temperature_targets").change(["climate.salon"]);
    await wait(PREVIEW_DELAY_MS + 50);
    await settle(card);
    const message = "“climate.salon” is not a number, input_number entity.";
    expect(advanced(card)?.querySelector('[data-key="temperature_targets"] .field-error')?.textContent).toBe(message);
    (advanced(card)?.querySelector(".layout-advanced") as HTMLElement).click();
    await settle(card);
    expect(card.shadowRoot?.textContent).toContain(`Entities to update: ${message}`);
  });

  it("le tableau et « En ce moment » en mode température", async () => {
    const { card, hass, plugin } = await renderThermostat();
    const settings = thermostatSettings({ send_mode: "temperature" });
    const snapshot = makeSnapshot(settings);
    const thermostat = snapshot.thermostats[THERMOSTAT_ID]!;
    plugin.snapshot = {
      ...snapshot,
      thermostats: {
        [THERMOSTAT_ID]: {
          ...thermostat,
          diagnostic: { value: 17.5, attributes: { status: "temperature_mode", corrected_temperature: 18.6 } },
          injection: { value: 18.6, attributes: { status: "corrected", send_mode: "temperature", indoor_temperature: 17.5 } },
        },
      },
    };
    plugin.preview = () =>
      makePreview({
        markers: [
          { uid: THERMOSTAT_ID, name: "Salon", enabled: true, gap: 9.5, mode: "heat", setpoint: 17.5, outdoor: 8, indoor: 17.5,
            requested: 17.5, offset: 1.05, factor: 1, final_offset: 1.05, sent: 17.5, held: false, send_mode: "temperature", corrected: 18.55 },
        ],
      });
    // Le capteur change : l'écran relit l'état et la courbe.
    hass.setState("sensor.salon_curve_calculated_setpoint", "17.5", { status: "temperature_mode" });
    Object.assign(card, { hass: { ...hass } });
    await wait(500);
    await settle(card);
    const row = [...(card.shadowRoot?.querySelectorAll("table.summary-table tbody td") ?? [])].map((cell) => cell.textContent?.trim());
    // Chauffage, mode température : le décalage s'ajoute à la pièce (+), la consigne reste celle de VT.
    expect(row).toEqual(["Salon", "17.5", "17.5", "8", "9.5", "+1.05", "+1.05", "—", "17.5", "18.55"]);
    expect(card.shadowRoot?.querySelector(".table-note")?.textContent).toContain("Temperature mode: the setpoint is not changed");
    const text = card.shadowRoot?.textContent ?? "";
    expect(text).toContain("Setpoint unchanged: the shift is applied to the room temperature sent");
    expect(text).toContain("Sent to the air conditioner: 17.5 °C");
    expect(text).toContain("Room temperature sent: 18.6 °C (real: 17.5 °C).");
  });
});

