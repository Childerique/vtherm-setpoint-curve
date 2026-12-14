/** Outils des tests : un faux Home Assistant avec les entités du plugin, et un faux plugin. */

import { createFakeHass } from "@vtherm/dashboard-sdk/testing";
import type { FakeHass } from "@vtherm/dashboard-sdk/testing";

import type { CurveSettings, Preview, Snapshot, ThermostatSettings } from "../src/api.js";

export const THERMOSTAT_ID = "entry_salon";
export const DEVICE_ID = "device_salon";

export const CENTRAL_SETTINGS: CurveSettings = {
  curve_type: "line",
  gap_1: 10,
  offset_1: 1,
  gap_2: 15,
  offset_2: 0.5,
  max_offset: 10,
  formula: "2 - 0.1 * x",
  hysteresis: 0.1,
  indoor_enabled: false,
  indoor_curve_type: "line",
  indoor_gain: 1,
  factor_min: 0,
  factor_max: 2,
  indoor_formula: "1 - 0.5 * x",
};

export function thermostatSettings(overrides: Partial<ThermostatSettings> = {}): ThermostatSettings {
  return {
    ...CENTRAL_SETTINGS,
    enabled: true,
    use_central: true,
    send_mode: "setpoint",
    temperature_targets: [],
    temperature_keepalive: 0,
    ...overrides,
  };
}

export function makeSnapshot(settings: ThermostatSettings = thermostatSettings(), central: CurveSettings = CENTRAL_SETTINGS): Snapshot {
  return {
    central,
    thermostats: {
      [THERMOSTAT_ID]: {
        name: "Salon",
        settings,
        effective: settings.use_central ? { ...settings, ...central, use_central: true } : settings,
        diagnostic: {
          value: 16.5,
          attributes: {
            status: "ok",
            vtherm_setpoint: 17.5,
            outdoor_temperature: 8,
            gap: 9.5,
            curve_offset: 1.05,
            indoor_factor: 1,
            offset: 1.05,
            unrounded_setpoint: 16.45,
            outdoor_source: "sensor",
            held_by_hysteresis: false,
          },
        },
        injection: {
          value: 17.5,
          attributes: { status: "setpoint_mode", send_mode: "setpoint", indoor_temperature: 17.5, target_entities: [], keepalive_minutes: 0 },
        },
        corrected_entity: "sensor.salon_curve_corrected_temperature",
      },
    },
    limits: {
      gap_1: { min: -30, max: 50, step: 0.1, unit: "°C" },
      offset_1: { min: 0, max: 20, step: 0.05, unit: "°C" },
      gap_2: { min: -30, max: 50, step: 0.1, unit: "°C" },
      offset_2: { min: 0, max: 20, step: 0.05, unit: "°C" },
      max_offset: { min: 0.1, max: 20, step: 0.1, unit: "°C" },
      hysteresis: { min: 0, max: 1, step: 0.05, unit: "°C" },
      indoor_gain: { min: 0, max: 5, step: 0.05, unit: "/°C" },
      factor_min: { min: 0, max: 1, step: 0.05, unit: null },
      factor_max: { min: 1, max: 5, step: 0.05, unit: null },
      temperature_keepalive: { min: 0, max: 1440, step: 1, unit: "min" },
    },
    curve_types: ["logistic", "line", "formula"],
    send_modes: ["setpoint", "temperature"],
    target_domains: ["number", "input_number"],
    formula_help: {
      variables: ["x"],
      constants: ["e", "pi"],
      functions: [
        { name: "abs", signature: "abs(x)" },
        { name: "max", signature: "max(a, b, …)" },
        { name: "nouvelle", signature: "nouvelle(x)" },
        { name: "si", signature: "si(condition, alors, sinon)" },
      ],
      operators: ["+", "-"],
      max_length: 255,
    },
    outdoor: { sensor: "sensor.outdoor", forced: null },
  };
}

