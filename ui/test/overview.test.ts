import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { createFakeHost, defineHaControlMocks } from "@vtherm/dashboard-sdk/testing";

import type { Preview } from "../src/api.js";
import { overviewModel } from "../src/overview.js";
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

function ownPreview(): Preview {
  return makePreview({
    range: [-10, 40],
    max_offset: 3,
    markers: [{ uid: "chambre", name: "Chambre", gap: 12, offset: 0.8, factor: 0.5, final_offset: 0.4, enabled: true, sent: 19.5 }],
  });
}

describe("vue d'ensemble", () => {
  it("superpose les réglages centraux et les réglages propres", () => {
    const snapshot = makeSnapshot();
    const model = overviewModel({ snapshot, central: makePreview(), own: { chambre: ownPreview() } });
    expect(model?.curves).toEqual([{ id: "chambre", label: "chambre", points: ownPreview().points }]);
    expect(model?.markers.map((marker) => [marker.uid, marker.curveId])).toEqual([
      [THERMOSTAT_ID, undefined],
      ["chambre", "chambre"],
    ]);
    expect(model?.range).toEqual([-10, 40]);
    expect(model?.maxOffset).toBe(10);
  });

  it("affiche la page avec le graphique et le tableau", async () => {
    const { hass, plugin } = makeHass();
    const snapshot = makeSnapshot();
    plugin.snapshot = {
      ...snapshot,
      thermostats: {
        ...snapshot.thermostats,
        chambre: { ...snapshot.thermostats[THERMOSTAT_ID]!, name: "Chambre", settings: thermostatSettings({ use_central: false }) },
      },
    };
    plugin.preview = (message) => (message["target"] === "chambre" ? ownPreview() : makePreview());
    const page = document.createElement("vtherm-setpoint-curve-overview") as HTMLElement & { updateComplete: Promise<unknown> };
    Object.assign(page, { hass });
    document.body.append(page);
    await settle(page);
    expect(plugin.messages.map((m) => [m["type"], m["target"]])).toEqual([
      ["vtherm_setpoint_curve/get", undefined],
      ["vtherm_setpoint_curve/preview", "central"],
      ["vtherm_setpoint_curve/preview", "chambre"],
    ]);
    const rows = [...(page.shadowRoot?.querySelectorAll("tbody tr") ?? [])].map((row) => row.querySelector("td")?.textContent);
    expect(rows).toEqual(["Salon", "Chambre"]);
    const chart = page.shadowRoot?.querySelector("vtherm-setpoint-curve-chart") as HTMLElement & { updateComplete: Promise<unknown> };
    await settle(chart);
    expect(chart.shadowRoot?.querySelectorAll("path.other").length).toBe(1);
    expect(chart.shadowRoot?.querySelectorAll("path.dashed").length).toBe(1);
  });
});
