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
const ke = ["top_tab", "tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], Ft = [1, 2, 3, "full"], It = [1, 2, 3];
class qt extends Error {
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
const jt = ["top_tab", "tab_page", "global_page", "general_config", "thermostat_config"], Dt = ["tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], de = ["first", "last", "before", "after", "replace", "remove"], Ut = ["order", "priority", "position", "weight"];
function k(o) {
  return typeof o == "object" && o !== null && !Array.isArray(o);
}
function T(o) {
  return typeof o == "string" && o.trim() !== "";
}
function x(o) {
  return typeof o == "string" ? JSON.stringify(o) : String(o);
}
function Ht(o, e, t) {
  if (!k(o))
    return t.push({ path: e, message: "The placement must be an object with one form: first, last, before, after, replace or remove" }), !1;
  const r = Object.keys(o), n = r.filter((d) => !de.includes(d));
  for (const d of n)
    t.push({ path: `${e}.${d}`, message: `Unknown placement form '${d}', expected one of ${de.join(", ")}. A numeric order is not supported` });
  const i = r.filter((d) => de.includes(d));
  if (i.length !== 1)
    return t.push({ path: e, message: `A placement has exactly one form, found ${i.length === 0 ? "none" : i.join(" and ")}` }), !1;
  const s = i[0], l = o[s];
  return (s === "first" || s === "last") && l !== !0 ? (t.push({ path: `${e}.${s}`, message: `The value of '${s}' must be true, got ${x(l)}` }), !1) : s !== "first" && s !== "last" && !T(l) ? (t.push({ path: `${e}.${s}`, message: `The value of '${s}' must be the identifier of a contribution, got ${x(l)}` }), !1) : n.length === 0;
}
function Te(o, e, t, r) {
  e in o && !T(o[e]) && r.push({ path: `${t}.${e}`, message: `'${e}' must be a non-empty string, got ${x(o[e])}` });
}
function ce(o, e, t, r, n) {
  T(o[e]) || r.push({ path: `${t}.${e}`, message: `'${e}' is required: ${n}` });
}
const ee = ["general_config", "thermostat_config"];
function zt(o, e, t, r) {
  ee.includes(o) ? e !== "component" && e !== "dashboard" && r.push({ path: t, message: `'save_actions' must be "component" or "dashboard", got ${x(e)}` }) : r.push({ path: t, message: `'save_actions' is only accepted by the contributions of ${ee.join(" and ")}` });
}
function Ee(o, e, t, r, n) {
  ee.includes(o) ? n !== void 0 && r.push({ path: `${t}.${e}`, message: n }) : r.push({ path: `${t}.${e}`, message: `'${e}' is only accepted by the contributions of ${ee.join(" and ")}` });
}
const Me = ["global_widget", "thermostat_widget"], Pe = ["columns", "rows"];
function Vt(o, e, t, r) {
  if (!Me.includes(o)) {
    r.push({ path: t, message: `'size' is only accepted by the contributions of ${Me.join(" and ")}` });
    return;
  }
  if (!k(e)) {
    r.push({ path: t, message: `'size' must be an object with 'columns' and 'rows', got ${x(e)}` });
    return;
  }
  for (const n of Object.keys(e).filter((i) => !Pe.includes(i)))
    r.push({ path: `${t}.${n}`, message: `Unknown key '${n}' of 'size', expected ${Pe.join(" or ")}` });
  "columns" in e && !Ft.includes(e.columns) && r.push({ path: `${t}.columns`, message: `'columns' must be 1, 2, 3 or "full", got ${x(e.columns)}` }), "rows" in e && !It.includes(e.rows) && r.push({ path: `${t}.rows`, message: `'rows' must be 1, 2 or 3, got ${x(e.rows)}` });
}
function Wt(o, e, t, r, n) {
  if (!k(t)) {
    n.push({ path: r, message: "A contribution must be an object" });
    return;
  }
  const i = `${o}.`, s = t.id;
  T(s) ? (!s.startsWith(i) || s.length === i.length) && n.push({ path: `${r}.id`, message: `The identifier ${x(s)} must start with the identifier of the plugin and a dot, followed by a name (${i}<name>)` }) : n.push({ path: `${r}.id`, message: "'id' is required and must be a non-empty string" });
  for (const d of Ut)
    d in t && n.push({ path: `${r}.${d}`, message: "A numeric order is not supported, declare the position with 'placement'" });
  let l = !1;
  return "placement" in t && (Ht(t.placement, `${r}.placement`, n), l = k(t.placement) && "remove" in t.placement), "on_missing" in t && t.on_missing !== "last" && t.on_missing !== "skip" && n.push({ path: `${r}.on_missing`, message: `'on_missing' must be "last" or "skip", got ${x(t.on_missing)}` }), "visible" in t && typeof t.visible != "function" && n.push({ path: `${r}.visible`, message: "'visible' must be a function" }), l || (jt.includes(e) && ce(t, "title", r, n, "the key of the title in the translation catalog of the plugin"), Dt.includes(e) && ce(t, "component", r, n, "the tag name of the custom element"), e === "tab_page" && ce(t, "tab", r, n, "the identifier of the top tab where the entry is shown"), e === "top_tab" && "zone" in t && t.zone !== "start" && t.zone !== "end" && n.push({ path: `${r}.zone`, message: `'zone' must be "start" or "end", got ${x(t.zone)}` }), "save_actions" in t && zt(e, t.save_actions, `${r}.save_actions`, n), "status" in t && Ee(e, "status", r, n, typeof t.status == "function" ? void 0 : "'status' must be a function"), "feature" in t && Ee(e, "feature", r, n, T(t.feature) ? void 0 : "'feature' must be a non-empty string: the key of the value that turns the feature on"), "size" in t && Vt(e, t.size, `${r}.size`, n), Te(t, "icon", r, n), Te(t, "group", r, n)), T(s) ? s : void 0;
}
function Kt(o) {
  const e = [];
  if (!k(o))
    return [{ path: "definition", message: "The definition must be an object with an 'id' and 'contributions'" }];
  const t = o.id;
  T(t) || e.push({ path: "id", message: "'id' is required and must be a non-empty string" });
  const r = o.translations;
  (!k(r) || !k(r.english)) && e.push({ path: "translations", message: "'translations' is required and must be made with defineTranslations: a plugin needs at least an English catalog" });
  const n = o.contributions;
  if (!k(n))
    return e.push({ path: "contributions", message: "'contributions' is required and must be an object with the contributions by hook" }), e;
  for (const [i, s] of Object.entries(n)) {
    if (!ke.includes(i)) {
      e.push({ path: `contributions.${i}`, message: `Unknown hook '${i}', expected one of ${ke.join(", ")}` });
      continue;
    }
    if (!Array.isArray(s)) {
      e.push({ path: `contributions.${i}`, message: "The contributions of a hook must be a list" });
      continue;
    }
    const l = /* @__PURE__ */ new Map();
    s.forEach((d, c) => {
      const u = `contributions.${i}[${c}]`, f = Wt(T(t) ? t : "", i, d, u, e);
      if (f !== void 0) {
        const g = l.get(f);
        g !== void 0 ? e.push({ path: `${u}.id`, message: `The identifier ${x(f)} is already used by contributions.${i}[${g}]` }) : l.set(f, c);
      }
    });
  }
  return e;
}
function Bt(o) {
  const e = Kt(o);
  if (e.length > 0)
    throw new qt(e);
}
class Gt extends Error {
  constructor() {
    super("The Versatile Thermostat dashboard was not found in this page: window.VThermUiPluginRegistry is missing. A plugin module must be loaded by the dashboard."), this.name = "DashboardNotFoundError";
  }
}
const Yt = "VThermUiPluginRegistry";
function Jt() {
  const o = globalThis[Yt];
  if (o === void 0)
    throw new Gt();
  return o;
}
function Xt(o) {
  Bt(o), Jt().register(o);
}
function fe(o) {
  return o.trim().toLowerCase().replace(/_/g, "-");
}
function Oe(o) {
  const e = fe(o), t = e.split("-")[0] ?? e;
  return [...new Set([e, t, "en"].filter((r) => r !== ""))];
}
function Zt(o) {
  return typeof o == "function";
}
function Qt(o) {
  const e = Object.keys(o), t = o.default, r = Object.prototype.toString.call(o) === "[object Module]" && "default" in o, n = e.length === 1 && e[0] === "default" && typeof t == "object" && t !== null && typeof t.other != "string";
  return r || n ? t : o;
}
function er(o, e, t) {
  const r = new Intl.PluralRules(e).select(t);
  return o[r] ?? o.other;
}
function tr(o, e = {}) {
  const t = /* @__PURE__ */ new Map([["en", o]]), r = /* @__PURE__ */ new Map();
  for (const [c, u] of Object.entries(e))
    Zt(u) ? r.set(fe(c), u) : t.set(fe(c), u);
  const n = [], i = /* @__PURE__ */ new Set();
  let s = "en";
  const l = (c) => {
    const u = `${c.code}|${c.language}|${c.key}|${c.detail ?? ""}`;
    i.has(u) || (i.add(u), n.push(c));
  }, d = (c, u, f = {}) => {
    const g = Oe(c);
    for (const _ of g) {
      const m = t.get(_)?.[u];
      if (m === void 0)
        continue;
      _ === "en" && g.some((y) => y !== "en" && t.has(y)) && l({ code: "fallback", language: c, key: u });
      let v;
      if (typeof m == "string")
        v = m;
      else {
        const y = f.count;
        typeof y != "number" && l({ code: "missing_param", language: c, key: u, detail: "count" }), v = er(m, _, typeof y == "number" ? y : Number.NaN);
      }
      return v.replace(/\{(\w+)\}/g, (y, Se) => {
        const Ae = f[Se];
        return Ae === void 0 ? (l({ code: "missing_param", language: c, key: u, detail: Se }), y) : String(Ae);
      });
    }
    return l({ code: "missing_key", language: c, key: u }), u;
  };
  return {
    english: o,
    catalogs: e,
    t: (c, u) => d(s, c, u),
    get language() {
      return s;
    },
    async setLanguage(c) {
      s = c, await Promise.all(Oe(c).filter((u) => r.has(u) && !t.has(u)).map(async (u) => {
        try {
          const f = await r.get(u)();
          t.set(u, Qt(f));
        } catch (f) {
          r.delete(u), l({ code: "load_failed", language: u, key: "", detail: f instanceof Error ? f.message : String(f) });
        }
      }));
    },
    resolve: d,
    get warnings() {
      return n;
    }
  };
}
const Le = {
  features: "core:features"
}, rr = "versatile_thermostat", Ne = Object.freeze({ deviceId: void 0, entities: Object.freeze([]), climate: void 0, byKey: Object.freeze({}) });
function or(o, e) {
  const t = o.devices, r = o.entities;
  if (t === void 0 || r === void 0 || typeof e != "string" || e === "")
    return Ne;
  const n = Object.values(t).find((d) => (d.identifiers ?? []).some((c) => c[0] === rr && c[1] === e));
  if (n === void 0)
    return Ne;
  const i = [], s = {};
  let l;
  for (const d of Object.values(r)) {
    if (d.device_id !== n.id)
      continue;
    const c = d.entity_id.slice(0, Math.max(0, d.entity_id.indexOf("."))), u = typeof d.translation_key == "string" && d.translation_key !== "" ? d.translation_key : void 0;
    i.push({ entityId: d.entity_id, domain: c, translationKey: u, platform: d.platform }), u !== void 0 && !(u in s) && (s[u] = d.entity_id), c === "climate" && l === void 0 && (l = d.entity_id);
  }
  return { deviceId: n.id, entities: i, climate: l, byKey: s };
}
const nr = ["sensor", "binary_sensor"];
function Re(o) {
  const e = o.domains ?? [], t = o.device_classes ?? [];
  if (t.length === 0)
    return e.length === 0 ? void 0 : [{ domain: [...e] }];
  const r = o.device_class_domains ?? nr, n = e.length === 0 ? [...r] : e.filter((s) => r.includes(s)), i = e.filter((s) => !r.includes(s));
  return [
    ...n.length === 0 ? [] : [{ domain: n, device_class: [...t] }],
    ...i.length === 0 ? [] : [{ domain: i }]
  ];
}
function j(o, e) {
  return e === void 0 ? {} : { [o]: e };
}
function ne(o) {
  switch (o.type) {
    case "boolean":
      return { boolean: {} };
    case "number":
    case "integer":
      return {
        number: {
          ...j("min", o.min),
          ...j("max", o.max),
          step: o.step ?? (o.type === "integer" ? 1 : "any"),
          mode: "box",
          ...j("unit_of_measurement", o.unit)
        }
      };
    case "text":
      return { text: o.multiline === !0 ? { multiline: !0 } : {} };
    case "text_list":
      return { text: { multiple: !0 } };
    case "entity":
      return { entity: { ...j("filter", Re(o)) } };
    case "entity_list":
      return { entity: { multiple: !0, reorder: o.reorder ?? !0, ...j("filter", Re(o)) } };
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
const ir = "vtherm_setpoint_curve/get", sr = "vtherm_setpoint_curve/preview", ar = "vtherm_setpoint_curve/save", Z = "central", U = "vtherm_setpoint_curve", Fe = ["logistic", "line", "formula"], lr = ["setpoint", "temperature"], dr = ["number", "input_number"];
function cr(o) {
  return o.callWS({ type: ir });
}
function ut(o, e, t) {
  return o.callWS({ type: sr, target: e, changes: t });
}
function ur(o, e, t) {
  return o.callWS({ type: ar, target: e, changes: t });
}
function ht(o) {
  return "points" in o && Array.isArray(o.points);
}
function ue(o) {
  if (typeof o == "object" && o !== null) {
    const e = o.code;
    if (e === "unknown_command")
      return "not_loaded";
    if (typeof e == "string" && e !== "")
      return e;
  }
  return "connection";
}
const Q = globalThis, be = Q.ShadowRoot && (Q.ShadyCSS === void 0 || Q.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, ye = /* @__PURE__ */ Symbol(), Ie = /* @__PURE__ */ new WeakMap();
let pt = class {
  constructor(e, t, r) {
    if (this._$cssResult$ = !0, r !== ye) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = e, this.t = t;
  }
  get styleSheet() {
    let e = this.o;
    const t = this.t;
    if (be && e === void 0) {
      const r = t !== void 0 && t.length === 1;
      r && (e = Ie.get(t)), e === void 0 && ((this.o = e = new CSSStyleSheet()).replaceSync(this.cssText), r && Ie.set(t, e));
    }
    return e;
  }
  toString() {
    return this.cssText;
  }
};
const hr = (o) => new pt(typeof o == "string" ? o : o + "", void 0, ye), ie = (o, ...e) => {
  const t = o.length === 1 ? o[0] : e.reduce((r, n, i) => r + ((s) => {
    if (s._$cssResult$ === !0) return s.cssText;
    if (typeof s == "number") return s;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + s + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(n) + o[i + 1], o[0]);
  return new pt(t, o, ye);
}, pr = (o, e) => {
  if (be) o.adoptedStyleSheets = e.map((t) => t instanceof CSSStyleSheet ? t : t.styleSheet);
  else for (const t of e) {
    const r = document.createElement("style"), n = Q.litNonce;
    n !== void 0 && r.setAttribute("nonce", n), r.textContent = t.cssText, o.appendChild(r);
  }
}, qe = be ? (o) => o : (o) => o instanceof CSSStyleSheet ? ((e) => {
  let t = "";
  for (const r of e.cssRules) t += r.cssText;
  return hr(t);
})(o) : o;
const { is: fr, defineProperty: mr, getOwnPropertyDescriptor: gr, getOwnPropertyNames: _r, getOwnPropertySymbols: vr, getPrototypeOf: br } = Object, se = globalThis, je = se.trustedTypes, yr = je ? je.emptyScript : "", $r = se.reactiveElementPolyfillSupport, H = (o, e) => o, me = { toAttribute(o, e) {
  switch (e) {
    case Boolean:
      o = o ? yr : null;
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
} }, ft = (o, e) => !fr(o, e), De = { attribute: !0, type: String, converter: me, reflect: !1, useDefault: !1, hasChanged: ft };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), se.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let R = class extends HTMLElement {
  static addInitializer(e) {
    this._$Ei(), (this.l ??= []).push(e);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(e, t = De) {
    if (t.state && (t.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(e) && ((t = Object.create(t)).wrapped = !0), this.elementProperties.set(e, t), !t.noAccessor) {
      const r = /* @__PURE__ */ Symbol(), n = this.getPropertyDescriptor(e, r, t);
      n !== void 0 && mr(this.prototype, e, n);
    }
  }
  static getPropertyDescriptor(e, t, r) {
    const { get: n, set: i } = gr(this.prototype, e) ?? { get() {
      return this[t];
    }, set(s) {
      this[t] = s;
    } };
    return { get: n, set(s) {
      const l = n?.call(this);
      i?.call(this, s), this.requestUpdate(e, l, r);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(e) {
    return this.elementProperties.get(e) ?? De;
  }
  static _$Ei() {
    if (this.hasOwnProperty(H("elementProperties"))) return;
    const e = br(this);
    e.finalize(), e.l !== void 0 && (this.l = [...e.l]), this.elementProperties = new Map(e.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(H("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(H("properties"))) {
      const t = this.properties, r = [..._r(t), ...vr(t)];
      for (const n of r) this.createProperty(n, t[n]);
    }
    const e = this[Symbol.metadata];
    if (e !== null) {
      const t = litPropertyMetadata.get(e);
      if (t !== void 0) for (const [r, n] of t) this.elementProperties.set(r, n);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [t, r] of this.elementProperties) {
      const n = this._$Eu(t, r);
      n !== void 0 && this._$Eh.set(n, t);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(e) {
    const t = [];
    if (Array.isArray(e)) {
      const r = new Set(e.flat(1 / 0).reverse());
      for (const n of r) t.unshift(qe(n));
    } else e !== void 0 && t.push(qe(e));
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
    return pr(e, this.constructor.elementStyles), e;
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
    const r = this.constructor.elementProperties.get(e), n = this.constructor._$Eu(e, r);
    if (n !== void 0 && r.reflect === !0) {
      const i = (r.converter?.toAttribute !== void 0 ? r.converter : me).toAttribute(t, r.type);
      this._$Em = e, i == null ? this.removeAttribute(n) : this.setAttribute(n, i), this._$Em = null;
    }
  }
  _$AK(e, t) {
    const r = this.constructor, n = r._$Eh.get(e);
    if (n !== void 0 && this._$Em !== n) {
      const i = r.getPropertyOptions(n), s = typeof i.converter == "function" ? { fromAttribute: i.converter } : i.converter?.fromAttribute !== void 0 ? i.converter : me;
      this._$Em = n;
      const l = s.fromAttribute(t, i.type);
      this[n] = l ?? this._$Ej?.get(n) ?? l, this._$Em = null;
    }
  }
  requestUpdate(e, t, r, n = !1, i) {
    if (e !== void 0) {
      const s = this.constructor;
      if (n === !1 && (i = this[e]), r ??= s.getPropertyOptions(e), !((r.hasChanged ?? ft)(i, t) || r.useDefault && r.reflect && i === this._$Ej?.get(e) && !this.hasAttribute(s._$Eu(e, r)))) return;
      this.C(e, t, r);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(e, t, { useDefault: r, reflect: n, wrapped: i }, s) {
    r && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(e) && (this._$Ej.set(e, s ?? t ?? this[e]), i !== !0 || s !== void 0) || (this._$AL.has(e) || (this.hasUpdated || r || (t = void 0), this._$AL.set(e, t)), n === !0 && this._$Em !== e && (this._$Eq ??= /* @__PURE__ */ new Set()).add(e));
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
        for (const [n, i] of this._$Ep) this[n] = i;
        this._$Ep = void 0;
      }
      const r = this.constructor.elementProperties;
      if (r.size > 0) for (const [n, i] of r) {
        const { wrapped: s } = i, l = this[n];
        s !== !0 || this._$AL.has(n) || l === void 0 || this.C(n, void 0, i, l);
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
R.elementStyles = [], R.shadowRootOptions = { mode: "open" }, R[H("elementProperties")] = /* @__PURE__ */ new Map(), R[H("finalized")] = /* @__PURE__ */ new Map(), $r?.({ ReactiveElement: R }), (se.reactiveElementVersions ??= []).push("2.1.2");
const $e = globalThis, Ue = (o) => o, te = $e.trustedTypes, He = te ? te.createPolicy("lit-html", { createHTML: (o) => o }) : void 0, mt = "$lit$", A = `lit$${Math.random().toFixed(9).slice(2)}$`, gt = "?" + A, xr = `<${gt}>`, N = document, V = () => N.createComment(""), W = (o) => o === null || typeof o != "object" && typeof o != "function", xe = Array.isArray, wr = (o) => xe(o) || typeof o?.[Symbol.iterator] == "function", he = `[ 	
\f\r]`, D = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, ze = /-->/g, Ve = />/g, E = RegExp(`>|${he}(?:([^\\s"'>=/]+)(${he}*=${he}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), We = /'/g, Ke = /"/g, _t = /^(?:script|style|textarea|title)$/i, vt = (o) => (e, ...t) => ({ _$litType$: o, strings: e, values: t }), h = vt(1), b = vt(2), I = /* @__PURE__ */ Symbol.for("lit-noChange"), p = /* @__PURE__ */ Symbol.for("lit-nothing"), Be = /* @__PURE__ */ new WeakMap(), O = N.createTreeWalker(N, 129);
function bt(o, e) {
  if (!xe(o) || !o.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return He !== void 0 ? He.createHTML(e) : e;
}
const Cr = (o, e) => {
  const t = o.length - 1, r = [];
  let n, i = e === 2 ? "<svg>" : e === 3 ? "<math>" : "", s = D;
  for (let l = 0; l < t; l++) {
    const d = o[l];
    let c, u, f = -1, g = 0;
    for (; g < d.length && (s.lastIndex = g, u = s.exec(d), u !== null); ) g = s.lastIndex, s === D ? u[1] === "!--" ? s = ze : u[1] !== void 0 ? s = Ve : u[2] !== void 0 ? (_t.test(u[2]) && (n = RegExp("</" + u[2], "g")), s = E) : u[3] !== void 0 && (s = E) : s === E ? u[0] === ">" ? (s = n ?? D, f = -1) : u[1] === void 0 ? f = -2 : (f = s.lastIndex - u[2].length, c = u[1], s = u[3] === void 0 ? E : u[3] === '"' ? Ke : We) : s === Ke || s === We ? s = E : s === ze || s === Ve ? s = D : (s = E, n = void 0);
    const _ = s === E && o[l + 1].startsWith("/>") ? " " : "";
    i += s === D ? d + xr : f >= 0 ? (r.push(c), d.slice(0, f) + mt + d.slice(f) + A + _) : d + A + (f === -2 ? l : _);
  }
  return [bt(o, i + (o[t] || "<?>") + (e === 2 ? "</svg>" : e === 3 ? "</math>" : "")), r];
};
class K {
  constructor({ strings: e, _$litType$: t }, r) {
    let n;
    this.parts = [];
    let i = 0, s = 0;
    const l = e.length - 1, d = this.parts, [c, u] = Cr(e, t);
    if (this.el = K.createElement(c, r), O.currentNode = this.el.content, t === 2 || t === 3) {
      const f = this.el.content.firstChild;
      f.replaceWith(...f.childNodes);
    }
    for (; (n = O.nextNode()) !== null && d.length < l; ) {
      if (n.nodeType === 1) {
        if (n.hasAttributes()) for (const f of n.getAttributeNames()) if (f.endsWith(mt)) {
          const g = u[s++], _ = n.getAttribute(f).split(A), m = /([.?@])?(.*)/.exec(g);
          d.push({ type: 1, index: i, name: m[2], strings: _, ctor: m[1] === "." ? Ar : m[1] === "?" ? kr : m[1] === "@" ? Tr : ae }), n.removeAttribute(f);
        } else f.startsWith(A) && (d.push({ type: 6, index: i }), n.removeAttribute(f));
        if (_t.test(n.tagName)) {
          const f = n.textContent.split(A), g = f.length - 1;
          if (g > 0) {
            n.textContent = te ? te.emptyScript : "";
            for (let _ = 0; _ < g; _++) n.append(f[_], V()), O.nextNode(), d.push({ type: 2, index: ++i });
            n.append(f[g], V());
          }
        }
      } else if (n.nodeType === 8) if (n.data === gt) d.push({ type: 2, index: i });
      else {
        let f = -1;
        for (; (f = n.data.indexOf(A, f + 1)) !== -1; ) d.push({ type: 7, index: i }), f += A.length - 1;
      }
      i++;
    }
  }
  static createElement(e, t) {
    const r = N.createElement("template");
    return r.innerHTML = e, r;
  }
}
function q(o, e, t = o, r) {
  if (e === I) return e;
  let n = r !== void 0 ? t._$Co?.[r] : t._$Cl;
  const i = W(e) ? void 0 : e._$litDirective$;
  return n?.constructor !== i && (n?._$AO?.(!1), i === void 0 ? n = void 0 : (n = new i(o), n._$AT(o, t, r)), r !== void 0 ? (t._$Co ??= [])[r] = n : t._$Cl = n), n !== void 0 && (e = q(o, n._$AS(o, e.values), n, r)), e;
}
class Sr {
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
    const { el: { content: t }, parts: r } = this._$AD, n = (e?.creationScope ?? N).importNode(t, !0);
    O.currentNode = n;
    let i = O.nextNode(), s = 0, l = 0, d = r[0];
    for (; d !== void 0; ) {
      if (s === d.index) {
        let c;
        d.type === 2 ? c = new B(i, i.nextSibling, this, e) : d.type === 1 ? c = new d.ctor(i, d.name, d.strings, this, e) : d.type === 6 && (c = new Er(i, this, e)), this._$AV.push(c), d = r[++l];
      }
      s !== d?.index && (i = O.nextNode(), s++);
    }
    return O.currentNode = N, n;
  }
  p(e) {
    let t = 0;
    for (const r of this._$AV) r !== void 0 && (r.strings !== void 0 ? (r._$AI(e, r, t), t += r.strings.length - 2) : r._$AI(e[t])), t++;
  }
}
class B {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(e, t, r, n) {
    this.type = 2, this._$AH = p, this._$AN = void 0, this._$AA = e, this._$AB = t, this._$AM = r, this.options = n, this._$Cv = n?.isConnected ?? !0;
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
    e = q(this, e, t), W(e) ? e === p || e == null || e === "" ? (this._$AH !== p && this._$AR(), this._$AH = p) : e !== this._$AH && e !== I && this._(e) : e._$litType$ !== void 0 ? this.$(e) : e.nodeType !== void 0 ? this.T(e) : wr(e) ? this.k(e) : this._(e);
  }
  O(e) {
    return this._$AA.parentNode.insertBefore(e, this._$AB);
  }
  T(e) {
    this._$AH !== e && (this._$AR(), this._$AH = this.O(e));
  }
  _(e) {
    this._$AH !== p && W(this._$AH) ? this._$AA.nextSibling.data = e : this.T(N.createTextNode(e)), this._$AH = e;
  }
  $(e) {
    const { values: t, _$litType$: r } = e, n = typeof r == "number" ? this._$AC(e) : (r.el === void 0 && (r.el = K.createElement(bt(r.h, r.h[0]), this.options)), r);
    if (this._$AH?._$AD === n) this._$AH.p(t);
    else {
      const i = new Sr(n, this), s = i.u(this.options);
      i.p(t), this.T(s), this._$AH = i;
    }
  }
  _$AC(e) {
    let t = Be.get(e.strings);
    return t === void 0 && Be.set(e.strings, t = new K(e)), t;
  }
  k(e) {
    xe(this._$AH) || (this._$AH = [], this._$AR());
    const t = this._$AH;
    let r, n = 0;
    for (const i of e) n === t.length ? t.push(r = new B(this.O(V()), this.O(V()), this, this.options)) : r = t[n], r._$AI(i), n++;
    n < t.length && (this._$AR(r && r._$AB.nextSibling, n), t.length = n);
  }
  _$AR(e = this._$AA.nextSibling, t) {
    for (this._$AP?.(!1, !0, t); e !== this._$AB; ) {
      const r = Ue(e).nextSibling;
      Ue(e).remove(), e = r;
    }
  }
  setConnected(e) {
    this._$AM === void 0 && (this._$Cv = e, this._$AP?.(e));
  }
}
class ae {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(e, t, r, n, i) {
    this.type = 1, this._$AH = p, this._$AN = void 0, this.element = e, this.name = t, this._$AM = n, this.options = i, r.length > 2 || r[0] !== "" || r[1] !== "" ? (this._$AH = Array(r.length - 1).fill(new String()), this.strings = r) : this._$AH = p;
  }
  _$AI(e, t = this, r, n) {
    const i = this.strings;
    let s = !1;
    if (i === void 0) e = q(this, e, t, 0), s = !W(e) || e !== this._$AH && e !== I, s && (this._$AH = e);
    else {
      const l = e;
      let d, c;
      for (e = i[0], d = 0; d < i.length - 1; d++) c = q(this, l[r + d], t, d), c === I && (c = this._$AH[d]), s ||= !W(c) || c !== this._$AH[d], c === p ? e = p : e !== p && (e += (c ?? "") + i[d + 1]), this._$AH[d] = c;
    }
    s && !n && this.j(e);
  }
  j(e) {
    e === p ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, e ?? "");
  }
}
class Ar extends ae {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(e) {
    this.element[this.name] = e === p ? void 0 : e;
  }
}
class kr extends ae {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(e) {
    this.element.toggleAttribute(this.name, !!e && e !== p);
  }
}
class Tr extends ae {
  constructor(e, t, r, n, i) {
    super(e, t, r, n, i), this.type = 5;
  }
  _$AI(e, t = this) {
    if ((e = q(this, e, t, 0) ?? p) === I) return;
    const r = this._$AH, n = e === p && r !== p || e.capture !== r.capture || e.once !== r.once || e.passive !== r.passive, i = e !== p && (r === p || n);
    n && this.element.removeEventListener(this.name, this, r), i && this.element.addEventListener(this.name, this, e), this._$AH = e;
  }
  handleEvent(e) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, e) : this._$AH.handleEvent(e);
  }
}
class Er {
  constructor(e, t, r) {
    this.element = e, this.type = 6, this._$AN = void 0, this._$AM = t, this.options = r;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(e) {
    q(this, e);
  }
}
const Mr = $e.litHtmlPolyfillSupport;
Mr?.(K, B), ($e.litHtmlVersions ??= []).push("3.3.3");
const Pr = (o, e, t) => {
  const r = t?.renderBefore ?? e;
  let n = r._$litPart$;
  if (n === void 0) {
    const i = t?.renderBefore ?? null;
    r._$litPart$ = n = new B(e.insertBefore(V(), i), i, void 0, t ?? {});
  }
  return n._$AI(o), n;
};
const we = globalThis;
class L extends R {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const e = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= e.firstChild, e;
  }
  update(e) {
    const t = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(e), this._$Do = Pr(t, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return I;
  }
}
L._$litElement$ = !0, L.finalized = !0, we.litElementHydrateSupport?.({ LitElement: L });
const Or = we.litElementPolyfillSupport;
Or?.({ LitElement: L });
(we.litElementVersions ??= []).push("4.2.2");
const Ce = {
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
  "panel.outdoor": "Outdoor curve",
  "layout.expand": "Enlarge",
  "layout.shrink": "Shrink",
  "layout.show_settings": "Show settings",
  "layout.hide_settings": "Hide settings",
  "layout.settings": "Settings",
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
  "field.hysteresis.helper": "Avoids sending setpoint changes to the air conditioner too often, which would start it up for nothing. The setpoint is rounded to the step of the air conditioner; the previous value is kept until the computed value goes this far beyond the middle between two steps. 0 = no hysteresis (plain rounding). Only used to shift the setpoint: in temperature mode (advanced settings of each thermostat), the setpoint is not changed and no hysteresis is needed.",
  // Correction intérieure
  "section.indoor": "Indoor correction",
  "field.indoor_enabled.label": "Correct with the room temperature",
  "field.indoor_enabled.helper": "Multiplies the shift by a factor that depends on the gap between the setpoint and the room. Room below the setpoint (heating): smaller shift, to warm the room faster.",
  "field.indoor_curve_type.label": "Factor curve",
  "indoor_type.line": "Straight line",
  "indoor_type.logistic": "S curve",
  "indoor_type.formula": "My own formula",
  "indoor_type.line.helper": "Factor = 1 − gain × indoor gap, kept between the minimum and the maximum factor.",
  "indoor_type.logistic.helper": "The same line, smoothed into an S curve: same slope in the middle, no corner at the limits. With an indoor gap of 0, the factor is a little below 1.",
  "indoor_type.formula.helper": "Write the factor as a function of the indoor gap x (°C). The result is kept between the minimum and the maximum factor.",
  "field.indoor_gain.label": "Gain",
  "field.indoor_gain.helper": "How much the factor drops per °C of indoor gap.",
  "field.factor_min.label": "Minimum factor",
  "field.factor_max.label": "Maximum factor",
  "field.indoor_formula.label": "Factor formula",
  "field.indoor_formula.helper": "The variable is x (the indoor gap, in °C). Example: 1 - 0.5 * x",
  "field.indoor_formula.stored": "Saved factor formula, used if you choose “My own formula”:",
  // Graphique
  "chart.label": "Shift of the setpoint as a function of the gap",
  "chart.axis.gap": "Gap (°C)",
  "chart.axis.offset": "Shift (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Maximum shift: {value} °C (outside the chart)",
  "chart.handle": "Point {index}: gap {gap} °C, shift {offset} °C. Arrow keys move it.",
  "chart.marker": "{name}: gap {gap} °C → {shift}",
  "chart.marker_short": "{name}: gap {gap} °C → shift {offset} °C",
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
  "chart.dashed_help": "Dotted: the curve of each thermostat, multiplied by its current indoor factor — the shift it really gets with the current room temperature. They are drawn under the curve: hide it to see them.",
  "chart.same_curves": "Same line, one hidden under the other: {groups}.",
  "chart.same_curves_and": " and ",
  "chart.same_curves_sep": "; ",
  "chart.help": "How to read the chart",
  "chart.inverted_help": "The shift is subtracted from the setpoint when heating, hence the negative values; when cooling, it is added.",
  "chart.marker_no_value": "{name}: gap {gap} °C → no value",
  "chart.gap_help": "Gap = setpoint − outdoor temperature when heating, outdoor temperature − setpoint when cooling.",
  "chart.loading": "Loading the curve…",
  "chart.stale": "The curve shown is the last valid one.",
  // Situation actuelle
  "now.title": "Now",
  "now.sent": "Sent to the air conditioner: {value} °C",
  "now.held": "Kept by the rounding hysteresis.",
  "now.outdoor_forced": "Outdoor temperature imposed in the plugin options.",
  "now.per_device": "Received by each air conditioner: {values}. They do not have the same step or range: the plugin chooses its value for the first one.",
  "now.corrected": "Room temperature sent: {value} °C (real: {room} °C).",
  "now.real": "Room temperature sent: {value} °C (the real one).",
  "status.ok": "Curve applied",
  "status.waiting": "Waiting for a first computation",
  "status.disabled": "Curve turned off for this thermostat",
  "status.not_heating_or_cooling": "The thermostat is neither heating nor cooling",
  "status.no_outdoor_temperature": "No outdoor temperature",
  "status.invalid_curve": "The curve cannot be computed: Versatile Thermostat sends its own setpoint",
  "status.device_change": "Change made on the air conditioner, copied as it is",
  "status.temperature_mode": "Setpoint unchanged: the shift is applied to the room temperature sent",
  "status.unknown": "Unknown state",
  // Aide des formules
  "help.title": "Formula help",
  "help.variable": "Variable: x = the gap in °C (setpoint − outdoor when heating, outdoor − setpoint when cooling).",
  "help.indoor_variable": "Variable: x = the indoor gap in °C (setpoint − room when heating, room − setpoint when cooling). The result is the factor, kept between the minimum and the maximum factor.",
  "help.fahrenheit": "Formulas are always written in °C, even if Home Assistant uses °F: the plugin converts.",
  "formula.fahrenheit_warning": "Home Assistant uses °F, but the formula is written in °C: x is the gap in °C, and the result is a shift in °C.",
  "formula.fahrenheit_warning_indoor": "Home Assistant uses °F, but the formula is written in °C: x is the indoor gap in °C.",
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
  "example.indoor_line": "Straight line (default)",
  "example.indoor_sigmoid": "S curve centred on an indoor gap of 1 °C",
  "example.indoor_steps": "Factor 1 up to an indoor gap of 0.5 °C, then 0.5",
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
  "error.invalid_entity": "“{entity}” is not a {domains} entity.",
  "error.too_many_entities": "At most {max} entities.",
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
  "warning.indoor_formula": "The factor formula cannot be computed for an indoor gap of {gap} °C: {reason}. For such a gap the plugin leaves the setpoint of Versatile Thermostat unchanged.",
  "warning.formula_invalid": "Incorrect formula: {reason}",
  // Résumé en lecture seule
  "summary.item": "{label}: {value}",
  "summary.point": "gap {gap} °C → shift {offset} °C",
  "summary.indoor": "{type}, gain {gain}, factor between {min} and {max}",
  "summary.indoor_formula": "formula {formula}, factor between {min} and {max}",
  "summary.off": "off",
  "action.retry": "Try again",
  // Correction intérieure : explication
  "indoor.help": "The factor multiplies the shift of the curve. When the room is colder than the setpoint (heating), the factor goes down: the setpoint sent stays closer to the requested one, to warm the room faster. With a maximum factor above 1, it goes up when the room is warmer.",
  "indoor.chart_x": "Indoor gap (°C)",
  "indoor.chart_y": "Factor",
  "indoor.chart_label": "Factor of the indoor correction",
  "indoor.marker": "{name}: indoor gap {e} °C → factor {factor}",
  "indoor.gap_help": "Indoor gap = setpoint − room when heating, room − setpoint when cooling.",
  // Tableau des thermostats
  "table.title": "Summary: each thermostat with the settings shown",
  "table.title_thermostat": "Summary with the settings shown",
  "table.thermostat": "Thermostat",
  "table.group.temperatures": "Temperatures (°C)",
  "table.group.calculation": "Calculation",
  "table.group.result": "Sent to the air conditioner (°C)",
  "table.setpoint": "Requested",
  "table.room": "Room",
  "table.outdoor": "Outdoor",
  "table.gap": "Gap",
  "table.curve": "Curve",
  "table.factor": "Factor",
  "table.indoor_gap": "Indoor gap",
  "table.final": "Shift",
  "table.unrounded": "Before rounding",
  "table.sent": "Setpoint",
  "table.sent_room": "Room",
  "table.off": "off",
  "table.none": "—",
  "table.sign_note": "Shifts: − subtracted from the setpoint (heating), + added (cooling). Gaps and shifts in °C.",
  "table.held_note": "* kept by the rounding hysteresis",
  "table.temperature_note": "Temperature mode: the setpoint is not changed; the shift is added to the room temperature sent (heating) or subtracted from it (cooling).",
  // Page « Courbes de consigne »
  // Widget
  "widget.title": "Setpoint curve",
  "widget.sent": "Sent {value} °C",
  "widget.detail": "Gap {gap} °C · shift {offset} °C",
  "widget.central": "Central settings",
  "widget.own": "Own settings",
  "widget.corrected": "Room sent {value} °C",
  // Paramètres avancés (0.9) : décaler la consigne ou injecter une température
  "advanced.title": "Advanced settings",
  "advanced.show": "Show the advanced settings",
  "advanced.hide": "Hide the advanced settings",
  "advanced.help.principle": "By default, the plugin shifts the setpoint sent to the air conditioner. With “Inject a corrected room temperature”, the setpoint is left alone: the air conditioner receives instead a corrected room temperature (room + shift when heating, room − shift when cooling), which it uses in place of its own measurement. The effect is the same as with the shifted setpoint.",
  "advanced.help.how": "Two ways to pass it to the air conditioner, which can be combined: the device subscribes to the sensor {entity} (ESPHome: a sensor with platform: homeassistant); or the plugin writes the value into the number or input_number entities chosen below, each time it changes.",
  "advanced.help.real": "In setpoint mode, or when the correction does not apply (curve turned off, thermostat off…), the real room temperature is sent: you can switch modes without rewiring anything.",
  "advanced.help.keepalive": "The resend is for air conditioners that go back to their own sensor when they receive nothing for a while. It does not reach a device subscribed to the sensor: Home Assistant only passes on changes; set the resend up in the device itself (ESPHome: an interval block).",
  "advanced.help.vt_sync": "If “Synchronize device temperature” is turned on in Versatile Thermostat for this thermostat, turn it off: it would write into the same kind of entity.",
  "advanced.sensor_name": "“Curve corrected temperature”",
  "field.send_mode.label": "Action on the air conditioner",
  "send_mode.setpoint": "Shift the setpoint",
  "send_mode.temperature": "Inject a corrected room temperature",
  "send_mode.setpoint.helper": "The setpoint sent to the air conditioner is shifted (default).",
  "send_mode.temperature.helper": "The setpoint is not changed, so no hysteresis is needed: the temperature is simply rounded to 0.1, and the rounding hysteresis setting is not used.",
  "field.temperature_targets.label": "Entities to update",
  "field.temperature_targets.helper": "number or input_number entities that pass the room temperature to the air conditioner.",
  "field.temperature_keepalive.label": "Resend every",
  "field.temperature_keepalive.helper": "Writes the value again into these entities every N minutes, even unchanged. 0: off."
}, Lr = {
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
  "panel.outdoor": "Courbe extérieure",
  "layout.expand": "Agrandir",
  "layout.shrink": "Réduire",
  "layout.show_settings": "Afficher les réglages",
  "layout.hide_settings": "Masquer les réglages",
  "layout.settings": "Réglages",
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
  "field.hysteresis.helper": "Évite d'envoyer trop souvent des changements de consigne au climatiseur, qui le mettraient en route pour rien. La consigne est arrondie au pas du climatiseur ; l'ancienne valeur est gardée tant que la valeur calculée ne dépasse pas le milieu entre deux pas d'au moins cette quantité. 0 = pas d'hystérésis (arrondi simple). Ne sert qu'à décaler la consigne : en mode température (paramètres avancés de chaque thermostat), la consigne n'est pas modifiée et l'hystérésis n'a pas lieu d'être.",
  "section.indoor": "Correction intérieure",
  "field.indoor_enabled.label": "Corriger avec la température de la pièce",
  "field.indoor_enabled.helper": "Multiplie le décalage par un facteur qui dépend de l'écart entre la consigne et la pièce. Pièce sous la consigne (chauffage) : décalage plus petit, pour la chauffer plus vite.",
  "field.indoor_curve_type.label": "Courbe du facteur",
  "indoor_type.line": "Droite",
  "indoor_type.logistic": "Courbe en S",
  "indoor_type.formula": "Ma propre formule",
  "indoor_type.line.helper": "Facteur = 1 − gain × écart intérieur, gardé entre le facteur minimal et le maximal.",
  "indoor_type.logistic.helper": "La même droite, adoucie en courbe en S : même pente au milieu, sans angle aux bornes. Pour un écart intérieur de 0, le facteur est un peu sous 1.",
  "indoor_type.formula.helper": "Écris le facteur selon l'écart intérieur x (en °C). Le résultat est gardé entre le facteur minimal et le maximal.",
  "field.indoor_gain.label": "Gain",
  "field.indoor_gain.helper": "De combien le facteur baisse par °C d'écart intérieur.",
  "field.factor_min.label": "Facteur minimal",
  "field.factor_max.label": "Facteur maximal",
  "field.indoor_formula.label": "Formule du facteur",
  "field.indoor_formula.helper": "La variable est x (l'écart intérieur, en °C). Exemple : 1 - 0.5 * x",
  "field.indoor_formula.stored": "Formule du facteur enregistrée, utilisée si tu choisis « Ma propre formule » :",
  "chart.label": "Décalage de la consigne selon l'écart",
  "chart.axis.gap": "Écart (°C)",
  "chart.axis.offset": "Décalage (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Décalage maximal : {value} °C (en dehors du graphique)",
  "chart.handle": "Point {index} : écart {gap} °C, décalage {offset} °C. Les flèches du clavier le déplacent.",
  "chart.marker": "{name} : écart {gap} °C → {shift}",
  "chart.marker_short": "{name} : écart {gap} °C → décalage {offset} °C",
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
  "chart.dashed_help": "En pointillé : la courbe de chaque thermostat, multipliée par son facteur intérieur du moment — le décalage qu'il reçoit vraiment avec la température actuelle de sa pièce. Elles sont dessinées sous la courbe : masque-la pour les voir.",
  "chart.same_curves": "Même tracé, l'une cachée sous l'autre : {groups}.",
  "chart.same_curves_and": " et ",
  "chart.same_curves_sep": " ; ",
  "chart.help": "Lire le graphique",
  "chart.inverted_help": "Le décalage est retiré de la consigne en chauffage, d'où les valeurs négatives ; en climatisation, il est ajouté.",
  "chart.marker_no_value": "{name} : écart {gap} °C → pas de valeur",
  "chart.gap_help": "Écart = consigne − température extérieure en chauffage, température extérieure − consigne en clim.",
  "chart.loading": "Chargement de la courbe…",
  "chart.stale": "La courbe affichée est la dernière valide.",
  "now.title": "En ce moment",
  "now.sent": "Envoyé au climatiseur : {value} °C",
  "now.held": "Gardé par l'hystérésis d'arrondi.",
  "now.outdoor_forced": "Température extérieure imposée dans les options du plugin.",
  "now.per_device": "Reçu par chaque climatiseur : {values}. Ils n'ont pas le même pas ou la même plage : le plugin choisit sa valeur pour le premier.",
  "now.corrected": "Température de pièce envoyée : {value} °C (réelle : {room} °C).",
  "now.real": "Température de pièce envoyée : {value} °C (la réelle).",
  "status.ok": "Courbe appliquée",
  "status.waiting": "En attente d'un premier calcul",
  "status.disabled": "Courbe éteinte pour ce thermostat",
  "status.not_heating_or_cooling": "Le thermostat ne chauffe ni ne refroidit",
  "status.no_outdoor_temperature": "Pas de température extérieure",
  "status.invalid_curve": "La courbe ne se calcule pas : Versatile Thermostat envoie sa propre consigne",
  "status.device_change": "Changement fait sur le climatiseur, recopié tel quel",
  "status.temperature_mode": "Consigne non modifiée : le décalage est appliqué à la température de pièce envoyée",
  "status.unknown": "État inconnu",
  "help.title": "Aide sur les formules",
  "help.variable": "Variable : x = l'écart en °C (consigne − extérieur en chauffage, extérieur − consigne en clim).",
  "help.indoor_variable": "Variable : x = l'écart intérieur en °C (consigne − pièce en chauffage, pièce − consigne en clim). Le résultat est le facteur, gardé entre le facteur minimal et le maximal.",
  "help.fahrenheit": "Les formules s'écrivent toujours en °C, même si Home Assistant est en °F : le plugin convertit.",
  "formula.fahrenheit_warning": "Home Assistant est en °F, mais la formule s'écrit en °C : x est l'écart en °C, et le résultat est un décalage en °C.",
  "formula.fahrenheit_warning_indoor": "Home Assistant est en °F, mais la formule s'écrit en °C : x est l'écart intérieur en °C.",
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
  "example.indoor_line": "Droite (par défaut)",
  "example.indoor_sigmoid": "Courbe en S centrée sur un écart intérieur de 1 °C",
  "example.indoor_steps": "Facteur 1 jusqu'à un écart intérieur de 0,5 °C, puis 0,5",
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
  "error.invalid_entity": "« {entity} » n'est pas une entité {domains}.",
  "error.too_many_entities": "Au plus {max} entités.",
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
  "warning.indoor_formula": "La formule du facteur ne se calcule pas pour un écart intérieur de {gap} °C : {reason}. Pour un tel écart, le plugin laisse la consigne de Versatile Thermostat telle quelle.",
  "warning.formula_invalid": "Formule incorrecte : {reason}",
  "summary.item": "{label} : {value}",
  "summary.point": "écart {gap} °C → décalage {offset} °C",
  "summary.indoor": "{type}, gain {gain}, facteur entre {min} et {max}",
  "summary.indoor_formula": "formule {formula}, facteur entre {min} et {max}",
  "summary.off": "éteinte",
  "action.retry": "Réessayer",
  "indoor.help": "Le facteur multiplie le décalage de la courbe. Quand la pièce est plus froide que la consigne (chauffage), le facteur baisse : la consigne envoyée reste plus proche de celle demandée, pour chauffer la pièce plus vite. Avec un facteur maximal au-dessus de 1, il monte quand la pièce est plus chaude.",
  "indoor.chart_x": "Écart intérieur (°C)",
  "indoor.chart_y": "Facteur",
  "indoor.chart_label": "Facteur de la correction intérieure",
  "indoor.marker": "{name} : écart intérieur {e} °C → facteur {factor}",
  "indoor.gap_help": "Écart intérieur = consigne − pièce en chauffage, pièce − consigne en clim.",
  "table.title": "Résumé : chaque thermostat avec les réglages affichés",
  "table.title_thermostat": "Résumé avec les réglages affichés",
  "table.thermostat": "Thermostat",
  "table.group.temperatures": "Températures (°C)",
  "table.group.calculation": "Calcul",
  "table.group.result": "Envoyé au climatiseur (°C)",
  "table.setpoint": "Demandée",
  "table.room": "Pièce",
  "table.outdoor": "Extérieur",
  "table.gap": "Écart",
  "table.curve": "Courbe",
  "table.factor": "Facteur",
  "table.indoor_gap": "Écart int.",
  "table.final": "Décalage",
  "table.unrounded": "Avant arrondi",
  "table.sent": "Consigne",
  "table.sent_room": "Pièce",
  "table.off": "éteinte",
  "table.none": "—",
  "table.sign_note": "Décalages : − retiré de la consigne (chauffage), + ajouté (clim). Écarts et décalages en °C.",
  "table.held_note": "* gardée par l'hystérésis d'arrondi",
  "table.temperature_note": "Mode température : la consigne n'est pas modifiée ; le décalage s'ajoute à la température de pièce envoyée (chauffage) ou s'en retire (clim).",
  "widget.title": "Courbe de consigne",
  "widget.sent": "Envoyé {value} °C",
  "widget.detail": "Écart {gap} °C · décalage {offset} °C",
  "widget.central": "Réglages centraux",
  "widget.own": "Réglages propres",
  "widget.corrected": "Pièce envoyée {value} °C",
  "advanced.title": "Paramètres avancés",
  "advanced.show": "Afficher les paramètres avancés",
  "advanced.hide": "Masquer les paramètres avancés",
  "advanced.help.principle": "Par défaut, le plugin décale la consigne envoyée au climatiseur. Avec « Injecter une température de pièce corrigée », la consigne n'est plus modifiée : le climatiseur reçoit à la place une température de pièce corrigée (pièce + décalage en chauffage, pièce − décalage en clim), qu'il utilise au lieu de sa propre mesure. L'effet est le même qu'avec la consigne décalée.",
  "advanced.help.how": "Deux façons de la transmettre au climatiseur, à combiner si besoin : l'appareil s'abonne au capteur {entity} (ESPHome : un sensor avec platform: homeassistant) ; ou le plugin écrit la valeur dans les entités number ou input_number choisies ci-dessous, à chaque changement.",
  "advanced.help.real": "En mode consigne, ou quand la correction ne s'applique pas (courbe éteinte, thermostat arrêté…), c'est la température réelle de la pièce qui est envoyée : on peut changer de mode sans rien rebrancher.",
  "advanced.help.keepalive": "Le renvoi régulier sert aux climatiseurs qui reviennent à leur propre capteur s'ils ne reçoivent plus rien pendant un moment. Il n'atteint pas un appareil abonné au capteur : Home Assistant ne lui transmet que les changements ; prévois alors le renvoi dans l'appareil lui-même (ESPHome : un bloc interval).",
  "advanced.help.vt_sync": "Si la « Synchronisation de la température de l'appareil » de Versatile Thermostat est activée pour ce thermostat, désactive-la : elle écrirait elle aussi dans ce genre d'entité.",
  "advanced.sensor_name": "« Courbe température corrigée »",
  "field.send_mode.label": "Action sur le climatiseur",
  "send_mode.setpoint": "Décaler la consigne",
  "send_mode.temperature": "Injecter une température de pièce corrigée",
  "send_mode.setpoint.helper": "La consigne envoyée au climatiseur est décalée (par défaut).",
  "send_mode.temperature.helper": "La consigne n'est pas modifiée, donc plus besoin d'hystérésis : la température est simplement arrondie à 0,1, et le réglage de l'hystérésis d'arrondi ne sert pas.",
  "field.temperature_targets.label": "Entités à mettre à jour",
  "field.temperature_targets.helper": "Entités number ou input_number qui transmettent la température de la pièce au climatiseur.",
  "field.temperature_keepalive.label": "Renvoi régulier",
  "field.temperature_keepalive.helper": "Réécrit la valeur dans ces entités toutes les N minutes, même inchangée. 0 : désactivé."
}, yt = tr(Ce, { fr: Lr });
let re = "°C";
const Nr = /* @__PURE__ */ new Set([
  "help.variable",
  "help.indoor_variable",
  "help.fahrenheit",
  "formula.fahrenheit_warning",
  "formula.fahrenheit_warning_indoor",
  "field.indoor_formula.helper",
  "indoor_type.formula.helper",
  "example.indoor_sigmoid",
  "example.indoor_steps",
  "field.formula.helper",
  "curve_type.formula.helper",
  "example.clamp",
  "example.sigmoid",
  "example.steps"
]);
function $t(o) {
  re = o?.config?.unit_system?.temperature === "°F" ? "°F" : "°C";
}
function z() {
  return re;
}
function a(o, e) {
  const t = yt.t(o, e);
  return re === "°C" || Nr.has(o) ? t : t.replaceAll("°C", re);
}
function Rr(o) {
  return o in Ce ? o : void 0;
}
function $(o, e) {
  return o in Ce ? o : e;
}
const Fr = [
  "curve_type",
  "gap_1",
  "offset_1",
  "gap_2",
  "offset_2",
  "max_offset",
  "formula",
  "hysteresis",
  "indoor_enabled",
  "indoor_curve_type",
  "indoor_gain",
  "factor_min",
  "factor_max",
  "indoor_formula"
], Ir = ["enabled", "use_central", "send_mode", "temperature_targets", "temperature_keepalive"];
function xt(o, e, t) {
  if (t !== void 0 && o.use_central === !0 && e.use_central === !1) {
    const r = {};
    for (const n of Ir)
      n in o && (r[n] = o[n]);
    return { ...t, ...r, use_central: !1 };
  }
  return o;
}
function qr(o, e) {
  return Array.isArray(o) && Array.isArray(e) ? o.length === e.length && o.every((t, r) => t === e[r]) : o === e;
}
function jr(o, e, t) {
  return { ...xt(o, e, t), ...e };
}
function Dr(o, e, t, r) {
  const n = { ...e, ...t };
  if (wt(o, n))
    for (const s of Fr)
      delete n[s];
  const i = xt(o, n, r);
  for (const [s, l] of Object.entries(n))
    s !== "use_central" && qr(i[s], l) && delete n[s];
  return n.use_central === o.use_central && delete n.use_central, n;
}
function wt(o, e) {
  return (e.use_central ?? o.use_central) === !0;
}
function G(o, e, t = 2) {
  if (!Number.isFinite(o))
    return "—";
  try {
    return new Intl.NumberFormat(e || "en", { maximumFractionDigits: t }).format(o);
  } catch {
    return String(Math.round(o * 10 ** t) / 10 ** t);
  }
}
function Ge(o, e) {
  if (!(e > 0))
    return o;
  const t = Math.max(0, Math.ceil(-Math.log10(e)) + 1);
  return Number((Math.round(o / e) * e).toFixed(t));
}
function Ur(o, e) {
  const t = {};
  for (const [r, n] of Object.entries(o))
    typeof n == "number" ? t[r] = r === "position" ? n : G(n, e) : typeof n == "string" && (t[r] = n);
  return t;
}
function Ye(o, e) {
  const t = Ur(o.details, e);
  return o.code.startsWith("curve_formula_") ? Ct(o.code.slice(14), t) : a($(`error.${o.code}`, "error.unknown"), t);
}
function Ct(o, e) {
  const t = { position: "?", text: "", ...e };
  return a($(`error.formula.${o}`, "error.formula.unknown"), t);
}
function Je(o, e, t = !1) {
  const r = Ct(o.code, { position: o.position ?? "?", text: o.text ?? "" });
  return o.gap === null ? a("warning.formula_invalid", { reason: r }) : a(t ? "warning.indoor_formula" : "warning.formula", { gap: G(o.gap, e), reason: r });
}
function Hr(o) {
  return a($(`error.${o}`, "error.connection"));
}
function St(o) {
  return a(typeof o == "string" ? $(`status.${o}`, "status.unknown") : "status.unknown");
}
const Y = [
  "var(--accent-color, #ff9800)",
  "#9c27b0",
  "#43a047",
  "#e91e63",
  "#00acc1",
  "#795548",
  "#3f51b5",
  "#ff5722"
], M = "curve", Xe = "handles", Ze = "max", ge = (o) => `t:${o}`;
function zr(o, e) {
  return o.length === e.length && o.every(([t, r], n) => {
    const i = e[n];
    return i === void 0 || Math.abs(i[0] - t) > 1e-9 ? !1 : r === null || i[1] === null ? r === i[1] : Math.abs(i[1] - r) < 1e-9;
  });
}
function Vr(o) {
  const e = [];
  for (const t of o) {
    const r = e.find((n) => n[0] !== void 0 && zr(n[0].points, t.points));
    r === void 0 ? e.push([t]) : r.push(t);
  }
  return e.filter((t) => t.length > 1);
}
function At(o) {
  const e = o.factor;
  if (!(typeof e != "number" || o.enabled === !1 || Math.abs(e - 1) < 1e-6))
    return e;
}
function kt(o, e) {
  return o.thermostatCurves === !0 ? typeof e.factor == "number" && e.enabled !== !1 ? e.factor : void 0 : At(e);
}
function Tt(o) {
  const e = /* @__PURE__ */ new Map(), t = o.markers.map((n, i) => {
    const s = Y[i % Y.length] ?? Y[0];
    e.set(n.uid, s);
    const l = n.final_offset ?? n.offset;
    return { key: ge(n.uid), color: s, marker: n, y: typeof l == "number" ? l : null };
  }), r = [{ key: M, color: "var(--primary-color)", points: o.points, dashed: !1 }];
  for (const n of o.curves ?? [])
    r.push({ key: ge(n.id), color: e.get(n.id) ?? Y[1], points: n.points, dashed: !1 });
  for (const { marker: n, color: i, key: s } of t) {
    const l = kt(o, n);
    if (l === void 0)
      continue;
    const d = o.curves?.find((c) => c.id === n.curveId)?.points ?? o.points;
    r.push({
      key: s,
      color: i,
      dashed: !0,
      points: d.map(([c, u]) => [c, u === null ? null : u * l])
    });
  }
  return { curves: r, markers: t };
}
const Wr = { width: 640, height: 280 }, Kr = { width: 320, height: 110 }, Br = 260, Gr = 1e3;
function Yr(o, e) {
  const t = e ? Kr : Wr;
  if (o === void 0 || !Number.isFinite(o) || o <= 0)
    return { ...t };
  const r = Math.round(Math.min(Gr, Math.max(Br, o)));
  return { width: r, height: e ? t.height : r < 500 ? 220 : t.height };
}
function Qe(o, e) {
  if (!(o > 0) || !(e > 0))
    return 1;
  const t = o / e, r = 10 ** Math.floor(Math.log10(t)), n = t / r;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * r;
}
function et(o, e, t) {
  const r = [];
  if (!(t > 0) || !(e >= o))
    return r;
  for (let n = Math.ceil(o / t) * t; n <= e + t * 1e-9 && (r.push(Number(n.toFixed(6))), !(r.length > 100)); n += t)
    ;
  return r;
}
function tt(o, e = !1, t) {
  const { width: r, height: n } = Yr(t, e), [i, s] = o.range[1] > o.range[0] ? o.range : [o.range[0], o.range[0] + 1], l = Tt(o), d = [
    ...l.curves.flatMap((m) => m.points.map(([, v]) => v)),
    ...o.handles.map(([, m]) => m),
    ...l.markers.map((m) => m.y)
  ].filter((m) => typeof m == "number" && Number.isFinite(m)), c = Math.max(0, ...d) || 1, u = o.maxOffset > 0 && o.maxOffset <= c * 1.5, f = u ? Math.max(o.maxOffset, c) * 1.1 : c * 1.2, g = Qe(f, e ? 2 : 4), _ = Math.ceil(f / g - 1e-9) * g;
  return {
    width: r,
    height: n,
    left: e ? 26 : 46,
    right: r - (e ? 6 : 14),
    top: e ? 6 : 14,
    bottom: n - (e ? 18 : 40),
    xMin: i,
    xMax: s,
    yMax: _,
    // Environ une graduation tous les 70 pixels.
    xTicks: et(i, s, Qe(s - i, Math.max(3, Math.round(r / 70)))),
    yTicks: et(0, _, g),
    showMax: u,
    inverted: o.inverted === !0
  };
}
function F(o, e) {
  return o.left + (e - o.xMin) / (o.xMax - o.xMin) * (o.right - o.left);
}
function P(o, e) {
  const t = e / o.yMax * (o.bottom - o.top);
  return o.inverted ? o.top + t : o.bottom - t;
}
function Jr(o, e, t) {
  const r = o.xMin + (e - o.left) / (o.right - o.left) * (o.xMax - o.xMin), n = (o.inverted ? t - o.top : o.bottom - t) / (o.bottom - o.top) * o.yMax;
  return [r, n];
}
const rt = 14, Xr = 6.8;
function Zr(o, e) {
  const t = [], r = new Array(e.length), n = e.map((i, s) => s).sort((i, s) => {
    const l = e[i], d = e[s];
    return l === void 0 || d === void 0 ? 0 : l.x - d.x || l.y - d.y || i - s;
  });
  for (const i of n) {
    const s = e[i];
    if (s === void 0)
      continue;
    const l = s.text.length * Xr, d = s.x + 9 + l > o.right, c = d ? s.x - 9 - l : s.x + 9, u = (v) => ({ left: c, right: c + l, top: v - 11, bottom: v + 3 }), f = (v) => t.some((y) => v.left < y.right && y.left < v.right && v.top < y.bottom && y.top < v.bottom), g = [];
    for (let v = 0; v < 8; v += 1)
      g.push(s.y - 9 - v * rt);
    for (let v = 0; v < 8; v += 1)
      g.push(s.y + 20 + v * rt);
    const _ = g.filter((v) => v - 11 >= 0 && v + 3 <= o.height), m = _.find((v) => !f(u(v))) ?? _[0] ?? s.y - 9;
    t.push(u(m)), r[i] = { x: d ? s.x - 9 : s.x + 9, y: m, anchor: d ? "end" : "start" };
  }
  return r;
}
function Qr(o, e) {
  const t = [];
  let r = [];
  for (const [n, i] of e) {
    if (i === null || !Number.isFinite(i)) {
      r.length > 0 && t.push(r.join(" ")), r = [];
      continue;
    }
    const s = F(o, n).toFixed(1), l = P(o, Math.min(i, o.yMax)).toFixed(1);
    r.push(`${r.length === 0 ? "M" : "L"}${s} ${l}`);
  }
  return r.length > 0 && t.push(r.join(" ")), t;
}
function J(o, e, t) {
  return Math.min(t, Math.max(e, o));
}
class eo extends L {
  static {
    this.styles = ie`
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
    details.help {
      margin: 4px 0 0;
      font-size: 0.875rem;
    }
    details.help > summary {
      cursor: pointer;
      color: var(--primary-color);
      width: fit-content;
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
      notes: { attribute: !1 },
      _dragging: { state: !0 },
      _width: { state: !0 },
      _hidden: { state: !0 }
    };
  }
  constructor() {
    super(), this.model = void 0, this.editable = !1, this.compact = !1, this.stale = !1, this.limits = void 0, this.language = "", this.storageKey = "", this.xTitle = "", this.yTitle = "", this.describe = void 0, this.notes = [], this._dragging = void 0, this._width = void 0, this._hidden = /* @__PURE__ */ new Set();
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
    e.has("editable") && !this.editable && (this._dragging = void 0, this._frozen = void 0), e.has("storageKey") && (this._hidden = oo(this.storageKey));
  }
  _format(e) {
    return G(e, this.language);
  }
  _shown(e) {
    return this.compact || !this._hidden.has(e);
  }
  /** Affiche ou masque un élément, et le retient. */
  _toggle(e) {
    const t = new Set(this._hidden);
    t.has(e) ? t.delete(e) : t.add(e), this._hidden = t, no(this.storageKey, t);
  }
  render() {
    const e = this.model;
    if (e === void 0)
      return h`<p class="note">${a("chart.loading")}</p>`;
    const t = this._frozen ?? tt(e, this.compact, this._width), r = Tt(e), n = [
      this.compact ? "compact" : "",
      this.stale ? "stale" : "",
      this.editable ? "editable" : "",
      this._dragging === void 0 ? "" : "dragging"
    ].join(" ");
    return h`
      <svg
        class=${n}
        viewBox="0 0 ${t.width} ${t.height}"
        role="group"
        aria-label=${a("chart.label")}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${this._onPointerUp}
      >
        ${this._renderAxes(t)} ${this._shown(Ze) ? this._renderMax(t, e) : p}
        ${this._renderCurves(t, r.curves.filter((i) => this._shown(i.key)))}
        ${this._renderMarkers(t, r.markers.filter((i) => this._shown(i.key)))}
        ${this._shown(Xe) ? e.handles.map((i, s) => this._renderHandle(t, i, s)) : p}
      </svg>
      ${this.compact ? p : this._renderLegend(t, e, r.markers, r.curves)}
    `;
  }
  /**
   * Les courbes affichées. La courbe principale est dessinée en dernier, donc
   * par-dessus : une courbe de thermostat identique est cachée dessous, et
   * réapparaît quand on masque la courbe principale.
   */
  _renderCurves(e, t) {
    return [...t.filter((n) => n.key !== M), ...t.filter((n) => n.key === M)].flatMap((n) => {
      const i = n.key === M ? "curve" : n.dashed ? "dashed" : "other", s = n.key === M ? "" : `stroke: ${n.color}`;
      return Qr(e, n.points).map((l) => b`<path class=${i} style=${s} d=${l}></path>`);
    });
  }
  /** Les points des thermostats, puis leurs noms (placés sans se chevaucher). */
  _renderMarkers(e, t) {
    const r = t.filter((l) => l.marker.gap >= e.xMin && l.marker.gap <= e.xMax), n = (l) => [
      F(e, l.marker.gap),
      l.y === null ? e.top : P(e, Math.min(l.y, e.yMax))
    ], i = this.compact || e.width < 500 ? [] : r.filter((l) => l.y !== null), s = Zr(
      e,
      i.map((l) => {
        const [d, c] = n(l);
        return { x: d, y: c, text: l.marker.name };
      })
    );
    return [
      ...r.map((l) => this._renderMarker(e, l, n(l))),
      ...i.map((l, d) => {
        const c = s[d];
        return c === void 0 ? b`` : b`<text class="marker-name" x=${c.x} y=${c.y} text-anchor=${c.anchor}>${l.marker.name}</text>`;
      })
    ];
  }
  _renderAxes(e) {
    const t = this.compact;
    return b`
      ${e.yTicks.map(
      (r) => b`
          <line class="grid" x1=${e.left} x2=${e.right} y1=${P(e, r)} y2=${P(e, r)}></line>
          <text class="label" x=${e.left - 6} y=${P(e, r) + 4} text-anchor="end">${this._signed(r, e)}</text>`
    )}
      ${e.xTicks.map(
      (r) => b`
          <line class="grid" x1=${F(e, r)} x2=${F(e, r)} y1=${e.top} y2=${e.bottom}></line>
          <text class="label" x=${F(e, r)} y=${e.bottom + (t ? 13 : 16)} text-anchor="middle">${this._format(r)}</text>`
    )}
      <line class="axis" x1=${e.left} x2=${e.right} y1=${e.bottom} y2=${e.bottom}></line>
      ${e.inverted ? b`<line class="axis" x1=${e.left} x2=${e.right} y1=${e.top} y2=${e.top}></line>` : p}
      <line class="axis" x1=${e.left} x2=${e.left} y1=${e.top} y2=${e.bottom}></line>
      ${t ? p : b`
            <text class="title" x=${(e.left + e.right) / 2} y=${e.height - 4} text-anchor="middle">${this.xTitle || a("chart.axis.gap")}</text>
            <text class="title" transform="translate(12 ${(e.top + e.bottom) / 2}) rotate(-90)" text-anchor="middle">${this.yTitle || a("chart.axis.offset")}</text>`}
    `;
  }
  _renderMax(e, t) {
    if (!e.showMax)
      return p;
    const r = P(e, t.maxOffset), n = e.inverted ? r + 14 : r - 5;
    return b`
      <line class="max" x1=${e.left} x2=${e.right} y1=${r} y2=${r}></line>
      ${this.compact ? p : b`<text class="label" x=${e.right - 4} y=${n} text-anchor="end">${a("chart.max", { value: this._signed(t.maxOffset, e) })}</text>`}
    `;
  }
  /** Une valeur de l'axe vertical : en négatif si le graphique est inversé (sans « −0 »). */
  _signed(e, t) {
    return this._format(t.inverted && e !== 0 ? -e : e);
  }
  _renderMarker(e, t, [r, n]) {
    const i = `stroke: ${t.color}`;
    return t.y === null ? b`<line class="marker-line" style=${i} x1=${r} x2=${r} y1=${e.top} y2=${e.bottom}></line>` : b`
      <line class="marker-line" style=${i} x1=${r} x2=${r} y1=${n} y2=${e.bottom}></line>
      <circle class="marker" style=${`fill: ${t.color}`} cx=${r} cy=${n} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(t.marker)}</title>
      </circle>
    `;
  }
  /** La description d'un thermostat : écart, décalage, facteur, valeur arrondie envoyée. */
  _markerText(e) {
    return this.describe?.(e) ?? to(e, (t) => this._format(t));
  }
  _renderHandle(e, [t, r], n) {
    const i = F(e, J(t, e.xMin, e.xMax)), s = P(e, J(r, 0, e.yMax)), l = a("chart.handle", { index: n + 1, gap: this._format(t), offset: this._format(r) }), d = this.editable ? b`<circle class="handle-zone" cx=${i} cy=${s} r="18" tabindex="0" role="button" aria-label=${l}
          @pointerdown=${(c) => this._onPointerDown(c, n)}
          @keydown=${(c) => this._onKey(c, n)}></circle>` : b`<circle class="handle-zone" cx=${i} cy=${s} r="10"><title>${l}</title></circle>`;
    return b`
      ${d}
      <circle class="handle" cx=${i} cy=${s} r=${this.compact ? 4 : 8}></circle>
      ${this.compact ? p : b`<text class="handle-number" x=${i} y=${s + 4} text-anchor="middle">${n + 1}</text>`}
    `;
  }
  /** Les explications du graphique, repliées pour garder l'écran compact. */
  _renderHelp(e) {
    return e.length === 0 ? p : h`<details class="help">
      <summary>${a("chart.help")}</summary>
      ${e.map((t) => h`<p class="note">${t}</p>`)}
    </details>`;
  }
  /** Les courbes affichées qui ont le même tracé (l'une cache l'autre) : dit lesquelles. */
  _renderSameCurves(e, t) {
    const r = new Map(e.markers.map((l) => [ge(l.uid), l.name])), n = (l) => l.key === M ? e.baseLabel ?? a("chart.legend.curve") : r.get(l.key) ?? l.key, i = Vr(t.filter((l) => this._shown(l.key)));
    if (i.length === 0)
      return p;
    const s = i.map((l) => l.map(n).join(a("chart.same_curves_and"))).join(a("chart.same_curves_sep"));
    return h`<p class="note">${a("chart.same_curves", { groups: s })}</p>`;
  }
  /** La légende cliquable, puis la description de chaque thermostat affiché. */
  _renderLegend(e, t, r, n) {
    const i = (c, u, f) => h`<button
      class="chip"
      type="button"
      aria-pressed=${this._hidden.has(c) ? "false" : "true"}
      @click=${() => this._toggle(c)}
    >
      ${f}${u}
    </button>`, s = (c, u = "") => h`<span class="swatch ${u}" style="color: ${c}"></span>`, l = r.filter((c) => this._shown(c.key)), d = (c) => kt(t, c.marker) !== void 0;
    return h`
      <div class="chips" role="group" aria-label=${a("chart.legend.label")}>
        ${t.points.length > 0 ? i(M, t.baseLabel ?? a("chart.legend.curve"), s("var(--primary-color)")) : p}
        ${t.handles.length > 0 ? i(Xe, a("chart.legend.handles"), s("var(--primary-color)", "dot")) : p}
        ${e.showMax ? i(Ze, t.maxLabel ?? a("chart.legend.max"), s("var(--secondary-text-color)", "dash")) : p}
        ${r.map(
      (c) => i(c.key, c.marker.name, s(c.color, d(c) ? "dash" : "dot"))
    )}
      </div>
      ${l.length === 0 ? p : h`<ul class="legend">
            ${l.map((c) => h`<li style="--marker-color: ${c.color}">${this._markerText(c.marker)}</li>`)}
          </ul>`}
      ${this._renderSameCurves(t, n)}
      ${this._renderHelp([
      ...r.some(d) ? [a("chart.dashed_help")] : [],
      ...t.inverted === !0 ? [a("chart.inverted_help")] : [],
      ...this.notes
    ])}
      ${!e.showMax && t.maxOffset > 0 ? h`<p class="note">${a("chart.max_outside", { value: this._format(t.maxOffset) })}</p>` : p}
      ${this.stale ? h`<p class="note">${a("chart.stale")}</p>` : p}
    `;
  }
  // --- déplacement des points ----------------------------------------------
  _onPointerDown(e, t) {
    if (!this.editable || this.model === void 0)
      return;
    e.preventDefault(), this._frozen = tt(this.model, this.compact, this._width), this._dragging = t;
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
    const n = this._svgPoint(e);
    if (n !== void 0) {
      const [i, s] = Jr(r, n[0], n[1]);
      this._emit(t, i, s);
    }
  }
  _onPointerUp() {
    this._dragging !== void 0 && (this._dragging = void 0, this._frozen = void 0);
  }
  /** Les flèches déplacent le point d'un pas (de dix pas avec Maj). */
  _onKey(e, t) {
    const r = this.model?.handles[t], n = this.limits;
    if (r === void 0 || n === void 0)
      return;
    const i = e.shiftKey ? 10 : 1, s = this.model?.inverted === !0 ? -1 : 1, d = {
      ArrowLeft: [-n.gapStep * i, 0],
      ArrowRight: [n.gapStep * i, 0],
      ArrowUp: [0, n.offsetStep * i * s],
      ArrowDown: [0, -n.offsetStep * i * s]
    }[e.key];
    d !== void 0 && (e.preventDefault(), this._emit(t, r[0] + d[0], r[1] + d[1]));
  }
  /** Envoie le nouveau point, arrondi aux pas et gardé dans les bornes. */
  _emit(e, t, r) {
    const n = this.limits;
    if (n === void 0)
      return;
    const i = {
      index: e,
      gap: Ge(J(t, n.gapMin, n.gapMax), n.gapStep),
      offset: Ge(J(r, 0, n.offsetMax), n.offsetStep)
    };
    this.dispatchEvent(new CustomEvent("handle-change", { detail: i, bubbles: !0, composed: !0 }));
  }
  /** La position du pointeur, en unités du SVG. */
  _svgPoint(e) {
    const t = this.renderRoot.querySelector("svg"), r = t?.getScreenCTM?.();
    if (t == null || r === null || r === void 0)
      return;
    const n = r.inverse();
    return [
      n.a * e.clientX + n.c * e.clientY + n.e,
      n.b * e.clientX + n.d * e.clientY + n.f
    ];
  }
}
function to(o, e) {
  const t = e(o.gap);
  if (o.offset === null)
    return a("chart.marker_no_value", { name: o.name, gap: t });
  const r = At(o), n = r === void 0 || o.final_offset === void 0 ? a("chart.shift", { offset: e(o.offset) }) : a("chart.shift_factor", { offset: e(o.offset), factor: e(r), final: e(o.final_offset) });
  let i = a("chart.marker", { name: o.name, gap: t, shift: n });
  return o.enabled === !1 ? i += a("chart.marker_off") : typeof o.sent == "number" && (i += typeof o.unrounded == "number" ? a("chart.marker_sent", { unrounded: e(o.unrounded), sent: e(o.sent) }) : a("chart.marker_sent_only", { sent: e(o.sent) }), o.held === !0 && (i += a("chart.marker_held"))), i;
}
function ro(o, e) {
  const t = e(o.gap), r = o.final_offset ?? o.offset;
  if (r === null)
    return a("chart.marker_no_value", { name: o.name, gap: t });
  const n = a("chart.marker_short", { name: o.name, gap: t, offset: e(r) });
  return o.enabled === !1 ? n + a("chart.marker_off") : n;
}
function oo(o) {
  if (o === "")
    return /* @__PURE__ */ new Set();
  try {
    const e = window.localStorage.getItem(`vtherm-setpoint-curve:${o}`), t = e === null ? [] : JSON.parse(e);
    return new Set(Array.isArray(t) ? t.filter((r) => typeof r == "string") : []);
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function no(o, e) {
  if (o !== "")
    try {
      window.localStorage.setItem(`vtherm-setpoint-curve:${o}`, JSON.stringify([...e]));
    } catch {
    }
}
function w(o) {
  return customElements.get(o) !== void 0;
}
const io = ie`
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
function S(o) {
  return o === void 0 ? p : h`<div class="field-error" role="alert">${o}</div>`;
}
function so(o) {
  const { hass: e, key: t, label: r, helper: n, disabled: i, error: s, value: l, min: d, max: c, step: u, unit: f, onChange: g } = o;
  if (w("ha-selector")) {
    const _ = ne({ type: "number", min: d, max: c, step: u, ...f === void 0 ? {} : { unit: f } });
    return h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${_}
        .value=${l}
        .label=${r}
        .helper=${n}
        .disabled=${i}
        .required=${!0}
        @value-changed=${(m) => g(ot(m.detail?.value))}
      ></ha-selector>
      ${S(s)}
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
      .value=${l === void 0 ? "" : String(l)}
      ?disabled=${i}
      @change=${(_) => g(ot(_.target.value))}
    />
    ${n === void 0 ? p : h`<div class="helper">${n}</div>`} ${S(s)}
  </div>`;
}
function ot(o) {
  if (typeof o == "number")
    return Number.isFinite(o) ? o : void 0;
  if (typeof o == "string" && o.trim() !== "") {
    const e = Number(o.replace(",", "."));
    return Number.isFinite(e) ? e : void 0;
  }
}
function ao(o) {
  const { hass: e, key: t, label: r, helper: n, disabled: i, error: s, value: l, maxLength: d, onInput: c } = o;
  return w("ha-selector") ? h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${ne({ type: "text" })}
        .value=${l}
        .label=${r}
        .helper=${n}
        .disabled=${i}
        .required=${!0}
        @value-changed=${(u) => c(String(u.detail?.value ?? ""))}
      ></ha-selector>
      ${S(s)}
    </div>` : h`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <input
      class="plain-input formula"
      id=${t}
      type="text"
      spellcheck="false"
      autocomplete="off"
      maxlength=${d}
      .value=${l}
      ?disabled=${i}
      @input=${(u) => c(u.target.value)}
    />
    ${n === void 0 ? p : h`<div class="helper">${n}</div>`} ${S(s)}
  </div>`;
}
function pe(o) {
  const { hass: e, key: t, label: r, helper: n, disabled: i, error: s, value: l, onChange: d } = o;
  if (w("ha-selector")) {
    const c = ne({ type: "select", options: o.options, mode: "list" });
    return h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${c}
        .value=${l}
        .label=${r}
        .helper=${n}
        .disabled=${i}
        .required=${!0}
        @value-changed=${(u) => {
      const f = u.detail?.value;
      typeof f == "string" && f !== "" && d(f);
    }}
      ></ha-selector>
      ${S(s)}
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
    (c) => h`<option value=${c.value} ?selected=${c.value === l}>${c.label}</option>`
  )}
    </select>
    ${n === void 0 ? p : h`<div class="helper">${n}</div>`} ${S(s)}
  </div>`;
}
function lo(o) {
  const { hass: e, key: t, label: r, helper: n, disabled: i, error: s, value: l, domains: d, onChange: c } = o;
  if (w("ha-selector")) {
    const u = ne({ type: "entity_list", domains: d, reorder: !1 });
    return h`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${u}
        .value=${[...l]}
        .label=${r}
        .helper=${n}
        .disabled=${i}
        .required=${!1}
        @value-changed=${(f) => c(nt(f.detail?.value))}
      ></ha-selector>
      ${S(s)}
    </div>`;
  }
  return h`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <input
      class="plain-input"
      id=${t}
      type="text"
      spellcheck="false"
      autocomplete="off"
      placeholder=${d.map((u) => `${u}.…`).join(", ")}
      .value=${l.join(", ")}
      ?disabled=${i}
      @change=${(u) => c(nt(u.target.value))}
    />
    ${n === void 0 ? p : h`<div class="helper">${n}</div>`} ${S(s)}
  </div>`;
}
function nt(o) {
  return (Array.isArray(o) ? o : typeof o == "string" ? o.split(/[\s,;]+/) : []).filter((t) => typeof t == "string").map((t) => t.trim()).filter((t) => t !== "");
}
function it(o) {
  const { key: e, label: t, helper: r, disabled: n, error: i, checked: s, onChange: l } = o, d = w("ha-switch") ? h`<ha-switch
        .checked=${s}
        .disabled=${n}
        aria-label=${t}
        @change=${(c) => l(c.target.checked)}
      ></ha-switch>` : h`<input
        type="checkbox"
        aria-label=${t}
        .checked=${s}
        ?disabled=${n}
        @change=${(c) => l(c.target.checked)}
      />`;
  return h`<div class="switch-row" data-key=${e}>
      <div>
        <div class="label">${t}</div>
        ${r === void 0 ? p : h`<div class="helper">${r}</div>`}
      </div>
      ${d}
    </div>
    ${S(i)}`;
}
function co(o) {
  const { key: e, label: t, disabled: r, checked: n, onChange: i } = o, s = w("ha-switch") ? h`<ha-switch
        .checked=${n}
        .disabled=${r}
        aria-label=${t}
        @change=${(l) => i(l.target.checked)}
      ></ha-switch>` : h`<input
        type="checkbox"
        aria-label=${t}
        .checked=${n}
        ?disabled=${r}
        @change=${(l) => i(l.target.checked)}
      />`;
  return h`<span class="switch-inline" data-key=${e} title=${t}>${s}</span>`;
}
function X(o, e, t = {}) {
  const r = t.disabled ?? !1, n = t.className ?? "";
  return w("ha-button") ? h`<ha-button
      class=${n}
      appearance=${t.primary === !0 ? "filled" : "plain"}
      .disabled=${r}
      @click=${e}
      >${o}</ha-button
    >` : h`<button class="plain ${t.primary === !0 ? "primary" : ""} ${n}" ?disabled=${r} @click=${e}>
    ${o}
  </button>`;
}
function C(o, e) {
  return w("ha-alert") ? h`<ha-alert alert-type=${o}>${e}</ha-alert>` : h`<div class="plain-alert ${o}" role=${o === "error" ? "alert" : "status"}>${e}</div>`;
}
const Et = "curve_enabled", Mt = "curve_use_central", st = "curve_calculated_setpoint";
function oe(o, e, t) {
  try {
    return or(o, e).byKey[t];
  } catch {
    return;
  }
}
function _e(o, e, t) {
  const r = oe(o, e, t);
  return r === void 0 ? void 0 : o.states[r]?.state;
}
function uo(o, e) {
  return oe(o, e, Et) !== void 0;
}
function ho(o, e) {
  try {
    const t = _e(o, e, Et);
    return t === void 0 ? void 0 : t === "off" ? { kind: "off" } : _e(o, e, Mt) === "on" ? { kind: "inherited" } : { kind: "complete" };
  } catch {
    return;
  }
}
function po(o) {
  const e = o.entities;
  if (e === void 0)
    return "";
  const t = [];
  for (const r of Object.values(e)) {
    if (r.platform !== U)
      continue;
    const n = o.states[r.entity_id];
    t.push(`${r.entity_id}=${n?.state ?? ""}@${n?.last_updated ?? ""}`);
  }
  return t.sort().join("|");
}
const fo = 250, mo = 400, go = 2500, _o = [
  { key: "example.line", formula: "2 - 0.1 * x" },
  { key: "example.clamp", formula: "clamp(3 - 0.12 * x, 0.5, 2.5)" },
  { key: "example.sigmoid", formula: "3 * sigmoid((8 - x) / 3)" },
  { key: "example.steps", formula: "si(x < 5, 2, 2 - 0.15 * (x - 5))" },
  { key: "example.exp", formula: "2 * exp(-x / 12)" }
], vo = [
  { key: "example.indoor_line", formula: "1 - 0.5 * x" },
  { key: "example.indoor_sigmoid", formula: "1 - sigmoid(2 * (x - 1))" },
  { key: "example.indoor_steps", formula: "si(x < 0.5, 1, 0.5)" }
], at = { field: "formula", variable: "help.variable", examples: _o }, lt = { field: "indoor_formula", variable: "help.indoor_variable", examples: vo }, Pt = {
  max_offset: "field.max_offset.label",
  hysteresis: "field.hysteresis.label",
  indoor_gain: "field.indoor_gain.label",
  factor_min: "field.factor_min.label",
  factor_max: "field.factor_max.label",
  temperature_keepalive: "field.temperature_keepalive.label"
}, bo = ["send_mode", "temperature_targets", "temperature_keepalive"];
function Ot(o) {
  if (typeof o.indoor_gap == "number")
    return o.indoor_gap;
  if (!(typeof o.setpoint != "number" || typeof o.indoor != "number"))
    return o.mode === "cool" ? o.indoor - o.setpoint : o.setpoint - o.indoor;
}
function yo(o, e) {
  const t = e.flatMap((r) => {
    const n = Ot(r);
    return n === void 0 || r.factor === void 0 ? [] : [{ uid: r.uid, name: r.name, gap: Math.round(n * 100) / 100, offset: r.factor }];
  });
  return {
    points: o.points,
    range: o.range,
    maxOffset: o.factor_max,
    handles: [],
    markers: t,
    baseLabel: a("indoor.chart_y"),
    maxLabel: a("field.factor_max.label")
  };
}
function $o(o) {
  const e = /^(gap|offset)_([12])$/.exec(o);
  if (e !== null)
    return a("summary.item", {
      label: a(e[2] === "1" ? "field.point_1" : "field.point_2"),
      value: a(e[1] === "gap" ? "field.gap.label" : "field.offset.label")
    });
  const r = {
    ...Pt,
    curve_type: "field.curve_type.label",
    formula: "field.formula.label",
    indoor_enabled: "field.indoor_enabled.label",
    indoor_curve_type: "field.indoor_curve_type.label",
    indoor_formula: "field.indoor_formula.label",
    enabled: "field.enabled.label",
    use_central: "field.use_central.label",
    send_mode: "field.send_mode.label",
    temperature_targets: "field.temperature_targets.label"
  }[o];
  return r === void 0 ? void 0 : a(r);
}
function dt(o, e, t, r) {
  return h`<button type="button" class="chevron ${r} ${o ? "down" : "right"}" title=${e} aria-label=${e} @click=${t}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z"></path></svg>
  </button>`;
}
function xo(o, e, t) {
  return h`<button type="button" class="width-button layout-wide" title=${e} aria-label=${e} @click=${t}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${o ? "M2 12h6M5 9l3 3-3 3M22 12h-6M19 9l-3 3 3 3M12 5v14" : "M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"}></path></svg>
  </button>`;
}
function wo(o) {
  try {
    const e = window.localStorage.getItem(`vtherm-setpoint-curve:layout:${o}`), t = e === null ? {} : JSON.parse(e), r = (i) => Array.isArray(i) ? i.filter((s) => typeof s == "string") : [], n = typeof t == "object" && t !== null ? t : {};
    return { wide: r(n.wide), hidden: r(n.hidden), open: r(n.open) };
  } catch {
    return { wide: [], hidden: [], open: [] };
  }
}
function Co(o, e) {
  try {
    window.localStorage.setItem(`vtherm-setpoint-curve:layout:${o}`, JSON.stringify(e));
  } catch {
  }
}
const So = { min: -1e3, max: 1e3, step: 0.05, unit: null };
class ve extends L {
  constructor() {
    super(), this._signature = "", this._previewRequest = 0, this._loadRequest = 0, this.hass = void 0, this.narrow = !1, this.values = {}, this.errors = {}, this.draft = void 0, this._snapshot = void 0, this._changes = {}, this._preview = void 0, this._previewProblem = void 0, this._loadError = void 0, this._saving = !1, this._saveProblem = void 0, this._saved = !1, this._empty = /* @__PURE__ */ new Set(), this._layout = { wide: [], hidden: [], open: [] };
  }
  static {
    this.styles = [
      io,
      ie`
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
      /* Deux panneaux côte à côte (un seul par ligne sur un écran étroit). */
      .panels {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
        gap: 8px 24px;
        align-items: start;
        margin-top: 8px;
      }
      .panel {
        min-width: 0;
      }
      .panel.wide {
        grid-column: 1 / -1;
      }
      /* Trop étroit pour deux panneaux côte à côte : « Agrandir » ne sert à rien. */
      .panels {
        container-type: inline-size;
      }
      @container (max-width: 863px) {
        .layout-wide {
          display: none;
        }
      }
      /* Titre du panneau, avec sa flèche à gauche. */
      .panel-head,
      .panel-settings-head {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .panel-head {
        justify-content: space-between;
        border-bottom: 1px solid var(--divider-color);
        margin: 8px 0 4px;
      }
      /* Le bouton ↔ par-dessus le graphique, dans son coin en haut à droite. */
      .panel-top {
        position: relative;
      }
      .panel-top > .width-button {
        position: absolute;
        top: 0;
        right: 0;
        z-index: 1;
        background: var(--card-background-color);
        opacity: 0.9;
      }
      .width-button {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        padding: 0;
        border: 1px solid var(--divider-color);
        border-radius: 8px;
        background: none;
        color: var(--primary-color);
        cursor: pointer;
      }
      .width-button:hover {
        background: var(--secondary-background-color);
      }
      .width-button:focus-visible {
        outline: 2px solid var(--primary-color);
      }
      .width-button svg {
        width: 20px;
        height: 20px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .panel-head h3 {
        margin: 8px 0;
        font-size: 1.1rem;
      }
      /* « Réglages » : un niveau en dessous du titre du panneau. */
      .panel-settings-head {
        margin: 12px 0 4px;
      }
      .panel-settings-head h4 {
        margin: 0;
        font-size: 0.95rem;
        font-weight: 500;
        color: var(--secondary-text-color);
      }
      .panel-settings {
        padding-left: 12px;
        border-left: 2px solid var(--divider-color);
        margin-left: 13px;
      }
      .chevron {
        flex: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 28px;
        height: 28px;
        padding: 0;
        border: 0;
        border-radius: 50%;
        background: none;
        color: var(--primary-color);
        cursor: pointer;
      }
      .chevron:hover {
        background: var(--secondary-background-color);
      }
      .chevron:focus-visible {
        outline: 2px solid var(--primary-color);
      }
      .chevron svg {
        width: 24px;
        height: 24px;
        fill: currentColor;
        transition: transform 0.15s;
      }
      .chevron.down svg {
        transform: rotate(90deg);
      }
      .panel .chart {
        margin: 4px 0 8px;
      }
      /* Paramètres avancés : fermés par défaut, sous les panneaux. */
      .advanced {
        margin-top: 16px;
        border-top: 1px solid var(--divider-color);
      }
      .advanced-head {
        display: flex;
        align-items: center;
        gap: 4px;
      }
      .advanced-head h3 {
        margin: 8px 0;
      }
      .advanced-body {
        padding-left: 12px;
        border-left: 2px solid var(--divider-color);
        margin-left: 13px;
      }
      .advanced-help p {
        color: var(--secondary-text-color);
        font-size: 0.875rem;
        margin: 0 0 8px;
      }
      .advanced-help code {
        font-family: var(--code-font-family, monospace);
        overflow-wrap: anywhere;
      }
      .summary-table .groups th {
        text-align: center;
        color: var(--primary-text-color);
        border-bottom: 0;
        padding-bottom: 0;
      }
      .summary-table th.group-start,
      .summary-table td.group-start {
        border-left: 1px solid var(--divider-color);
      }
      .summary-table td strong {
        font-weight: 600;
      }
      .table-note {
        color: var(--secondary-text-color);
        font-size: 0.8125rem;
        margin: 4px 0 8px;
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
      _empty: { state: !0 },
      _layout: { state: !0 }
    };
  }
  // --- cycle de vie --------------------------------------------------------
  connectedCallback() {
    super.connectedCallback(), this._layout = wo(this._layoutKey), this.hasUpdated && this.hass !== void 0 && this._load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), clearTimeout(this._previewTimer), clearTimeout(this._reloadTimer), clearTimeout(this._savedTimer);
  }
  updated(e) {
    if (!e.has("hass") || this.hass === void 0)
      return;
    const t = po(this.hass);
    if (e.get("hass") === void 0) {
      this._signature = t, this._load();
      return;
    }
    t !== this._signature && (this._signature = t, clearTimeout(this._reloadTimer), this._reloadTimer = setTimeout(() => {
      this._load();
    }, mo));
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
      const r = await cr(e);
      if (t !== this._loadRequest)
        return;
      this._snapshot = r, this._loadError = void 0, this._requestPreview();
    } catch (r) {
      t === this._loadRequest && (this._loadError = ue(r));
    }
  }
  // --- valeurs -------------------------------------------------------------
  get language() {
    return this.hass?.locale?.language ?? this.hass?.language ?? "en";
  }
  format(e, t = 2) {
    return typeof e == "number" ? G(e, this.language, t) : "—";
  }
  /** Les réglages centraux, pour un thermostat qui cesse de les suivre. */
  centralFor(e) {
    return this.target === Z ? void 0 : e.central;
  }
  /** Les valeurs affichées : enregistrées, avec le brouillon par-dessus. */
  edited(e, t) {
    return jr(t, this._changes, this.centralFor(e));
  }
  /** L'utilisateur peut-il modifier ? Les administrateurs seulement (comme la commande « save »). */
  get canEdit() {
    return this.hass?.user?.is_admin !== !1;
  }
  limit(e, t) {
    return e.limits[t] ?? So;
  }
  // --- brouillon -----------------------------------------------------------
  /** Ajoute des modifications au brouillon, puis recalcule le graphique. */
  propose(e) {
    const t = this._snapshot, r = t === void 0 ? void 0 : this.savedValues(t);
    if (t === void 0 || r === void 0)
      return;
    this._changes = Dr(r, this._changes, e, this.centralFor(t)), this._saveProblem = void 0, this._saved = !1;
    const n = this.shownFields(this.edited(t, r));
    [...this._empty].some((i) => !n.has(i)) && (this._empty = new Set([...this._empty].filter((i) => n.has(i)))), this._schedulePreview();
  }
  /**
   * Les réglages affichés dans l'écran, pour ces valeurs. Un refus qui
   * concerne un réglage caché est affiché en haut, avec le nom du réglage.
   */
  shownFields(e) {
    const t = ["curve"];
    return this._layout.hidden.includes("outdoor") || (t.push("curve_type", "max_offset", "hysteresis"), e.curve_type === "formula" ? t.push("formula") : t.push("gap_1", "offset_1", "gap_2", "offset_2")), e.indoor_enabled === !0 && !this._layout.hidden.includes("indoor") && (t.push("indoor_curve_type", "factor_min", "factor_max"), t.push(e.indoor_curve_type === "formula" ? "indoor_formula" : "indoor_gain")), new Set(t);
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
    clearTimeout(this._previewTimer), this._previewTimer = setTimeout(() => this._requestPreview(), fo);
  }
  /** Demande au plugin la courbe du brouillon. */
  _requestPreview() {
    const e = this.hass;
    if (e === void 0)
      return;
    clearTimeout(this._previewTimer);
    const t = ++this._previewRequest;
    ut(e, this.target, this._changes).then(
      (r) => {
        t === this._previewRequest && (ht(r) ? (this._preview = r, this._previewProblem = void 0, this._dropDiscardedFormula(r)) : this._previewProblem = r.error);
      },
      (r) => {
        t === this._previewRequest && (this._previewProblem = { code: ue(r), field: null, details: {} });
      }
    );
  }
  /**
   * Une formule incorrecte écrite puis abandonnée pour un autre type de courbe
   * ne serait pas enregistrée : le plugin garde la dernière formule valide (il
   * le dit dans sa réponse). On l'enlève donc du brouillon : l'écran montre la
   * formule qui sera vraiment gardée, et la retrouve si l'on revient au type
   * « formule ». Même chose pour la formule du facteur intérieur.
   */
  _dropDiscardedFormula(e) {
    const t = {}, r = this._changes.formula;
    e.curve_type !== "formula" && typeof r == "string" && typeof e.formula == "string" && r !== e.formula && (t.formula = e.formula);
    const n = e.indoor, i = this._changes.indoor_formula, s = n?.curve_type === "formula" && this._indoorEnabled();
    n !== void 0 && !s && typeof i == "string" && i !== n.formula && (t.indoor_formula = n.formula), Object.keys(t).length > 0 && this.propose(t);
  }
  /** La correction intérieure est-elle activée dans les valeurs affichées ? */
  _indoorEnabled() {
    const e = this._snapshot, t = e === void 0 ? void 0 : this.savedValues(e);
    return e !== void 0 && t !== void 0 && this.edited(e, t).indoor_enabled === !0;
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
        const t = await ur(e, this.target, this._changes);
        t.ok ? (this._snapshot = t.snapshot, this._changes = {}, this._saved = !0, clearTimeout(this._savedTimer), this._savedTimer = setTimeout(() => this._saved = !1, go), this._requestPreview()) : this._saveProblem = t.error;
      } catch (t) {
        this._saveProblem = { code: ue(t), field: null, details: {} };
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
    $t(this.hass);
    const e = this.hass;
    return e === void 0 ? h`` : this._frame(this._renderInside(e));
  }
  _renderInside(e) {
    const t = this._snapshot;
    if (t === void 0)
      return this._loadError !== void 0 ? h`<div class="card-content">
          ${C("error", Hr(this._loadError))} ${X(a("action.retry"), () => {
        this._load();
      })}
        </div>` : h`<div class="card-content"><p class="intro">${a("chart.loading")}</p></div>`;
    const r = this.savedValues(t);
    return r === void 0 ? h`<div class="card-content">${C("warning", a("error.not_found"))}</div>` : h`<div class="card-content">${this.renderContent(e, t, r)}</div>
      ${this._renderFooter()}`;
  }
  /** Le cadre de la carte : ha-card, ou un cadre simple. */
  _frame(e) {
    return w("ha-card") ? h`<ha-card .header=${this.cardTitle}>${e}</ha-card>` : h`<div class="card"><h2>${this.cardTitle}</h2>${e}</div>`;
  }
  /** Les boutons Annuler / Enregistrer, et les messages au-dessus. */
  _renderFooter() {
    if (!this.canEdit)
      return h`<div class="footer"><div class="read-only">${a("draft.read_only")}</div></div>`;
    const e = this._saveProblem, t = [
      this.dirty ? h`<div class="unsaved">${a("draft.unsaved")}</div>` : p,
      this._saved ? h`<div class="saved" role="status">${a("draft.saved")}</div>` : p,
      e === void 0 ? p : C("error", this.labelledProblem(e))
    ], r = !this.dirty || this._saving || this._empty.size > 0;
    return h`<div class="footer">
      <div class="messages">${t}</div>
      <div class="card-actions">
        ${X(a("draft.discard"), () => this._discard(), { disabled: !this.dirty || this._saving, className: "discard" })}
        ${X(a(this._saving ? "draft.saving" : "draft.save"), () => {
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
      return a("draft.required");
    const t = this._problem;
    if (t !== void 0)
      return this._problemTarget(t) === e ? Ye(t, this.language) : void 0;
  }
  /** Le texte d'un refus, précédé du nom du réglage quand il est connu. */
  labelledProblem(e) {
    const t = Ye(e, this.language), r = e.field === null ? void 0 : $o(e.field);
    return r === void 0 ? t : a("summary.item", { label: r, value: t });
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
    return t !== void 0 && this._currentShown().has(t) ? p : C("error", this.labelledProblem(e));
  }
  // --- le graphique ---------------------------------------------------------
  /** Le modèle du graphique : la courbe calculée et les points des réglages affichés. */
  chartModel(e) {
    const t = this._preview;
    if (t === void 0)
      return;
    const r = e.curve_type, n = [];
    if (r !== "formula")
      for (const s of [1, 2]) {
        const l = e[`gap_${s}`], d = e[`offset_${s}`];
        typeof l == "number" && typeof d == "number" && n.push([l, d]);
      }
    const i = e.max_offset;
    return {
      points: t.points,
      range: t.range,
      maxOffset: typeof i == "number" ? i : t.max_offset,
      handles: n,
      markers: t.markers,
      // Décalages en négatif : ils sont retirés de la consigne (chauffage).
      inverted: !0,
      // Correction intérieure activée : la courbe de chaque thermostat, même
      // avec un facteur de 1 (sinon elle se confondrait avec la courbe).
      thermostatCurves: e.indoor_enabled === !0
    };
  }
  /**
   * Les deux panneaux, côte à côte (l'un sous l'autre sur un écran étroit) :
   * la courbe extérieure, et la correction intérieure. Chacun a son graphique
   * au-dessus de ses réglages, un bouton pour l'agrandir sur toute la largeur
   * et un bouton pour afficher ou masquer ses réglages (choix retenus par le
   * navigateur). settings : les réglages de chaque panneau (rien : le
   * thermostat suit les réglages centraux, graphiques seuls).
   */
  renderPanels(e, t, r, n) {
    const i = t.indoor_enabled === !0;
    return h`<div class="panels">
      ${this._panel("outdoor", a("panel.outdoor"), this.renderChart(e, t, r), n?.outdoor)}
      ${n === void 0 && !i ? p : this._panel(
      "indoor",
      a("section.indoor"),
      // Éteinte : pas de graphique, ce que fait la correction.
      i ? this.renderIndoorChart() : h`<p class="helper">${a("field.indoor_enabled.helper")}</p>`,
      i ? n?.indoor : void 0,
      n?.indoorSwitch,
      i
    )}
    </div>`;
  }
  /**
   * Un panneau : le titre, et en haut à droite un bouton ↔ qui l'agrandit
   * sur toute la largeur (→← pour revenir à la demi-largeur) ; le graphique ;
   * puis « Réglages » avec sa flèche (vers le bas : réglages affichés ; vers
   * la droite : masqués).
   */
  _panel(e, t, r, n, i = void 0, s = !0) {
    const l = s && this._layout.wide.includes(e), d = this._layout.hidden.includes(e);
    return h`<section class="panel ${l ? "wide" : ""}" data-panel=${e}>
      <div class="panel-head">
        <h3>${t}</h3>
        ${i ?? p}
      </div>
      <div class="panel-body">
        <div class="panel-top">
          ${s ? xo(l, a(l ? "layout.shrink" : "layout.expand"), () => this._toggleLayout("wide", e)) : p}
          ${r}
        </div>
        ${n === void 0 ? p : h`<div class="panel-settings-head">
                ${dt(!d, a(d ? "layout.show_settings" : "layout.hide_settings"), () => this._toggleLayout("hidden", e), "layout-settings")}
                <h4>${a("layout.settings")}</h4>
              </div>
              ${d ? p : h`<div class="panel-settings">${n}</div>`}`}
      </div>
    </section>`;
  }
  /**
   * Agrandit / réduit un panneau, affiche / masque ses réglages, ouvre / ferme
   * une section fermée par défaut ; le navigateur le retient.
   */
  _toggleLayout(e, t) {
    const r = this._layout[e], n = r.includes(t) ? r.filter((i) => i !== t) : [...r, t];
    this._layout = { ...this._layout, [e]: n }, Co(this._layoutKey, this._layout);
  }
  /** Où le navigateur retient la disposition : une pour les réglages centraux, une pour les thermostats. */
  get _layoutKey() {
    return this.target === Z ? "central" : "thermostat";
  }
  renderChart(e, t, r) {
    const n = this.limit(e, "gap_1"), i = this.limit(e, "offset_1"), s = typeof t.max_offset == "number" ? t.max_offset : i.max, l = {
      gapMin: n.min,
      gapMax: n.max,
      offsetMax: Math.min(i.max, s),
      gapStep: n.step,
      offsetStep: i.step
    }, d = this._previewProblem === void 0 ? this._preview?.warning : void 0;
    return h`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${this.chartModel(t)}
        .editable=${r}
        .limits=${l}
        .stale=${this._previewProblem !== void 0}
        .language=${this.language}
        .storageKey=${this.target === Z ? "central" : "thermostat"}
        .describe=${(c) => ro(c, (u) => this.format(u))}
        .notes=${[a("chart.gap_help")]}
        @handle-change=${(c) => this._onHandle(c.detail)}
      ></vtherm-setpoint-curve-chart>
      ${d == null ? p : C("warning", Je(d, this.language))}
    </div>`;
  }
  /** Le graphique du facteur intérieur (courbe calculée par le plugin), sous celui de la courbe. */
  renderIndoorChart() {
    const e = this._preview?.indoor;
    if (e === void 0)
      return p;
    const t = this._previewProblem === void 0 ? e.warning : null;
    return h`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${yo(e, this.previewMarkers)}
        .stale=${this._previewProblem !== void 0}
        .language=${this.language}
        .xTitle=${a("indoor.chart_x")}
        .yTitle=${a("indoor.chart_y")}
        .describe=${(r) => a("indoor.marker", { name: r.name, e: this.format(r.gap), factor: this.format(r.offset) })}
        .notes=${[a("field.indoor_enabled.helper"), a("indoor.gap_help"), a("indoor.help")]}
        storageKey="indoor"
      ></vtherm-setpoint-curve-chart>
      ${t === null ? p : C("warning", Je(t, this.language, !0))}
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
  renderNumber(e, t, r, n, i, s, l) {
    const d = this.limit(t, n);
    return so({
      hass: e,
      key: n,
      label: i,
      helper: l,
      disabled: !s,
      error: this.problemFor(n),
      value: this._numberValue(r, n),
      min: d.min,
      max: d.max,
      step: d.step,
      unit: d.unit ?? void 0,
      onChange: (c) => this.proposeNumber(n, c)
    });
  }
  /**
   * Les deux panneaux (courbe extérieure, correction intérieure), chacun avec
   * son graphique au-dessus de ses réglages.
   */
  renderEditor(e, t, r, n) {
    const i = r.curve_type;
    return h`
      ${this.renderGeneralProblem()}
      ${this.renderPanels(t, r, n && i !== "formula", {
      outdoor: this._renderOutdoorSettings(e, t, r, n),
      indoor: this._renderIndoorSettings(e, t, r, n),
      indoorSwitch: this._renderIndoorSwitch(r, n)
    })}
    `;
  }
  /** La courbe extérieure (type, points ou formule, maximum) et l'arrondi. */
  _renderOutdoorSettings(e, t, r, n) {
    const i = r.curve_type;
    return h`
      ${pe({
      hass: e,
      key: "curve_type",
      label: a("field.curve_type.label"),
      helper: typeof i == "string" ? a($(`curve_type.${i}.helper`, "curve_type.line.helper")) : void 0,
      disabled: !n,
      error: this.problemFor("curve_type"),
      value: typeof i == "string" ? i : "line",
      options: (t.curve_types.length > 0 ? t.curve_types : Fe).map((s) => ({
        value: s,
        label: a($(`curve_type.${s}`, "curve_type.line"))
      })),
      onChange: (s) => this.propose({ curve_type: s })
    })}
      ${i === "formula" ? this._renderFormula(e, t, r, n, at) : this._renderPoints(e, t, r, n)}
      ${this.renderNumber(e, t, r, "max_offset", a("field.max_offset.label"), n, a("field.max_offset.helper"))}

      <h3>${a("section.rounding")}</h3>
      ${this.renderNumber(e, t, r, "hysteresis", a("field.hysteresis.label"), n, a("field.hysteresis.helper"))}
    `;
  }
  /** L'interrupteur de la correction intérieure (toujours visible dans son panneau). */
  _renderIndoorSwitch(e, t) {
    return co({
      key: "indoor_enabled",
      label: a("field.indoor_enabled.label"),
      disabled: !t,
      checked: e.indoor_enabled === !0,
      onChange: (r) => this.propose({ indoor_enabled: r })
    });
  }
  /** Les réglages de la correction intérieure : courbe du facteur et ses réglages. */
  _renderIndoorSettings(e, t, r, n) {
    const i = typeof r.indoor_curve_type == "string" ? r.indoor_curve_type : "line";
    return h`
      ${r.indoor_enabled === !0 ? h`
            ${"indoor_curve_type" in r ? pe({
      hass: e,
      key: "indoor_curve_type",
      label: a("field.indoor_curve_type.label"),
      helper: a($(`indoor_type.${i}.helper`, "indoor_type.line.helper")),
      disabled: !n,
      error: this.problemFor("indoor_curve_type"),
      value: i,
      options: (t.curve_types.length > 0 ? t.curve_types : Fe).map((s) => ({
        value: s,
        label: a($(`indoor_type.${s}`, "indoor_type.line"))
      })),
      onChange: (s) => this.propose({ indoor_curve_type: s })
    }) : p}
            ${i === "formula" ? this._renderFormula(e, t, r, n, lt) : this.renderNumber(e, t, r, "indoor_gain", a("field.indoor_gain.label"), n, a("field.indoor_gain.helper"))}
            ${["factor_min", "factor_max"].map(
      (s) => this.renderNumber(e, t, r, s, a(Pt[s] ?? "field.factor_min.label"), n)
    )}
            ${i === "formula" ? p : this._renderStoredFormula(r, lt)}
          ` : p}
    `;
  }
  _renderPoints(e, t, r, n) {
    const i = this.problemFor("curve");
    return h`
      <div class="points">
        ${[1, 2].map(
      (s) => h`
            <div class="point-title">${a(s === 1 ? "field.point_1" : "field.point_2")}</div>
            ${this.renderNumber(e, t, r, `gap_${s}`, a("field.gap.label"), n)}
            ${this.renderNumber(e, t, r, `offset_${s}`, a("field.offset.label"), n)}
          `
    )}
      </div>
      ${i === void 0 ? p : C("error", i)} ${this._renderStoredFormula(r, at)}
    `;
  }
  /** La formule gardée pour plus tard, en grisé, quand un autre type de courbe est choisi. */
  _renderStoredFormula(e, t) {
    const r = e[t.field];
    if (typeof r != "string" || r.trim() === "")
      return p;
    const n = t.field === "formula" ? a("field.formula.stored") : a("field.indoor_formula.stored");
    return h`<p class="stored-formula">${n} <code>${r}</code></p>`;
  }
  _renderFormula(e, t, r, n, i) {
    const s = typeof r[i.field] == "string" ? r[i.field] : "", l = i.field === "formula", d = l ? this.problemFor("curve") : void 0;
    return h`
      ${ao({
      hass: e,
      key: i.field,
      label: a(l ? "field.formula.label" : "field.indoor_formula.label"),
      helper: a(l ? "field.formula.helper" : "field.indoor_formula.helper"),
      disabled: !n,
      error: this.problemFor(i.field),
      value: s,
      maxLength: t.formula_help.max_length,
      onInput: (c) => this.propose({ [i.field]: c })
    })}
      ${// Home Assistant en °F : la formule, elle, s'écrit en °C (le plugin convertit).
    z() === "°F" ? C("warning", a(l ? "formula.fahrenheit_warning" : "formula.fahrenheit_warning_indoor")) : p}
      ${d === void 0 ? p : C("error", d)} ${this._renderHelp(t, n, i)}
    `;
  }
  /** L'aide des formules : variable, opérations, fonctions et exemples. */
  _renderHelp(e, t, r) {
    const n = e.formula_help, i = h`<div class="help">
      <p>${a(r.variable)}</p>
      ${z() === "°F" ? h`<p>${a("help.fahrenheit")}</p>` : p}
      <p>${a("help.constants")}</p>
      <p>${a("help.operators")}</p>
      <strong>${a("help.functions")}</strong>
      <ul>
        ${n.functions.map((s) => {
      const l = Rr(`fn.${s.name}`);
      return h`<li><code>${l === void 0 ? s.signature : a(l)}</code></li>`;
    })}
      </ul>
      <strong>${a("help.examples")}</strong>
      <ul>
        ${r.examples.map(
      (s) => h`<li class="example">
            <span>${a("summary.item", { label: a(s.key), value: "" })}<code>${s.formula}</code></span>
            ${t ? X(a("help.use"), () => this.propose({ [r.field]: s.formula })) : p}
          </li>`
    )}
      </ul>
    </div>`;
    return w("ha-expansion-panel") ? h`<ha-expansion-panel outlined .header=${a("help.title")}>${i}</ha-expansion-panel>` : h`<details class="help"><summary>${a("help.title")}</summary>${i}</details>`;
  }
  // --- les paramètres avancés d'un thermostat (depuis la 0.9) ---------------------
  /** Les paramètres avancés sont-ils ouverts ? (Fermés par défaut ; le navigateur s'en souvient.) */
  get advancedOpen() {
    return this._layout.open.includes("advanced");
  }
  /**
   * La section « Paramètres avancés » d'un thermostat, fermée par défaut :
   * décaler la consigne ou injecter une température de pièce corrigée, les
   * entités qui reçoivent cette température, le renvoi régulier, et une aide
   * courte. Ces réglages sont propres au thermostat : modifiables même quand
   * il suit les réglages centraux.
   */
  renderAdvanced(e, t, r, n, i) {
    const s = this.advancedOpen;
    return h`<section class="advanced" data-section="advanced">
      <div class="advanced-head">
        ${dt(s, a(s ? "advanced.hide" : "advanced.show"), () => this._toggleLayout("open", "advanced"), "layout-advanced")}
        <h3>${a("advanced.title")}</h3>
      </div>
      ${s ? h`<div class="advanced-body">${this._renderAdvancedBody(e, t, r, n, i)}</div>` : p}
    </section>`;
  }
  _renderAdvancedBody(e, t, r, n, i) {
    const s = n.send_mode === "temperature" ? "temperature" : "setpoint", l = n.temperature_targets, d = Array.isArray(l) ? l.filter((m) => typeof m == "string") : [], c = t.thermostats[r]?.corrected_entity, u = typeof c == "string" && c !== "" ? h`<code>${c}</code>` : a("advanced.sensor_name"), f = "", [g = "", _ = ""] = a("advanced.help.how", { entity: f }).split(f);
    return h`
      <div class="advanced-help">
        <p>${a("advanced.help.principle")}</p>
        <p>${g}${u}${_}</p>
        <p>${a("advanced.help.real")}</p>
      </div>
      ${pe({
      hass: e,
      key: "send_mode",
      label: a("field.send_mode.label"),
      helper: a($(`send_mode.${s}.helper`, "send_mode.setpoint.helper")),
      disabled: !i,
      error: this.problemFor("send_mode"),
      value: s,
      options: (t.send_modes ?? lr).map((m) => ({ value: m, label: a($(`send_mode.${m}`, "send_mode.setpoint")) })),
      onChange: (m) => this.propose({ send_mode: m })
    })}
      ${lo({
      hass: e,
      key: "temperature_targets",
      label: a("field.temperature_targets.label"),
      helper: a("field.temperature_targets.helper"),
      disabled: !i,
      error: this.problemFor("temperature_targets"),
      value: d,
      domains: t.target_domains ?? dr,
      onChange: (m) => this.propose({ temperature_targets: m })
    })}
      ${this.renderNumber(
      e,
      t,
      n,
      "temperature_keepalive",
      a("field.temperature_keepalive.label"),
      i,
      a("field.temperature_keepalive.helper")
    )}
      <div class="advanced-help">
        <p>${a("advanced.help.keepalive")}</p>
        <p>${a("advanced.help.vt_sync")}</p>
      </div>
    `;
  }
  // --- le résumé de chaque thermostat ------------------------------------------
  /**
   * Le tableau résumé, en tête de page : pour chaque thermostat, les
   * températures (demandée, pièce, extérieur), le calcul (écart, courbe, et
   * avec la correction intérieure l'écart intérieur et le facteur, puis le
   * décalage) et ce qu'il envoie au climatiseur (consigne avant arrondi,
   * consigne envoyée, et depuis la 0.9 la température de pièce envoyée).
   * Calculé par le plugin avec les réglages affichés (aperçu). Les décalages
   * sont signés : − retiré de la consigne (chauffage), + ajouté (clim) ; en
   * mode température, ils s'appliquent à la pièce, dans l'autre sens.
   */
  renderSummaryTable(e, t, r) {
    if (t.length === 0)
      return p;
    const n = (u) => typeof u == "number" ? this.format(u) : a("table.none"), i = (u) => u.send_mode === "temperature", s = (u, f) => typeof u != "number" ? a("table.none") : Math.abs(u) < 5e-3 ? this.format(0) : `${f.mode === "cool" === i(f) ? "−" : "+"}${this.format(Math.abs(u))}`, l = (u) => u.enabled === !1 ? a("table.off") : `${n(u.sent)}${u.held === !0 ? "*" : ""}`, d = t.some((u) => u.enabled !== !1 && u.held === !0), c = t.some(i);
    return h`
      <h3>${e}</h3>
      <div class="table-wrap">
        <table class="summary-table">
          <thead>
            <tr class="groups">
              <th></th>
              <th colspan="3">${a("table.group.temperatures")}</th>
              <th colspan=${r ? 5 : 3} class="group-start">${a("table.group.calculation")}</th>
              <th colspan="3" class="group-start">${a("table.group.result")}</th>
            </tr>
            <tr>
              <th>${a("table.thermostat")}</th>
              <th>${a("table.setpoint")}</th>
              <th>${a("table.room")}</th>
              <th>${a("table.outdoor")}</th>
              <th class="group-start">${a("table.gap")}</th>
              <th>${a("table.curve")}</th>
              ${r ? h`<th>${a("table.indoor_gap")}</th><th>${a("table.factor")}</th>` : p}
              <th>${a("table.final")}</th>
              <th class="group-start">${a("table.unrounded")}</th>
              <th>${a("table.sent")}</th>
              <th>${a("table.sent_room")}</th>
            </tr>
          </thead>
          <tbody>
            ${t.map(
      (u) => h`<tr>
                <td>${u.name}</td>
                <td>${n(u.setpoint)}</td>
                <td>${n(u.indoor)}</td>
                <td>${n(u.outdoor)}</td>
                <td class="group-start">${n(u.gap)}</td>
                <td>${s(u.offset, u)}</td>
                ${r ? h`<td>${n(Ot(u))}</td><td>${n(u.factor)}</td>` : p}
                <td><strong>${s(u.final_offset, u)}</strong></td>
                <td class="group-start">${n(u.unrounded)}</td>
                <td><strong>${l(u)}</strong></td>
                <td>${i(u) ? h`<strong>${n(u.corrected)}</strong>` : n(u.corrected)}</td>
              </tr>`
    )}
          </tbody>
        </table>
      </div>
      <p class="table-note">
        ${a("table.sign_note")}${c ? h`<br />${a("table.temperature_note")}` : p}${d ? h`<br />${a("table.held_note")}` : p}
      </p>
    `;
  }
  // --- la situation actuelle d'un thermostat --------------------------------
  renderNow(e, t) {
    const r = e.thermostats[t]?.diagnostic;
    if (r === void 0)
      return p;
    const n = r.attributes, i = n.status, s = [];
    if (i === "ok") {
      s.push(h`<div class="detail">${a("now.sent", { value: this.format(r.value) })}</div>`), n.held_by_hysteresis === !0 && s.push(h`<div class="detail">${a("now.held")}</div>`), n.outdoor_source === "forced" && s.push(h`<div class="detail">${a("now.outdoor_forced")}</div>`);
      const d = n.sent_per_device;
      if (typeof d == "object" && d !== null) {
        const c = Object.entries(d);
        if (new Set(c.map(([, f]) => f)).size > 1) {
          const f = c.map(([g, _]) => {
            const m = this.hass?.states[g]?.attributes.friendly_name;
            return `${typeof m == "string" ? m : g} ${this.format(_)} ${z()}`;
          });
          s.push(h`<div class="detail">${a("now.per_device", { values: f.join(", ") })}</div>`);
        }
      }
    } else typeof r.value == "number" && s.push(h`<div class="detail">${a("now.sent", { value: this.format(r.value) })}</div>`);
    const l = e.thermostats[t]?.injection;
    if (l !== void 0 && typeof l.value == "number") {
      const d = l.attributes, c = d.target_entities;
      d.status === "corrected" ? s.push(
        h`<div class="detail">${a("now.corrected", { value: this.format(l.value), room: this.format(d.indoor_temperature) })}</div>`
      ) : (d.send_mode === "temperature" || Array.isArray(c) && c.length > 0) && s.push(h`<div class="detail">${a("now.real", { value: this.format(l.value) })}</div>`);
    }
    return h`<div class="now">
      <div class="title">${a("now.title")} · ${St(i)}</div>
      ${s}
    </div>`;
  }
}
function Ao(o, e) {
  const t = (i, s) => a("summary.item", { label: i, value: s }), r = [], n = o.curve_type;
  if (r.push(t(a("field.curve_type.label"), a($(`curve_type.${String(n)}`, "curve_type.line")))), n === "formula")
    r.push(t(a("field.formula.label"), String(o.formula ?? "")));
  else
    for (const i of [1, 2])
      r.push(
        t(
          a(i === 1 ? "field.point_1" : "field.point_2"),
          a("summary.point", { gap: e(o[`gap_${i}`]), offset: e(o[`offset_${i}`]) })
        )
      );
  return r.push(t(a("field.max_offset.label"), `${e(o.max_offset)} ${z()}`)), r.push(t(a("field.hysteresis.label"), `${e(o.hysteresis)} ${z()}`)), r.push(
    t(
      a("section.indoor"),
      o.indoor_enabled === !0 ? o.indoor_curve_type === "formula" ? a("summary.indoor_formula", {
        formula: String(o.indoor_formula ?? ""),
        min: e(o.factor_min),
        max: e(o.factor_max)
      }) : a("summary.indoor", {
        type: a($(`indoor_type.${String(o.indoor_curve_type ?? "line")}`, "indoor_type.line")),
        gain: e(o.indoor_gain),
        min: e(o.factor_min),
        max: e(o.factor_max)
      }) : a("summary.off")
    )
  ), r;
}
class ko extends ve {
  get target() {
    return Z;
  }
  get cardTitle() {
    return a("central.title");
  }
  savedValues(e) {
    return e.central;
  }
  renderContent(e, t, r) {
    const n = this.edited(t, r), i = Object.values(t.thermostats).filter((s) => s.settings.use_central).map((s) => s.name);
    return h`
      <p class="intro">${a("central.intro")}</p>
      <p class="intro">
        ${i.length === 0 ? a("central.no_followers") : a("central.followers", { count: i.length, names: i.join(", ") })}
      </p>
      ${this.renderSummaryTable(a("table.title"), this.previewMarkers, n.indoor_enabled === !0)}
      ${this.renderEditor(e, t, n, this.canEdit)}
    `;
  }
}
class To extends ve {
  static {
    this.properties = {
      ...ve.properties,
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
    return a("thermostat.title");
  }
  savedValues(e) {
    return e.thermostats[this.thermostatId]?.settings;
  }
  /**
   * Les deux interrupteurs du thermostat, ses réglages s'il ne suit pas les
   * réglages centraux, et ses paramètres avancés quand ils sont ouverts.
   */
  shownFields(e) {
    const t = e.use_central === !0 ? [] : [...super.shownFields(e)], r = this.advancedOpen ? bo : [];
    return /* @__PURE__ */ new Set(["enabled", "use_central", ...t, ...r]);
  }
  renderContent(e, t, r) {
    const n = this.edited(t, r), i = this.canEdit, s = wt(r, this.changes), l = s ? t.central : n;
    return h`
      ${this.renderNow(t, this.thermostatId)}
      ${this.renderSummaryTable(a("table.title_thermostat"), this.previewMarkers, l.indoor_enabled === !0)}
      ${it({
      key: "enabled",
      label: a("field.enabled.label"),
      helper: a("field.enabled.helper"),
      disabled: !i,
      error: this.problemFor("enabled"),
      checked: n.enabled === !0,
      onChange: (d) => this.propose({ enabled: d })
    })}
      ${it({
      key: "use_central",
      label: a("field.use_central.label"),
      helper: a("field.use_central.helper"),
      disabled: !i,
      error: this.problemFor("use_central"),
      checked: s,
      onChange: (d) => this.propose({ use_central: d })
    })}
      ${s ? this._renderInherited(t) : this.renderEditor(e, t, n, i)}
      ${this.renderAdvanced(e, t, this.thermostatId, n, i)}
    `;
  }
  /** Le thermostat suit les réglages centraux : le graphique et un résumé, sans modification. */
  _renderInherited(e) {
    const t = Ao(e.central, (r) => this.format(r));
    return h`
      ${this.renderGeneralProblem()} ${this.renderPanels(e, e.central, !1)}
      <p class="intro">${a("central.inherited")}</p>
      <ul class="summary">
        ${t.map((r) => h`<li>${r}</li>`)}
      </ul>
    `;
  }
}
class Eo extends L {
  constructor() {
    super(), this._request = 0, this.hass = void 0, this.narrow = !1, this.thermostatId = "", this._preview = void 0;
  }
  static {
    this.styles = ie`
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
    const r = oe(t, this.thermostatId, st), n = r === void 0 ? "" : `${t.states[r]?.last_updated ?? ""}`;
    n !== this._sensorStamp && (this._sensorStamp = n, this._load(t));
  }
  _load(e) {
    const t = ++this._request;
    ut(e, this.thermostatId, {}).then(
      (r) => {
        t === this._request && ht(r) && (this._preview = r);
      },
      () => {
      }
    );
  }
  _format(e) {
    const t = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof e == "number" ? G(e, t) : "—";
  }
  render() {
    $t(this.hass);
    const e = this.hass;
    if (e === void 0)
      return h``;
    const t = oe(e, this.thermostatId, st), r = t === void 0 ? void 0 : e.states[t], n = r?.attributes ?? {}, i = n.status, s = r === void 0 ? Number.NaN : Number(r.state), l = _e(e, this.thermostatId, Mt) === "on", d = this._preview, c = d === void 0 ? void 0 : {
      points: d.points,
      range: d.range,
      maxOffset: d.max_offset,
      handles: [],
      markers: d.markers,
      // Comme dans la configuration : décalages en négatif.
      inverted: !0
    }, u = e.locale?.language ?? e.language;
    return h`
      <div class="head">
        <span class="title">${a("widget.title")}</span>
        <span class="source">${a(l ? "widget.central" : "widget.own")}</span>
      </div>
      ${Number.isFinite(s) ? h`<div class="value">${a("widget.sent", { value: this._format(s) })}</div>` : p}
      ${i === "ok" || i === "temperature_mode" ? h`<div class="detail">
            ${a("widget.detail", { gap: this._format(n.gap), offset: this._format(n.offset) })}
          </div>` : h`<div class="status">${St(i)}</div>`}
      ${// Mode température (0.9) : la température de pièce envoyée.
    typeof n.corrected_temperature == "number" ? h`<div class="detail">${a("widget.corrected", { value: this._format(n.corrected_temperature) })}</div>` : p}
      ${c === void 0 ? p : h`<vtherm-setpoint-curve-chart compact .model=${c} .language=${u}></vtherm-setpoint-curve-chart>`}
    `;
  }
}
const Lt = "vtherm-setpoint-curve-central", Nt = "vtherm-setpoint-curve-config", Rt = "vtherm-setpoint-curve-widget", Mo = "vtherm-setpoint-curve-chart";
function le(o, e) {
  customElements.get(o) === void 0 && customElements.define(o, e);
}
le(Mo, eo);
le(Lt, ko);
le(Nt, To);
le(Rt, Eo);
function ct({ hass: o, thermostatId: e, thermostatType: t }) {
  return t === "over_climate" && uo(o, e);
}
const Po = {
  id: U,
  translations: yt,
  contributions: {
    general_config: [
      {
        id: `${U}.general.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: Lt,
        placement: { after: "core_heating_failure.general.main" },
        on_missing: "last",
        group: Le.features,
        save_actions: "component"
      }
    ],
    thermostat_config: [
      {
        id: `${U}.tab.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: Nt,
        placement: { after: "core_auto_start_stop.tab.main" },
        on_missing: "last",
        group: Le.features,
        save_actions: "component",
        visible: ct,
        status: ({ hass: o, thermostatId: e }) => ho(o, e)
      }
    ],
    thermostat_widget: [
      {
        id: `${U}.widget.main`,
        component: Rt,
        size: { columns: 1, rows: 2 },
        placement: { after: "core_auto_start_stop.widget.auto_start_stop" },
        on_missing: "last",
        visible: ct
      }
    ]
  }
};
Xt(Po);
export {
  Lt as TAG_CENTRAL,
  Mo as TAG_CHART,
  Nt as TAG_THERMOSTAT,
  Rt as TAG_WIDGET,
  Po as definition
};