/** La courbe du facteur intérieur telle que la calcule le plugin (droite 1 − gain × e). */
export function makeIndoorPreview(gain = 1, low = 0, high = 2): NonNullable<Preview["indoor"]> {
  const points: [number, number | null][] = [];
  for (let e = -5; e <= 5; e += 0.5) {
    points.push([e, Math.min(high, Math.max(low, 1 - gain * e))]);
  }
  return { points, range: [-5, 5], factor_min: low, factor_max: high, curve_type: "line", formula: "1 - 0.5 * x", warning: null };
}

export function makePreview(overrides: Partial<Preview> = {}): Preview {
  const points: [number, number | null][] = [];
  for (let gap = -8; gap <= 33; gap += 1) {
    points.push([gap, Math.min(10, Math.max(0, 2 - 0.1 * gap))]);
  }
  return {
    points,
    range: [-8, 33],
    max_offset: 10,
    curve_type: "line",
    formula: "2 - 0.1 * x",
    handles: [
      [10, 1],
      [15, 0.5],
    ],
    markers: [
      {
        uid: THERMOSTAT_ID,
        name: "Salon",
        enabled: true,
        gap: 9.5,
        mode: "heat",
        setpoint: 17.5,
        outdoor: 8,
        indoor: 17.5,
        indoor_gap: 0,
        requested: 17.5,
        offset: 1.05,
        factor: 1,
        final_offset: 1.05,
        unrounded: 16.45,
        sent: 16.5,
        held: false,
        send_mode: "setpoint",
        corrected: 17.5,
      },
    ],
    error: null,
    warning: null,
    indoor: makeIndoorPreview(),
    ...overrides,
  };
}

/** Ce que le faux plugin a reçu, et ce qu'il répond. */
export interface FakePlugin {
  readonly messages: Record<string, unknown>[];
  snapshot: Snapshot;
  preview: (message: Record<string, unknown>) => unknown;
  save: (message: Record<string, unknown>) => unknown;
}

/** Un faux hass : le VTherm « Salon » avec les entités du plugin, et un faux plugin derrière callWS. */
export function makeHass(
  options: { isAdmin?: boolean; useCentral?: boolean; enabled?: boolean; language?: string } = {},
): { hass: FakeHass; plugin: FakePlugin } {
  const hass = createFakeHass({ isAdmin: options.isAdmin ?? true, language: options.language ?? "en" });
  hass.setDevice({ id: DEVICE_ID, identifiers: [["versatile_thermostat", THERMOSTAT_ID]] });
  const entities: [string, string, string][] = [
    ["switch.salon_curve_enabled", "curve_enabled", options.enabled === false ? "off" : "on"],
    ["switch.salon_curve_use_central", "curve_use_central", options.useCentral === false ? "off" : "on"],
    ["sensor.salon_curve_calculated_setpoint", "curve_calculated_setpoint", "16.5"],
  ];
  for (const [entityId, key, state] of entities) {
    hass.setEntity({ entity_id: entityId, device_id: DEVICE_ID, platform: "vtherm_setpoint_curve", translation_key: key });
    hass.setState(
      entityId,
      state,
      key === "curve_calculated_setpoint" ? { status: "ok", gap: 9.5, offset: 1.05 } : {},
    );
  }
  hass.setEntity({ entity_id: "climate.salon", device_id: DEVICE_ID, platform: "versatile_thermostat" });
  hass.setState("climate.salon", "heat");

  const plugin: FakePlugin = {
    messages: [],
    snapshot: makeSnapshot(thermostatSettings({ use_central: options.useCentral ?? true })),
    preview: () => makePreview(),
    save: () => ({ ok: true, snapshot: plugin.snapshot }),
  };
  hass.setWebSocketHandler((message) => {
    plugin.messages.push({ ...message });
    switch (message["type"]) {
      case "vtherm_setpoint_curve/get":
        return plugin.snapshot;
      case "vtherm_setpoint_curve/preview":
        return plugin.preview(message);
      case "vtherm_setpoint_curve/save":
        return plugin.save(message);
      default:
        throw { code: "unknown_command", message: "?" };
    }
  });
  return { hass, plugin };
}

/** Laisse passer les promesses et les rendus en attente. */
export async function settle(element?: { updateComplete: Promise<unknown> }): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    if (element !== undefined) {
      await element.updateComplete;
    }
  }
}
