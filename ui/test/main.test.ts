import { describe, expect, it } from "vitest";
import { createFakeHost } from "@vtherm/dashboard-sdk/testing";

import { THERMOSTAT_ID, makeHass } from "./helpers.js";

// Le module se déclare au tableau de bord dès son chargement : le faux
// tableau de bord doit donc être en place avant.
const host = createFakeHost();
host.install();
await import("../src/main.js");

describe("déclaration au tableau de bord", () => {
  it("est valide et se place sans problème", () => {
    // Le faux tableau de bord n'a pas les rubriques natives : seules ces
    // alertes-là sont attendues (les nôtres vont alors à la fin).
    expect(host.issues().filter((issue) => issue.code !== "target_missing")).toEqual([]);
    expect(host.resolved("general_config").map((entry) => entry.id)).toContain("vtherm_setpoint_curve.general.main");
    expect(host.resolved("global_page").map((entry) => entry.id)).not.toContain("vtherm_setpoint_curve.page.curves");
    expect(host.resolved("thermostat_config").map((entry) => entry.id)).toContain("vtherm_setpoint_curve.tab.main");
  });

  it("n'apparaît que pour un VTherm over_climate géré par le plugin", () => {
    const { hass } = makeHass();
    const entries = host.resolved("thermostat_config");
    const context = { hass, thermostatId: THERMOSTAT_ID, values: {}, centralValues: {} };
    expect(host.visible(entries, { ...context, thermostatType: "over_climate" })).toHaveLength(1);
    expect(host.visible(entries, { ...context, thermostatType: "over_switch" })).toHaveLength(0);
    expect(host.visible(entries, { ...context, thermostatId: "autre", thermostatType: "over_climate" })).toHaveLength(0);
    const widgets = host.resolved("thermostat_widget");
    expect(host.visible(widgets, { ...context, thermostatType: "over_climate" })).toHaveLength(1);
  });

  it("donne son statut au menu", () => {
    const entry = host.resolved("thermostat_config")[0];
    expect(entry).toBeDefined();
    if (entry === undefined) return;
    const context = { thermostatId: THERMOSTAT_ID, thermostatType: "over_climate" as const, values: {}, centralValues: {} };
    expect(host.status(entry, { ...context, hass: makeHass().hass })).toEqual({ kind: "inherited" });
    expect(host.status(entry, { ...context, hass: makeHass({ enabled: false }).hass })).toEqual({ kind: "off" });
    expect(host.statusErrors()).toEqual([]);
  });
});
