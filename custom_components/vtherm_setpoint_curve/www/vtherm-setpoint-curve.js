/**
 * VTherm Setpoint Curve - VTherm dashboard screens. Licensed under the GNU GPL v3.
 * https://github.com/Childerique/vtherm-setpoint-curve
 *
 * Includes Lit (https://github.com/lit/lit): Copyright 2017 Google LLC, BSD-3-Clause.
 * Includes @vtherm/dashboard-sdk (https://github.com/bontiv/vtherm_dashboard): Apache-2.0.
 *   Versatile Thermostat Dashboard - Copyright 2026 Remi BONNET.
 *   This product includes software developed by Remi BONNET
 *   (https://github.com/bontiv/vtherm_dashboard), including the SDK @vtherm/dashboard-sdk.
 */
const Te = ["top_tab", "tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], Tt = [1, 2, 3, "full"], Mt = [1, 2, 3];
class Pt extends Error {
  /** The problems of the definition. */
  issues;
  /**
   * @param issues - The problems of the definition.
   */
  constructor(e) {
    super(`The plugin definition is not valid:
${e.map((t) => `  ${t.path}: ${t.message}`).join(`
`)}`), this.name = "UiPluginValidationError", this.issues = e;
  }
}
const Ot = ["top_tab", "tab_page", "global_page", "general_config", "thermostat_config"], Nt = ["tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], de = ["first", "last", "before", "after", "replace", "remove"], Rt = ["order", "priority", "position", "weight"];
function S(o) {
  return typeof o == "object" && o !== null && !Array.isArray(o);
}
function k(o) {
  return typeof o == "string" && o.trim() !== "";
}
function b(o) {
  return typeof o == "string" ? JSON.stringify(o) : String(o);
}
function qt(o, e, t) {
  if (!S(o))
    return t.push({ path: e, message: "The placement must be an object with one form: first, last, before, after, replace or remove" }), !1;
  const r = Object.keys(o), s = r.filter((d) => !de.includes(d));
  for (const d of s)
    t.push({ path: `${e}.${d}`, message: `Unknown placement form '${d}', expected one of ${de.join(", ")}. A numeric order is not supported` });
  const i = r.filter((d) => de.includes(d));
  if (i.length !== 1)
    return t.push({ path: e, message: `A placement has exactly one form, found ${i.length === 0 ? "none" : i.join(" and ")}` }), !1;
  const n = i[0], a = o[n];
  return (n === "first" || n === "last") && a !== !0 ? (t.push({ path: `${e}.${n}`, message: `The value of '${n}' must be true, got ${b(a)}` }), !1) : n !== "first" && n !== "last" && !k(a) ? (t.push({ path: `${e}.${n}`, message: `The value of '${n}' must be the identifier of a contribution, got ${b(a)}` }), !1) : s.length === 0;
}
function Me(o, e, t, r) {
  e in o && !k(o[e]) && r.push({ path: `${t}.${e}`, message: `'${e}' must be a non-empty string, got ${b(o[e])}` });
}
function he(o, e, t, r, s) {
  k(o[e]) || r.push({ path: `${t}.${e}`, message: `'${e}' is required: ${s}` });
}
const te = ["general_config", "thermostat_config"];
function Lt(o, e, t, r) {
  te.includes(o) ? e !== "component" && e !== "dashboard" && r.push({ path: t, message: `'save_actions' must be "component" or "dashboard", got ${b(e)}` }) : r.push({ path: t, message: `'save_actions' is only accepted by the contributions of ${te.join(" and ")}` });
}
function Pe(o, e, t, r, s) {
  te.includes(o) ? s !== void 0 && r.push({ path: `${t}.${e}`, message: s }) : r.push({ path: `${t}.${e}`, message: `'${e}' is only accepted by the contributions of ${te.join(" and ")}` });
}
const Oe = ["global_widget", "thermostat_widget"], Ne = ["columns", "rows"];
function Ut(o, e, t, r) {
  if (!Oe.includes(o)) {
    r.push({ path: t, message: `'size' is only accepted by the contributions of ${Oe.join(" and ")}` });
    return;
  }
  if (!S(e)) {
    r.push({ path: t, message: `'size' must be an object with 'columns' and 'rows', got ${b(e)}` });
    return;
  }
  for (const s of Object.keys(e).filter((i) => !Ne.includes(i)))
    r.push({ path: `${t}.${s}`, message: `Unknown key '${s}' of 'size', expected ${Ne.join(" or ")}` });
  "columns" in e && !Tt.includes(e.columns) && r.push({ path: `${t}.columns`, message: `'columns' must be 1, 2, 3 or "full", got ${b(e.columns)}` }), "rows" in e && !Mt.includes(e.rows) && r.push({ path: `${t}.rows`, message: `'rows' must be 1, 2 or 3, got ${b(e.rows)}` });
}
function Ft(o, e, t, r, s) {
  if (!S(t)) {
    s.push({ path: r, message: "A contribution must be an object" });
    return;
  }
  const i = `${o}.`, n = t.id;
  k(n) ? (!n.startsWith(i) || n.length === i.length) && s.push({ path: `${r}.id`, message: `The identifier ${b(n)} must start with the identifier of the plugin and a dot, followed by a name (${i}<name>)` }) : s.push({ path: `${r}.id`, message: "'id' is required and must be a non-empty string" });
  for (const d of Rt)
    d in t && s.push({ path: `${r}.${d}`, message: "A numeric order is not supported, declare the position with 'placement'" });
  let a = !1;
  return "placement" in t && (qt(t.placement, `${r}.placement`, s), a = S(t.placement) && "remove" in t.placement), "on_missing" in t && t.on_missing !== "last" && t.on_missing !== "skip" && s.push({ path: `${r}.on_missing`, message: `'on_missing' must be "last" or "skip", got ${b(t.on_missing)}` }), "visible" in t && typeof t.visible != "function" && s.push({ path: `${r}.visible`, message: "'visible' must be a function" }), a || (Ot.includes(e) && he(t, "title", r, s, "the key of the title in the translation catalog of the plugin"), Nt.includes(e) && he(t, "component", r, s, "the tag name of the custom element"), e === "tab_page" && he(t, "tab", r, s, "the identifier of the top tab where the entry is shown"), e === "top_tab" && "zone" in t && t.zone !== "start" && t.zone !== "end" && s.push({ path: `${r}.zone`, message: `'zone' must be "start" or "end", got ${b(t.zone)}` }), "save_actions" in t && Lt(e, t.save_actions, `${r}.save_actions`, s), "status" in t && Pe(e, "status", r, s, typeof t.status == "function" ? void 0 : "'status' must be a function"), "feature" in t && Pe(e, "feature", r, s, k(t.feature) ? void 0 : "'feature' must be a non-empty string: the key of the value that turns the feature on"), "size" in t && Ut(e, t.size, `${r}.size`, s), Me(t, "icon", r, s), Me(t, "group", r, s)), k(n) ? n : void 0;
}
function zt(o) {
  const e = [];
  if (!S(o))
    return [{ path: "definition", message: "The definition must be an object with an 'id' and 'contributions'" }];
  const t = o.id;
  k(t) || e.push({ path: "id", message: "'id' is required and must be a non-empty string" });
  const r = o.translations;
  (!S(r) || !S(r.english)) && e.push({ path: "translations", message: "'translations' is required and must be made with defineTranslations: a plugin needs at least an English catalog" });
  const s = o.contributions;
  if (!S(s))
    return e.push({ path: "contributions", message: "'contributions' is required and must be an object with the contributions by hook" }), e;
  for (const [i, n] of Object.entries(s)) {
    if (!Te.includes(i)) {
      e.push({ path: `contributions.${i}`, message: `Unknown hook '${i}', expected one of ${Te.join(", ")}` });
      continue;
    }
    if (!Array.isArray(n)) {
      e.push({ path: `contributions.${i}`, message: "The contributions of a hook must be a list" });
      continue;
    }
    const a = /* @__PURE__ */ new Map();
    n.forEach((d, c) => {
      const u = `contributions.${i}[${c}]`, f = Ft(k(t) ? t : "", i, d, u, e);
      if (f !== void 0) {
        const m = a.get(f);
        m !== void 0 ? e.push({ path: `${u}.id`, message: `The identifier ${b(f)} is already used by contributions.${i}[${m}]` }) : a.set(f, c);
      }
    });
  }
  return e;
}
function It(o) {
  const e = zt(o);
  if (e.length > 0)
    throw new Pt(e);
}
class jt extends Error {
  constructor() {
    super("The Versatile Thermostat dashboard was not found in this page: window.VThermUiPluginRegistry is missing. A plugin module must be loaded by the dashboard."), this.name = "DashboardNotFoundError";
  }
}
const Dt = "VThermUiPluginRegistry";
function Ht() {
  const o = globalThis[Dt];
  if (o === void 0)
    throw new jt();
  return o;
}
function Vt(o) {
  It(o), Ht().register(o);
}
function pe(o) {
  return o.trim().toLowerCase().replace(/_/g, "-");
}
function Re(o) {
  const e = pe(o), t = e.split("-")[0] ?? e;
  return [...new Set([e, t, "en"].filter((r) => r !== ""))];
}
function Wt(o) {
  return typeof o == "function";
}
function Kt(o) {
  const e = Object.keys(o), t = o.default, r = Object.prototype.toString.call(o) === "[object Module]" && "default" in o, s = e.length === 1 && e[0] === "default" && typeof t == "object" && t !== null && typeof t.other != "string";
  return r || s ? t : o;
}
function Gt(o, e, t) {
  const r = new Intl.PluralRules(e).select(t);
  return o[r] ?? o.other;
}
function Bt(o, e = {}) {
  const t = /* @__PURE__ */ new Map([["en", o]]), r = /* @__PURE__ */ new Map();
  for (const [c, u] of Object.entries(e))
    Wt(u) ? r.set(pe(c), u) : t.set(pe(c), u);
  const s = [], i = /* @__PURE__ */ new Set();
  let n = "en";
  const a = (c) => {
    const u = `${c.code}|${c.language}|${c.key}|${c.detail ?? ""}`;
    i.has(u) || (i.add(u), s.push(c));
  }, d = (c, u, f = {}) => {
    const m = Re(c);
    for (const g of m) {
      const _ = t.get(g)?.[u];
      if (_ === void 0)
        continue;
      g === "en" && m.some((x) => x !== "en" && t.has(x)) && a({ code: "fallback", language: c, key: u });
      let y;
      if (typeof _ == "string")
        y = _;
      else {
        const x = f.count;
        typeof x != "number" && a({ code: "missing_param", language: c, key: u, detail: "count" }), y = Gt(_, g, typeof x == "number" ? x : Number.NaN);
      }
      return y.replace(/\{(\w+)\}/g, (x, Ae) => {
        const Ee = f[Ae];
        return Ee === void 0 ? (a({ code: "missing_param", language: c, key: u, detail: Ae }), x) : String(Ee);
      });
    }
    return a({ code: "missing_key", language: c, key: u }), u;
  };
  return {
    english: o,
    catalogs: e,
    t: (c, u) => d(n, c, u),
    get language() {
      return n;
    },
    async setLanguage(c) {
      n = c, await Promise.all(Re(c).filter((u) => r.has(u) && !t.has(u)).map(async (u) => {
        try {
          const f = await r.get(u)();
          t.set(u, Kt(f));
        } catch (f) {
          r.delete(u), a({ code: "load_failed", language: u, key: "", detail: f instanceof Error ? f.message : String(f) });
        }
      }));
    },
    resolve: d,
    get warnings() {
      return s;
    }
  };
}
const qe = {
  features: "core:features"
}, Yt = "versatile_thermostat", Le = Object.freeze({ deviceId: void 0, entities: Object.freeze([]), climate: void 0, byKey: Object.freeze({}) });
function Zt(o, e) {
  const t = o.devices, r = o.entities;
  if (t === void 0 || r === void 0 || typeof e != "string" || e === "")
    return Le;
  const s = Object.values(t).find((d) => (d.identifiers ?? []).some((c) => c[0] === Yt && c[1] === e));
  if (s === void 0)
    return Le;
  const i = [], n = {};
  let a;
  for (const d of Object.values(r)) {
    if (d.device_id !== s.id)
      continue;
    const c = d.entity_id.slice(0, Math.max(0, d.entity_id.indexOf("."))), u = typeof d.translation_key == "string" && d.translation_key !== "" ? d.translation_key : void 0;
    i.push({ entityId: d.entity_id, domain: c, translationKey: u, platform: d.platform }), u !== void 0 && !(u in n) && (n[u] = d.entity_id), c === "climate" && a === void 0 && (a = d.entity_id);
  }
  return { deviceId: s.id, entities: i, climate: a, byKey: n };
}
const Jt = ["sensor", "binary_sensor"];
function Ue(o) {
  const e = o.domains ?? [], t = o.device_classes ?? [];
  if (t.length === 0)
    return e.length === 0 ? void 0 : [{ domain: [...e] }];
  const r = o.device_class_domains ?? Jt, s = e.length === 0 ? [...r] : e.filter((n) => r.includes(n)), i = e.filter((n) => !r.includes(n));
  return [
    ...s.length === 0 ? [] : [{ domain: s, device_class: [...t] }],
    ...i.length === 0 ? [] : [{ domain: i }]
  ];
}
function I(o, e) {
  return e === void 0 ? {} : { [o]: e };
}
function ve(o) {
  switch (o.type) {
    case "boolean":
      return { boolean: {} };
    case "number":
    case "integer":
      return {
        number: {
          ...I("min", o.min),
          ...I("max", o.max),
          step: o.step ?? (o.type === "integer" ? 1 : "any"),
          mode: "box",
          ...I("unit_of_measurement", o.unit)
        }
      };
    case "text":
      return { text: o.multiline === !0 ? { multiline: !0 } : {} };
    case "text_list":
      return { text: { multiple: !0 } };
    case "entity":
      return { entity: { ...I("filter", Ue(o)) } };
    case "entity_list":
      return { entity: { multiple: !0, reorder: o.reorder ?? !0, ...I("filter", Ue(o)) } };
    case "select":
      return { select: { options: o.options.map((e) => ({ value: e.value, label: e.label })), mode: o.mode ?? "dropdown" } };
    case "duration":
      return { duration: {} };
    case "time":
      return { time: {} };
    case "template":
      return { template: {} };
  }
}
const Xt = "vtherm_setpoint_curve/get", Qt = "vtherm_setpoint_curve/preview", er = "vtherm_setpoint_curve/save", re = "central", P = "vtherm_setpoint_curve", tr = ["logistic", "line", "formula"];
function nt(o) {
  return o.callWS({ type: Xt });
}
function oe(o, e, t) {
  return o.callWS({ type: Qt, target: e, changes: t });
}
function rr(o, e, t) {
  return o.callWS({ type: er, target: e, changes: t });
}
function se(o) {
  return "points" in o && Array.isArray(o.points);
}
function X(o) {
  if (typeof o == "object" && o !== null) {
    const e = o.code;
    if (e === "unknown_command")
      return "not_loaded";
    if (typeof e == "string" && e !== "")
      return e;
  }
  return "connection";
}
const Q = globalThis, be = Q.ShadowRoot && (Q.ShadyCSS === void 0 || Q.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, $e = /* @__PURE__ */ Symbol(), Fe = /* @__PURE__ */ new WeakMap();
let at = class {
  constructor(e, t, r) {
    if (this._$cssResult$ = !0, r !== $e) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = e, this.t = t;
  }
  get styleSheet() {
    let e = this.o;
    const t = this.t;
    if (be && e === void 0) {
      const r = t !== void 0 && t.length === 1;
      r && (e = Fe.get(t)), e === void 0 && ((this.o = e = new CSSStyleSheet()).replaceSync(this.cssText), r && Fe.set(t, e));
    }
    return e;
  }
  toString() {
    return this.cssText;
  }
};
const or = (o) => new at(typeof o == "string" ? o : o + "", void 0, $e), K = (o, ...e) => {
  const t = o.length === 1 ? o[0] : e.reduce((r, s, i) => r + ((n) => {
    if (n._$cssResult$ === !0) return n.cssText;
    if (typeof n == "number") return n;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + n + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(s) + o[i + 1], o[0]);
  return new at(t, o, $e);
}, sr = (o, e) => {
  if (be) o.adoptedStyleSheets = e.map((t) => t instanceof CSSStyleSheet ? t : t.styleSheet);
  else for (const t of e) {
    const r = document.createElement("style"), s = Q.litNonce;
    s !== void 0 && r.setAttribute("nonce", s), r.textContent = t.cssText, o.appendChild(r);
  }
}, ze = be ? (o) => o : (o) => o instanceof CSSStyleSheet ? ((e) => {
  let t = "";
  for (const r of e.cssRules) t += r.cssText;
  return or(t);
})(o) : o;
const { is: ir, defineProperty: nr, getOwnPropertyDescriptor: ar, getOwnPropertyNames: lr, getOwnPropertySymbols: cr, getPrototypeOf: dr } = Object, le = globalThis, Ie = le.trustedTypes, hr = Ie ? Ie.emptyScript : "", ur = le.reactiveElementPolyfillSupport, D = (o, e) => o, fe = { toAttribute(o, e) {
  switch (e) {
    case Boolean:
      o = o ? hr : null;
      break;
    case Object:
    case Array:
      o = o == null ? o : JSON.stringify(o);
  }
  return o;
}, fromAttribute(o, e) {
  let t = o;
  switch (e) {
    case Boolean:
      t = o !== null;
      break;
    case Number:
      t = o === null ? null : Number(o);
      break;
    case Object:
    case Array:
      try {
        t = JSON.parse(o);
      } catch {
        t = null;
      }
  }
  return t;
} }, lt = (o, e) => !ir(o, e), je = { attribute: !0, type: String, converter: fe, reflect: !1, useDefault: !1, hasChanged: lt };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), le.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let q = class extends HTMLElement {
  static addInitializer(e) {
    this._$Ei(), (this.l ??= []).push(e);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(e, t = je) {
    if (t.state && (t.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(e) && ((t = Object.create(t)).wrapped = !0), this.elementProperties.set(e, t), !t.noAccessor) {
      const r = /* @__PURE__ */ Symbol(), s = this.getPropertyDescriptor(e, r, t);
      s !== void 0 && nr(this.prototype, e, s);
    }
  }
  static getPropertyDescriptor(e, t, r) {
    const { get: s, set: i } = ar(this.prototype, e) ?? { get() {
      return this[t];
    }, set(n) {
      this[t] = n;
    } };
    return { get: s, set(n) {
      const a = s?.call(this);
      i?.call(this, n), this.requestUpdate(e, a, r);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(e) {
    return this.elementProperties.get(e) ?? je;
  }
  static _$Ei() {
    if (this.hasOwnProperty(D("elementProperties"))) return;
    const e = dr(this);
    e.finalize(), e.l !== void 0 && (this.l = [...e.l]), this.elementProperties = new Map(e.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(D("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(D("properties"))) {
      const t = this.properties, r = [...lr(t), ...cr(t)];
      for (const s of r) this.createProperty(s, t[s]);
    }
    const e = this[Symbol.metadata];
    if (e !== null) {
      const t = litPropertyMetadata.get(e);
      if (t !== void 0) for (const [r, s] of t) this.elementProperties.set(r, s);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [t, r] of this.elementProperties) {
      const s = this._$Eu(t, r);
      s !== void 0 && this._$Eh.set(s, t);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(e) {
    const t = [];
    if (Array.isArray(e)) {
      const r = new Set(e.flat(1 / 0).reverse());
      for (const s of r) t.unshift(ze(s));
    } else e !== void 0 && t.push(ze(e));
    return t;
  }
  static _$Eu(e, t) {
    const r = t.attribute;
    return r === !1 ? void 0 : typeof r == "string" ? r : typeof e == "string" ? e.toLowerCase() : void 0;
  }
  constructor() {
    super(), this._$Ep = void 0, this.isUpdatePending = !1, this.hasUpdated = !1, this._$Em = null, this._$Ev();
  }
  _$Ev() {
    this._$ES = new Promise((e) => this.enableUpdating = e), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((e) => e(this));
  }
  addController(e) {
    (this._$EO ??= /* @__PURE__ */ new Set()).add(e), this.renderRoot !== void 0 && this.isConnected && e.hostConnected?.();
  }
  removeController(e) {
    this._$EO?.delete(e);
  }
  _$E_() {
    const e = /* @__PURE__ */ new Map(), t = this.constructor.elementProperties;
    for (const r of t.keys()) this.hasOwnProperty(r) && (e.set(r, this[r]), delete this[r]);
    e.size > 0 && (this._$Ep = e);
  }
  createRenderRoot() {
    const e = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
    return sr(e, this.constructor.elementStyles), e;
  }
  connectedCallback() {
    this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(!0), this._$EO?.forEach((e) => e.hostConnected?.());
  }
  enableUpdating(e) {
  }
  disconnectedCallback() {
    this._$EO?.forEach((e) => e.hostDisconnected?.());
  }
  attributeChangedCallback(e, t, r) {
    this._$AK(e, r);
  }
  _$ET(e, t) {
    const r = this.constructor.elementProperties.get(e), s = this.constructor._$Eu(e, r);
    if (s !== void 0 && r.reflect === !0) {
      const i = (r.converter?.toAttribute !== void 0 ? r.converter : fe).toAttribute(t, r.type);
      this._$Em = e, i == null ? this.removeAttribute(s) : this.setAttribute(s, i), this._$Em = null;
    }
  }
  _$AK(e, t) {
    const r = this.constructor, s = r._$Eh.get(e);
    if (s !== void 0 && this._$Em !== s) {
      const i = r.getPropertyOptions(s), n = typeof i.converter == "function" ? { fromAttribute: i.converter } : i.converter?.fromAttribute !== void 0 ? i.converter : fe;
      this._$Em = s;
      const a = n.fromAttribute(t, i.type);
      this[s] = a ?? this._$Ej?.get(s) ?? a, this._$Em = null;
    }
  }
  requestUpdate(e, t, r, s = !1, i) {
    if (e !== void 0) {
      const n = this.constructor;
      if (s === !1 && (i = this[e]), r ??= n.getPropertyOptions(e), !((r.hasChanged ?? lt)(i, t) || r.useDefault && r.reflect && i === this._$Ej?.get(e) && !this.hasAttribute(n._$Eu(e, r)))) return;
      this.C(e, t, r);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(e, t, { useDefault: r, reflect: s, wrapped: i }, n) {
    r && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(e) && (this._$Ej.set(e, n ?? t ?? this[e]), i !== !0 || n !== void 0) || (this._$AL.has(e) || (this.hasUpdated || r || (t = void 0), this._$AL.set(e, t)), s === !0 && this._$Em !== e && (this._$Eq ??= /* @__PURE__ */ new Set()).add(e));
  }
  async _$EP() {
    this.isUpdatePending = !0;
    try {
      await this._$ES;
    } catch (t) {
      Promise.reject(t);
    }
    const e = this.scheduleUpdate();
    return e != null && await e, !this.isUpdatePending;
  }
  scheduleUpdate() {
    return this.performUpdate();
  }
  performUpdate() {
    if (!this.isUpdatePending) return;
    if (!this.hasUpdated) {
      if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
        for (const [s, i] of this._$Ep) this[s] = i;
        this._$Ep = void 0;
      }
      const r = this.constructor.elementProperties;
      if (r.size > 0) for (const [s, i] of r) {
        const { wrapped: n } = i, a = this[s];
        n !== !0 || this._$AL.has(s) || a === void 0 || this.C(s, void 0, i, a);
      }
    }
    let e = !1;
    const t = this._$AL;
    try {
      e = this.shouldUpdate(t), e ? (this.willUpdate(t), this._$EO?.forEach((r) => r.hostUpdate?.()), this.update(t)) : this._$EM();
    } catch (r) {
      throw e = !1, this._$EM(), r;
    }
    e && this._$AE(t);
  }
  willUpdate(e) {
  }
  _$AE(e) {
    this._$EO?.forEach((t) => t.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = !0, this.firstUpdated(e)), this.updated(e);
  }
  _$EM() {
    this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = !1;
  }
  get updateComplete() {
    return this.getUpdateComplete();
  }
  getUpdateComplete() {
    return this._$ES;
  }
  shouldUpdate(e) {
    return !0;
  }
  update(e) {
    this._$Eq &&= this._$Eq.forEach((t) => this._$ET(t, this[t])), this._$EM();
  }
  updated(e) {
  }
  firstUpdated(e) {
  }
};
q.elementStyles = [], q.shadowRootOptions = { mode: "open" }, q[D("elementProperties")] = /* @__PURE__ */ new Map(), q[D("finalized")] = /* @__PURE__ */ new Map(), ur?.({ ReactiveElement: q }), (le.reactiveElementVersions ??= []).push("2.1.2");
const ye = globalThis, De = (o) => o, ie = ye.trustedTypes, He = ie ? ie.createPolicy("lit-html", { createHTML: (o) => o }) : void 0, ct = "$lit$", C = `lit$${Math.random().toFixed(9).slice(2)}$`, dt = "?" + C, pr = `<${dt}>`, N = document, H = () => N.createComment(""), V = (o) => o === null || typeof o != "object" && typeof o != "function", xe = Array.isArray, fr = (o) => xe(o) || typeof o?.[Symbol.iterator] == "function", ue = `[ 	
\f\r]`, j = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, Ve = /-->/g, We = />/g, T = RegExp(`>|${ue}(?:([^\\s"'>=/]+)(${ue}*=${ue}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), Ke = /'/g, Ge = /"/g, ht = /^(?:script|style|textarea|title)$/i, ut = (o) => (e, ...t) => ({ _$litType$: o, strings: e, values: t }), h = ut(1), v = ut(2), U = /* @__PURE__ */ Symbol.for("lit-noChange"), p = /* @__PURE__ */ Symbol.for("lit-nothing"), Be = /* @__PURE__ */ new WeakMap(), O = N.createTreeWalker(N, 129);
function pt(o, e) {
  if (!xe(o) || !o.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return He !== void 0 ? He.createHTML(e) : e;
}
const mr = (o, e) => {
  const t = o.length - 1, r = [];
  let s, i = e === 2 ? "<svg>" : e === 3 ? "<math>" : "", n = j;
  for (let a = 0; a < t; a++) {
    const d = o[a];
    let c, u, f = -1, m = 0;
    for (; m < d.length && (n.lastIndex = m, u = n.exec(d), u !== null); ) m = n.lastIndex, n === j ? u[1] === "!--" ? n = Ve : u[1] !== void 0 ? n = We : u[2] !== void 0 ? (ht.test(u[2]) && (s = RegExp("</" + u[2], "g")), n = T) : u[3] !== void 0 && (n = T) : n === T ? u[0] === ">" ? (n = s ?? j, f = -1) : u[1] === void 0 ? f = -2 : (f = n.lastIndex - u[2].length, c = u[1], n = u[3] === void 0 ? T : u[3] === '"' ? Ge : Ke) : n === Ge || n === Ke ? n = T : n === Ve || n === We ? n = j : (n = T, s = void 0);
    const g = n === T && o[a + 1].startsWith("/>") ? " " : "";
    i += n === j ? d + pr : f >= 0 ? (r.push(c), d.slice(0, f) + ct + d.slice(f) + C + g) : d + C + (f === -2 ? a : g);
  }
  return [pt(o, i + (o[t] || "<?>") + (e === 2 ? "</svg>" : e === 3 ? "</math>" : "")), r];
};
class W {
  constructor({ strings: e, _$litType$: t }, r) {
    let s;
    this.parts = [];
    let i = 0, n = 0;
    const a = e.length - 1, d = this.parts, [c, u] = mr(e, t);
    if (this.el = W.createElement(c, r), O.currentNode = this.el.content, t === 2 || t === 3) {
      const f = this.el.content.firstChild;
      f.replaceWith(...f.childNodes);
    }
    for (; (s = O.nextNode()) !== null && d.length < a; ) {
      if (s.nodeType === 1) {
        if (s.hasAttributes()) for (const f of s.getAttributeNames()) if (f.endsWith(ct)) {
          const m = u[n++], g = s.getAttribute(f).split(C), _ = /([.?@])?(.*)/.exec(m);
          d.push({ type: 1, index: i, name: _[2], strings: g, ctor: _[1] === "." ? _r : _[1] === "?" ? vr : _[1] === "@" ? br : ce }), s.removeAttribute(f);
        } else f.startsWith(C) && (d.push({ type: 6, index: i }), s.removeAttribute(f));
        if (ht.test(s.tagName)) {
          const f = s.textContent.split(C), m = f.length - 1;
          if (m > 0) {
            s.textContent = ie ? ie.emptyScript : "";
            for (let g = 0; g < m; g++) s.append(f[g], H()), O.nextNode(), d.push({ type: 2, index: ++i });
            s.append(f[m], H());
          }
        }
      } else if (s.nodeType === 8) if (s.data === dt) d.push({ type: 2, index: i });
      else {
        let f = -1;
        for (; (f = s.data.indexOf(C, f + 1)) !== -1; ) d.push({ type: 7, index: i }), f += C.length - 1;
      }
      i++;
    }
  }
  static createElement(e, t) {
    const r = N.createElement("template");
    return r.innerHTML = e, r;
  }
}
function F(o, e, t = o, r) {
  if (e === U) return e;
  let s = r !== void 0 ? t._$Co?.[r] : t._$Cl;
  const i = V(e) ? void 0 : e._$litDirective$;
  return s?.constructor !== i && (s?._$AO?.(!1), i === void 0 ? s = void 0 : (s = new i(o), s._$AT(o, t, r)), r !== void 0 ? (t._$Co ??= [])[r] = s : t._$Cl = s), s !== void 0 && (e = F(o, s._$AS(o, e.values), s, r)), e;
}
class gr {
  constructor(e, t) {
    this._$AV = [], this._$AN = void 0, this._$AD = e, this._$AM = t;
  }
  get parentNode() {
    return this._$AM.parentNode;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  u(e) {
    const { el: { content: t }, parts: r } = this._$AD, s = (e?.creationScope ?? N).importNode(t, !0);
    O.currentNode = s;
    let i = O.nextNode(), n = 0, a = 0, d = r[0];
    for (; d !== void 0; ) {
      if (n === d.index) {
        let c;
        d.type === 2 ? c = new G(i, i.nextSibling, this, e) : d.type === 1 ? c = new d.ctor(i, d.name, d.strings, this, e) : d.type === 6 && (c = new $r(i, this, e)), this._$AV.push(c), d = r[++a];
      }
      n !== d?.index && (i = O.nextNode(), n++);
    }
    return O.currentNode = N, s;
  }
  p(e) {
    let t = 0;
    for (const r of this._$AV) r !== void 0 && (r.strings !== void 0 ? (r._$AI(e, r, t), t += r.strings.length - 2) : r._$AI(e[t])), t++;
  }
}
class G {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(e, t, r, s) {
    this.type = 2, this._$AH = p, this._$AN = void 0, this._$AA = e, this._$AB = t, this._$AM = r, this.options = s, this._$Cv = s?.isConnected ?? !0;
  }
  get parentNode() {
    let e = this._$AA.parentNode;
    const t = this._$AM;
    return t !== void 0 && e?.nodeType === 11 && (e = t.parentNode), e;
  }
  get startNode() {
    return this._$AA;
  }
  get endNode() {
    return this._$AB;
  }
  _$AI(e, t = this) {
    e = F(this, e, t), V(e) ? e === p || e == null || e === "" ? (this._$AH !== p && this._$AR(), this._$AH = p) : e !== this._$AH && e !== U && this._(e) : e._$litType$ !== void 0 ? this.$(e) : e.nodeType !== void 0 ? this.T(e) : fr(e) ? this.k(e) : this._(e);
  }
  O(e) {
    return this._$AA.parentNode.insertBefore(e, this._$AB);
  }
  T(e) {
    this._$AH !== e && (this._$AR(), this._$AH = this.O(e));
  }
  _(e) {
    this._$AH !== p && V(this._$AH) ? this._$AA.nextSibling.data = e : this.T(N.createTextNode(e)), this._$AH = e;
  }
  $(e) {
    const { values: t, _$litType$: r } = e, s = typeof r == "number" ? this._$AC(e) : (r.el === void 0 && (r.el = W.createElement(pt(r.h, r.h[0]), this.options)), r);
    if (this._$AH?._$AD === s) this._$AH.p(t);
    else {
      const i = new gr(s, this), n = i.u(this.options);
      i.p(t), this.T(n), this._$AH = i;
    }
  }
  _$AC(e) {
    let t = Be.get(e.strings);
    return t === void 0 && Be.set(e.strings, t = new W(e)), t;
  }
  k(e) {
    xe(this._$AH) || (this._$AH = [], this._$AR());
    const t = this._$AH;
    let r, s = 0;
    for (const i of e) s === t.length ? t.push(r = new G(this.O(H()), this.O(H()), this, this.options)) : r = t[s], r._$AI(i), s++;
    s < t.length && (this._$AR(r && r._$AB.nextSibling, s), t.length = s);
  }
  _$AR(e = this._$AA.nextSibling, t) {
    for (this._$AP?.(!1, !0, t); e !== this._$AB; ) {
      const r = De(e).nextSibling;
      De(e).remove(), e = r;
    }
  }
  setConnected(e) {
    this._$AM === void 0 && (this._$Cv = e, this._$AP?.(e));
  }
}
class ce {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(e, t, r, s, i) {
    this.type = 1, this._$AH = p, this._$AN = void 0, this.element = e, this.name = t, this._$AM = s, this.options = i, r.length > 2 || r[0] !== "" || r[1] !== "" ? (this._$AH = Array(r.length - 1).fill(new String()), this.strings = r) : this._$AH = p;
  }
  _$AI(e, t = this, r, s) {
    const i = this.strings;
    let n = !1;
    if (i === void 0) e = F(this, e, t, 0), n = !V(e) || e !== this._$AH && e !== U, n && (this._$AH = e);
    else {
      const a = e;
      let d, c;
      for (e = i[0], d = 0; d < i.length - 1; d++) c = F(this, a[r + d], t, d), c === U && (c = this._$AH[d]), n ||= !V(c) || c !== this._$AH[d], c === p ? e = p : e !== p && (e += (c ?? "") + i[d + 1]), this._$AH[d] = c;
    }
    n && !s && this.j(e);
  }
  j(e) {
    e === p ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, e ?? "");
  }
}
class _r extends ce {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(e) {
    this.element[this.name] = e === p ? void 0 : e;
  }
}
class vr extends ce {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(e) {
    this.element.toggleAttribute(this.name, !!e && e !== p);
  }
}
class br extends ce {
  constructor(e, t, r, s, i) {
    super(e, t, r, s, i), this.type = 5;
  }
  _$AI(e, t = this) {
    if ((e = F(this, e, t, 0) ?? p) === U) return;
    const r = this._$AH, s = e === p && r !== p || e.capture !== r.capture || e.once !== r.once || e.passive !== r.passive, i = e !== p && (r === p || s);
    s && this.element.removeEventListener(this.name, this, r), i && this.element.addEventListener(this.name, this, e), this._$AH = e;
  }
  handleEvent(e) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, e) : this._$AH.handleEvent(e);
  }
}
class $r {
  constructor(e, t, r) {
    this.element = e, this.type = 6, this._$AN = void 0, this._$AM = t, this.options = r;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(e) {
    F(this, e);
  }
}
const yr = ye.litHtmlPolyfillSupport;
yr?.(W, G), (ye.litHtmlVersions ??= []).push("3.3.3");
const xr = (o, e, t) => {
  const r = t?.renderBefore ?? e;
  let s = r._$litPart$;
  if (s === void 0) {
    const i = t?.renderBefore ?? null;
    r._$litPart$ = s = new G(e.insertBefore(H(), i), i, void 0, t ?? {});
  }
  return s._$AI(o), s;
};
const we = globalThis;
class A extends q {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const e = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= e.firstChild, e;
  }
  update(e) {
    const t = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(e), this._$Do = xr(t, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return U;
  }
}
A._$litElement$ = !0, A.finalized = !0, we.litElementHydrateSupport?.({ LitElement: A });
const wr = we.litElementPolyfillSupport;
wr?.({ LitElement: A });
(we.litElementVersions ??= []).push("4.2.2");
function $(o) {
  return customElements.get(o) !== void 0;
}
const ft = K`
  .field {
    display: block;
    margin-bottom: 12px;
  }
  .field-error {
    color: var(--error-color);
    font-size: 0.875rem;
    margin-top: 4px;
  }
  .helper {
    color: var(--secondary-text-color);
    font-size: 0.875rem;
    margin-top: 4px;
  }
  .switch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 12px;
  }
  .switch-row .label {
    font-weight: 500;
  }
  /* Champs simples, quand ceux de Home Assistant ne sont pas définis. */
  .plain-label {
    display: block;
    font-size: 0.875rem;
    color: var(--secondary-text-color);
    margin-bottom: 4px;
  }
  .plain-input {
    box-sizing: border-box;
    width: 100%;
    padding: 8px;
    font: inherit;
    color: var(--primary-text-color);
    background: var(--card-background-color);
    border: 1px solid var(--divider-color);
    border-radius: 4px;
  }
  .plain-input.formula {
    font-family: var(--code-font-family, monospace);
  }
  button.plain {
    padding: 6px 16px;
    font: inherit;
    border-radius: 4px;
    cursor: pointer;
    color: var(--primary-text-color);
    background: none;
    border: 1px solid var(--divider-color);
  }
  button.plain.primary {
    color: var(--text-primary-color);
    background-color: var(--primary-color);
    border: 0;
  }
  .plain-alert {
    padding: 8px 12px;
    border-left: 4px solid var(--info-color, var(--primary-color));
    background: var(--secondary-background-color);
    border-radius: 4px;
  }
  .plain-alert.error {
    border-left-color: var(--error-color);
  }
  .plain-alert.warning {
    border-left-color: var(--warning-color, #ffa600);
  }
  .plain-alert.success {
    border-left-color: var(--success-color, #43a047);
  }
  button.plain[disabled] {
    opacity: 0.5;
    cursor: default;
  }
`;
function R(o) {
  return o === void 0 ? p : h`<div class="field-error" role="alert">${o}</div>`;
}
function Cr(o) {
  const { hass: e, key: t, label: r, helper: s, disabled: i, error: n, value: a, min: d, max: c, step: u, unit: f, onChange: m } = o;
  if ($("ha-selector")) {
    const g = ve({ type: "number", min: d, max: c, step: u, ...f === void 0 ? {} : { unit: f } });
    return h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${g}
        .value=${a}
        .label=${r}
        .helper=${s}
        .disabled=${i}
        .required=${!0}
        @value-changed=${(_) => m(Ye(_.detail?.value))}
      ></ha-selector>
      ${R(n)}
    </div>`;
  }
  return h`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}${f === void 0 ? "" : ` (${f})`}</label>
    <input
      class="plain-input"
      id=${t}
      type="number"
      min=${d}
      max=${c}
      step=${u}
      .value=${a === void 0 ? "" : String(a)}
      ?disabled=${i}
      @change=${(g) => m(Ye(g.target.value))}
    />
    ${s === void 0 ? p : h`<div class="helper">${s}</div>`} ${R(n)}
  </div>`;
}
function Ye(o) {
  if (typeof o == "number")
    return Number.isFinite(o) ? o : void 0;
  if (typeof o == "string" && o.trim() !== "") {
    const e = Number(o.replace(",", "."));
    return Number.isFinite(e) ? e : void 0;
  }
}
function Sr(o) {
  const { hass: e, key: t, label: r, helper: s, disabled: i, error: n, value: a, maxLength: d, onInput: c } = o;
  return $("ha-selector") ? h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${ve({ type: "text" })}
        .value=${a}
        .label=${r}
        .helper=${s}
        .disabled=${i}
        .required=${!0}
        @value-changed=${(u) => c(String(u.detail?.value ?? ""))}
      ></ha-selector>
      ${R(n)}
    </div>` : h`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <input
      class="plain-input formula"
      id=${t}
      type="text"
      spellcheck="false"
      autocomplete="off"
      maxlength=${d}
      .value=${a}
      ?disabled=${i}
      @input=${(u) => c(u.target.value)}
    />
    ${s === void 0 ? p : h`<div class="helper">${s}</div>`} ${R(n)}
  </div>`;
}
function kr(o) {
  const { hass: e, key: t, label: r, helper: s, disabled: i, error: n, value: a, onChange: d } = o;
  if ($("ha-selector")) {
    const c = ve({ type: "select", options: o.options, mode: "list" });
    return h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${c}
        .value=${a}
        .label=${r}
        .helper=${s}
        .disabled=${i}
        .required=${!0}
        @value-changed=${(u) => {
      const f = u.detail?.value;
      typeof f == "string" && f !== "" && d(f);
    }}
      ></ha-selector>
      ${R(n)}
    </div>`;
  }
  return h`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <select
      class="plain-input"
      id=${t}
      ?disabled=${i}
      @change=${(c) => d(c.target.value)}
    >
      ${o.options.map(
    (c) => h`<option value=${c.value} ?selected=${c.value === a}>${c.label}</option>`
  )}
    </select>
    ${s === void 0 ? p : h`<div class="helper">${s}</div>`} ${R(n)}
  </div>`;
}
function me(o) {
  const { key: e, label: t, helper: r, disabled: s, error: i, checked: n, onChange: a } = o, d = $("ha-switch") ? h`<ha-switch
        .checked=${n}
        .disabled=${s}
        aria-label=${t}
        @change=${(c) => a(c.target.checked)}
      ></ha-switch>` : h`<input
        type="checkbox"
        aria-label=${t}
        .checked=${n}
        ?disabled=${s}
        @change=${(c) => a(c.target.checked)}
      />`;
  return h`<div class="switch-row" data-key=${e}>
      <div>
        <div class="label">${t}</div>
        ${r === void 0 ? p : h`<div class="helper">${r}</div>`}
      </div>
      ${d}
    </div>
    ${R(i)}`;
}
function Y(o, e, t = {}) {
  const r = t.disabled ?? !1, s = t.className ?? "";
  return $("ha-button") ? h`<ha-button
      class=${s}
      appearance=${t.primary === !0 ? "filled" : "plain"}
      .disabled=${r}
      @click=${e}
      >${o}</ha-button
    >` : h`<button class="plain ${t.primary === !0 ? "primary" : ""} ${s}" ?disabled=${r} @click=${e}>
    ${o}
  </button>`;
}
function w(o, e) {
  return $("ha-alert") ? h`<ha-alert alert-type=${o}>${e}</ha-alert>` : h`<div class="plain-alert ${o}" role=${o === "error" ? "alert" : "status"}>${e}</div>`;
}
const Ce = "curve_enabled", mt = "curve_use_central", Ze = "curve_calculated_setpoint";
function ne(o, e, t) {
  try {
    return Zt(o, e).byKey[t];
  } catch {
    return;
  }
}
function ge(o, e, t) {
  const r = ne(o, e, t);
  return r === void 0 ? void 0 : o.states[r]?.state;
}
function Ar(o, e) {
  return ne(o, e, Ce) !== void 0;
}
function Er(o) {
  const e = o.entities;
  return e === void 0 ? !0 : Object.values(e).some((t) => t.platform === P && t.translation_key === Ce);
}
function Tr(o, e) {
  try {
    const t = ge(o, e, Ce);
    return t === void 0 ? void 0 : t === "off" ? { kind: "off" } : ge(o, e, mt) === "on" ? { kind: "inherited" } : { kind: "complete" };
  } catch {
    return;
  }
}
function gt(o) {
  const e = o.entities;
  if (e === void 0)
    return "";
  const t = [];
  for (const r of Object.values(e)) {
    if (r.platform !== P)
      continue;
    const s = o.states[r.entity_id];
    t.push(`${r.entity_id}=${s?.state ?? ""}@${s?.last_updated ?? ""}`);
  }
  return t.sort().join("|");
}
const Se = {
  // Entrées du menu et titres
  "contribution.title": "Setpoint curve",
  "central.title": "Setpoint curve – central settings",
  "central.intro": "Shifts the setpoint sent to the air conditioner according to the gap between the setpoint and the outdoor temperature. These settings apply to every thermostat that follows the central settings.",
  "central.followers": {
    one: "{count} thermostat follows them: {names}.",
    other: "{count} thermostats follow them: {names}."
  },
  "central.no_followers": "No thermostat follows them for now.",
  "thermostat.title": "Setpoint curve",
  // Interrupteurs propres au thermostat
  "field.enabled.label": "Apply the curve to this thermostat",
  "field.enabled.helper": "When off, Versatile Thermostat sends its setpoint as usual.",
  "field.use_central.label": "Use the central settings",
  "field.use_central.helper": "The curve, the rounding and the indoor correction then come from the general configuration. When you turn this off, the thermostat starts from a copy of the central settings.",
  "central.inherited": "This thermostat uses the central settings. Change them in the general configuration, section “Setpoint curve”.",
  // Forme de la courbe
  "section.curve": "Curve",
  "field.curve_type.label": "Type of curve",
  "curve_type.line": "Straight line through 2 points",
  "curve_type.logistic": "S curve",
  "curve_type.formula": "My own formula",
  "curve_type.line.helper": "The line goes through the two points and goes on beyond them. The shift stays between 0 and the maximum shift.",
  "curve_type.logistic.helper": "An S curve through the two points, which tends towards the maximum shift for small gaps and towards 0 for large gaps. The point with the larger gap must have the smaller shift.",
  "curve_type.formula.helper": "Write the shift as a function of the gap. The result is kept between 0 and the maximum shift.",
  "field.point_1": "Point 1",
  "field.point_2": "Point 2",
  "field.gap.label": "Gap",
  "field.offset.label": "Shift",
  "field.max_offset.label": "Maximum shift",
  "field.max_offset.helper": "The shift never goes above this value.",
  "field.formula.label": "Formula",
  "field.formula.helper": "The variable is x (the gap, in °C). Example: 2 - 0.1 * x",
  "field.formula.stored": "Saved formula, used if you choose “My own formula”:",
  // Arrondi
  "section.rounding": "Rounding",
  "field.hysteresis.label": "Rounding hysteresis",
  "field.hysteresis.helper": "Avoids sending setpoint changes to the air conditioner too often, which would start it up for nothing. The setpoint is rounded to the step of the air conditioner; the previous value is kept until the computed value goes this far beyond the middle between two steps. 0 = no hysteresis (plain rounding).",
  // Correction intérieure
  "section.indoor": "Indoor correction",
  "field.indoor_enabled.label": "Correct with the room temperature",
  "field.indoor_enabled.helper": "Reduces the shift when the room is below the setpoint (heating), increases it above. Factor = 1 − gain × (setpoint − room), kept between the minimum and the maximum.",
  "field.indoor_gain.label": "Gain",
  "field.factor_min.label": "Minimum factor",
  "field.factor_max.label": "Maximum factor",
  // Graphique
  "chart.label": "Shift of the setpoint as a function of the gap",
  "chart.axis.gap": "Gap (°C)",
  "chart.axis.offset": "Shift (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Maximum shift: {value} °C (above the chart)",
  "chart.handle": "Point {index}: gap {gap} °C, shift {offset} °C. Arrow keys move it.",
  "chart.marker": "{name}: gap {gap} °C → {shift}",
  "chart.shift": "shift {offset} °C",
  "chart.shift_factor": "shift {offset} × {factor} = {final} °C",
  "chart.marker_sent": " → {unrounded} °C → rounded and sent: {sent} °C",
  "chart.marker_sent_only": " → rounded and sent: {sent} °C",
  "chart.marker_held": " (kept by the rounding hysteresis)",
  "chart.marker_off": " (curve off for this thermostat)",
  "chart.legend.label": "Show or hide",
  "chart.legend.curve": "Curve",
  "chart.legend.handles": "Points",
  "chart.legend.max": "Maximum shift",
  "chart.dashed_help": "Dotted: the curve multiplied by the indoor factor of the thermostat, with the current room temperature — the shift it really gets.",
  "chart.marker_no_value": "{name}: gap {gap} °C → no value",
  "chart.gap_help": "Gap = setpoint − outdoor temperature when heating, outdoor temperature − setpoint when cooling.",
  "chart.loading": "Loading the curve…",
  "chart.stale": "The curve shown is the last valid one.",
  // Situation actuelle
  "now.title": "Now",
  "now.flow": "Setpoint {setpoint} °C, outdoor {outdoor} °C → gap {gap} °C → {shift} → {unrounded} °C → rounded and sent: {sent} °C",
  "now.sent": "Sent to the air conditioner: {value} °C",
  "now.held": "Kept by the rounding hysteresis.",
  "now.outdoor_forced": "Outdoor temperature imposed in the plugin options.",
  "now.per_device": "Received by each air conditioner: {values}. They do not have the same step or range: the plugin chooses its value for the first one.",
  "status.ok": "Curve applied",
  "status.waiting": "Waiting for a first computation",
  "status.disabled": "Curve turned off for this thermostat",
  "status.not_heating_or_cooling": "The thermostat is neither heating nor cooling",
  "status.no_outdoor_temperature": "No outdoor temperature",
  "status.invalid_curve": "The curve cannot be computed: Versatile Thermostat sends its own setpoint",
  "status.device_change": "Change made on the air conditioner, copied as it is",
  "status.unknown": "Unknown state",
  // Aide des formules
  "help.title": "Formula help",
  "help.variable": "Variable: x = the gap in °C (setpoint − outdoor when heating, outdoor − setpoint when cooling).",
  "help.constants": "Constants: pi, e.",
  "help.operators": "Operations: + − * / and ^ (power), parentheses. Comparisons < <= > >= == != give 1 (true) or 0 (false). Decimals are written with a point: 0.5",
  "help.functions": "Functions",
  "help.examples": "Examples",
  "help.use": "Use",
  "fn.abs": "abs(x): absolute value",
  "fn.min": "min(a, b, …): the smallest value",
  "fn.max": "max(a, b, …): the largest value",
  "fn.clamp": "clamp(x, low, high): x kept between low and high",
  "fn.round": "round(x) or round(x, n): rounded (to n decimals)",
  "fn.floor": "floor(x): rounded down",
  "fn.ceil": "ceil(x): rounded up",
  "fn.sign": "sign(x): −1, 0 or 1",
  "fn.sqrt": "sqrt(x): square root",
  "fn.exp": "exp(x): e to the power x",
  "fn.ln": "ln(x): natural logarithm",
  "fn.log": "log(x) or log(x, base): logarithm, base 10 by default",
  "fn.tanh": "tanh(x): S curve between −1 and 1",
  "fn.sigmoid": "sigmoid(x): S curve between 0 and 1, 1 / (1 + e^−x)",
  "fn.si": "si(condition, a, b) or if(…): a when the condition is true, otherwise b",
  "example.line": "Straight line (default curve)",
  "example.clamp": "Straight line kept between 0.5 and 2.5 °C",
  "example.sigmoid": "S curve centred on a gap of 8 °C",
  "example.steps": "Flat up to a gap of 5 °C, then decreasing",
  "example.exp": "Exponential decrease",
  // Enregistrement
  "draft.save": "Save",
  "draft.saving": "Saving…",
  "draft.discard": "Discard",
  "draft.unsaved": "Unsaved changes.",
  "draft.saved": "Saved.",
  "draft.read_only": "Only an administrator of Home Assistant can change these settings.",
  "draft.required": "A value is required.",
  // Erreurs du serveur
  "error.not_loaded": "The VTherm Setpoint Curve plugin is not loaded.",
  "error.not_found": "This thermostat is not managed by the plugin.",
  "error.unauthorized": "Only an administrator can change these settings.",
  "error.connection": "Home Assistant did not answer. Try again.",
  "error.unknown": "The change was refused.",
  "error.unknown_field": "Unknown setting.",
  "error.wrong_type": "Wrong type of value.",
  "error.value_out_of_range": "The value must be between {min} and {max}.",
  "error.text_too_long": "At most {max} characters.",
  "error.not_for_central": "This setting only exists for a thermostat.",
  "error.curve_not_finite": "The curve needs numbers.",
  "error.curve_same_gap": "The two points have the same gap: the gaps must be different.",
  "error.curve_offset_range": "Each shift must be between 0 and the maximum shift ({max_offset} °C).",
  "error.curve_logistic_offset_range": "For the S curve, each shift must be above 0 and below the maximum shift ({max_offset} °C), never equal to either: the curve gets closer and closer without ever reaching them. Use a value slightly inside (for example 0.95 instead of 1 with a maximum of 1), or raise the maximum shift.",
  "error.curve_not_decreasing": "For the S curve, the point with the larger gap must have the smaller shift.",
  "error.curve_unknown_type": "Unknown type of curve.",
  "error.formula.empty": "The formula is empty.",
  "error.formula.too_long": "The formula is longer than 255 characters.",
  "error.formula.too_deep": "Too many nested parentheses (position {position}).",
  "error.formula.unexpected_char": "Character “{text}” not allowed (position {position}).",
  "error.formula.unexpected_token": "“{text}” is not expected at position {position}.",
  "error.formula.unexpected_end": "The formula stops too early (position {position}).",
  "error.formula.missing_parenthesis": "Parenthesis opened at position {position} is never closed.",
  "error.formula.decimal_comma": "Comma at position {position}: write decimals with a point (0.5).",
  "error.formula.unknown_name": "Unknown name “{text}” (position {position}). The variable is x.",
  "error.formula.unknown_function": "Unknown function “{text}” (position {position}).",
  "error.formula.not_a_function": "“{text}” is not a function (position {position}).",
  "error.formula.missing_arguments": "The function “{text}” needs parentheses (position {position}).",
  "error.formula.argument_count": "Wrong number of values for “{text}” (position {position}).",
  "error.formula.division_by_zero": "division by zero",
  "error.formula.math_domain": "impossible calculation (square root of a negative number, logarithm of 0…)",
  "error.formula.overflow": "number too large",
  "error.formula.not_finite": "the result is not a number",
  "error.formula.unknown": "Incorrect formula.",
  "warning.formula": "The formula cannot be computed for a gap of {gap} °C: {reason}. For such a gap the plugin leaves the setpoint of Versatile Thermostat unchanged.",
  // Résumé en lecture seule
  "summary.item": "{label}: {value}",
  "summary.point": "gap {gap} °C → shift {offset} °C",
  "summary.indoor": "gain {gain}, factor between {min} and {max}",
  "summary.off": "off",
  "action.retry": "Try again",
  // Correction intérieure : explication
  "indoor.gap_heat": "indoor gap (setpoint − room)",
  "indoor.gap_cool": "indoor gap (room − setpoint, cooling)",
  "indoor.example": "{name}: setpoint {setpoint} °C, room {indoor} °C → {gap_label} = {e} °C → factor 1 − {gain} × {e} = {raw}, kept between {min} and {max}: {factor} → shift {offset} × {factor} = {final} °C",
  "indoor.no_room": "{name}: room temperature unknown, factor 1.",
  "indoor.help": "The factor multiplies the shift of the curve. When the room is colder than the setpoint (heating), the factor goes down: the setpoint sent stays closer to the requested one, to warm the room faster. When the room is warmer, the factor goes up.",
  "indoor.chart_x": "Indoor gap (°C)",
  "indoor.chart_y": "Factor",
  "indoor.chart_label": "Factor of the indoor correction",
  "indoor.marker": "{name}: indoor gap {e} °C → factor {factor}",
  // Tableau des thermostats
  "table.title": "Thermostats that follow the central settings, with these settings",
  "table.thermostat": "Thermostat",
  "table.settings": "Settings",
  "table.central": "central",
  "table.own": "own",
  "table.gap": "Gap",
  "table.curve": "Curve",
  "table.factor": "Factor",
  "table.final": "Shift",
  "table.unrounded": "Before rounding",
  "table.sent": "Sent",
  "table.off": "off",
  "table.none": "—",
  // Page « Courbes de consigne »
  "page.title": "Setpoint curves",
  "page.intro": "The curves of all the thermostats managed by the plugin, with the current position of each one. The settings are changed in the general configuration (central settings) or in the menu of each thermostat.",
  "page.central": "Central settings",
  "page.own": "{name} (own settings)",
  "page.none": "No thermostat is managed by the plugin.",
  // Widget
  "widget.title": "Setpoint curve",
  "widget.sent": "Sent {value} °C",
  "widget.detail": "Gap {gap} °C · shift {offset} °C",
  "widget.central": "Central settings",
  "widget.own": "Own settings"
}, Mr = {
  "contribution.title": "Courbe de consigne",
  "central.title": "Courbe de consigne – réglages centraux",
  "central.intro": "Décale la consigne envoyée au climatiseur selon l'écart entre la consigne et la température extérieure. Ces réglages s'appliquent à tous les thermostats qui suivent les réglages centraux.",
  "central.followers": {
    one: "{count} thermostat les suit : {names}.",
    other: "{count} thermostats les suivent : {names}."
  },
  "central.no_followers": "Aucun thermostat ne les suit pour l'instant.",
  "thermostat.title": "Courbe de consigne",
  "field.enabled.label": "Appliquer la courbe à ce thermostat",
  "field.enabled.helper": "Éteint, Versatile Thermostat envoie sa consigne comme d'habitude.",
  "field.use_central.label": "Utiliser les réglages centraux",
  "field.use_central.helper": "La courbe, l'arrondi et la correction intérieure viennent alors de la configuration générale. Si tu l'éteins, le thermostat part d'une copie des réglages centraux.",
  "central.inherited": "Ce thermostat utilise les réglages centraux. Ils se modifient dans la configuration générale, rubrique « Courbe de consigne ».",
  "section.curve": "Courbe",
  "field.curve_type.label": "Type de courbe",
  "curve_type.line": "Droite qui passe par 2 points",
  "curve_type.logistic": "Courbe en S",
  "curve_type.formula": "Ma propre formule",
  "curve_type.line.helper": "La droite passe par les deux points et continue au-delà. Le décalage reste entre 0 et le décalage maximal.",
  "curve_type.logistic.helper": "Une courbe en S qui passe par les deux points : elle tend vers le décalage maximal pour les petits écarts et vers 0 pour les grands. Le point qui a le plus grand écart doit avoir le plus petit décalage.",
  "curve_type.formula.helper": "Écris le décalage en fonction de l'écart. Le résultat est gardé entre 0 et le décalage maximal.",
  "field.point_1": "Point 1",
  "field.point_2": "Point 2",
  "field.gap.label": "Écart",
  "field.offset.label": "Décalage",
  "field.max_offset.label": "Décalage maximal",
  "field.max_offset.helper": "Le décalage ne dépasse jamais cette valeur.",
  "field.formula.label": "Formule",
  "field.formula.helper": "La variable s'appelle x (l'écart, en °C). Exemple : 2 - 0.1 * x",
  "field.formula.stored": "Formule enregistrée, utilisée si tu choisis « Ma propre formule » :",
  "section.rounding": "Arrondi",
  "field.hysteresis.label": "Hystérésis d'arrondi",
  "field.hysteresis.helper": "Évite d'envoyer trop souvent des changements de consigne au climatiseur, qui le mettraient en route pour rien. La consigne est arrondie au pas du climatiseur ; l'ancienne valeur est gardée tant que la valeur calculée ne dépasse pas le milieu entre deux pas d'au moins cette quantité. 0 = pas d'hystérésis (arrondi simple).",
  "section.indoor": "Correction intérieure",
  "field.indoor_enabled.label": "Corriger avec la température de la pièce",
  "field.indoor_enabled.helper": "Diminue le décalage quand la pièce est sous la consigne (chauffage), l'augmente au-dessus. Facteur = 1 − gain × (consigne − pièce), gardé entre le minimum et le maximum.",
  "field.indoor_gain.label": "Gain",
  "field.factor_min.label": "Facteur minimal",
  "field.factor_max.label": "Facteur maximal",
  "chart.label": "Décalage de la consigne selon l'écart",
  "chart.axis.gap": "Écart (°C)",
  "chart.axis.offset": "Décalage (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Décalage maximal : {value} °C (au-dessus du graphique)",
  "chart.handle": "Point {index} : écart {gap} °C, décalage {offset} °C. Les flèches du clavier le déplacent.",
  "chart.marker": "{name} : écart {gap} °C → {shift}",
  "chart.shift": "décalage {offset} °C",
  "chart.shift_factor": "décalage {offset} × {factor} = {final} °C",
  "chart.marker_sent": " → {unrounded} °C → arrondi et envoyé : {sent} °C",
  "chart.marker_sent_only": " → arrondi et envoyé : {sent} °C",
  "chart.marker_held": " (gardé par l'hystérésis d'arrondi)",
  "chart.marker_off": " (courbe éteinte pour ce thermostat)",
  "chart.legend.label": "Afficher ou masquer",
  "chart.legend.curve": "Courbe",
  "chart.legend.handles": "Points",
  "chart.legend.max": "Décalage maximal",
  "chart.dashed_help": "En pointillé : la courbe multipliée par le facteur intérieur du thermostat, avec la température actuelle de sa pièce — le décalage qu'il reçoit vraiment.",
  "chart.marker_no_value": "{name} : écart {gap} °C → pas de valeur",
  "chart.gap_help": "Écart = consigne − température extérieure en chauffage, température extérieure − consigne en clim.",
  "chart.loading": "Chargement de la courbe…",
  "chart.stale": "La courbe affichée est la dernière valide.",
  "now.title": "En ce moment",
  "now.flow": "Consigne {setpoint} °C, extérieur {outdoor} °C → écart {gap} °C → {shift} → {unrounded} °C → arrondi et envoyé : {sent} °C",
  "now.sent": "Envoyé au climatiseur : {value} °C",
  "now.held": "Gardé par l'hystérésis d'arrondi.",
  "now.outdoor_forced": "Température extérieure imposée dans les options du plugin.",
  "now.per_device": "Reçu par chaque climatiseur : {values}. Ils n'ont pas le même pas ou la même plage : le plugin choisit sa valeur pour le premier.",
  "status.ok": "Courbe appliquée",
  "status.waiting": "En attente d'un premier calcul",
  "status.disabled": "Courbe éteinte pour ce thermostat",
  "status.not_heating_or_cooling": "Le thermostat ne chauffe ni ne refroidit",
  "status.no_outdoor_temperature": "Pas de température extérieure",
  "status.invalid_curve": "La courbe ne se calcule pas : Versatile Thermostat envoie sa propre consigne",
  "status.device_change": "Changement fait sur le climatiseur, recopié tel quel",
  "status.unknown": "État inconnu",
  "help.title": "Aide sur les formules",
  "help.variable": "Variable : x = l'écart en °C (consigne − extérieur en chauffage, extérieur − consigne en clim).",
  "help.constants": "Constantes : pi, e.",
  "help.operators": "Opérations : + − * / et ^ (puissance), parenthèses. Les comparaisons < <= > >= == != valent 1 (vrai) ou 0 (faux). Les décimales s'écrivent avec un point : 0.5",
  "help.functions": "Fonctions",
  "help.examples": "Exemples",
  "help.use": "Utiliser",
  "fn.abs": "abs(x) : valeur absolue",
  "fn.min": "min(a, b, …) : la plus petite valeur",
  "fn.max": "max(a, b, …) : la plus grande valeur",
  "fn.clamp": "clamp(x, bas, haut) : x gardé entre bas et haut",
  "fn.round": "round(x) ou round(x, n) : arrondi (à n décimales)",
  "fn.floor": "floor(x) : arrondi vers le bas",
  "fn.ceil": "ceil(x) : arrondi vers le haut",
  "fn.sign": "sign(x) : −1, 0 ou 1",
  "fn.sqrt": "sqrt(x) : racine carrée",
  "fn.exp": "exp(x) : e puissance x",
  "fn.ln": "ln(x) : logarithme népérien",
  "fn.log": "log(x) ou log(x, base) : logarithme, en base 10 par défaut",
  "fn.tanh": "tanh(x) : courbe en S entre −1 et 1",
  "fn.sigmoid": "sigmoid(x) : courbe en S entre 0 et 1, 1 / (1 + e^−x)",
  "fn.si": "si(condition, a, b) ou if(…) : a si la condition est vraie, sinon b",
  "example.line": "Droite (courbe par défaut)",
  "example.clamp": "Droite gardée entre 0,5 et 2,5 °C",
  "example.sigmoid": "Courbe en S centrée sur un écart de 8 °C",
  "example.steps": "Plat jusqu'à un écart de 5 °C, puis décroissant",
  "example.exp": "Décroissance exponentielle",
  "draft.save": "Enregistrer",
  "draft.saving": "Enregistrement…",
  "draft.discard": "Annuler les modifications",
  "draft.unsaved": "Modifications non enregistrées.",
  "draft.saved": "Enregistré.",
  "draft.read_only": "Seul un administrateur de Home Assistant peut modifier ces réglages.",
  "draft.required": "Une valeur est nécessaire.",
  "error.not_loaded": "Le plugin VTherm Setpoint Curve n'est pas chargé.",
  "error.not_found": "Ce thermostat n'est pas géré par le plugin.",
  "error.unauthorized": "Seul un administrateur peut modifier ces réglages.",
  "error.connection": "Home Assistant n'a pas répondu. Réessaie.",
  "error.unknown": "La modification a été refusée.",
  "error.unknown_field": "Réglage inconnu.",
  "error.wrong_type": "Type de valeur incorrect.",
  "error.value_out_of_range": "La valeur doit être entre {min} et {max}.",
  "error.text_too_long": "Au plus {max} caractères.",
  "error.not_for_central": "Ce réglage n'existe que pour un thermostat.",
  "error.curve_not_finite": "La courbe a besoin de nombres.",
  "error.curve_same_gap": "Les deux points ont le même écart : les écarts doivent être différents.",
  "error.curve_offset_range": "Chaque décalage doit être compris entre 0 et le décalage maximal ({max_offset} °C).",
  "error.curve_logistic_offset_range": "Pour la courbe en S, chaque décalage doit être plus grand que 0 et plus petit que le décalage maximal ({max_offset} °C), sans être égal à l'un ou à l'autre : la courbe s'en approche sans jamais les atteindre. Prends une valeur un peu à l'intérieur (par exemple 0,95 au lieu de 1 avec un maximum de 1), ou augmente le décalage maximal.",
  "error.curve_not_decreasing": "Pour la courbe en S, le point qui a le plus grand écart doit avoir le plus petit décalage.",
  "error.curve_unknown_type": "Type de courbe inconnu.",
  "error.formula.empty": "La formule est vide.",
  "error.formula.too_long": "La formule dépasse 255 caractères.",
  "error.formula.too_deep": "Trop de parenthèses imbriquées (position {position}).",
  "error.formula.unexpected_char": "Caractère « {text} » non autorisé (position {position}).",
  "error.formula.unexpected_token": "« {text} » inattendu à la position {position}.",
  "error.formula.unexpected_end": "La formule s'arrête trop tôt (position {position}).",
  "error.formula.missing_parenthesis": "La parenthèse ouverte à la position {position} n'est jamais fermée.",
  "error.formula.decimal_comma": "Virgule à la position {position} : écris les décimales avec un point (0.5).",
  "error.formula.unknown_name": "Nom inconnu « {text} » (position {position}). La variable s'appelle x.",
  "error.formula.unknown_function": "Fonction inconnue « {text} » (position {position}).",
  "error.formula.not_a_function": "« {text} » n'est pas une fonction (position {position}).",
  "error.formula.missing_arguments": "La fonction « {text} » a besoin de parenthèses (position {position}).",
  "error.formula.argument_count": "Mauvais nombre de valeurs pour « {text} » (position {position}).",
  "error.formula.division_by_zero": "division par zéro",
  "error.formula.math_domain": "calcul impossible (racine d'un nombre négatif, logarithme de 0…)",
  "error.formula.overflow": "nombre trop grand",
  "error.formula.not_finite": "le résultat n'est pas un nombre",
  "error.formula.unknown": "Formule incorrecte.",
  "warning.formula": "La formule ne se calcule pas pour un écart de {gap} °C : {reason}. Pour un tel écart, le plugin laisse la consigne de Versatile Thermostat telle quelle.",
  "summary.item": "{label} : {value}",
  "summary.point": "écart {gap} °C → décalage {offset} °C",
  "summary.indoor": "gain {gain}, facteur entre {min} et {max}",
  "summary.off": "éteinte",
  "action.retry": "Réessayer",
  "indoor.gap_heat": "écart intérieur (consigne − pièce)",
  "indoor.gap_cool": "écart intérieur (pièce − consigne, clim)",
  "indoor.example": "{name} : consigne {setpoint} °C, pièce {indoor} °C → {gap_label} = {e} °C → facteur 1 − {gain} × {e} = {raw}, gardé entre {min} et {max} : {factor} → décalage {offset} × {factor} = {final} °C",
  "indoor.no_room": "{name} : température de la pièce inconnue, facteur 1.",
  "indoor.help": "Le facteur multiplie le décalage de la courbe. Quand la pièce est plus froide que la consigne (chauffage), le facteur baisse : la consigne envoyée reste plus proche de celle demandée, pour chauffer la pièce plus vite. Quand la pièce est plus chaude, le facteur monte.",
  "indoor.chart_x": "Écart intérieur (°C)",
  "indoor.chart_y": "Facteur",
  "indoor.chart_label": "Facteur de la correction intérieure",
  "indoor.marker": "{name} : écart intérieur {e} °C → facteur {factor}",
  "table.title": "Thermostats qui suivent les réglages centraux, avec ces réglages",
  "table.thermostat": "Thermostat",
  "table.settings": "Réglages",
  "table.central": "centraux",
  "table.own": "propres",
  "table.gap": "Écart",
  "table.curve": "Courbe",
  "table.factor": "Facteur",
  "table.final": "Décalage",
  "table.unrounded": "Avant arrondi",
  "table.sent": "Envoyé",
  "table.off": "éteinte",
  "table.none": "—",
  "page.title": "Courbes de consigne",
  "page.intro": "Les courbes de tous les thermostats gérés par le plugin, avec la position actuelle de chacun. Les réglages se modifient dans la configuration générale (réglages centraux) ou dans le menu de chaque thermostat.",
  "page.central": "Réglages centraux",
  "page.own": "{name} (réglages propres)",
  "page.none": "Aucun thermostat n'est géré par le plugin.",
  "widget.title": "Courbe de consigne",
  "widget.sent": "Envoyé {value} °C",
  "widget.detail": "Écart {gap} °C · décalage {offset} °C",
  "widget.central": "Réglages centraux",
  "widget.own": "Réglages propres"
}, _t = Bt(Se, { fr: Mr }), l = _t.t;
function Pr(o) {
  return o in Se ? o : void 0;
}
function E(o, e) {
  return o in Se ? o : e;
}
const Or = [
  "curve_type",
  "gap_1",
  "offset_1",
  "gap_2",
  "offset_2",
  "max_offset",
  "formula",
  "hysteresis",
  "indoor_enabled",
  "indoor_gain",
  "factor_min",
  "factor_max"
];
function vt(o, e, t) {
  return t !== void 0 && o.use_central === !0 && e.use_central === !1 ? { ...t, enabled: o.enabled, use_central: !1 } : o;
}
function Nr(o, e, t) {
  return { ...vt(o, e, t), ...e };
}
function Rr(o, e, t, r) {
  const s = { ...e, ...t };
  if (bt(o, s))
    for (const n of Or)
      delete s[n];
  const i = vt(o, s, r);
  for (const [n, a] of Object.entries(s))
    n !== "use_central" && i[n] === a && delete s[n];
  return s.use_central === o.use_central && delete s.use_central, s;
}
function bt(o, e) {
  return (e.use_central ?? o.use_central) === !0;
}
function z(o, e, t = 2) {
  if (!Number.isFinite(o))
    return "—";
  try {
    return new Intl.NumberFormat(e || "en", { maximumFractionDigits: t }).format(o);
  } catch {
    return String(Math.round(o * 10 ** t) / 10 ** t);
  }
}
function Je(o, e) {
  if (!(e > 0))
    return o;
  const t = Math.max(0, Math.ceil(-Math.log10(e)) + 1);
  return Number((Math.round(o / e) * e).toFixed(t));
}
function qr(o, e) {
  const t = {};
  for (const [r, s] of Object.entries(o))
    typeof s == "number" ? t[r] = r === "position" ? s : z(s, e) : typeof s == "string" && (t[r] = s);
  return t;
}
function Xe(o, e) {
  const t = qr(o.details, e);
  return o.code.startsWith("curve_formula_") ? Lr(o.code.slice(14), t) : l(E(`error.${o.code}`, "error.unknown"), t);
}
function Lr(o, e) {
  const t = { position: "?", text: "", ...e };
  return l(E(`error.formula.${o}`, "error.formula.unknown"), t);
}
function Ur(o, e) {
  return l("warning.formula", {
    gap: z(o.gap, e),
    reason: l(E(`error.formula.${o.code}`, "error.formula.unknown"))
  });
}
function $t(o) {
  return l(E(`error.${o}`, "error.connection"));
}
function ke(o) {
  return l(typeof o == "string" ? E(`status.${o}`, "status.unknown") : "status.unknown");
}
const Fr = 250, yt = 400, zr = 2500, Ir = [
  { key: "example.line", formula: "2 - 0.1 * x" },
  { key: "example.clamp", formula: "clamp(3 - 0.12 * x, 0.5, 2.5)" },
  { key: "example.sigmoid", formula: "3 * sigmoid((8 - x) / 3)" },
  { key: "example.steps", formula: "si(x < 5, 2, 2 - 0.15 * (x - 5))" },
  { key: "example.exp", formula: "2 * exp(-x / 12)" }
], xt = {
  max_offset: "field.max_offset.label",
  hysteresis: "field.hysteresis.label",
  indoor_gain: "field.indoor_gain.label",
  factor_min: "field.factor_min.label",
  factor_max: "field.factor_max.label"
};
function wt(o) {
  if (!(typeof o.setpoint != "number" || typeof o.indoor != "number"))
    return o.mode === "cool" ? o.indoor - o.setpoint : o.setpoint - o.indoor;
}
function jr(o, e, t, r) {
  const s = r.flatMap((c) => {
    const u = wt(c);
    return u === void 0 || c.factor === void 0 ? [] : [{ uid: c.uid, name: c.name, gap: Math.round(u * 100) / 100, offset: c.factor }];
  }), i = s.map((c) => c.gap), n = Math.floor(Math.min(-3, ...i) - 1), a = Math.ceil(Math.max(3, ...i) + 1), d = [];
  for (let c = 0; c <= 120; c += 1) {
    const u = n + (a - n) * c / 120;
    d.push([u, Math.min(t, Math.max(e, 1 - o * u))]);
  }
  return {
    points: d,
    range: [n, a],
    maxOffset: t,
    handles: [],
    markers: s,
    baseLabel: l("indoor.chart_y"),
    maxLabel: l("field.factor_max.label")
  };
}
function Dr(o) {
  const e = /^(gap|offset)_([12])$/.exec(o);
  if (e !== null)
    return l("summary.item", {
      label: l(e[2] === "1" ? "field.point_1" : "field.point_2"),
      value: l(e[1] === "gap" ? "field.gap.label" : "field.offset.label")
    });
  const r = {
    ...xt,
    curve_type: "field.curve_type.label",
    formula: "field.formula.label",
    indoor_enabled: "field.indoor_enabled.label",
    enabled: "field.enabled.label",
    use_central: "field.use_central.label"
  }[o];
  return r === void 0 ? void 0 : l(r);
}
const Hr = { min: -1e3, max: 1e3, step: 0.05, unit: null };
class _e extends A {
  constructor() {
    super(), this._signature = "", this._previewRequest = 0, this._loadRequest = 0, this.hass = void 0, this.narrow = !1, this.values = {}, this.errors = {}, this.draft = void 0, this._snapshot = void 0, this._changes = {}, this._preview = void 0, this._previewProblem = void 0, this._loadError = void 0, this._saving = !1, this._saveProblem = void 0, this._saved = !1, this._empty = /* @__PURE__ */ new Set();
  }
  static {
    this.styles = [
      ft,
      K`
      :host {
        display: block;
        padding: 16px;
        color: var(--primary-text-color);
      }
      ha-card,
      .card {
        display: block;
        max-width: 1240px;
      }
      /* Quand ha-card n'est pas défini : un cadre simple. */
      .card {
        background-color: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: var(--ha-card-border-radius, 12px);
      }
      .card h2 {
        margin: 0;
        padding: 16px 16px 0;
        font-size: 20px;
        font-weight: 500;
      }
      .card-content {
        padding: 0 16px 16px;
      }
      .intro {
        color: var(--secondary-text-color);
        margin: 0 0 12px;
      }
      h3 {
        font-size: 1rem;
        font-weight: 500;
        margin: 20px 0 8px;
      }
      .points {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0 16px;
      }
      .point-title {
        grid-column: 1 / -1;
        font-weight: 500;
        color: var(--secondary-text-color);
        margin: 4px 0 4px;
      }
      .chart {
        margin: 8px 0 16px;
      }
      .gap-help {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
        margin: 4px 0 0;
      }
      .now {
        margin: 0 0 16px;
        padding: 12px;
        border-radius: 8px;
        background: var(--secondary-background-color);
      }
      .now .title {
        font-weight: 500;
        margin-bottom: 4px;
      }
      .now .detail {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
      }
      .summary {
        margin: 0;
        padding: 0;
        list-style: none;
        color: var(--secondary-text-color);
      }
      .summary li {
        margin: 2px 0;
      }
      .summary code,
      .help code {
        font-family: var(--code-font-family, monospace);
      }
      ha-alert,
      .plain-alert {
        display: block;
        margin: 8px 0;
      }
      .help ul {
        margin: 4px 0 8px;
        padding-left: 20px;
      }
      .help li {
        margin: 2px 0;
      }
      .example {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      details.help {
        margin: 8px 0;
      }
      details.help > summary {
        cursor: pointer;
        font-weight: 500;
      }
      .footer {
        border-top: 1px solid var(--divider-color);
      }
      .messages {
        padding: 8px 16px 0;
      }
      .unsaved,
      .saved {
        color: var(--secondary-text-color);
      }
      .card-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 8px 16px 16px;
      }
      .stored-formula {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
        margin: 4px 0 12px;
      }
      .stored-formula code {
        font-family: var(--code-font-family, monospace);
      }
      .table-wrap {
        overflow-x: auto;
      }
      table {
        border-collapse: collapse;
        width: 100%;
        font-size: 0.875rem;
      }
      th,
      td {
        padding: 6px 8px;
        text-align: right;
        border-bottom: 1px solid var(--divider-color);
        white-space: nowrap;
      }
      th:first-child,
      td:first-child {
        text-align: left;
      }
      th {
        color: var(--secondary-text-color);
        font-weight: 500;
      }
      .helper {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
      }
      .read-only {
        color: var(--secondary-text-color);
        padding: 12px 16px;
      }
    `
    ];
  }
  static {
    this.properties = {
      hass: { attribute: !1 },
      narrow: { attribute: !1 },
      values: { attribute: !1 },
      errors: { attribute: !1 },
      draft: { attribute: !1 },
      _snapshot: { state: !0 },
      _changes: { state: !0 },
      _preview: { state: !0 },
      _previewProblem: { state: !0 },
      _loadError: { state: !0 },
      _saving: { state: !0 },
      _saveProblem: { state: !0 },
      _saved: { state: !0 },
      _empty: { state: !0 }
    };
  }
  // --- cycle de vie --------------------------------------------------------
  connectedCallback() {
    super.connectedCallback(), this.hasUpdated && this.hass !== void 0 && this._load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), clearTimeout(this._previewTimer), clearTimeout(this._reloadTimer), clearTimeout(this._savedTimer);
  }
  updated(e) {
    if (!e.has("hass") || this.hass === void 0)
      return;
    const t = gt(this.hass);
    if (e.get("hass") === void 0) {
      this._signature = t, this._load();
      return;
    }
    t !== this._signature && (this._signature = t, clearTimeout(this._reloadTimer), this._reloadTimer = setTimeout(() => {
      this._load();
    }, yt));
  }
  /**
   * L'écran montre un autre ensemble de réglages (le tableau de bord garde le
   * même élément quand on passe d'un thermostat à l'autre) : on oublie tout
   * ce qui concernait le précédent, puis on relit l'état.
   */
  resetForNewTarget() {
    clearTimeout(this._previewTimer), clearTimeout(this._savedTimer), this._changes = {}, this._empty = /* @__PURE__ */ new Set(), this._preview = void 0, this._previewProblem = void 0, this._saveProblem = void 0, this._saved = !1, this._previewRequest += 1, this._load();
  }
  /** Lit tout l'état, puis recalcule le graphique. Le brouillon est gardé. */
  async _load() {
    const e = this.hass;
    if (e === void 0)
      return;
    const t = ++this._loadRequest;
    try {
      const r = await nt(e);
      if (t !== this._loadRequest)
        return;
      this._snapshot = r, this._loadError = void 0, this._requestPreview();
    } catch (r) {
      t === this._loadRequest && (this._loadError = X(r));
    }
  }
  // --- valeurs -------------------------------------------------------------
  get language() {
    return this.hass?.locale?.language ?? this.hass?.language ?? "en";
  }
  format(e, t = 2) {
    return typeof e == "number" ? z(e, this.language, t) : "—";
  }
  /** Les réglages centraux, pour un thermostat qui cesse de les suivre. */
  centralFor(e) {
    return this.target === re ? void 0 : e.central;
  }
  /** Les valeurs affichées : enregistrées, avec le brouillon par-dessus. */
  edited(e, t) {
    return Nr(t, this._changes, this.centralFor(e));
  }
  /** L'utilisateur peut-il modifier ? Les administrateurs seulement (comme la commande « save »). */
  get canEdit() {
    return this.hass?.user?.is_admin !== !1;
  }
  limit(e, t) {
    return e.limits[t] ?? Hr;
  }
  // --- brouillon -----------------------------------------------------------
  /** Ajoute des modifications au brouillon, puis recalcule le graphique. */
  propose(e) {
    const t = this._snapshot, r = t === void 0 ? void 0 : this.savedValues(t);
    if (t === void 0 || r === void 0)
      return;
    this._changes = Rr(r, this._changes, e, this.centralFor(t)), this._saveProblem = void 0, this._saved = !1;
    const s = this.shownFields(this.edited(t, r));
    [...this._empty].some((i) => !s.has(i)) && (this._empty = new Set([...this._empty].filter((i) => s.has(i)))), this._schedulePreview();
  }
  /**
   * Les réglages affichés dans l'écran, pour ces valeurs. Un refus qui
   * concerne un réglage caché est affiché en haut, avec le nom du réglage.
   */
  shownFields(e) {
    const t = ["curve", "curve_type", "max_offset", "hysteresis", "indoor_enabled"];
    return e.curve_type === "formula" ? t.push("formula") : t.push("gap_1", "offset_1", "gap_2", "offset_2"), e.indoor_enabled === !0 && t.push("indoor_gain", "factor_min", "factor_max"), new Set(t);
  }
  /** Les réglages affichés en ce moment (aucun avant la lecture de l'état). */
  _currentShown() {
    const e = this._snapshot, t = e === void 0 ? void 0 : this.savedValues(e);
    return e === void 0 || t === void 0 ? /* @__PURE__ */ new Set() : this.shownFields(this.edited(e, t));
  }
  /** Un champ numérique a changé ; vide, il bloque l'enregistrement. */
  proposeNumber(e, t) {
    const r = new Set(this._empty);
    if (t === void 0) {
      r.add(e), this._empty = r;
      return;
    }
    r.delete(e), this._empty = r, this.propose({ [e]: t });
  }
  _schedulePreview() {
    clearTimeout(this._previewTimer), this._previewTimer = setTimeout(() => this._requestPreview(), Fr);
  }
  /** Demande au plugin la courbe du brouillon. */
  _requestPreview() {
    const e = this.hass;
    if (e === void 0)
      return;
    clearTimeout(this._previewTimer);
    const t = ++this._previewRequest;
    oe(e, this.target, this._changes).then(
      (r) => {
        t === this._previewRequest && (se(r) ? (this._preview = r, this._previewProblem = void 0, this._dropDiscardedFormula(r)) : this._previewProblem = r.error);
      },
      (r) => {
        t === this._previewRequest && (this._previewProblem = { code: X(r), field: null, details: {} });
      }
    );
  }
  /**
   * Une formule incorrecte écrite puis abandonnée pour un autre type de courbe
   * ne serait pas enregistrée : le plugin garde la dernière formule valide (il
   * le dit dans sa réponse). On l'enlève donc du brouillon : l'écran montre la
   * formule qui sera vraiment gardée, et la retrouve si l'on revient au type
   * « formule ».
   */
  _dropDiscardedFormula(e) {
    const t = this._changes.formula;
    e.curve_type === "formula" || typeof t != "string" || typeof e.formula != "string" || t !== e.formula && this.propose({ formula: e.formula });
  }
  /** La situation de chaque thermostat concerné, d'après le dernier aperçu. */
  get previewMarkers() {
    return this._preview?.markers ?? [];
  }
  /** Le brouillon (lecture seule pour les écrans). */
  get changes() {
    return this._changes;
  }
  get dirty() {
    return Object.keys(this._changes).length > 0 || this._empty.size > 0;
  }
  async _save() {
    const e = this.hass;
    if (!(e === void 0 || this._saving || !this.dirty || this._empty.size > 0)) {
      this._saving = !0, this._saveProblem = void 0;
      try {
        const t = await rr(e, this.target, this._changes);
        t.ok ? (this._snapshot = t.snapshot, this._changes = {}, this._saved = !0, clearTimeout(this._savedTimer), this._savedTimer = setTimeout(() => this._saved = !1, zr), this._requestPreview()) : this._saveProblem = t.error;
      } catch (t) {
        this._saveProblem = { code: X(t), field: null, details: {} };
      } finally {
        this._saving = !1;
      }
    }
  }
  _discard() {
    this._changes = {}, this._empty = /* @__PURE__ */ new Set(), this._saveProblem = void 0, this._previewProblem = void 0, this._requestPreview();
  }
  // --- dessin --------------------------------------------------------------
  render() {
    const e = this.hass;
    return e === void 0 ? h`` : this._frame(this._renderInside(e));
  }
  _renderInside(e) {
    const t = this._snapshot;
    if (t === void 0)
      return this._loadError !== void 0 ? h`<div class="card-content">
          ${w("error", $t(this._loadError))} ${Y(l("action.retry"), () => {
        this._load();
      })}
        </div>` : h`<div class="card-content"><p class="intro">${l("chart.loading")}</p></div>`;
    const r = this.savedValues(t);
    return r === void 0 ? h`<div class="card-content">${w("warning", l("error.not_found"))}</div>` : h`<div class="card-content">${this.renderContent(e, t, r)}</div>
      ${this._renderFooter()}`;
  }
  /** Le cadre de la carte : ha-card, ou un cadre simple. */
  _frame(e) {
    return $("ha-card") ? h`<ha-card .header=${this.cardTitle}>${e}</ha-card>` : h`<div class="card"><h2>${this.cardTitle}</h2>${e}</div>`;
  }
  /** Les boutons Annuler / Enregistrer, et les messages au-dessus. */
  _renderFooter() {
    if (!this.canEdit)
      return h`<div class="footer"><div class="read-only">${l("draft.read_only")}</div></div>`;
    const e = this._saveProblem, t = [
      this.dirty ? h`<div class="unsaved">${l("draft.unsaved")}</div>` : p,
      this._saved ? h`<div class="saved" role="status">${l("draft.saved")}</div>` : p,
      e === void 0 ? p : w("error", this.labelledProblem(e))
    ], r = !this.dirty || this._saving || this._empty.size > 0;
    return h`<div class="footer">
      <div class="messages">${t}</div>
      <div class="card-actions">
        ${Y(l("draft.discard"), () => this._discard(), { disabled: !this.dirty || this._saving, className: "discard" })}
        ${Y(l(this._saving ? "draft.saving" : "draft.save"), () => {
      this._save();
    }, {
      disabled: r,
      primary: !0,
      className: "save"
    })}
      </div>
    </div>`;
  }
  /** Le réglage concerné par un refus (« curve » : la courbe entière), ou undefined. */
  _problemTarget(e) {
    return e.field ?? (e.code.startsWith("curve_") ? "curve" : void 0);
  }
  /**
   * Le refus en cours : celui du dernier aperçu (il suit chaque
   * modification), ou à défaut celui du dernier enregistrement (effacé dès la
   * modification suivante).
   */
  get _problem() {
    return this._previewProblem ?? this._saveProblem;
  }
  /** Le message d'erreur à afficher sous un champ (ou sous la courbe : field « curve »). */
  problemFor(e) {
    if (this._empty.has(e))
      return l("draft.required");
    const t = this._problem;
    if (t !== void 0)
      return this._problemTarget(t) === e ? Xe(t, this.language) : void 0;
  }
  /** Le texte d'un refus, précédé du nom du réglage quand il est connu. */
  labelledProblem(e) {
    const t = Xe(e, this.language), r = e.field === null ? void 0 : Dr(e.field);
    return r === void 0 ? t : l("summary.item", { label: r, value: t });
  }
  /**
   * Le refus qui ne peut pas s'afficher sous un champ : plugin déchargé, ou
   * réglage qui n'est pas à l'écran (point d'une droite alors que la formule
   * est choisie...). Sans cela, le graphique et l'enregistrement seraient
   * bloqués sans explication visible.
   */
  renderGeneralProblem() {
    const e = this._previewProblem;
    if (e === void 0)
      return p;
    const t = this._problemTarget(e);
    return t !== void 0 && this._currentShown().has(t) ? p : w("error", this.labelledProblem(e));
  }
  // --- le graphique ---------------------------------------------------------
  /** Le modèle du graphique : la courbe calculée et les points des réglages affichés. */
  chartModel(e) {
    const t = this._preview;
    if (t === void 0)
      return;
    const r = e.curve_type, s = [];
    if (r !== "formula")
      for (const n of [1, 2]) {
        const a = e[`gap_${n}`], d = e[`offset_${n}`];
        typeof a == "number" && typeof d == "number" && s.push([a, d]);
      }
    const i = e.max_offset;
    return {
      points: t.points,
      range: t.range,
      maxOffset: typeof i == "number" ? i : t.max_offset,
      handles: s,
      markers: t.markers
    };
  }
  renderChart(e, t, r) {
    const s = this.limit(e, "gap_1"), i = this.limit(e, "offset_1"), n = typeof t.max_offset == "number" ? t.max_offset : i.max, a = {
      gapMin: s.min,
      gapMax: s.max,
      offsetMax: Math.min(i.max, n),
      gapStep: s.step,
      offsetStep: i.step
    }, d = this._previewProblem === void 0 ? this._preview?.warning : void 0;
    return h`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${this.chartModel(t)}
        .editable=${r}
        .limits=${a}
        .stale=${this._previewProblem !== void 0}
        .language=${this.language}
        .storageKey=${this.target === re ? "central" : "thermostat"}
        @handle-change=${(c) => this._onHandle(c.detail)}
      ></vtherm-setpoint-curve-chart>
      <p class="gap-help">${l("chart.gap_help")}</p>
      ${d == null ? p : w("warning", Ur(d, this.language))}
    </div>`;
  }
  _onHandle(e) {
    const t = e.index + 1, r = new Set(this._empty);
    r.delete(`gap_${t}`), r.delete(`offset_${t}`), this._empty = r, this.propose({ [`gap_${t}`]: e.gap, [`offset_${t}`]: e.offset });
  }
  // --- l'éditeur des réglages communs ---------------------------------------
  /** Valeur numérique d'un champ (vide s'il a été vidé). */
  _numberValue(e, t) {
    if (this._empty.has(t))
      return;
    const r = e[t];
    return typeof r == "number" ? r : void 0;
  }
  renderNumber(e, t, r, s, i, n, a) {
    const d = this.limit(t, s);
    return Cr({
      hass: e,
      key: s,
      label: i,
      helper: a,
      disabled: !n,
      error: this.problemFor(s),
      value: this._numberValue(r, s),
      min: d.min,
      max: d.max,
      step: d.step,
      unit: d.unit ?? void 0,
      onChange: (c) => this.proposeNumber(s, c)
    });
  }
  /** Le graphique et tous les réglages communs (courbe, arrondi, correction intérieure). */
  renderEditor(e, t, r, s) {
    const i = r.curve_type;
    return h`
      ${this.renderChart(t, r, s && i !== "formula")} ${this.renderGeneralProblem()}
      <h3>${l("section.curve")}</h3>
      ${kr({
      hass: e,
      key: "curve_type",
      label: l("field.curve_type.label"),
      helper: typeof i == "string" ? l(E(`curve_type.${i}.helper`, "curve_type.line.helper")) : void 0,
      disabled: !s,
      error: this.problemFor("curve_type"),
      value: typeof i == "string" ? i : "line",
      options: (t.curve_types.length > 0 ? t.curve_types : tr).map((n) => ({
        value: n,
        label: l(E(`curve_type.${n}`, "curve_type.line"))
      })),
      onChange: (n) => this.propose({ curve_type: n })
    })}
      ${i === "formula" ? this._renderFormula(e, t, r, s) : this._renderPoints(e, t, r, s)}
      ${this.renderNumber(e, t, r, "max_offset", l("field.max_offset.label"), s, l("field.max_offset.helper"))}

      <h3>${l("section.rounding")}</h3>
      ${this.renderNumber(e, t, r, "hysteresis", l("field.hysteresis.label"), s, l("field.hysteresis.helper"))}

      <h3>${l("section.indoor")}</h3>
      ${me({
      key: "indoor_enabled",
      label: l("field.indoor_enabled.label"),
      helper: l("field.indoor_enabled.helper"),
      disabled: !s,
      error: this.problemFor("indoor_enabled"),
      checked: r.indoor_enabled === !0,
      onChange: (n) => this.propose({ indoor_enabled: n })
    })}
      ${r.indoor_enabled === !0 ? h`${["indoor_gain", "factor_min", "factor_max"].map(
      (n) => this.renderNumber(e, t, r, n, l(xt[n] ?? "field.indoor_gain.label"), s)
    )}
          ${this.renderIndoorExplanation(r)}` : p}
    `;
  }
  _renderPoints(e, t, r, s) {
    const i = this.problemFor("curve");
    return h`
      <div class="points">
        ${[1, 2].map(
      (n) => h`
            <div class="point-title">${l(n === 1 ? "field.point_1" : "field.point_2")}</div>
            ${this.renderNumber(e, t, r, `gap_${n}`, l("field.gap.label"), s)}
            ${this.renderNumber(e, t, r, `offset_${n}`, l("field.offset.label"), s)}
          `
    )}
      </div>
      ${i === void 0 ? p : w("error", i)} ${this._renderStoredFormula(r)}
    `;
  }
  /** La formule gardée pour plus tard, en grisé, quand un autre type de courbe est choisi. */
  _renderStoredFormula(e) {
    const t = e.formula;
    return typeof t != "string" || t.trim() === "" ? p : h`<p class="stored-formula">${l("field.formula.stored")} <code>${t}</code></p>`;
  }
  _renderFormula(e, t, r, s) {
    const i = typeof r.formula == "string" ? r.formula : "", n = this.problemFor("curve");
    return h`
      ${Sr({
      hass: e,
      key: "formula",
      label: l("field.formula.label"),
      helper: l("field.formula.helper"),
      disabled: !s,
      error: this.problemFor("formula"),
      value: i,
      maxLength: t.formula_help.max_length,
      onInput: (a) => this.propose({ formula: a })
    })}
      ${n === void 0 ? p : w("error", n)} ${this._renderHelp(t, s)}
    `;
  }
  /** L'aide des formules : variable, opérations, fonctions et exemples. */
  _renderHelp(e, t) {
    const r = e.formula_help, s = h`<div class="help">
      <p>${l("help.variable")}</p>
      <p>${l("help.constants")}</p>
      <p>${l("help.operators")}</p>
      <strong>${l("help.functions")}</strong>
      <ul>
        ${r.functions.map((i) => {
      const n = Pr(`fn.${i.name}`);
      return h`<li><code>${n === void 0 ? i.signature : l(n)}</code></li>`;
    })}
      </ul>
      <strong>${l("help.examples")}</strong>
      <ul>
        ${Ir.map(
      (i) => h`<li class="example">
            <span>${l("summary.item", { label: l(i.key), value: "" })}<code>${i.formula}</code></span>
            ${t ? Y(l("help.use"), () => this.propose({ formula: i.formula })) : p}
          </li>`
    )}
      </ul>
    </div>`;
    return $("ha-expansion-panel") ? h`<ha-expansion-panel outlined .header=${l("help.title")}>${s}</ha-expansion-panel>` : h`<details class="help"><summary>${l("help.title")}</summary>${s}</details>`;
  }
  // --- le calcul de chaque thermostat ------------------------------------------
  /** Un tableau : le calcul de chaque thermostat avec les réglages affichés (aperçu du plugin). */
  renderMarkersTable(e, t) {
    if (t.length === 0)
      return p;
    const r = (s) => typeof s == "number" ? this.format(s) : l("table.none");
    return h`
      <h3>${e}</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>${l("table.thermostat")}</th>
              <th>${l("table.gap")}</th>
              <th>${l("table.curve")}</th>
              <th>${l("table.factor")}</th>
              <th>${l("table.final")}</th>
              <th>${l("table.unrounded")}</th>
              <th>${l("table.sent")}</th>
            </tr>
          </thead>
          <tbody>
            ${t.map(
      (s) => h`<tr>
                <td>${s.name}</td>
                <td>${r(s.gap)}</td>
                <td>${r(s.offset)}</td>
                <td>${r(s.factor)}</td>
                <td>${r(s.final_offset)}</td>
                <td>${r(s.unrounded)}</td>
                <td>${s.enabled === !1 ? l("table.off") : r(s.sent)}</td>
              </tr>`
    )}
          </tbody>
        </table>
      </div>
    `;
  }
  // --- la correction intérieure, expliquée -----------------------------------
  /**
   * Ce que fait la correction intérieure, avec les chiffres de chaque
   * thermostat (calculés par le plugin avec ces réglages), et le graphique du
   * facteur selon l'écart intérieur.
   */
  renderIndoorExplanation(e) {
    const t = Number(e.indoor_gain), r = Number(e.factor_min), s = Number(e.factor_max), i = this._preview?.markers ?? [], n = i.map((a) => {
      const d = wt(a);
      return d === void 0 || a.factor === void 0 ? l("indoor.no_room", { name: a.name }) : l("indoor.example", {
        name: a.name,
        setpoint: this.format(a.setpoint),
        indoor: this.format(a.indoor),
        gap_label: l(a.mode === "cool" ? "indoor.gap_cool" : "indoor.gap_heat"),
        e: this.format(d),
        gain: this.format(t),
        raw: this.format(1 - t * d),
        min: this.format(r),
        max: this.format(s),
        factor: this.format(a.factor),
        offset: this.format(a.offset),
        final: this.format(a.final_offset)
      });
    });
    return h`
      <p class="helper">${l("indoor.help")}</p>
      ${n.length === 0 ? p : h`<ul class="summary">${n.map((a) => h`<li>${a}</li>`)}</ul>`}
      <div class="chart">
        <vtherm-setpoint-curve-chart
          .model=${jr(t, r, s, i)}
          .language=${this.language}
          .xTitle=${l("indoor.chart_x")}
          .yTitle=${l("indoor.chart_y")}
          .describe=${(a) => l("indoor.marker", { name: a.name, e: this.format(a.gap), factor: this.format(a.offset) })}
          storageKey="indoor"
        ></vtherm-setpoint-curve-chart>
      </div>
    `;
  }
  // --- la situation actuelle d'un thermostat --------------------------------
  renderNow(e, t) {
    const r = e.thermostats[t]?.diagnostic;
    if (r === void 0)
      return p;
    const s = r.attributes, i = s.status, n = [];
    if (i === "ok") {
      const a = s.indoor_factor, d = typeof a == "number" && Math.abs(a - 1) > 1e-6 ? l("chart.shift_factor", {
        offset: this.format(s.curve_offset),
        factor: this.format(a),
        final: this.format(s.offset)
      }) : l("chart.shift", { offset: this.format(s.offset) });
      n.push(h`<div class="detail">
        ${l("now.flow", {
        setpoint: this.format(s.vtherm_setpoint),
        outdoor: this.format(s.outdoor_temperature),
        gap: this.format(s.gap),
        shift: d,
        unrounded: this.format(s.unrounded_setpoint),
        sent: this.format(r.value)
      })}
      </div>`), s.held_by_hysteresis === !0 && n.push(h`<div class="detail">${l("now.held")}</div>`), s.outdoor_source === "forced" && n.push(h`<div class="detail">${l("now.outdoor_forced")}</div>`);
      const c = s.sent_per_device;
      if (typeof c == "object" && c !== null) {
        const u = Object.entries(c);
        if (new Set(u.map(([, m]) => m)).size > 1) {
          const m = u.map(([g, _]) => {
            const y = this.hass?.states[g]?.attributes.friendly_name;
            return `${typeof y == "string" ? y : g} ${this.format(_)} °C`;
          });
          n.push(h`<div class="detail">${l("now.per_device", { values: m.join(", ") })}</div>`);
        }
      }
    } else typeof r.value == "number" && n.push(h`<div class="detail">${l("now.sent", { value: this.format(r.value) })}</div>`);
    return h`<div class="now">
      <div class="title">${l("now.title")} · ${ke(i)}</div>
      ${n}
    </div>`;
  }
}
function Vr(o, e) {
  const t = (i, n) => l("summary.item", { label: i, value: n }), r = [], s = o.curve_type;
  if (r.push(t(l("field.curve_type.label"), l(E(`curve_type.${String(s)}`, "curve_type.line")))), s === "formula")
    r.push(t(l("field.formula.label"), String(o.formula ?? "")));
  else
    for (const i of [1, 2])
      r.push(
        t(
          l(i === 1 ? "field.point_1" : "field.point_2"),
          l("summary.point", { gap: e(o[`gap_${i}`]), offset: e(o[`offset_${i}`]) })
        )
      );
  return r.push(t(l("field.max_offset.label"), `${e(o.max_offset)} °C`)), r.push(t(l("field.hysteresis.label"), `${e(o.hysteresis)} °C`)), r.push(
    t(
      l("section.indoor"),
      o.indoor_enabled === !0 ? l("summary.indoor", {
        gain: e(o.indoor_gain),
        min: e(o.factor_min),
        max: e(o.factor_max)
      }) : l("summary.off")
    )
  ), r;
}
class Wr extends _e {
  get target() {
    return re;
  }
  get cardTitle() {
    return l("central.title");
  }
  savedValues(e) {
    return e.central;
  }
  renderContent(e, t, r) {
    const s = Object.values(t.thermostats).filter((i) => i.settings.use_central).map((i) => i.name);
    return h`
      <p class="intro">${l("central.intro")}</p>
      <p class="intro">
        ${s.length === 0 ? l("central.no_followers") : l("central.followers", { count: s.length, names: s.join(", ") })}
      </p>
      ${this.renderEditor(e, t, this.edited(t, r), this.canEdit)}
      ${this.renderMarkersTable(l("table.title"), this.previewMarkers)}
    `;
  }
}
class Kr extends _e {
  static {
    this.properties = {
      ..._e.properties,
      thermostatId: { type: String },
      centralValues: { attribute: !1 }
    };
  }
  constructor() {
    super(), this.thermostatId = "", this.centralValues = {};
  }
  get target() {
    return this.thermostatId;
  }
  updated(e) {
    super.updated(e), e.has("thermostatId") && e.get("thermostatId") !== void 0 && this.hass !== void 0 && this.resetForNewTarget();
  }
  get cardTitle() {
    return l("thermostat.title");
  }
  savedValues(e) {
    return e.thermostats[this.thermostatId]?.settings;
  }
  /** Les deux interrupteurs du thermostat, puis ses réglages s'il ne suit pas les réglages centraux. */
  shownFields(e) {
    const t = e.use_central === !0 ? [] : [...super.shownFields(e)];
    return /* @__PURE__ */ new Set(["enabled", "use_central", ...t]);
  }
  renderContent(e, t, r) {
    const s = this.edited(t, r), i = this.canEdit, n = bt(r, this.changes);
    return h`
      ${this.renderNow(t, this.thermostatId)}
      ${me({
      key: "enabled",
      label: l("field.enabled.label"),
      helper: l("field.enabled.helper"),
      disabled: !i,
      error: this.problemFor("enabled"),
      checked: s.enabled === !0,
      onChange: (a) => this.propose({ enabled: a })
    })}
      ${me({
      key: "use_central",
      label: l("field.use_central.label"),
      helper: l("field.use_central.helper"),
      disabled: !i,
      error: this.problemFor("use_central"),
      checked: n,
      onChange: (a) => this.propose({ use_central: a })
    })}
      ${n ? this._renderInherited(t) : this.renderEditor(e, t, s, i)}
    `;
  }
  /** Le thermostat suit les réglages centraux : le graphique et un résumé, sans modification. */
  _renderInherited(e) {
    const t = Vr(e.central, (r) => this.format(r));
    return h`
      ${this.renderChart(e, e.central, !1)} ${this.renderGeneralProblem()}
      <p class="intro">${l("central.inherited")}</p>
      <ul class="summary">
        ${t.map((r) => h`<li>${r}</li>`)}
      </ul>
    `;
  }
}
const Z = [
  "var(--accent-color, #ff9800)",
  "#9c27b0",
  "#43a047",
  "#e91e63",
  "#00acc1",
  "#795548",
  "#3f51b5",
  "#ff5722"
], ee = "curve", Qe = "handles", et = "max", tt = (o) => `t:${o}`;
function ae(o) {
  const e = o.factor;
  if (!(typeof e != "number" || o.enabled === !1 || Math.abs(e - 1) < 1e-6))
    return e;
}
function Ct(o) {
  const e = /* @__PURE__ */ new Map(), t = o.markers.map((s, i) => {
    const n = Z[i % Z.length] ?? Z[0];
    e.set(s.uid, n);
    const a = s.final_offset ?? s.offset;
    return { key: tt(s.uid), color: n, marker: s, y: typeof a == "number" ? a : null };
  }), r = [{ key: ee, color: "var(--primary-color)", points: o.points, dashed: !1 }];
  for (const s of o.curves ?? [])
    r.push({ key: tt(s.id), color: e.get(s.id) ?? Z[1], points: s.points, dashed: !1 });
  for (const { marker: s, color: i, key: n } of t) {
    const a = ae(s);
    if (a === void 0)
      continue;
    const d = o.curves?.find((c) => c.id === s.curveId)?.points ?? o.points;
    r.push({
      key: n,
      color: i,
      dashed: !0,
      points: d.map(([c, u]) => [c, u === null ? null : u * a])
    });
  }
  return { curves: r, markers: t };
}
const Gr = { width: 640, height: 280 }, Br = { width: 320, height: 110 }, Yr = 260, Zr = 1e3;
function Jr(o, e) {
  const t = e ? Br : Gr;
  if (o === void 0 || !Number.isFinite(o) || o <= 0)
    return { ...t };
  const r = Math.round(Math.min(Zr, Math.max(Yr, o)));
  return { width: r, height: e ? t.height : r < 500 ? 220 : t.height };
}
function rt(o, e) {
  if (!(o > 0) || !(e > 0))
    return 1;
  const t = o / e, r = 10 ** Math.floor(Math.log10(t)), s = t / r;
  return (s <= 1 ? 1 : s <= 2 ? 2 : s <= 5 ? 5 : 10) * r;
}
function ot(o, e, t) {
  const r = [];
  if (!(t > 0) || !(e >= o))
    return r;
  for (let s = Math.ceil(o / t) * t; s <= e + t * 1e-9 && (r.push(Number(s.toFixed(6))), !(r.length > 100)); s += t)
    ;
  return r;
}
function st(o, e = !1, t) {
  const { width: r, height: s } = Jr(t, e), [i, n] = o.range[1] > o.range[0] ? o.range : [o.range[0], o.range[0] + 1], a = Ct(o), d = [
    ...a.curves.flatMap((_) => _.points.map(([, y]) => y)),
    ...o.handles.map(([, _]) => _),
    ...a.markers.map((_) => _.y)
  ].filter((_) => typeof _ == "number" && Number.isFinite(_)), c = Math.max(0, ...d) || 1, u = o.maxOffset > 0 && o.maxOffset <= c * 1.5, f = u ? Math.max(o.maxOffset, c) * 1.1 : c * 1.2, m = rt(f, e ? 2 : 4), g = Math.ceil(f / m - 1e-9) * m;
  return {
    width: r,
    height: s,
    left: e ? 26 : 46,
    right: r - (e ? 6 : 14),
    top: e ? 6 : 14,
    bottom: s - (e ? 18 : 40),
    xMin: i,
    xMax: n,
    yMax: g,
    // Environ une graduation tous les 70 pixels.
    xTicks: ot(i, n, rt(n - i, Math.max(3, Math.round(r / 70)))),
    yTicks: ot(0, g, m),
    showMax: u
  };
}
function L(o, e) {
  return o.left + (e - o.xMin) / (o.xMax - o.xMin) * (o.right - o.left);
}
function M(o, e) {
  return o.bottom - e / o.yMax * (o.bottom - o.top);
}
function Xr(o, e, t) {
  const r = o.xMin + (e - o.left) / (o.right - o.left) * (o.xMax - o.xMin), s = (o.bottom - t) / (o.bottom - o.top) * o.yMax;
  return [r, s];
}
function Qr(o, e) {
  const t = [];
  let r = [];
  for (const [s, i] of e) {
    if (i === null || !Number.isFinite(i)) {
      r.length > 0 && t.push(r.join(" ")), r = [];
      continue;
    }
    const n = L(o, s).toFixed(1), a = M(o, Math.min(i, o.yMax)).toFixed(1);
    r.push(`${r.length === 0 ? "M" : "L"}${n} ${a}`);
  }
  return r.length > 0 && t.push(r.join(" ")), t;
}
function J(o, e, t) {
  return Math.min(t, Math.max(e, o));
}
class eo extends A {
  static {
    this.styles = K`
    :host {
      display: block;
      color: var(--secondary-text-color);
    }
    svg {
      display: block;
      width: 100%;
      height: auto;
      overflow: visible;
      touch-action: none;
      user-select: none;
    }
    .grid {
      stroke: var(--divider-color);
      stroke-width: 1;
    }
    .axis {
      stroke: var(--secondary-text-color);
      stroke-width: 1;
    }
    .label {
      fill: var(--secondary-text-color);
      font-size: 12px;
    }
    .compact .label {
      font-size: 10px;
    }
    .title {
      fill: var(--secondary-text-color);
      font-size: 12px;
    }
    .curve {
      fill: none;
      stroke: var(--primary-color);
      stroke-width: 3;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .compact .curve {
      stroke-width: 2;
    }
    .stale .curve {
      stroke: var(--disabled-text-color, var(--secondary-text-color));
      stroke-dasharray: 6 4;
    }
    .max {
      stroke: var(--secondary-text-color);
      stroke-dasharray: 4 4;
    }
    .marker-line {
      stroke-dasharray: 3 3;
    }
    .marker {
      stroke: var(--card-background-color, #fff);
      stroke-width: 2;
    }
    .dashed {
      fill: none;
      stroke-width: 2;
      stroke-dasharray: 7 5;
      stroke-linecap: round;
    }
    .other {
      fill: none;
      stroke-width: 2.5;
      stroke-linejoin: round;
    }
    .marker-name {
      fill: var(--primary-text-color);
      font-size: 12px;
    }
    .handle {
      fill: var(--card-background-color, #fff);
      stroke: var(--primary-color);
      stroke-width: 3;
      /* Le point est dessiné par-dessus sa zone : c'est la zone qui reçoit le pointeur. */
      pointer-events: none;
    }
    .handle-number {
      fill: var(--primary-color);
      font-size: 11px;
      font-weight: 600;
      pointer-events: none;
    }
    .editable .handle-zone {
      cursor: grab;
    }
    .handle-zone {
      fill: transparent;
    }
    .handle-zone:focus {
      outline: none;
    }
    .handle-zone:focus-visible + .handle,
    .dragging .handle {
      stroke-width: 5;
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 6px 0 2px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 3px 10px;
      font: inherit;
      font-size: 0.8125rem;
      color: var(--primary-text-color);
      background: none;
      border: 1px solid var(--divider-color);
      border-radius: 14px;
      cursor: pointer;
    }
    .chip[aria-pressed="false"] {
      color: var(--secondary-text-color);
      text-decoration: line-through;
      opacity: 0.7;
    }
    .chip:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 1px;
    }
    .swatch {
      display: inline-block;
      width: 14px;
      height: 0;
      border-top: 3px solid currentColor;
    }
    .swatch.dot {
      width: 10px;
      height: 10px;
      border: 0;
      border-radius: 50%;
      background: currentColor;
    }
    .swatch.dash {
      border-top-style: dashed;
    }
    .legend {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
      color: var(--secondary-text-color);
    }
    .legend li::before {
      content: "● ";
      color: var(--marker-color);
    }
    .note {
      font-size: 0.875rem;
      color: var(--secondary-text-color);
      margin: 4px 0 0;
    }
  `;
  }
  static {
    this.properties = {
      model: { attribute: !1 },
      editable: { type: Boolean },
      compact: { type: Boolean },
      stale: { type: Boolean },
      limits: { attribute: !1 },
      language: { type: String },
      storageKey: { type: String },
      xTitle: { type: String },
      yTitle: { type: String },
      describe: { attribute: !1 },
      _dragging: { state: !0 },
      _width: { state: !0 },
      _hidden: { state: !0 }
    };
  }
  constructor() {
    super(), this.model = void 0, this.editable = !1, this.compact = !1, this.stale = !1, this.limits = void 0, this.language = "", this.storageKey = "", this.xTitle = "", this.yTitle = "", this.describe = void 0, this._dragging = void 0, this._width = void 0, this._hidden = /* @__PURE__ */ new Set();
  }
  connectedCallback() {
    super.connectedCallback(), typeof ResizeObserver < "u" && (this._observer = new ResizeObserver((e) => {
      const t = e[0]?.contentRect.width;
      t !== void 0 && t > 0 && Math.abs(t - (this._width ?? 0)) > 8 && (this._width = t);
    }), this._observer.observe(this));
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._observer?.disconnect(), this._observer = void 0;
  }
  willUpdate(e) {
    e.has("editable") && !this.editable && (this._dragging = void 0, this._frozen = void 0), e.has("storageKey") && (this._hidden = ro(this.storageKey));
  }
  _format(e) {
    return z(e, this.language);
  }
  _shown(e) {
    return this.compact || !this._hidden.has(e);
  }
  /** Affiche ou masque un élément, et le retient. */
  _toggle(e) {
    const t = new Set(this._hidden);
    t.has(e) ? t.delete(e) : t.add(e), this._hidden = t, oo(this.storageKey, t);
  }
  render() {
    const e = this.model;
    if (e === void 0)
      return h`<p class="note">${l("chart.loading")}</p>`;
    const t = this._frozen ?? st(e, this.compact, this._width), r = Ct(e), s = [
      this.compact ? "compact" : "",
      this.stale ? "stale" : "",
      this.editable ? "editable" : "",
      this._dragging === void 0 ? "" : "dragging"
    ].join(" ");
    return h`
      <svg
        class=${s}
        viewBox="0 0 ${t.width} ${t.height}"
        role="group"
        aria-label=${l("chart.label")}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${this._onPointerUp}
      >
        ${this._renderAxes(t)} ${this._shown(et) ? this._renderMax(t, e) : p}
        ${r.curves.filter((i) => this._shown(i.key)).map((i) => this._renderCurve(t, i))}
        ${r.markers.filter((i) => this._shown(i.key)).map((i) => this._renderMarker(t, i))}
        ${this._shown(Qe) ? e.handles.map((i, n) => this._renderHandle(t, i, n)) : p}
      </svg>
      ${this.compact ? p : this._renderLegend(t, e, r.markers)}
    `;
  }
  _renderCurve(e, t) {
    const r = t.key === ee ? "curve" : t.dashed ? "dashed" : "other", s = t.key === ee ? "" : `stroke: ${t.color}`;
    return Qr(e, t.points).map((i) => v`<path class=${r} style=${s} d=${i}></path>`);
  }
  _renderAxes(e) {
    const t = this.compact;
    return v`
      ${e.yTicks.map(
      (r) => v`
          <line class="grid" x1=${e.left} x2=${e.right} y1=${M(e, r)} y2=${M(e, r)}></line>
          <text class="label" x=${e.left - 6} y=${M(e, r) + 4} text-anchor="end">${this._format(r)}</text>`
    )}
      ${e.xTicks.map(
      (r) => v`
          <line class="grid" x1=${L(e, r)} x2=${L(e, r)} y1=${e.top} y2=${e.bottom}></line>
          <text class="label" x=${L(e, r)} y=${e.bottom + (t ? 13 : 16)} text-anchor="middle">${this._format(r)}</text>`
    )}
      <line class="axis" x1=${e.left} x2=${e.right} y1=${e.bottom} y2=${e.bottom}></line>
      <line class="axis" x1=${e.left} x2=${e.left} y1=${e.top} y2=${e.bottom}></line>
      ${t ? p : v`
            <text class="title" x=${(e.left + e.right) / 2} y=${e.height - 4} text-anchor="middle">${this.xTitle || l("chart.axis.gap")}</text>
            <text class="title" transform="translate(12 ${(e.top + e.bottom) / 2}) rotate(-90)" text-anchor="middle">${this.yTitle || l("chart.axis.offset")}</text>`}
    `;
  }
  _renderMax(e, t) {
    if (!e.showMax)
      return p;
    const r = M(e, t.maxOffset);
    return v`
      <line class="max" x1=${e.left} x2=${e.right} y1=${r} y2=${r}></line>
      ${this.compact ? p : v`<text class="label" x=${e.right - 4} y=${r - 5} text-anchor="end">${l("chart.max", { value: this._format(t.maxOffset) })}</text>`}
    `;
  }
  _renderMarker(e, t) {
    const r = t.marker;
    if (r.gap < e.xMin || r.gap > e.xMax)
      return p;
    const s = L(e, r.gap), i = `stroke: ${t.color}`;
    if (t.y === null)
      return v`<line class="marker-line" style=${i} x1=${s} x2=${s} y1=${e.top} y2=${e.bottom}></line>`;
    const n = M(e, Math.min(t.y, e.yMax));
    return v`
      <line class="marker-line" style=${i} x1=${s} x2=${s} y1=${n} y2=${e.bottom}></line>
      <circle class="marker" style=${`fill: ${t.color}`} cx=${s} cy=${n} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(r)}</title>
      </circle>
      ${// Sur un écran étroit, les noms se chevaucheraient : ils restent dans la légende.
    this.compact || e.width < 500 ? p : v`<text class="marker-name" x=${s + 9} y=${n - 9}>${r.name}</text>`}
    `;
  }
  /** La description d'un thermostat : écart, décalage, facteur, valeur arrondie envoyée. */
  _markerText(e) {
    return this.describe?.(e) ?? to(e, (t) => this._format(t));
  }
  _renderHandle(e, [t, r], s) {
    const i = L(e, J(t, e.xMin, e.xMax)), n = M(e, J(r, 0, e.yMax)), a = l("chart.handle", { index: s + 1, gap: this._format(t), offset: this._format(r) }), d = this.editable ? v`<circle class="handle-zone" cx=${i} cy=${n} r="18" tabindex="0" role="button" aria-label=${a}
          @pointerdown=${(c) => this._onPointerDown(c, s)}
          @keydown=${(c) => this._onKey(c, s)}></circle>` : v`<circle class="handle-zone" cx=${i} cy=${n} r="10"><title>${a}</title></circle>`;
    return v`
      ${d}
      <circle class="handle" cx=${i} cy=${n} r=${this.compact ? 4 : 8}></circle>
      ${this.compact ? p : v`<text class="handle-number" x=${i} y=${n + 4} text-anchor="middle">${s + 1}</text>`}
    `;
  }
  /** La légende cliquable, puis la description de chaque thermostat affiché. */
  _renderLegend(e, t, r) {
    const s = (a, d, c) => h`<button
      class="chip"
      type="button"
      aria-pressed=${this._hidden.has(a) ? "false" : "true"}
      @click=${() => this._toggle(a)}
    >
      ${c}${d}
    </button>`, i = (a, d = "") => h`<span class="swatch ${d}" style="color: ${a}"></span>`, n = r.filter((a) => this._shown(a.key));
    return h`
      <div class="chips" role="group" aria-label=${l("chart.legend.label")}>
        ${t.points.length > 0 ? s(ee, t.baseLabel ?? l("chart.legend.curve"), i("var(--primary-color)")) : p}
        ${t.handles.length > 0 ? s(Qe, l("chart.legend.handles"), i("var(--primary-color)", "dot")) : p}
        ${e.showMax ? s(et, t.maxLabel ?? l("chart.legend.max"), i("var(--secondary-text-color)", "dash")) : p}
        ${r.map(
      (a) => s(a.key, a.marker.name, i(a.color, ae(a.marker) === void 0 ? "dot" : "dash"))
    )}
      </div>
      ${n.length === 0 ? p : h`<ul class="legend">
            ${n.map((a) => h`<li style="--marker-color: ${a.color}">${this._markerText(a.marker)}</li>`)}
          </ul>`}
      ${r.some((a) => ae(a.marker) !== void 0) ? h`<p class="note">${l("chart.dashed_help")}</p>` : p}
      ${!e.showMax && t.maxOffset > 0 ? h`<p class="note">${l("chart.max_outside", { value: this._format(t.maxOffset) })}</p>` : p}
      ${this.stale ? h`<p class="note">${l("chart.stale")}</p>` : p}
    `;
  }
  // --- déplacement des points ----------------------------------------------
  _onPointerDown(e, t) {
    if (!this.editable || this.model === void 0)
      return;
    e.preventDefault(), this._frozen = st(this.model, this.compact, this._width), this._dragging = t;
    const r = this.renderRoot.querySelector("svg");
    try {
      r?.setPointerCapture(e.pointerId);
    } catch {
    }
  }
  _onPointerMove(e) {
    const t = this._dragging, r = this._frozen;
    if (t === void 0 || r === void 0)
      return;
    const s = this._svgPoint(e);
    if (s !== void 0) {
      const [i, n] = Xr(r, s[0], s[1]);
      this._emit(t, i, n);
    }
  }
  _onPointerUp() {
    this._dragging !== void 0 && (this._dragging = void 0, this._frozen = void 0);
  }
  /** Les flèches déplacent le point d'un pas (de dix pas avec Maj). */
  _onKey(e, t) {
    const r = this.model?.handles[t], s = this.limits;
    if (r === void 0 || s === void 0)
      return;
    const i = e.shiftKey ? 10 : 1, a = {
      ArrowLeft: [-s.gapStep * i, 0],
      ArrowRight: [s.gapStep * i, 0],
      ArrowUp: [0, s.offsetStep * i],
      ArrowDown: [0, -s.offsetStep * i]
    }[e.key];
    a !== void 0 && (e.preventDefault(), this._emit(t, r[0] + a[0], r[1] + a[1]));
  }
  /** Envoie le nouveau point, arrondi aux pas et gardé dans les bornes. */
  _emit(e, t, r) {
    const s = this.limits;
    if (s === void 0)
      return;
    const i = {
      index: e,
      gap: Je(J(t, s.gapMin, s.gapMax), s.gapStep),
      offset: Je(J(r, 0, s.offsetMax), s.offsetStep)
    };
    this.dispatchEvent(new CustomEvent("handle-change", { detail: i, bubbles: !0, composed: !0 }));
  }
  /** La position du pointeur, en unités du SVG. */
  _svgPoint(e) {
    const t = this.renderRoot.querySelector("svg"), r = t?.getScreenCTM?.();
    if (t == null || r === null || r === void 0)
      return;
    const s = r.inverse();
    return [
      s.a * e.clientX + s.c * e.clientY + s.e,
      s.b * e.clientX + s.d * e.clientY + s.f
    ];
  }
}
function to(o, e) {
  const t = e(o.gap);
  if (o.offset === null)
    return l("chart.marker_no_value", { name: o.name, gap: t });
  const r = ae(o), s = r === void 0 || o.final_offset === void 0 ? l("chart.shift", { offset: e(o.offset) }) : l("chart.shift_factor", { offset: e(o.offset), factor: e(r), final: e(o.final_offset) });
  let i = l("chart.marker", { name: o.name, gap: t, shift: s });
  return o.enabled === !1 ? i += l("chart.marker_off") : typeof o.sent == "number" && (i += typeof o.unrounded == "number" ? l("chart.marker_sent", { unrounded: e(o.unrounded), sent: e(o.sent) }) : l("chart.marker_sent_only", { sent: e(o.sent) }), o.held === !0 && (i += l("chart.marker_held"))), i;
}
function ro(o) {
  if (o === "")
    return /* @__PURE__ */ new Set();
  try {
    const e = window.localStorage.getItem(`vtherm-setpoint-curve:${o}`), t = e === null ? [] : JSON.parse(e);
    return new Set(Array.isArray(t) ? t.filter((r) => typeof r == "string") : []);
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function oo(o, e) {
  if (o !== "")
    try {
      window.localStorage.setItem(`vtherm-setpoint-curve:${o}`, JSON.stringify([...e]));
    } catch {
    }
}
function so(o) {
  const e = o.central, t = Object.entries(o.own);
  if ((e ?? t[0]?.[1]) === void 0)
    return;
  const s = [...e?.markers ?? []], i = t.map(([a, d]) => {
    for (const c of d.markers)
      s.push({ ...c, curveId: a });
    return { id: a, label: o.snapshot.thermostats[a]?.name ?? a, points: d.points };
  }), n = [e, ...t.map(([, a]) => a)].filter((a) => a !== void 0);
  return {
    points: e?.points ?? [],
    range: [Math.min(...n.map((a) => a.range[0])), Math.max(...n.map((a) => a.range[1]))],
    maxOffset: Math.max(...n.map((a) => a.max_offset)),
    handles: [],
    markers: s,
    curves: i,
    baseLabel: l("page.central")
  };
}
class io extends A {
  constructor() {
    super(), this._signature = "", this._request = 0, this.hass = void 0, this.narrow = !1, this._data = void 0, this._error = void 0;
  }
  static {
    this.styles = [
      ft,
      K`
      :host {
        display: block;
        padding: 16px;
        color: var(--primary-text-color);
      }
      ha-card,
      .card {
        display: block;
        max-width: 1240px;
      }
      .card {
        background-color: var(--card-background-color);
        border: 1px solid var(--divider-color);
        border-radius: var(--ha-card-border-radius, 12px);
      }
      .card h2 {
        margin: 0;
        padding: 16px 16px 0;
        font-size: 20px;
        font-weight: 500;
      }
      .card-content {
        padding: 0 16px 16px;
      }
      .intro {
        color: var(--secondary-text-color);
      }
      .table-wrap {
        overflow-x: auto;
        margin-top: 12px;
      }
      table {
        border-collapse: collapse;
        width: 100%;
        font-size: 0.875rem;
      }
      th,
      td {
        padding: 6px 8px;
        text-align: right;
        border-bottom: 1px solid var(--divider-color);
        white-space: nowrap;
      }
      th:first-child,
      td:first-child,
      th:nth-child(2),
      td:nth-child(2),
      td:last-child,
      th:last-child {
        text-align: left;
      }
      th {
        color: var(--secondary-text-color);
        font-weight: 500;
      }
    `
    ];
  }
  static {
    this.properties = {
      hass: { attribute: !1 },
      narrow: { attribute: !1 },
      _data: { state: !0 },
      _error: { state: !0 }
    };
  }
  disconnectedCallback() {
    super.disconnectedCallback(), clearTimeout(this._timer);
  }
  updated(e) {
    if (!e.has("hass") || this.hass === void 0)
      return;
    const t = gt(this.hass);
    e.get("hass") === void 0 ? (this._signature = t, this._load()) : t !== this._signature && (this._signature = t, clearTimeout(this._timer), this._timer = setTimeout(() => {
      this._load();
    }, yt));
  }
  /** Lit l'état, puis la courbe des réglages centraux et celle de chaque thermostat qui a ses propres réglages. */
  async _load() {
    const e = this.hass;
    if (e === void 0)
      return;
    const t = ++this._request;
    try {
      const r = await nt(e), s = Object.entries(r.thermostats).filter(([, c]) => !c.settings.use_central).map(([c]) => c), i = Object.values(r.thermostats).some((c) => c.settings.use_central), [n, ...a] = await Promise.all([
        i ? oe(e, re, {}) : Promise.resolve(void 0),
        ...s.map((c) => oe(e, c, {}))
      ]);
      if (t !== this._request)
        return;
      const d = {};
      a.forEach((c, u) => {
        const f = s[u];
        f !== void 0 && c !== void 0 && se(c) && (d[f] = c);
      }), this._data = { snapshot: r, central: n !== void 0 && se(n) ? n : void 0, own: d }, this._error = void 0;
    } catch (r) {
      t === this._request && (this._error = X(r));
    }
  }
  _format(e) {
    const t = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof e == "number" ? z(e, t) : l("table.none");
  }
  render() {
    if (this.hass === void 0)
      return h``;
    const t = this._renderContent();
    return $("ha-card") ? h`<ha-card .header=${l("page.title")}><div class="card-content">${t}</div></ha-card>` : h`<div class="card"><h2>${l("page.title")}</h2><div class="card-content">${t}</div></div>`;
  }
  _renderContent() {
    if (this._error !== void 0)
      return w("error", $t(this._error));
    const e = this._data;
    if (e === void 0)
      return h`<p class="intro">${l("chart.loading")}</p>`;
    if (Object.keys(e.snapshot.thermostats).length === 0)
      return h`<p class="intro">${l("page.none")}</p>`;
    const t = so(e), r = this.hass?.locale?.language ?? this.hass?.language ?? "en", s = [...e.central?.markers ?? [], ...Object.values(e.own).flatMap((i) => i.markers)];
    return h`
      <p class="intro">${l("page.intro")}</p>
      ${t === void 0 ? p : h`<vtherm-setpoint-curve-chart .model=${t} .language=${r} storageKey="overview"></vtherm-setpoint-curve-chart>`}
      ${this._renderTable(e, s)}
    `;
  }
  _renderTable(e, t) {
    const r = new Map(t.map((s) => [s.uid, s]));
    return h`<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>${l("table.thermostat")}</th>
            <th>${l("table.settings")}</th>
            <th>${l("table.gap")}</th>
            <th>${l("table.curve")}</th>
            <th>${l("table.factor")}</th>
            <th>${l("table.final")}</th>
            <th>${l("table.unrounded")}</th>
            <th>${l("table.sent")}</th>
            <th>${l("now.title")}</th>
          </tr>
        </thead>
        <tbody>
          ${Object.entries(e.snapshot.thermostats).map(([s, i]) => {
      const n = r.get(s);
      return h`<tr>
              <td>${i.name}</td>
              <td>${l(i.settings.use_central ? "table.central" : "table.own")}</td>
              <td>${this._format(n?.gap)}</td>
              <td>${this._format(n?.offset)}</td>
              <td>${this._format(n?.factor)}</td>
              <td>${this._format(n?.final_offset)}</td>
              <td>${this._format(n?.unrounded)}</td>
              <td>${n?.enabled === !1 ? l("table.off") : this._format(n?.sent)}</td>
              <td>${ke(i.diagnostic.attributes.status)}</td>
            </tr>`;
    })}
        </tbody>
      </table>
    </div>`;
  }
}
class no extends A {
  constructor() {
    super(), this._request = 0, this.hass = void 0, this.narrow = !1, this.thermostatId = "", this._preview = void 0;
  }
  static {
    this.styles = K`
    :host {
      display: block;
      height: 100%;
      box-sizing: border-box;
      padding: 12px 16px;
      color: var(--primary-text-color);
    }
    .head {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
    }
    .title {
      font-weight: 500;
    }
    .source {
      color: var(--secondary-text-color);
      font-size: 0.75rem;
    }
    .value {
      font-size: 1.5rem;
      font-weight: 500;
      margin: 4px 0 0;
    }
    .detail,
    .status {
      color: var(--secondary-text-color);
      font-size: 0.875rem;
    }
    vtherm-setpoint-curve-chart {
      margin-top: 6px;
    }
  `;
  }
  static {
    this.properties = {
      hass: { attribute: !1 },
      narrow: { attribute: !1 },
      thermostatId: { type: String },
      _preview: { state: !0 }
    };
  }
  updated(e) {
    if (!e.has("hass") && !e.has("thermostatId"))
      return;
    e.has("thermostatId") && e.get("thermostatId") !== void 0 && (this._preview = void 0, this._sensorStamp = void 0);
    const t = this.hass;
    if (t === void 0 || this.thermostatId === "")
      return;
    const r = ne(t, this.thermostatId, Ze), s = r === void 0 ? "" : `${t.states[r]?.last_updated ?? ""}`;
    s !== this._sensorStamp && (this._sensorStamp = s, this._load(t));
  }
  _load(e) {
    const t = ++this._request;
    oe(e, this.thermostatId, {}).then(
      (r) => {
        t === this._request && se(r) && (this._preview = r);
      },
      () => {
      }
    );
  }
  _format(e) {
    const t = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof e == "number" ? z(e, t) : "—";
  }
  render() {
    const e = this.hass;
    if (e === void 0)
      return h``;
    const t = ne(e, this.thermostatId, Ze), r = t === void 0 ? void 0 : e.states[t], s = r?.attributes ?? {}, i = s.status, n = r === void 0 ? Number.NaN : Number(r.state), a = ge(e, this.thermostatId, mt) === "on", d = this._preview, c = d === void 0 ? void 0 : {
      points: d.points,
      range: d.range,
      maxOffset: d.max_offset,
      handles: [],
      markers: d.markers
    }, u = e.locale?.language ?? e.language;
    return h`
      <div class="head">
        <span class="title">${l("widget.title")}</span>
        <span class="source">${l(a ? "widget.central" : "widget.own")}</span>
      </div>
      ${Number.isFinite(n) ? h`<div class="value">${l("widget.sent", { value: this._format(n) })}</div>` : p}
      ${i === "ok" ? h`<div class="detail">
            ${l("widget.detail", { gap: this._format(s.gap), offset: this._format(s.offset) })}
          </div>` : h`<div class="status">${ke(i)}</div>`}
      ${c === void 0 ? p : h`<vtherm-setpoint-curve-chart compact .model=${c} .language=${u}></vtherm-setpoint-curve-chart>`}
    `;
  }
}
const St = "vtherm-setpoint-curve-central", kt = "vtherm-setpoint-curve-config", At = "vtherm-setpoint-curve-widget", ao = "vtherm-setpoint-curve-chart", Et = "vtherm-setpoint-curve-overview";
function B(o, e) {
  customElements.get(o) === void 0 && customElements.define(o, e);
}
B(ao, eo);
B(St, Wr);
B(kt, Kr);
B(At, no);
B(Et, io);
function it({ hass: o, thermostatId: e, thermostatType: t }) {
  return t === "over_climate" && Ar(o, e);
}
const lo = {
  id: P,
  translations: _t,
  contributions: {
    global_page: [
      {
        id: `${P}.page.curves`,
        title: "page.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: Et,
        placement: { last: !0 },
        visible: ({ hass: o }) => Er(o)
      }
    ],
    general_config: [
      {
        id: `${P}.general.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: St,
        placement: { after: "core_heating_failure.general.main" },
        on_missing: "last",
        group: qe.features,
        save_actions: "component"
      }
    ],
    thermostat_config: [
      {
        id: `${P}.tab.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: kt,
        placement: { after: "core_auto_start_stop.tab.main" },
        on_missing: "last",
        group: qe.features,
        save_actions: "component",
        visible: it,
        status: ({ hass: o, thermostatId: e }) => Tr(o, e)
      }
    ],
    thermostat_widget: [
      {
        id: `${P}.widget.main`,
        component: At,
        size: { columns: 1, rows: 2 },
        placement: { after: "core_auto_start_stop.widget.auto_start_stop" },
        on_missing: "last",
        visible: it
      }
    ]
  }
};
Vt(lo);
export {
  St as TAG_CENTRAL,
  ao as TAG_CHART,
  Et as TAG_OVERVIEW,
  kt as TAG_THERMOSTAT,
  At as TAG_WIDGET,
  lo as definition
};
