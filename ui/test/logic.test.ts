import { describe, expect, it } from "vitest";
import { assertCompleteTranslations } from "@vtherm/dashboard-sdk/testing";

import { rejectionCode } from "../src/api.js";
import { curvePaths, geometry, niceStep, ticks, valueAt, xOf, yOf } from "../src/chart.js";
import type { ChartModel } from "../src/chart.js";
import { covered, pluginSignature, thermostatStatus } from "../src/entities.js";
import {
  editedValues,
  followsCentral,
  formatNumber,
  problemText,
  snap,
  statusText,
  updateDraft,
  warningText,
} from "../src/settings.js";
import { summaryOf } from "../src/editor.js";
import { toList } from "../src/controls.js";
import { t, translations, useTemperatureUnit } from "../src/translations.js";
import { CENTRAL_SETTINGS, THERMOSTAT_ID, makeHass, thermostatSettings } from "./helpers.js";

describe("traductions", () => {
  it("le français est complet", async () => {
    await assertCompleteTranslations(translations, ["fr"]);
  });
});

describe("brouillon", () => {
  const own = thermostatSettings({ use_central: false, gap_1: 8 });

  it("garde seulement les valeurs modifiées", () => {
    let draft = updateDraft(CENTRAL_SETTINGS, {}, { gap_1: 12 });
    expect(draft).toEqual({ gap_1: 12 });
    draft = updateDraft(CENTRAL_SETTINGS, draft, { gap_1: 10 });
    expect(draft).toEqual({});
    expect(editedValues(CENTRAL_SETTINGS, { offset_1: 2 })["offset_1"]).toBe(2);
  });

  it("un thermostat qui quitte les réglages centraux part d'une copie", () => {
    const saved = thermostatSettings({ use_central: true, gap_1: 3 });
    const central = { ...CENTRAL_SETTINGS, gap_1: 12 };
    const draft = updateDraft(saved, {}, { use_central: false }, central);
    expect(draft).toEqual({ use_central: false });
    expect(editedValues(saved, draft, central)["gap_1"]).toBe(12);
    // Une valeur égale à celle des réglages centraux n'est pas un changement.
    expect(updateDraft(saved, draft, { gap_1: 12 }, central)).toEqual({ use_central: false });
    expect(updateDraft(saved, draft, { gap_1: 13 }, central)).toEqual({ use_central: false, gap_1: 13 });
    // Il y revient : plus rien à enregistrer.
    expect(updateDraft(saved, { use_central: false, gap_1: 13 }, { use_central: true }, central)).toEqual({});
  });

  it("un thermostat qui suit les réglages centraux ne garde pas de réglages de courbe", () => {
    const saved = thermostatSettings({ use_central: true });
    expect(updateDraft(saved, {}, { gap_1: 4, enabled: false })).toEqual({ enabled: false });
    expect(followsCentral(saved, {})).toBe(true);
    expect(followsCentral(own, {})).toBe(false);
    expect(followsCentral(CENTRAL_SETTINGS, {})).toBe(false);
  });
});

describe("nombres et messages", () => {
  it("écrit les nombres dans la langue", () => {
    expect(formatNumber(1.05, "fr")).toBe("1,05");
    expect(formatNumber(1.05, "en")).toBe("1.05");
    expect(formatNumber(Number.NaN, "en")).toBe("—");
  });

  it("arrondit aux pas sans restes de calcul", () => {
    expect(snap(0.1 + 0.2, 0.05)).toBe(0.3);
    expect(snap(12.345, 0.1)).toBe(12.3);
    expect(snap(7, 0)).toBe(7);
  });

  it("traduit les refus du plugin", () => {
    expect(problemText({ code: "value_out_of_range", field: "gap_1", details: { value: 99, min: -30, max: 50 } }, "en")).toBe(
      "The value must be between -30 and 50.",
    );
    expect(
      problemText({ code: "curve_formula_decimal_comma", field: "formula", details: { position: 4, text: "," } }, "en"),
    ).toBe("Comma at position 4: write decimals with a point (0.5).");
    expect(problemText({ code: "curve_formula_bizarre", field: "formula", details: {} }, "en")).toBe("Incorrect formula.");
    expect(problemText({ code: "autre_chose", field: null, details: {} }, "en")).toBe("The change was refused.");
    expect(warningText({ code: "math_domain", position: null, text: null, gap: -2.5 }, "en")).toContain("-2.5 °C");
    expect(warningText({ code: "math_domain", position: null, text: null, gap: 1 }, "en", true)).toContain(
      "The factor formula cannot be computed for an indoor gap of 1 °C",
    );
    expect(warningText({ code: "unexpected_end", position: 3, text: null, gap: null }, "en", true)).toBe(
      "Incorrect formula: The formula stops too early (position 3).",
    );
    expect(statusText("no_outdoor_temperature")).toBe("No outdoor temperature");
    expect(statusText(undefined)).toBe("Unknown state");
  });
});

