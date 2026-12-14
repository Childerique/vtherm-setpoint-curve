import { beforeAll, describe, expect, it } from "vitest";

import {
  SetpointCurveChart,
  describeMarker,
  describeShort,
  drawing,
  geometry,
  placeLabels,
  sameCurves,
  valueAt,
  yOf,
} from "../src/chart.js";
import type { ChartModel } from "../src/chart.js";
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

describe("graphique 0.8 : axe négatif, courbes superposées, noms", () => {
  const format = (value: number) => String(Math.round(value * 100) / 100);
  const model = (overrides: Partial<ChartModel> = {}): ChartModel => ({
    points: [
      [0, 2],
      [10, 1],
    ],
    range: [0, 10],
    maxOffset: 2,
    handles: [[5, 1.5]],
    markers: [],
    ...overrides,
  });

  it("description courte : écart et décalage final", () => {
    const simple = { uid: "a", name: "Salon", gap: 8.3, offset: 0.97 };
    const base = { ...simple, factor: 0.8, final_offset: 0.776, unrounded: 17.72, sent: 17.5 };
    expect(describeShort(base, format)).toBe("Salon: gap 8.3 °C → shift 0.78 °C");
    expect(describeShort(simple, format)).toBe("Salon: gap 8.3 °C → shift 0.97 °C");
    expect(describeShort({ ...simple, offset: null }, format)).toBe("Salon: gap 8.3 °C → no value");
    expect(describeShort({ ...base, enabled: false }, format)).toBe("Salon: gap 8.3 °C → shift 0.78 °C (curve off for this thermostat)");
  });

  it("graphique inversé : 0 en haut, les décalages vers le bas, aller-retour exact", () => {
    const g = geometry(model({ inverted: true }));
    expect(g.inverted).toBe(true);
    expect(yOf(g, 0)).toBe(g.top);
    expect(yOf(g, g.yMax)).toBe(g.bottom);
    const [gap, offset] = valueAt(g, 300, yOf(g, 1.25));
    expect(offset).toBeCloseTo(1.25);
    expect(gap).toBeGreaterThan(0);
    // Non inversé : comme avant.
    const normal = geometry(model());
    expect(yOf(normal, 0)).toBe(normal.bottom);
  });

  it("graphique inversé : graduations en négatif, flèche du haut = décalage plus petit", async () => {
    const chart = document.createElement("test-curve-chart") as SetpointCurveChart;
    Object.assign(chart, {
      editable: true,
      language: "en",
      limits: { gapMin: -30, gapMax: 50, offsetMax: 3, gapStep: 0.1, offsetStep: 0.05 },
      model: model({ inverted: true }),
    });
    document.body.append(chart);
    await settle(chart);
    const labels = [...(chart.shadowRoot?.querySelectorAll("text.label") ?? [])].map((label) => label.textContent?.trim());
    expect(labels).toContain("0");
    expect(labels).toContain("-1");
    expect(labels).not.toContain("1");
    expect(chart.shadowRoot?.textContent).toContain("hence the negative values");
    const changes: HandleChange[] = [];
    chart.addEventListener("handle-change", (event) => changes.push((event as CustomEvent<HandleChange>).detail));
    chart.shadowRoot?.querySelector(".handle-zone")?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(changes).toEqual([{ index: 0, gap: 5, offset: 1.45 }]);
  });

  it("correction intérieure : une courbe par thermostat, même avec un facteur de 1", () => {
    const markers = [
      { uid: "a", name: "A", gap: 5, offset: 1.5, factor: 0.5, final_offset: 0.75, enabled: true },
      { uid: "b", name: "B", gap: 5, offset: 1.5, factor: 1, final_offset: 1.5, enabled: true },
      { uid: "c", name: "C", gap: 5, offset: 1.5, factor: 1, final_offset: 1.5, enabled: false },
    ];
    const { curves } = drawing(model({ markers, thermostatCurves: true }));
    expect(curves.map((curve) => [curve.key, curve.dashed])).toEqual([
      ["curve", false],
      ["t:a", true],
      ["t:b", true],
    ]);
    // B suit exactement la courbe : on la dessine quand même (elle ne disparaît plus).
    expect(curves[2]?.points).toEqual(model().points);
  });

  it("dit quelles courbes ont le même tracé", () => {
    const markers = [
      { uid: "a", name: "A", gap: 5, offset: 1.5, factor: 1, final_offset: 1.5, enabled: true },
      { uid: "b", name: "B", gap: 5, offset: 1.5, factor: 0.5, final_offset: 0.75, enabled: true },
      { uid: "c", name: "C", gap: 5, offset: 1.5, factor: 0.5, final_offset: 0.75, enabled: true },
      { uid: "d", name: "D", gap: 5, offset: 1.5, factor: 0.8, final_offset: 1.2, enabled: true },
    ];
    const { curves } = drawing(model({ markers, thermostatCurves: true }));
    expect(sameCurves(curves).map((group) => group.map((curve) => curve.key))).toEqual([
      ["curve", "t:a"],
      ["t:b", "t:c"],
    ]);
  });

  it("la courbe passe par-dessus ; la masquer laisse voir celles du dessous", async () => {
    window.localStorage.clear();
    const markers = [
      { uid: "a", name: "A", gap: 5, offset: 1.5, factor: 1, final_offset: 1.5, enabled: true },
      { uid: "b", name: "B", gap: 5, offset: 1.5, factor: 1, final_offset: 1.5, enabled: true },
    ];
    const chart = document.createElement("test-curve-chart") as SetpointCurveChart;
    Object.assign(chart, { language: "en", storageKey: "overlap", model: model({ markers, thermostatCurves: true }) });
    document.body.append(chart);
    await settle(chart);
    const paths = () => [...(chart.shadowRoot?.querySelectorAll("path") ?? [])].map((path) => path.getAttribute("class"));
    // Les pointillés d'abord, la courbe en dernier (par-dessus), sans alternance de couleurs.
    expect(paths()).toEqual(["dashed", "dashed", "curve"]);
    expect(chart.shadowRoot?.querySelector("path.dashed")?.getAttribute("style")).toBe("stroke: var(--accent-color, #ff9800)");
    const note = () => [...(chart.shadowRoot?.querySelectorAll(".note") ?? [])].map((p) => p.textContent?.trim()).join(" | ");
    expect(note()).toContain("Same line, one hidden under the other: Curve and A and B.");
    // Masquer la courbe principale : A et B restent ; masquer A : B reste.
    const chips = [...(chart.shadowRoot?.querySelectorAll(".chip") ?? [])] as HTMLButtonElement[];
    chips.find((chip) => chip.textContent?.trim() === "Curve")?.click();
    await settle(chart);
    expect(paths()).toEqual(["dashed", "dashed"]);
    expect(note()).toContain("Same line, one hidden under the other: A and B.");
    chips.find((chip) => chip.textContent?.trim() === "A")?.click();
    await settle(chart);
    expect(paths()).toEqual(["dashed"]);
    expect(note()).not.toContain("Same line");
  });

  it("les noms ne se chevauchent pas, même pour des points au même endroit", () => {
    const g = geometry(model(), false, 800);
    const places = placeLabels(g, [
      { x: 300, y: 150, text: "Salon" },
      { x: 300, y: 150, text: "Bureau" },
      { x: 302, y: 152, text: "Chambre" },
      { x: g.right - 5, y: 100, text: "Cuisine" },
    ]);
    const boxes = places.map((place, index) => {
      const width = ["Salon", "Bureau", "Chambre", "Cuisine"][index]!.length * 6.8;
      const left = place.anchor === "end" ? place.x - width : place.x;
      return { left, right: left + width, top: place.y - 11, bottom: place.y + 3 };
    });
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const overlap = a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        expect(overlap, `${i} et ${j}`).toBe(false);
      }
    }
    // Près du bord droit, le nom passe à gauche du point.
    expect(places[3]?.anchor).toBe("end");
    // Dans le cadre du dessin.
    expect(boxes.every((box) => box.top >= 0 && box.bottom <= g.height)).toBe(true);
  });
});
