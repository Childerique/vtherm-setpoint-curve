import { beforeAll, describe, expect, it } from "vitest";

import { SetpointCurveChart } from "../src/chart.js";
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