describe("graphique : placement", () => {
  const model: ChartModel = {
    points: [
      [-5, 2.5],
      [0, 2],
      [5, null],
      [10, 1],
      [30, 0],
    ],
    range: [-5, 30],
    maxOffset: 10,
    handles: [
      [10, 1],
      [15, 0.5],
    ],
    markers: [],
  };

  it("choisit des graduations rondes", () => {
    expect(niceStep(35, 8)).toBe(5);
    expect(niceStep(2.75, 4)).toBe(1);
    expect(niceStep(0, 4)).toBe(1);
    expect(ticks(-5, 30, 5)).toEqual([-5, 0, 5, 10, 15, 20, 25, 30]);
  });

  it("ne montre le maximum que s'il est proche de la courbe", () => {
    const far = geometry(model);
    expect(far.showMax).toBe(false);
    expect(far.yMax).toBe(3);
    const near = geometry({ ...model, maxOffset: 3 });
    expect(near.showMax).toBe(true);
    expect(near.yMax).toBeGreaterThanOrEqual(3);
  });

  it("place et retrouve les valeurs", () => {
    const g = geometry(model);
    expect(xOf(g, -5)).toBe(g.left);
    expect(yOf(g, 0)).toBe(g.bottom);
    const [gap, offset] = valueAt(g, xOf(g, 12.5), yOf(g, 1.2));
    expect(gap).toBeCloseTo(12.5);
    expect(offset).toBeCloseTo(1.2);
  });

  it("coupe la courbe là où la formule ne se calcule pas", () => {
    const paths = curvePaths(geometry(model), model.points);
    expect(paths).toHaveLength(2);
    expect(paths[0]?.startsWith("M")).toBe(true);
    expect(paths[0]?.split("L")).toHaveLength(2);
  });
});

describe("entités", () => {
  it("reconnaît un thermostat géré et son statut", () => {
    const { hass } = makeHass();
    expect(covered(hass, THERMOSTAT_ID)).toBe(true);
    expect(covered(hass, "autre")).toBe(false);
    expect(thermostatStatus(hass, THERMOSTAT_ID)).toEqual({ kind: "inherited" });
    expect(thermostatStatus(makeHass({ useCentral: false }).hass, THERMOSTAT_ID)).toEqual({ kind: "complete" });
    expect(thermostatStatus(makeHass({ enabled: false }).hass, THERMOSTAT_ID)).toEqual({ kind: "off" });
    expect(thermostatStatus(hass, "autre")).toBeUndefined();
  });

  it("l'empreinte change quand une entité du plugin change", () => {
    const { hass } = makeHass();
    const before = pluginSignature(hass);
    hass.setState("climate.salon", "cool");
    expect(pluginSignature(hass)).toBe(before);
    hass.setState("switch.salon_curve_use_central", "off");
    expect(pluginSignature(hass)).not.toBe(before);
  });
});

describe("refus de Home Assistant", () => {
  it("donne un code utilisable", () => {
    expect(rejectionCode({ code: "not_loaded", message: "" })).toBe("not_loaded");
    expect(rejectionCode({ code: "unknown_command", message: "" })).toBe("not_loaded");
    expect(rejectionCode(new Error("socket closed"))).toBe("connection");
    expect(rejectionCode(undefined)).toBe("connection");
  });
});

