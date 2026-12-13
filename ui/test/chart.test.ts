import { beforeAll, describe, expect, it } from "vitest";

import { SetpointCurveChart, describeMarker, drawing } from "../src/chart.js";
import type { HandleChange } from "../src/chart.js";
import { settle } from "./helpers.js";

beforeAll(() => {
  if (customElements.get("test-curve-chart") === undefined) {
    customElements.define("test-curve-chart", SetpointCurveChart);
  }
});

function makeChart(editable: boolean): SetpointCurveChart {
  const chart = document.createElement("test-curve-chart") as SetpointCurveChart;
  Object.assign(chart, {
    editable,
    language: "fr",
    limits: { gapMin: -30, gapMax: 50, offsetMax: 3, gapStep: 0.1, offsetStep: 0.05 },
    model: {
      points: [
        [-5, 2.5],
        [30, 0],
      ],
      range: [-5, 30],
      maxOffset: 3,
      handles: [
        [10, 1],
        [15, 0.5],
      ],
      markers: [{ uid: "a", name: "Salon", gap: 9.5, offset: 1.05 }],
    },
  });
  document.body.append(chart);
  return chart;
}

describe("graphique", () => {
  it("dessine la courbe, les points, le maximum et la légende", async () => {
    const chart = makeChart(false);
    await settle(chart);
    const root = chart.shadowRoot;
    expect(root?.querySelectorAll("path.curve")).toHaveLength(1);
    expect(root?.querySelectorAll("circle.handle")).toHaveLength(2);
    expect(root?.querySelector("line.max")).not.toBeNull();
    expect(root?.querySelector(".legend")?.textContent).toContain("Salon: gap 9,5 °C → shift 1,05 °C");
    // Lecture seule : les points ne se prennent pas au clavier.
    expect(root?.querySelector(".handle-zone[tabindex]")).toBeNull();
  });

  it("les flèches du clavier déplacent un point, dans les bornes", async () => {
    const chart = makeChart(true);
    await settle(chart);
    const changes: HandleChange[] = [];
    chart.addEventListener("handle-change", (event) => changes.push((event as CustomEvent<HandleChange>).detail));
    const zone = chart.shadowRoot?.querySelectorAll(".handle-zone")[1];
    zone?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    zone?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", shiftKey: true }));
    zone?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", shiftKey: true }));
    zone?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(changes).toEqual([
      { index: 1, gap: 15.1, offset: 0.5 },
      { index: 1, gap: 15, offset: 1 },
      { index: 1, gap: 15, offset: 0 },
    ]);
  });
});

describe("graphique : descriptions, pointillés et légende", () => {
  const format = (value: number) => String(Math.round(value * 100) / 100);

  it("décrit chaque thermostat avec la valeur arrondie envoyée", () => {
    const base = { uid: "a", name: "Salon", gap: 9.5, offset: 1.05 };
    expect(describeMarker(base, format)).toBe("Salon: gap 9.5 °C → shift 1.05 °C");
    expect(describeMarker({ ...base, factor: 1, final_offset: 1.05, unrounded: 16.45, sent: 16.5, enabled: true }, format)).toBe(
      "Salon: gap 9.5 °C → shift 1.05 °C → 16.45 °C → rounded and sent: 16.5 °C",
    );
    expect(
      describeMarker({ ...base, factor: 0.3, final_offset: 0.315, unrounded: 17.185, sent: 17, held: true, enabled: true }, format),
    ).toBe("Salon: gap 9.5 °C → shift 1.05 × 0.3 = 0.32 °C → 17.18 °C → rounded and sent: 17 °C (kept by the rounding hysteresis)");
    expect(describeMarker({ ...base, enabled: false, sent: null }, format)).toBe("Salon: gap 9.5 °C → shift 1.05 °C (curve off for this thermostat)");
  });

  it("ajoute une courbe en pointillé quand le facteur intérieur change le décalage", () => {
    const model = {
      points: [[0, 2], [10, 1]] as [number, number][],
      range: [0, 10] as [number, number],
      maxOffset: 10,
      handles: [],
      markers: [
        { uid: "a", name: "A", gap: 5, offset: 1.5, factor: 0.5, final_offset: 0.75, enabled: true },
        { uid: "b", name: "B", gap: 5, offset: 1.5, factor: 1, final_offset: 1.5, enabled: true },
      ],
    };
    const { curves, markers } = drawing(model);
    expect(curves.map((curve) => [curve.key, curve.dashed])).toEqual([
      ["curve", false],
      ["t:a", true],
    ]);
    expect(curves[1]?.points).toEqual([[0, 1], [10, 0.5]]);
    expect(markers.map((marker) => marker.y)).toEqual([0.75, 1.5]);
    expect(markers[0]?.color).not.toBe(markers[1]?.color);
  });

  it("la légende masque un élément et le retient", async () => {
    window.localStorage.clear();
    const chart = makeChart(false);
    chart.storageKey = "test";
    await settle(chart);
    const chips = [...(chart.shadowRoot?.querySelectorAll(".chip") ?? [])] as HTMLButtonElement[];
    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(["Curve", "Points", "Maximum shift", "Salon"]);
    chips[0]?.click();
    await settle(chart);
    expect(chart.shadowRoot?.querySelectorAll("path.curve")).toHaveLength(0);
    expect(JSON.parse(window.localStorage.getItem("vtherm-setpoint-curve:test") ?? "[]")).toEqual(["curve"]);
    // Un autre graphique avec la même clé reprend le choix.
    const other = makeChart(false);
    other.storageKey = "test";
    await settle(other);
    expect(other.shadowRoot?.querySelectorAll("path.curve")).toHaveLength(0);
  });
});