describe("unité des températures", () => {
  it("affiche °F quand Home Assistant est en °F, sauf pour les formules", () => {
    try {
      useTemperatureUnit({ config: { unit_system: { temperature: "°F" } } });
      expect(t("now.sent", { value: "61.5" })).toContain("61.5 °F");
      expect(t("chart.axis.gap")).not.toContain("°C");
      // Les formules s'écrivent toujours en °C.
      expect(t("help.variable")).toContain("°C");
      expect(t("example.clamp")).toContain("°C");
      // Le résumé des réglages centraux, construit en partie hors de t().
      const summary = summaryOf(CENTRAL_SETTINGS, String).join("\n");
      expect(summary).toContain("°F");
      expect(summary).not.toContain("°C");
      useTemperatureUnit({ config: { unit_system: { temperature: "°C" } } });
      expect(t("now.sent", { value: "16.5" })).toContain("16.5 °C");
      // Sans information : °C.
      useTemperatureUnit({ config: { unit_system: { temperature: "°F" } } });
      useTemperatureUnit(undefined);
      expect(t("now.sent", { value: "16.5" })).toContain("°C");
    } finally {
      useTemperatureUnit(undefined);
    }
  });
});

describe("résumé des réglages : correction intérieure", () => {
  it("donne le type de courbe du facteur, ou sa formule", () => {
    const line = summaryOf({ ...CENTRAL_SETTINGS, indoor_enabled: true }, String);
    expect(line.at(-1)).toBe("Indoor correction: Straight line, gain 1, factor between 0 and 2");
    const logistic = summaryOf({ ...CENTRAL_SETTINGS, indoor_enabled: true, indoor_curve_type: "logistic" }, String);
    expect(logistic.at(-1)).toBe("Indoor correction: S curve, gain 1, factor between 0 and 2");
    const formula = summaryOf({ ...CENTRAL_SETTINGS, indoor_enabled: true, indoor_curve_type: "formula", indoor_formula: "0.5" }, String);
    expect(formula.at(-1)).toBe("Indoor correction: formula 0.5, factor between 0 and 2");
    expect(summaryOf(CENTRAL_SETTINGS, String).at(-1)).toBe("Indoor correction: off");
  });
});

describe("mode d'action et entités de la température corrigée (0.9)", () => {
  it("restent propres au thermostat quand il suit ou quitte les réglages centraux", () => {
    const saved = thermostatSettings({ send_mode: "temperature", temperature_targets: ["number.a"], temperature_keepalive: 5 });
    const central = { ...CENTRAL_SETTINGS, gap_1: 12 };
    // Suivre les réglages centraux n'efface pas ces réglages du brouillon.
    expect(updateDraft(saved, {}, { send_mode: "setpoint" }, central)).toEqual({ send_mode: "setpoint" });
    // Quitter les réglages centraux : copie des centraux, avec ses réglages à lui.
    const values = editedValues(saved, { use_central: false }, central);
    expect(values["gap_1"]).toBe(12);
    expect(values["send_mode"]).toBe("temperature");
    expect(values["temperature_targets"]).toEqual(["number.a"]);
    expect(values["temperature_keepalive"]).toBe(5);
  });

  it("une liste revenue à la liste enregistrée sort du brouillon", () => {
    const saved = thermostatSettings({ temperature_targets: ["number.a", "number.b"] });
    expect(updateDraft(saved, {}, { temperature_targets: ["number.a", "number.b"] })).toEqual({});
    expect(updateDraft(saved, {}, { temperature_targets: ["number.b", "number.a"] })).toEqual({ temperature_targets: ["number.b", "number.a"] });
  });

  it("lit une liste d'entités saisie à la main", () => {
    expect(toList("number.a, input_number.b;number.c  ")).toEqual(["number.a", "input_number.b", "number.c"]);
    expect(toList(["number.a", "", 3, " number.b "])).toEqual(["number.a", "number.b"]);
    expect(toList(undefined)).toEqual([]);
  });

  it("traduit les nouveaux statuts et refus", () => {
    expect(statusText("temperature_mode")).toBe("Setpoint unchanged: the shift is applied to the room temperature sent");
    expect(problemText({ code: "too_many_entities", field: "temperature_targets", details: { max: 20 } }, "en")).toBe("At most 20 entities.");
  });
});

