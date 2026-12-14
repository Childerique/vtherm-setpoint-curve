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
const Ae = ["top_tab", "tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], Nt = [1, 2, 3, "full"], Ft = [1, 2, 3];
class Rt extends Error {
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
const It = ["top_tab", "tab_page", "global_page", "general_config", "thermostat_config"], Ut = ["tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], le = ["first", "last", "before", "after", "replace", "remove"], qt = ["order", "priority", "position", "weight"];
function A(o) {
  return typeof o == "object" && o !== null && !Array.isArray(o);
}
function k(o) {
  return typeof o == "string" && o.trim() !== "";
}
function $(o) {
  return typeof o == "string" ? JSON.stringify(o) : String(o);
}
function zt(o, e, t) {
  if (!A(o))
    return t.push({ path: e, message: "The placement must be an object with one form: first, last, before, after, replace or remove" }), !1;
  const r = Object.keys(o), i = r.filter((a) => !le.includes(a));
  for (const a of i)
    t.push({ path: `${e}.${a}`, message: `Unknown placement form '${a}', expected one of ${le.join(", ")}. A numeric order is not supported` });
  const n = r.filter((a) => le.includes(a));
  if (n.length !== 1)
    return t.push({ path: e, message: `A placement has exactly one form, found ${n.length === 0 ? "none" : n.join(" and ")}` }), !1;
  const s = n[0], c = o[s];
  return (s === "first" || s === "last") && c !== !0 ? (t.push({ path: `${e}.${s}`, message: `The value of '${s}' must be true, got ${$(c)}` }), !1) : s !== "first" && s !== "last" && !k(c) ? (t.push({ path: `${e}.${s}`, message: `The value of '${s}' must be the identifier of a contribution, got ${$(c)}` }), !1) : i.length === 0;
}
function ke(o, e, t, r) {
  e in o && !k(o[e]) && r.push({ path: `${t}.${e}`, message: `'${e}' must be a non-empty string, got ${$(o[e])}` });
}
function ce(o, e, t, r, i) {
  k(o[e]) || r.push({ path: `${t}.${e}`, message: `'${e}' is required: ${i}` });
}
const ee = ["general_config", "thermostat_config"];
function Dt(o, e, t, r) {
  ee.includes(o) ? e !== "component" && e !== "dashboard" && r.push({ path: t, message: `'save_actions' must be "component" or "dashboard", got ${$(e)}` }) : r.push({ path: t, message: `'save_actions' is only accepted by the contributions of ${ee.join(" and ")}` });
}
function Ee(o, e, t, r, i) {
  ee.includes(o) ? i !== void 0 && r.push({ path: `${t}.${e}`, message: i }) : r.push({ path: `${t}.${e}`, message: `'${e}' is only accepted by the contributions of ${ee.join(" and ")}` });
}
const Te = ["global_widget", "thermostat_widget"], Me = ["columns", "rows"];
function jt(o, e, t, r) {
  if (!Te.includes(o)) {
    r.push({ path: t, message: `'size' is only accepted by the contributions of ${Te.join(" and ")}` });
    return;
  }
  if (!A(e)) {
    r.push({ path: t, message: `'size' must be an object with 'columns' and 'rows', got ${$(e)}` });
    return;
  }
  for (const i of Object.keys(e).filter((n) => !Me.includes(n)))
    r.push({ path: `${t}.${i}`, message: `Unknown key '${i}' of 'size', expected ${Me.join(" or ")}` });
  "columns" in e && !Nt.includes(e.columns) && r.push({ path: `${t}.columns`, message: `'columns' must be 1, 2, 3 or "full", got ${$(e.columns)}` }), "rows" in e && !Ft.includes(e.rows) && r.push({ path: `${t}.rows`, message: `'rows' must be 1, 2 or 3, got ${$(e.rows)}` });
}
function Ht(o, e, t, r, i) {
  if (!A(t)) {
    i.push({ path: r, message: "A contribution must be an object" });
    return;
  }
  const n = `${o}.`, s = t.id;
  k(s) ? (!s.startsWith(n) || s.length === n.length) && i.push({ path: `${r}.id`, message: `The identifier ${$(s)} must start with the identifier of the plugin and a dot, followed by a name (${n}<name>)` }) : i.push({ path: `${r}.id`, message: "'id' is required and must be a non-empty string" });
  for (const a of qt)
    a in t && i.push({ path: `${r}.${a}`, message: "A numeric order is not supported, declare the position with 'placement'" });
  let c = !1;
  return "placement" in t && (zt(t.placement, `${r}.placement`, i), c = A(t.placement) && "remove" in t.placement), "on_missing" in t && t.on_missing !== "last" && t.on_missing !== "skip" && i.push({ path: `${r}.on_missing`, message: `'on_missing' must be "last" or "skip", got ${$(t.on_missing)}` }), "visible" in t && typeof t.visible != "function" && i.push({ path: `${r}.visible`, message: "'visible' must be a function" }), c || (It.includes(e) && ce(t, "title", r, i, "the key of the title in the translation catalog of the plugin"), Ut.includes(e) && ce(t, "component", r, i, "the tag name of the custom element"), e === "tab_page" && ce(t, "tab", r, i, "the identifier of the top tab where the entry is shown"), e === "top_tab" && "zone" in t && t.zone !== "start" && t.zone !== "end" && i.push({ path: `${r}.zone`, message: `'zone' must be "start" or "end", got ${$(t.zone)}` }), "save_actions" in t && Dt(e, t.save_actions, `${r}.save_actions`, i), "status" in t && Ee(e, "status", r, i, typeof t.status == "function" ? void 0 : "'status' must be a function"), "feature" in t && Ee(e, "feature", r, i, k(t.feature) ? void 0 : "'feature' must be a non-empty string: the key of the value that turns the feature on"), "size" in t && jt(e, t.size, `${r}.size`, i), ke(t, "icon", r, i), ke(t, "group", r, i)), k(s) ? s : void 0;
}
function Vt(o) {
  const e = [];
  if (!A(o))
    return [{ path: "definition", message: "The definition must be an object with an 'id' and 'contributions'" }];
  const t = o.id;
  k(t) || e.push({ path: "id", message: "'id' is required and must be a non-empty string" });
  const r = o.translations;
  (!A(r) || !A(r.english)) && e.push({ path: "translations", message: "'translations' is required and must be made with defineTranslations: a plugin needs at least an English catalog" });
  const i = o.contributions;
  if (!A(i))
    return e.push({ path: "contributions", message: "'contributions' is required and must be an object with the contributions by hook" }), e;
  for (const [n, s] of Object.entries(i)) {
    if (!Ae.includes(n)) {
      e.push({ path: `contributions.${n}`, message: `Unknown hook '${n}', expected one of ${Ae.join(", ")}` });
      continue;
    }
    if (!Array.isArray(s)) {
      e.push({ path: `contributions.${n}`, message: "The contributions of a hook must be a list" });
      continue;
    }
    const c = /* @__PURE__ */ new Map();
    s.forEach((a, d) => {
      const h = `contributions.${n}[${d}]`, f = Ht(k(t) ? t : "", n, a, h, e);
      if (f !== void 0) {
        const m = c.get(f);
        m !== void 0 ? e.push({ path: `${h}.id`, message: `The identifier ${$(f)} is already used by contributions.${n}[${m}]` }) : c.set(f, d);
      }
    });
  }
  return e;
}
function Wt(o) {
  const e = Vt(o);
  if (e.length > 0)
    throw new Rt(e);
}
class Kt extends Error {
  constructor() {
    super("The Versatile Thermostat dashboard was not found in this page: window.VThermUiPluginRegistry is missing. A plugin module must be loaded by the dashboard."), this.name = "DashboardNotFoundError";
  }
}
const Gt = "VThermUiPluginRegistry";
function Bt() {
  const o = globalThis[Gt];
  if (o === void 0)
    throw new Kt();
  return o;
}
function Yt(o) {
  Wt(o), Bt().register(o);
}
function he(o) {
  return o.trim().toLowerCase().replace(/_/g, "-");
}
function Pe(o) {
  const e = he(o), t = e.split("-")[0] ?? e;
  return [...new Set([e, t, "en"].filter((r) => r !== ""))];
}
function Jt(o) {
  return typeof o == "function";
}
function Xt(o) {
  const e = Object.keys(o), t = o.default, r = Object.prototype.toString.call(o) === "[object Module]" && "default" in o, i = e.length === 1 && e[0] === "default" && typeof t == "object" && t !== null && typeof t.other != "string";
  return r || i ? t : o;
}
function Zt(o, e, t) {
  const r = new Intl.PluralRules(e).select(t);
  return o[r] ?? o.other;
}
function Qt(o, e = {}) {
  const t = /* @__PURE__ */ new Map([["en", o]]), r = /* @__PURE__ */ new Map();
  for (const [d, h] of Object.entries(e))
    Jt(h) ? r.set(he(d), h) : t.set(he(d), h);
  const i = [], n = /* @__PURE__ */ new Set();
  let s = "en";
  const c = (d) => {
    const h = `${d.code}|${d.language}|${d.key}|${d.detail ?? ""}`;
    n.has(h) || (n.add(h), i.push(d));
  }, a = (d, h, f = {}) => {
    const m = Pe(d);
    for (const _ of m) {
      const v = t.get(_)?.[h];
      if (v === void 0)
        continue;
      _ === "en" && m.some((y) => y !== "en" && t.has(y)) && c({ code: "fallback", language: d, key: h });
      let g;
      if (typeof v == "string")
        g = v;
      else {
        const y = f.count;
        typeof y != "number" && c({ code: "missing_param", language: d, key: h, detail: "count" }), g = Zt(v, _, typeof y == "number" ? y : Number.NaN);
      }
      return g.replace(/\{(\w+)\}/g, (y, Ce) => {
        const Se = f[Ce];
        return Se === void 0 ? (c({ code: "missing_param", language: d, key: h, detail: Ce }), y) : String(Se);
      });
    }
    return c({ code: "missing_key", language: d, key: h }), h;
  };
  return {
    english: o,
    catalogs: e,
    t: (d, h) => a(s, d, h),
    get language() {
      return s;
    },
    async setLanguage(d) {
      s = d, await Promise.all(Pe(d).filter((h) => r.has(h) && !t.has(h)).map(async (h) => {
        try {
          const f = await r.get(h)();
          t.set(h, Xt(f));
        } catch (f) {
          r.delete(h), c({ code: "load_failed", language: h, key: "", detail: f instanceof Error ? f.message : String(f) });
        }
      }));
    },
    resolve: a,
    get warnings() {
      return i;
    }
  };
}
const Oe = {
  features: "core:features"
}, er = "versatile_thermostat", Le = Object.freeze({ deviceId: void 0, entities: Object.freeze([]), climate: void 0, byKey: Object.freeze({}) });
function tr(o, e) {
  const t = o.devices, r = o.entities;
  if (t === void 0 || r === void 0 || typeof e != "string" || e === "")
    return Le;
  const i = Object.values(t).find((a) => (a.identifiers ?? []).some((d) => d[0] === er && d[1] === e));
  if (i === void 0)
    return Le;
  const n = [], s = {};
  let c;
  for (const a of Object.values(r)) {
    if (a.device_id !== i.id)
      continue;
    const d = a.entity_id.slice(0, Math.max(0, a.entity_id.indexOf("."))), h = typeof a.translation_key == "string" && a.translation_key !== "" ? a.translation_key : void 0;
    n.push({ entityId: a.entity_id, domain: d, translationKey: h, platform: a.platform }), h !== void 0 && !(h in s) && (s[h] = a.entity_id), d === "climate" && c === void 0 && (c = a.entity_id);
  }
  return { deviceId: i.id, entities: n, climate: c, byKey: s };
}
const rr = ["sensor", "binary_sensor"];
function Ne(o) {
  const e = o.domains ?? [], t = o.device_classes ?? [];
  if (t.length === 0)
    return e.length === 0 ? void 0 : [{ domain: [...e] }];
  const r = o.device_class_domains ?? rr, i = e.length === 0 ? [...r] : e.filter((s) => r.includes(s)), n = e.filter((s) => !r.includes(s));
  return [
    ...i.length === 0 ? [] : [{ domain: i, device_class: [...t] }],
    ...n.length === 0 ? [] : [{ domain: n }]
  ];
}
function q(o, e) {
  return e === void 0 ? {} : { [o]: e };
}
function _e(o) {
  switch (o.type) {
    case "boolean":
      return { boolean: {} };
    case "number":
    case "integer":
      return {
        number: {
          ...q("min", o.min),
          ...q("max", o.max),
          step: o.step ?? (o.type === "integer" ? 1 : "any"),
          mode: "box",
          ...q("unit_of_measurement", o.unit)
        }
      };
    case "text":
      return { text: o.multiline === !0 ? { multiline: !0 } : {} };
    case "text_list":
      return { text: { multiple: !0 } };
    case "entity":
      return { entity: { ...q("filter", Ne(o)) } };
    case "entity_list":
      return { entity: { multiple: !0, reorder: o.reorder ?? !0, ...q("filter", Ne(o)) } };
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
const or = "vtherm_setpoint_curve/get", ir = "vtherm_setpoint_curve/preview", nr = "vtherm_setpoint_curve/save", Z = "central", D = "vtherm_setpoint_curve", Fe = ["logistic", "line", "formula"];
function sr(o) {
  return o.callWS({ type: or });
}
function ct(o, e, t) {
  return o.callWS({ type: ir, target: e, changes: t });
}
function ar(o, e, t) {
  return o.callWS({ type: nr, target: e, changes: t });
}
function dt(o) {
  return "points" in o && Array.isArray(o.points);
}
function de(o) {
  if (typeof o == "object" && o !== null) {
    const e = o.code;
    if (e === "unknown_command")
      return "not_loaded";
    if (typeof e == "string" && e !== "")
      return e;
  }
  return "connection";
}
const Q = globalThis, ve = Q.ShadowRoot && (Q.ShadyCSS === void 0 || Q.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, be = /* @__PURE__ */ Symbol(), Re = /* @__PURE__ */ new WeakMap();
let ut = class {
  constructor(e, t, r) {
    if (this._$cssResult$ = !0, r !== be) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = e, this.t = t;
  }
  get styleSheet() {
    let e = this.o;
    const t = this.t;
    if (ve && e === void 0) {
      const r = t !== void 0 && t.length === 1;
      r && (e = Re.get(t)), e === void 0 && ((this.o = e = new CSSStyleSheet()).replaceSync(this.cssText), r && Re.set(t, e));
    }
    return e;
  }
  toString() {
    return this.cssText;
  }
};
const lr = (o) => new ut(typeof o == "string" ? o : o + "", void 0, be), ie = (o, ...e) => {
  const t = o.length === 1 ? o[0] : e.reduce((r, i, n) => r + ((s) => {
    if (s._$cssResult$ === !0) return s.cssText;
    if (typeof s == "number") return s;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + s + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(i) + o[n + 1], o[0]);
  return new ut(t, o, be);
}, cr = (o, e) => {
  if (ve) o.adoptedStyleSheets = e.map((t) => t instanceof CSSStyleSheet ? t : t.styleSheet);
  else for (const t of e) {
    const r = document.createElement("style"), i = Q.litNonce;
    i !== void 0 && r.setAttribute("nonce", i), r.textContent = t.cssText, o.appendChild(r);
  }
}, Ie = ve ? (o) => o : (o) => o instanceof CSSStyleSheet ? ((e) => {
  let t = "";
  for (const r of e.cssRules) t += r.cssText;
  return lr(t);
})(o) : o;
const { is: dr, defineProperty: ur, getOwnPropertyDescriptor: hr, getOwnPropertyNames: pr, getOwnPropertySymbols: fr, getPrototypeOf: mr } = Object, ne = globalThis, Ue = ne.trustedTypes, gr = Ue ? Ue.emptyScript : "", _r = ne.reactiveElementPolyfillSupport, j = (o, e) => o, pe = { toAttribute(o, e) {
  switch (e) {
    case Boolean:
      o = o ? gr : null;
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
} }, ht = (o, e) => !dr(o, e), qe = { attribute: !0, type: String, converter: pe, reflect: !1, useDefault: !1, hasChanged: ht };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), ne.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let F = class extends HTMLElement {
  static addInitializer(e) {
    this._$Ei(), (this.l ??= []).push(e);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(e, t = qe) {
    if (t.state && (t.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(e) && ((t = Object.create(t)).wrapped = !0), this.elementProperties.set(e, t), !t.noAccessor) {
      const r = /* @__PURE__ */ Symbol(), i = this.getPropertyDescriptor(e, r, t);
      i !== void 0 && ur(this.prototype, e, i);
    }
  }
  static getPropertyDescriptor(e, t, r) {
    const { get: i, set: n } = hr(this.prototype, e) ?? { get() {
      return this[t];
    }, set(s) {
      this[t] = s;
    } };
    return { get: i, set(s) {
      const c = i?.call(this);
      n?.call(this, s), this.requestUpdate(e, c, r);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(e) {
    return this.elementProperties.get(e) ?? qe;
  }
  static _$Ei() {
    if (this.hasOwnProperty(j("elementProperties"))) return;
    const e = mr(this);
    e.finalize(), e.l !== void 0 && (this.l = [...e.l]), this.elementProperties = new Map(e.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(j("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(j("properties"))) {
      const t = this.properties, r = [...pr(t), ...fr(t)];
      for (const i of r) this.createProperty(i, t[i]);
    }
    const e = this[Symbol.metadata];
    if (e !== null) {
      const t = litPropertyMetadata.get(e);
      if (t !== void 0) for (const [r, i] of t) this.elementProperties.set(r, i);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [t, r] of this.elementProperties) {
      const i = this._$Eu(t, r);
      i !== void 0 && this._$Eh.set(i, t);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(e) {
    const t = [];
    if (Array.isArray(e)) {
      const r = new Set(e.flat(1 / 0).reverse());
      for (const i of r) t.unshift(Ie(i));
    } else e !== void 0 && t.push(Ie(e));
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
    return cr(e, this.constructor.elementStyles), e;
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
    const r = this.constructor.elementProperties.get(e), i = this.constructor._$Eu(e, r);
    if (i !== void 0 && r.reflect === !0) {
      const n = (r.converter?.toAttribute !== void 0 ? r.converter : pe).toAttribute(t, r.type);
      this._$Em = e, n == null ? this.removeAttribute(i) : this.setAttribute(i, n), this._$Em = null;
    }
  }
  _$AK(e, t) {
    const r = this.constructor, i = r._$Eh.get(e);
    if (i !== void 0 && this._$Em !== i) {
      const n = r.getPropertyOptions(i), s = typeof n.converter == "function" ? { fromAttribute: n.converter } : n.converter?.fromAttribute !== void 0 ? n.converter : pe;
      this._$Em = i;
      const c = s.fromAttribute(t, n.type);
      this[i] = c ?? this._$Ej?.get(i) ?? c, this._$Em = null;
    }
  }
  requestUpdate(e, t, r, i = !1, n) {
    if (e !== void 0) {
      const s = this.constructor;
      if (i === !1 && (n = this[e]), r ??= s.getPropertyOptions(e), !((r.hasChanged ?? ht)(n, t) || r.useDefault && r.reflect && n === this._$Ej?.get(e) && !this.hasAttribute(s._$Eu(e, r)))) return;
      this.C(e, t, r);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(e, t, { useDefault: r, reflect: i, wrapped: n }, s) {
    r && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(e) && (this._$Ej.set(e, s ?? t ?? this[e]), n !== !0 || s !== void 0) || (this._$AL.has(e) || (this.hasUpdated || r || (t = void 0), this._$AL.set(e, t)), i === !0 && this._$Em !== e && (this._$Eq ??= /* @__PURE__ */ new Set()).add(e));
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
        for (const [i, n] of this._$Ep) this[i] = n;
        this._$Ep = void 0;
      }
      const r = this.constructor.elementProperties;
      if (r.size > 0) for (const [i, n] of r) {
        const { wrapped: s } = n, c = this[i];
        s !== !0 || this._$AL.has(i) || c === void 0 || this.C(i, void 0, n, c);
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
F.elementStyles = [], F.shadowRootOptions = { mode: "open" }, F[j("elementProperties")] = /* @__PURE__ */ new Map(), F[j("finalized")] = /* @__PURE__ */ new Map(), _r?.({ ReactiveElement: F }), (ne.reactiveElementVersions ??= []).push("2.1.2");
const ye = globalThis, ze = (o) => o, te = ye.trustedTypes, De = te ? te.createPolicy("lit-html", { createHTML: (o) => o }) : void 0, pt = "$lit$", S = `lit$${Math.random().toFixed(9).slice(2)}$`, ft = "?" + S, vr = `<${ft}>`, L = document, V = () => L.createComment(""), W = (o) => o === null || typeof o != "object" && typeof o != "function", $e = Array.isArray, br = (o) => $e(o) || typeof o?.[Symbol.iterator] == "function", ue = `[ 	
\f\r]`, z = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, je = /-->/g, He = />/g, E = RegExp(`>|${ue}(?:([^\\s"'>=/]+)(${ue}*=${ue}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), Ve = /'/g, We = /"/g, mt = /^(?:script|style|textarea|title)$/i, gt = (o) => (e, ...t) => ({ _$litType$: o, strings: e, values: t }), u = gt(1), b = gt(2), I = /* @__PURE__ */ Symbol.for("lit-noChange"), p = /* @__PURE__ */ Symbol.for("lit-nothing"), Ke = /* @__PURE__ */ new WeakMap(), P = L.createTreeWalker(L, 129);
function _t(o, e) {
  if (!$e(o) || !o.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return De !== void 0 ? De.createHTML(e) : e;
}
const yr = (o, e) => {
  const t = o.length - 1, r = [];
  let i, n = e === 2 ? "<svg>" : e === 3 ? "<math>" : "", s = z;
  for (let c = 0; c < t; c++) {
    const a = o[c];
    let d, h, f = -1, m = 0;
    for (; m < a.length && (s.lastIndex = m, h = s.exec(a), h !== null); ) m = s.lastIndex, s === z ? h[1] === "!--" ? s = je : h[1] !== void 0 ? s = He : h[2] !== void 0 ? (mt.test(h[2]) && (i = RegExp("</" + h[2], "g")), s = E) : h[3] !== void 0 && (s = E) : s === E ? h[0] === ">" ? (s = i ?? z, f = -1) : h[1] === void 0 ? f = -2 : (f = s.lastIndex - h[2].length, d = h[1], s = h[3] === void 0 ? E : h[3] === '"' ? We : Ve) : s === We || s === Ve ? s = E : s === je || s === He ? s = z : (s = E, i = void 0);
    const _ = s === E && o[c + 1].startsWith("/>") ? " " : "";
    n += s === z ? a + vr : f >= 0 ? (r.push(d), a.slice(0, f) + pt + a.slice(f) + S + _) : a + S + (f === -2 ? c : _);
  }
  return [_t(o, n + (o[t] || "<?>") + (e === 2 ? "</svg>" : e === 3 ? "</math>" : "")), r];
};
class K {
  constructor({ strings: e, _$litType$: t }, r) {
    let i;
    this.parts = [];
    let n = 0, s = 0;
    const c = e.length - 1, a = this.parts, [d, h] = yr(e, t);
    if (this.el = K.createElement(d, r), P.currentNode = this.el.content, t === 2 || t === 3) {
      const f = this.el.content.firstChild;
      f.replaceWith(...f.childNodes);
    }
    for (; (i = P.nextNode()) !== null && a.length < c; ) {
      if (i.nodeType === 1) {
        if (i.hasAttributes()) for (const f of i.getAttributeNames()) if (f.endsWith(pt)) {
          const m = h[s++], _ = i.getAttribute(f).split(S), v = /([.?@])?(.*)/.exec(m);
          a.push({ type: 1, index: n, name: v[2], strings: _, ctor: v[1] === "." ? xr : v[1] === "?" ? wr : v[1] === "@" ? Cr : se }), i.removeAttribute(f);
        } else f.startsWith(S) && (a.push({ type: 6, index: n }), i.removeAttribute(f));
        if (mt.test(i.tagName)) {
          const f = i.textContent.split(S), m = f.length - 1;
          if (m > 0) {
            i.textContent = te ? te.emptyScript : "";
            for (let _ = 0; _ < m; _++) i.append(f[_], V()), P.nextNode(), a.push({ type: 2, index: ++n });
            i.append(f[m], V());
          }
        }
      } else if (i.nodeType === 8) if (i.data === ft) a.push({ type: 2, index: n });
      else {
        let f = -1;
        for (; (f = i.data.indexOf(S, f + 1)) !== -1; ) a.push({ type: 7, index: n }), f += S.length - 1;
      }
      n++;
    }
  }
  static createElement(e, t) {
    const r = L.createElement("template");
    return r.innerHTML = e, r;
  }
}
function U(o, e, t = o, r) {
  if (e === I) return e;
  let i = r !== void 0 ? t._$Co?.[r] : t._$Cl;
  const n = W(e) ? void 0 : e._$litDirective$;
  return i?.constructor !== n && (i?._$AO?.(!1), n === void 0 ? i = void 0 : (i = new n(o), i._$AT(o, t, r)), r !== void 0 ? (t._$Co ??= [])[r] = i : t._$Cl = i), i !== void 0 && (e = U(o, i._$AS(o, e.values), i, r)), e;
}
class $r {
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
    const { el: { content: t }, parts: r } = this._$AD, i = (e?.creationScope ?? L).importNode(t, !0);
    P.currentNode = i;
    let n = P.nextNode(), s = 0, c = 0, a = r[0];
    for (; a !== void 0; ) {
      if (s === a.index) {
        let d;
        a.type === 2 ? d = new G(n, n.nextSibling, this, e) : a.type === 1 ? d = new a.ctor(n, a.name, a.strings, this, e) : a.type === 6 && (d = new Sr(n, this, e)), this._$AV.push(d), a = r[++c];
      }
      s !== a?.index && (n = P.nextNode(), s++);
    }
    return P.currentNode = L, i;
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
  constructor(e, t, r, i) {
    this.type = 2, this._$AH = p, this._$AN = void 0, this._$AA = e, this._$AB = t, this._$AM = r, this.options = i, this._$Cv = i?.isConnected ?? !0;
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
    e = U(this, e, t), W(e) ? e === p || e == null || e === "" ? (this._$AH !== p && this._$AR(), this._$AH = p) : e !== this._$AH && e !== I && this._(e) : e._$litType$ !== void 0 ? this.$(e) : e.nodeType !== void 0 ? this.T(e) : br(e) ? this.k(e) : this._(e);
  }
  O(e) {
    return this._$AA.parentNode.insertBefore(e, this._$AB);
  }
  T(e) {
    this._$AH !== e && (this._$AR(), this._$AH = this.O(e));
  }
  _(e) {
    this._$AH !== p && W(this._$AH) ? this._$AA.nextSibling.data = e : this.T(L.createTextNode(e)), this._$AH = e;
  }
  $(e) {
    const { values: t, _$litType$: r } = e, i = typeof r == "number" ? this._$AC(e) : (r.el === void 0 && (r.el = K.createElement(_t(r.h, r.h[0]), this.options)), r);
    if (this._$AH?._$AD === i) this._$AH.p(t);
    else {
      const n = new $r(i, this), s = n.u(this.options);
      n.p(t), this.T(s), this._$AH = n;
    }
  }
  _$AC(e) {
    let t = Ke.get(e.strings);
    return t === void 0 && Ke.set(e.strings, t = new K(e)), t;
  }
  k(e) {
    $e(this._$AH) || (this._$AH = [], this._$AR());
    const t = this._$AH;
    let r, i = 0;
    for (const n of e) i === t.length ? t.push(r = new G(this.O(V()), this.O(V()), this, this.options)) : r = t[i], r._$AI(n), i++;
    i < t.length && (this._$AR(r && r._$AB.nextSibling, i), t.length = i);
  }
  _$AR(e = this._$AA.nextSibling, t) {
    for (this._$AP?.(!1, !0, t); e !== this._$AB; ) {
      const r = ze(e).nextSibling;
      ze(e).remove(), e = r;
    }
  }
  setConnected(e) {
    this._$AM === void 0 && (this._$Cv = e, this._$AP?.(e));
  }
}
class se {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(e, t, r, i, n) {
    this.type = 1, this._$AH = p, this._$AN = void 0, this.element = e, this.name = t, this._$AM = i, this.options = n, r.length > 2 || r[0] !== "" || r[1] !== "" ? (this._$AH = Array(r.length - 1).fill(new String()), this.strings = r) : this._$AH = p;
  }
  _$AI(e, t = this, r, i) {
    const n = this.strings;
    let s = !1;
    if (n === void 0) e = U(this, e, t, 0), s = !W(e) || e !== this._$AH && e !== I, s && (this._$AH = e);
    else {
      const c = e;
      let a, d;
      for (e = n[0], a = 0; a < n.length - 1; a++) d = U(this, c[r + a], t, a), d === I && (d = this._$AH[a]), s ||= !W(d) || d !== this._$AH[a], d === p ? e = p : e !== p && (e += (d ?? "") + n[a + 1]), this._$AH[a] = d;
    }
    s && !i && this.j(e);
  }
  j(e) {
    e === p ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, e ?? "");
  }
}
class xr extends se {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(e) {
    this.element[this.name] = e === p ? void 0 : e;
  }
}
class wr extends se {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(e) {
    this.element.toggleAttribute(this.name, !!e && e !== p);
  }
}
class Cr extends se {
  constructor(e, t, r, i, n) {
    super(e, t, r, i, n), this.type = 5;
  }
  _$AI(e, t = this) {
    if ((e = U(this, e, t, 0) ?? p) === I) return;
    const r = this._$AH, i = e === p && r !== p || e.capture !== r.capture || e.once !== r.once || e.passive !== r.passive, n = e !== p && (r === p || i);
    i && this.element.removeEventListener(this.name, this, r), n && this.element.addEventListener(this.name, this, e), this._$AH = e;
  }
  handleEvent(e) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, e) : this._$AH.handleEvent(e);
  }
}
class Sr {
  constructor(e, t, r) {
    this.element = e, this.type = 6, this._$AN = void 0, this._$AM = t, this.options = r;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(e) {
    U(this, e);
  }
}
const Ar = ye.litHtmlPolyfillSupport;
Ar?.(K, G), (ye.litHtmlVersions ??= []).push("3.3.3");
const kr = (o, e, t) => {
  const r = t?.renderBefore ?? e;
  let i = r._$litPart$;
  if (i === void 0) {
    const n = t?.renderBefore ?? null;
    r._$litPart$ = i = new G(e.insertBefore(V(), n), n, void 0, t ?? {});
  }
  return i._$AI(o), i;
};
const xe = globalThis;
class O extends F {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const e = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= e.firstChild, e;
  }
  update(e) {
    const t = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(e), this._$Do = kr(t, this.renderRoot, this.renderOptions);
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
O._$litElement$ = !0, O.finalized = !0, xe.litElementHydrateSupport?.({ LitElement: O });
const Er = xe.litElementPolyfillSupport;
Er?.({ LitElement: O });
(xe.litElementVersions ??= []).push("4.2.2");
const we = {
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
  "field.hysteresis.helper": "Avoids sending setpoint changes to the air conditioner too often, which would start it up for nothing. The setpoint is rounded to the step of the air conditioner; the previous value is kept until the computed value goes this far beyond the middle between two steps. 0 = no hysteresis (plain rounding).",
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
  "table.group.result": "Setpoint sent (°C)",
  "table.setpoint": "Requested",
  "table.room": "Room",
  "table.outdoor": "Outdoor",
  "table.gap": "Gap",
  "table.curve": "Curve",
  "table.factor": "Factor",
  "table.indoor_gap": "Indoor gap",
  "table.final": "Shift",
  "table.unrounded": "Before rounding",
  "table.sent": "Sent",
  "table.off": "off",
  "table.none": "—",
  "table.sign_note": "Shifts: − subtracted from the setpoint (heating), + added (cooling). Gaps and shifts in °C.",
  "table.held_note": "* kept by the rounding hysteresis",
  // Page « Courbes de consigne »
  // Widget
  "widget.title": "Setpoint curve",
  "widget.sent": "Sent {value} °C",
  "widget.detail": "Gap {gap} °C · shift {offset} °C",
  "widget.central": "Central settings",
  "widget.own": "Own settings"
}, Tr = {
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
  "field.hysteresis.helper": "Évite d'envoyer trop souvent des changements de consigne au climatiseur, qui le mettraient en route pour rien. La consigne est arrondie au pas du climatiseur ; l'ancienne valeur est gardée tant que la valeur calculée ne dépasse pas le milieu entre deux pas d'au moins cette quantité. 0 = pas d'hystérésis (arrondi simple).",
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
  "table.group.result": "Consigne envoyée (°C)",
  "table.setpoint": "Demandée",
  "table.room": "Pièce",
  "table.outdoor": "Extérieur",
  "table.gap": "Écart",
  "table.curve": "Courbe",
  "table.factor": "Facteur",
  "table.indoor_gap": "Écart int.",
  "table.final": "Décalage",
  "table.unrounded": "Avant arrondi",
  "table.sent": "Envoyée",
  "table.off": "éteinte",
  "table.none": "—",
  "table.sign_note": "Décalages : − retiré de la consigne (chauffage), + ajouté (clim). Écarts et décalages en °C.",
  "table.held_note": "* gardée par l'hystérésis d'arrondi",
  "widget.title": "Courbe de consigne",
  "widget.sent": "Envoyé {value} °C",
  "widget.detail": "Écart {gap} °C · décalage {offset} °C",
  "widget.central": "Réglages centraux",
  "widget.own": "Réglages propres"
}, vt = Qt(we, { fr: Tr });
let re = "°C";
const Mr = /* @__PURE__ */ new Set([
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
function bt(o) {
  re = o?.config?.unit_system?.temperature === "°F" ? "°F" : "°C";
}
function H() {
  return re;
}
function l(o, e) {
  const t = vt.t(o, e);
  return re === "°C" || Mr.has(o) ? t : t.replaceAll("°C", re);
}
function Pr(o) {
  return o in we ? o : void 0;
}
function x(o, e) {
  return o in we ? o : e;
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
  "indoor_curve_type",
  "indoor_gain",
  "factor_min",
  "factor_max",
  "indoor_formula"
];
function yt(o, e, t) {
  return t !== void 0 && o.use_central === !0 && e.use_central === !1 ? { ...t, enabled: o.enabled, use_central: !1 } : o;
}
function Lr(o, e, t) {
  return { ...yt(o, e, t), ...e };
}
function Nr(o, e, t, r) {
  const i = { ...e, ...t };
  if ($t(o, i))
    for (const s of Or)
      delete i[s];
  const n = yt(o, i, r);
  for (const [s, c] of Object.entries(i))
    s !== "use_central" && n[s] === c && delete i[s];
  return i.use_central === o.use_central && delete i.use_central, i;
}
function $t(o, e) {
  return (e.use_central ?? o.use_central) === !0;
}
function B(o, e, t = 2) {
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
function Fr(o, e) {
  const t = {};
  for (const [r, i] of Object.entries(o))
    typeof i == "number" ? t[r] = r === "position" ? i : B(i, e) : typeof i == "string" && (t[r] = i);
  return t;
}
function Be(o, e) {
  const t = Fr(o.details, e);
  return o.code.startsWith("curve_formula_") ? xt(o.code.slice(14), t) : l(x(`error.${o.code}`, "error.unknown"), t);
}
function xt(o, e) {
  const t = { position: "?", text: "", ...e };
  return l(x(`error.formula.${o}`, "error.formula.unknown"), t);
}
function Ye(o, e, t = !1) {
  const r = xt(o.code, { position: o.position ?? "?", text: o.text ?? "" });
  return o.gap === null ? l("warning.formula_invalid", { reason: r }) : l(t ? "warning.indoor_formula" : "warning.formula", { gap: B(o.gap, e), reason: r });
}
function Rr(o) {
  return l(x(`error.${o}`, "error.connection"));
}
function wt(o) {
  return l(typeof o == "string" ? x(`status.${o}`, "status.unknown") : "status.unknown");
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
], T = "curve", Je = "handles", Xe = "max", fe = (o) => `t:${o}`;
function Ir(o, e) {
  return o.length === e.length && o.every(([t, r], i) => {
    const n = e[i];
    return n === void 0 || Math.abs(n[0] - t) > 1e-9 ? !1 : r === null || n[1] === null ? r === n[1] : Math.abs(n[1] - r) < 1e-9;
  });
}
function Ur(o) {
  const e = [];
  for (const t of o) {
    const r = e.find((i) => i[0] !== void 0 && Ir(i[0].points, t.points));
    r === void 0 ? e.push([t]) : r.push(t);
  }
  return e.filter((t) => t.length > 1);
}
function Ct(o) {
  const e = o.factor;
  if (!(typeof e != "number" || o.enabled === !1 || Math.abs(e - 1) < 1e-6))
    return e;
}
function St(o, e) {
  return o.thermostatCurves === !0 ? typeof e.factor == "number" && e.enabled !== !1 ? e.factor : void 0 : Ct(e);
}
function At(o) {
  const e = /* @__PURE__ */ new Map(), t = o.markers.map((i, n) => {
    const s = Y[n % Y.length] ?? Y[0];
    e.set(i.uid, s);
    const c = i.final_offset ?? i.offset;
    return { key: fe(i.uid), color: s, marker: i, y: typeof c == "number" ? c : null };
  }), r = [{ key: T, color: "var(--primary-color)", points: o.points, dashed: !1 }];
  for (const i of o.curves ?? [])
    r.push({ key: fe(i.id), color: e.get(i.id) ?? Y[1], points: i.points, dashed: !1 });
  for (const { marker: i, color: n, key: s } of t) {
    const c = St(o, i);
    if (c === void 0)
      continue;
    const a = o.curves?.find((d) => d.id === i.curveId)?.points ?? o.points;
    r.push({
      key: s,
      color: n,
      dashed: !0,
      points: a.map(([d, h]) => [d, h === null ? null : h * c])
    });
  }
  return { curves: r, markers: t };
}
const qr = { width: 640, height: 280 }, zr = { width: 320, height: 110 }, Dr = 260, jr = 1e3;
function Hr(o, e) {
  const t = e ? zr : qr;
  if (o === void 0 || !Number.isFinite(o) || o <= 0)
    return { ...t };
  const r = Math.round(Math.min(jr, Math.max(Dr, o)));
  return { width: r, height: e ? t.height : r < 500 ? 220 : t.height };
}
function Ze(o, e) {
  if (!(o > 0) || !(e > 0))
    return 1;
  const t = o / e, r = 10 ** Math.floor(Math.log10(t)), i = t / r;
  return (i <= 1 ? 1 : i <= 2 ? 2 : i <= 5 ? 5 : 10) * r;
}
function Qe(o, e, t) {
  const r = [];
  if (!(t > 0) || !(e >= o))
    return r;
  for (let i = Math.ceil(o / t) * t; i <= e + t * 1e-9 && (r.push(Number(i.toFixed(6))), !(r.length > 100)); i += t)
    ;
  return r;
}
function et(o, e = !1, t) {
  const { width: r, height: i } = Hr(t, e), [n, s] = o.range[1] > o.range[0] ? o.range : [o.range[0], o.range[0] + 1], c = At(o), a = [
    ...c.curves.flatMap((v) => v.points.map(([, g]) => g)),
    ...o.handles.map(([, v]) => v),
    ...c.markers.map((v) => v.y)
  ].filter((v) => typeof v == "number" && Number.isFinite(v)), d = Math.max(0, ...a) || 1, h = o.maxOffset > 0 && o.maxOffset <= d * 1.5, f = h ? Math.max(o.maxOffset, d) * 1.1 : d * 1.2, m = Ze(f, e ? 2 : 4), _ = Math.ceil(f / m - 1e-9) * m;
  return {
    width: r,
    height: i,
    left: e ? 26 : 46,
    right: r - (e ? 6 : 14),
    top: e ? 6 : 14,
    bottom: i - (e ? 18 : 40),
    xMin: n,
    xMax: s,
    yMax: _,
    // Environ une graduation tous les 70 pixels.
    xTicks: Qe(n, s, Ze(s - n, Math.max(3, Math.round(r / 70)))),
    yTicks: Qe(0, _, m),
    showMax: h,
    inverted: o.inverted === !0
  };
}
function R(o, e) {
  return o.left + (e - o.xMin) / (o.xMax - o.xMin) * (o.right - o.left);
}
function M(o, e) {
  const t = e / o.yMax * (o.bottom - o.top);
  return o.inverted ? o.top + t : o.bottom - t;
}
function Vr(o, e, t) {
  const r = o.xMin + (e - o.left) / (o.right - o.left) * (o.xMax - o.xMin), i = (o.inverted ? t - o.top : o.bottom - t) / (o.bottom - o.top) * o.yMax;
  return [r, i];
}
const tt = 14, Wr = 6.8;
function Kr(o, e) {
  const t = [], r = new Array(e.length), i = e.map((n, s) => s).sort((n, s) => {
    const c = e[n], a = e[s];
    return c === void 0 || a === void 0 ? 0 : c.x - a.x || c.y - a.y || n - s;
  });
  for (const n of i) {
    const s = e[n];
    if (s === void 0)
      continue;
    const c = s.text.length * Wr, a = s.x + 9 + c > o.right, d = a ? s.x - 9 - c : s.x + 9, h = (g) => ({ left: d, right: d + c, top: g - 11, bottom: g + 3 }), f = (g) => t.some((y) => g.left < y.right && y.left < g.right && g.top < y.bottom && y.top < g.bottom), m = [];
    for (let g = 0; g < 8; g += 1)
      m.push(s.y - 9 - g * tt);
    for (let g = 0; g < 8; g += 1)
      m.push(s.y + 20 + g * tt);
    const _ = m.filter((g) => g - 11 >= 0 && g + 3 <= o.height), v = _.find((g) => !f(h(g))) ?? _[0] ?? s.y - 9;
    t.push(h(v)), r[n] = { x: a ? s.x - 9 : s.x + 9, y: v, anchor: a ? "end" : "start" };
  }
  return r;
}
function Gr(o, e) {
  const t = [];
  let r = [];
  for (const [i, n] of e) {
    if (n === null || !Number.isFinite(n)) {
      r.length > 0 && t.push(r.join(" ")), r = [];
      continue;
    }
    const s = R(o, i).toFixed(1), c = M(o, Math.min(n, o.yMax)).toFixed(1);
    r.push(`${r.length === 0 ? "M" : "L"}${s} ${c}`);
  }
  return r.length > 0 && t.push(r.join(" ")), t;
}
function J(o, e, t) {
  return Math.min(t, Math.max(e, o));
}
class Br extends O {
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
    e.has("editable") && !this.editable && (this._dragging = void 0, this._frozen = void 0), e.has("storageKey") && (this._hidden = Xr(this.storageKey));
  }
  _format(e) {
    return B(e, this.language);
  }
  _shown(e) {
    return this.compact || !this._hidden.has(e);
  }
  /** Affiche ou masque un élément, et le retient. */
  _toggle(e) {
    const t = new Set(this._hidden);
    t.has(e) ? t.delete(e) : t.add(e), this._hidden = t, Zr(this.storageKey, t);
  }
  render() {
    const e = this.model;
    if (e === void 0)
      return u`<p class="note">${l("chart.loading")}</p>`;
    const t = this._frozen ?? et(e, this.compact, this._width), r = At(e), i = [
      this.compact ? "compact" : "",
      this.stale ? "stale" : "",
      this.editable ? "editable" : "",
      this._dragging === void 0 ? "" : "dragging"
    ].join(" ");
    return u`
      <svg
        class=${i}
        viewBox="0 0 ${t.width} ${t.height}"
        role="group"
        aria-label=${l("chart.label")}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${this._onPointerUp}
      >
        ${this._renderAxes(t)} ${this._shown(Xe) ? this._renderMax(t, e) : p}
        ${this._renderCurves(t, r.curves.filter((n) => this._shown(n.key)))}
        ${this._renderMarkers(t, r.markers.filter((n) => this._shown(n.key)))}
        ${this._shown(Je) ? e.handles.map((n, s) => this._renderHandle(t, n, s)) : p}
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
    return [...t.filter((i) => i.key !== T), ...t.filter((i) => i.key === T)].flatMap((i) => {
      const n = i.key === T ? "curve" : i.dashed ? "dashed" : "other", s = i.key === T ? "" : `stroke: ${i.color}`;
      return Gr(e, i.points).map((c) => b`<path class=${n} style=${s} d=${c}></path>`);
    });
  }
  /** Les points des thermostats, puis leurs noms (placés sans se chevaucher). */
  _renderMarkers(e, t) {
    const r = t.filter((c) => c.marker.gap >= e.xMin && c.marker.gap <= e.xMax), i = (c) => [
      R(e, c.marker.gap),
      c.y === null ? e.top : M(e, Math.min(c.y, e.yMax))
    ], n = this.compact || e.width < 500 ? [] : r.filter((c) => c.y !== null), s = Kr(
      e,
      n.map((c) => {
        const [a, d] = i(c);
        return { x: a, y: d, text: c.marker.name };
      })
    );
    return [
      ...r.map((c) => this._renderMarker(e, c, i(c))),
      ...n.map((c, a) => {
        const d = s[a];
        return d === void 0 ? b`` : b`<text class="marker-name" x=${d.x} y=${d.y} text-anchor=${d.anchor}>${c.marker.name}</text>`;
      })
    ];
  }
  _renderAxes(e) {
    const t = this.compact;
    return b`
      ${e.yTicks.map(
      (r) => b`
          <line class="grid" x1=${e.left} x2=${e.right} y1=${M(e, r)} y2=${M(e, r)}></line>
          <text class="label" x=${e.left - 6} y=${M(e, r) + 4} text-anchor="end">${this._signed(r, e)}</text>`
    )}
      ${e.xTicks.map(
      (r) => b`
          <line class="grid" x1=${R(e, r)} x2=${R(e, r)} y1=${e.top} y2=${e.bottom}></line>
          <text class="label" x=${R(e, r)} y=${e.bottom + (t ? 13 : 16)} text-anchor="middle">${this._format(r)}</text>`
    )}
      <line class="axis" x1=${e.left} x2=${e.right} y1=${e.bottom} y2=${e.bottom}></line>
      ${e.inverted ? b`<line class="axis" x1=${e.left} x2=${e.right} y1=${e.top} y2=${e.top}></line>` : p}
      <line class="axis" x1=${e.left} x2=${e.left} y1=${e.top} y2=${e.bottom}></line>
      ${t ? p : b`
            <text class="title" x=${(e.left + e.right) / 2} y=${e.height - 4} text-anchor="middle">${this.xTitle || l("chart.axis.gap")}</text>
            <text class="title" transform="translate(12 ${(e.top + e.bottom) / 2}) rotate(-90)" text-anchor="middle">${this.yTitle || l("chart.axis.offset")}</text>`}
    `;
  }
  _renderMax(e, t) {
    if (!e.showMax)
      return p;
    const r = M(e, t.maxOffset), i = e.inverted ? r + 14 : r - 5;
    return b`
      <line class="max" x1=${e.left} x2=${e.right} y1=${r} y2=${r}></line>
      ${this.compact ? p : b`<text class="label" x=${e.right - 4} y=${i} text-anchor="end">${l("chart.max", { value: this._signed(t.maxOffset, e) })}</text>`}
    `;
  }
  /** Une valeur de l'axe vertical : en négatif si le graphique est inversé (sans « −0 »). */
  _signed(e, t) {
    return this._format(t.inverted && e !== 0 ? -e : e);
  }
  _renderMarker(e, t, [r, i]) {
    const n = `stroke: ${t.color}`;
    return t.y === null ? b`<line class="marker-line" style=${n} x1=${r} x2=${r} y1=${e.top} y2=${e.bottom}></line>` : b`
      <line class="marker-line" style=${n} x1=${r} x2=${r} y1=${i} y2=${e.bottom}></line>
      <circle class="marker" style=${`fill: ${t.color}`} cx=${r} cy=${i} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(t.marker)}</title>
      </circle>
    `;
  }
  /** La description d'un thermostat : écart, décalage, facteur, valeur arrondie envoyée. */
  _markerText(e) {
    return this.describe?.(e) ?? Yr(e, (t) => this._format(t));
  }
  _renderHandle(e, [t, r], i) {
    const n = R(e, J(t, e.xMin, e.xMax)), s = M(e, J(r, 0, e.yMax)), c = l("chart.handle", { index: i + 1, gap: this._format(t), offset: this._format(r) }), a = this.editable ? b`<circle class="handle-zone" cx=${n} cy=${s} r="18" tabindex="0" role="button" aria-label=${c}
          @pointerdown=${(d) => this._onPointerDown(d, i)}
          @keydown=${(d) => this._onKey(d, i)}></circle>` : b`<circle class="handle-zone" cx=${n} cy=${s} r="10"><title>${c}</title></circle>`;
    return b`
      ${a}
      <circle class="handle" cx=${n} cy=${s} r=${this.compact ? 4 : 8}></circle>
      ${this.compact ? p : b`<text class="handle-number" x=${n} y=${s + 4} text-anchor="middle">${i + 1}</text>`}
    `;
  }
  /** Les explications du graphique, repliées pour garder l'écran compact. */
  _renderHelp(e) {
    return e.length === 0 ? p : u`<details class="help">
      <summary>${l("chart.help")}</summary>
      ${e.map((t) => u`<p class="note">${t}</p>`)}
    </details>`;
  }
  /** Les courbes affichées qui ont le même tracé (l'une cache l'autre) : dit lesquelles. */
  _renderSameCurves(e, t) {
    const r = new Map(e.markers.map((c) => [fe(c.uid), c.name])), i = (c) => c.key === T ? e.baseLabel ?? l("chart.legend.curve") : r.get(c.key) ?? c.key, n = Ur(t.filter((c) => this._shown(c.key)));
    if (n.length === 0)
      return p;
    const s = n.map((c) => c.map(i).join(l("chart.same_curves_and"))).join(l("chart.same_curves_sep"));
    return u`<p class="note">${l("chart.same_curves", { groups: s })}</p>`;
  }
  /** La légende cliquable, puis la description de chaque thermostat affiché. */
  _renderLegend(e, t, r, i) {
    const n = (d, h, f) => u`<button
      class="chip"
      type="button"
      aria-pressed=${this._hidden.has(d) ? "false" : "true"}
      @click=${() => this._toggle(d)}
    >
      ${f}${h}
    </button>`, s = (d, h = "") => u`<span class="swatch ${h}" style="color: ${d}"></span>`, c = r.filter((d) => this._shown(d.key)), a = (d) => St(t, d.marker) !== void 0;
    return u`
      <div class="chips" role="group" aria-label=${l("chart.legend.label")}>
        ${t.points.length > 0 ? n(T, t.baseLabel ?? l("chart.legend.curve"), s("var(--primary-color)")) : p}
        ${t.handles.length > 0 ? n(Je, l("chart.legend.handles"), s("var(--primary-color)", "dot")) : p}
        ${e.showMax ? n(Xe, t.maxLabel ?? l("chart.legend.max"), s("var(--secondary-text-color)", "dash")) : p}
        ${r.map(
      (d) => n(d.key, d.marker.name, s(d.color, a(d) ? "dash" : "dot"))
    )}
      </div>
      ${c.length === 0 ? p : u`<ul class="legend">
            ${c.map((d) => u`<li style="--marker-color: ${d.color}">${this._markerText(d.marker)}</li>`)}
          </ul>`}
      ${this._renderSameCurves(t, i)}
      ${this._renderHelp([
      ...r.some(a) ? [l("chart.dashed_help")] : [],
      ...t.inverted === !0 ? [l("chart.inverted_help")] : [],
      ...this.notes
    ])}
      ${!e.showMax && t.maxOffset > 0 ? u`<p class="note">${l("chart.max_outside", { value: this._format(t.maxOffset) })}</p>` : p}
      ${this.stale ? u`<p class="note">${l("chart.stale")}</p>` : p}
    `;
  }
  // --- déplacement des points ----------------------------------------------
  _onPointerDown(e, t) {
    if (!this.editable || this.model === void 0)
      return;
    e.preventDefault(), this._frozen = et(this.model, this.compact, this._width), this._dragging = t;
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
    const i = this._svgPoint(e);
    if (i !== void 0) {
      const [n, s] = Vr(r, i[0], i[1]);
      this._emit(t, n, s);
    }
  }
  _onPointerUp() {
    this._dragging !== void 0 && (this._dragging = void 0, this._frozen = void 0);
  }
  /** Les flèches déplacent le point d'un pas (de dix pas avec Maj). */
  _onKey(e, t) {
    const r = this.model?.handles[t], i = this.limits;
    if (r === void 0 || i === void 0)
      return;
    const n = e.shiftKey ? 10 : 1, s = this.model?.inverted === !0 ? -1 : 1, a = {
      ArrowLeft: [-i.gapStep * n, 0],
      ArrowRight: [i.gapStep * n, 0],
      ArrowUp: [0, i.offsetStep * n * s],
      ArrowDown: [0, -i.offsetStep * n * s]
    }[e.key];
    a !== void 0 && (e.preventDefault(), this._emit(t, r[0] + a[0], r[1] + a[1]));
  }
  /** Envoie le nouveau point, arrondi aux pas et gardé dans les bornes. */
  _emit(e, t, r) {
    const i = this.limits;
    if (i === void 0)
      return;
    const n = {
      index: e,
      gap: Ge(J(t, i.gapMin, i.gapMax), i.gapStep),
      offset: Ge(J(r, 0, i.offsetMax), i.offsetStep)
    };
    this.dispatchEvent(new CustomEvent("handle-change", { detail: n, bubbles: !0, composed: !0 }));
  }
  /** La position du pointeur, en unités du SVG. */
  _svgPoint(e) {
    const t = this.renderRoot.querySelector("svg"), r = t?.getScreenCTM?.();
    if (t == null || r === null || r === void 0)
      return;
    const i = r.inverse();
    return [
      i.a * e.clientX + i.c * e.clientY + i.e,
      i.b * e.clientX + i.d * e.clientY + i.f
    ];
  }
}
function Yr(o, e) {
  const t = e(o.gap);
  if (o.offset === null)
    return l("chart.marker_no_value", { name: o.name, gap: t });
  const r = Ct(o), i = r === void 0 || o.final_offset === void 0 ? l("chart.shift", { offset: e(o.offset) }) : l("chart.shift_factor", { offset: e(o.offset), factor: e(r), final: e(o.final_offset) });
  let n = l("chart.marker", { name: o.name, gap: t, shift: i });
  return o.enabled === !1 ? n += l("chart.marker_off") : typeof o.sent == "number" && (n += typeof o.unrounded == "number" ? l("chart.marker_sent", { unrounded: e(o.unrounded), sent: e(o.sent) }) : l("chart.marker_sent_only", { sent: e(o.sent) }), o.held === !0 && (n += l("chart.marker_held"))), n;
}
function Jr(o, e) {
  const t = e(o.gap), r = o.final_offset ?? o.offset;
  if (r === null)
    return l("chart.marker_no_value", { name: o.name, gap: t });
  const i = l("chart.marker_short", { name: o.name, gap: t, offset: e(r) });
  return o.enabled === !1 ? i + l("chart.marker_off") : i;
}
function Xr(o) {
  if (o === "")
    return /* @__PURE__ */ new Set();
  try {
    const e = window.localStorage.getItem(`vtherm-setpoint-curve:${o}`), t = e === null ? [] : JSON.parse(e);
    return new Set(Array.isArray(t) ? t.filter((r) => typeof r == "string") : []);
  } catch {
    return /* @__PURE__ */ new Set();
  }
}
function Zr(o, e) {
  if (o !== "")
    try {
      window.localStorage.setItem(`vtherm-setpoint-curve:${o}`, JSON.stringify([...e]));
    } catch {
    }
}
function C(o) {
  return customElements.get(o) !== void 0;
}
const Qr = ie`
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
function N(o) {
  return o === void 0 ? p : u`<div class="field-error" role="alert">${o}</div>`;
}
function eo(o) {
  const { hass: e, key: t, label: r, helper: i, disabled: n, error: s, value: c, min: a, max: d, step: h, unit: f, onChange: m } = o;
  if (C("ha-selector")) {
    const _ = _e({ type: "number", min: a, max: d, step: h, ...f === void 0 ? {} : { unit: f } });
    return u`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${_}
        .value=${c}
        .label=${r}
        .helper=${i}
        .disabled=${n}
        .required=${!0}
        @value-changed=${(v) => m(rt(v.detail?.value))}
      ></ha-selector>
      ${N(s)}
    </div>`;
  }
  return u`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}${f === void 0 ? "" : ` (${f})`}</label>
    <input
      class="plain-input"
      id=${t}
      type="number"
      min=${a}
      max=${d}
      step=${h}
      .value=${c === void 0 ? "" : String(c)}
      ?disabled=${n}
      @change=${(_) => m(rt(_.target.value))}
    />
    ${i === void 0 ? p : u`<div class="helper">${i}</div>`} ${N(s)}
  </div>`;
}
function rt(o) {
  if (typeof o == "number")
    return Number.isFinite(o) ? o : void 0;
  if (typeof o == "string" && o.trim() !== "") {
    const e = Number(o.replace(",", "."));
    return Number.isFinite(e) ? e : void 0;
  }
}
function to(o) {
  const { hass: e, key: t, label: r, helper: i, disabled: n, error: s, value: c, maxLength: a, onInput: d } = o;
  return C("ha-selector") ? u`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${_e({ type: "text" })}
        .value=${c}
        .label=${r}
        .helper=${i}
        .disabled=${n}
        .required=${!0}
        @value-changed=${(h) => d(String(h.detail?.value ?? ""))}
      ></ha-selector>
      ${N(s)}
    </div>` : u`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <input
      class="plain-input formula"
      id=${t}
      type="text"
      spellcheck="false"
      autocomplete="off"
      maxlength=${a}
      .value=${c}
      ?disabled=${n}
      @input=${(h) => d(h.target.value)}
    />
    ${i === void 0 ? p : u`<div class="helper">${i}</div>`} ${N(s)}
  </div>`;
}
function ot(o) {
  const { hass: e, key: t, label: r, helper: i, disabled: n, error: s, value: c, onChange: a } = o;
  if (C("ha-selector")) {
    const d = _e({ type: "select", options: o.options, mode: "list" });
    return u`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${d}
        .value=${c}
        .label=${r}
        .helper=${i}
        .disabled=${n}
        .required=${!0}
        @value-changed=${(h) => {
      const f = h.detail?.value;
      typeof f == "string" && f !== "" && a(f);
    }}
      ></ha-selector>
      ${N(s)}
    </div>`;
  }
  return u`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <select
      class="plain-input"
      id=${t}
      ?disabled=${n}
      @change=${(d) => a(d.target.value)}
    >
      ${o.options.map(
    (d) => u`<option value=${d.value} ?selected=${d.value === c}>${d.label}</option>`
  )}
    </select>
    ${i === void 0 ? p : u`<div class="helper">${i}</div>`} ${N(s)}
  </div>`;
}
function it(o) {
  const { key: e, label: t, helper: r, disabled: i, error: n, checked: s, onChange: c } = o, a = C("ha-switch") ? u`<ha-switch
        .checked=${s}
        .disabled=${i}
        aria-label=${t}
        @change=${(d) => c(d.target.checked)}
      ></ha-switch>` : u`<input
        type="checkbox"
        aria-label=${t}
        .checked=${s}
        ?disabled=${i}
        @change=${(d) => c(d.target.checked)}
      />`;
  return u`<div class="switch-row" data-key=${e}>
      <div>
        <div class="label">${t}</div>
        ${r === void 0 ? p : u`<div class="helper">${r}</div>`}
      </div>
      ${a}
    </div>
    ${N(n)}`;
}
function ro(o) {
  const { key: e, label: t, disabled: r, checked: i, onChange: n } = o, s = C("ha-switch") ? u`<ha-switch
        .checked=${i}
        .disabled=${r}
        aria-label=${t}
        @change=${(c) => n(c.target.checked)}
      ></ha-switch>` : u`<input
        type="checkbox"
        aria-label=${t}
        .checked=${i}
        ?disabled=${r}
        @change=${(c) => n(c.target.checked)}
      />`;
  return u`<span class="switch-inline" data-key=${e} title=${t}>${s}</span>`;
}
function X(o, e, t = {}) {
  const r = t.disabled ?? !1, i = t.className ?? "";
  return C("ha-button") ? u`<ha-button
      class=${i}
      appearance=${t.primary === !0 ? "filled" : "plain"}
      .disabled=${r}
      @click=${e}
      >${o}</ha-button
    >` : u`<button class="plain ${t.primary === !0 ? "primary" : ""} ${i}" ?disabled=${r} @click=${e}>
    ${o}
  </button>`;
}
function w(o, e) {
  return C("ha-alert") ? u`<ha-alert alert-type=${o}>${e}</ha-alert>` : u`<div class="plain-alert ${o}" role=${o === "error" ? "alert" : "status"}>${e}</div>`;
}
const kt = "curve_enabled", Et = "curve_use_central", nt = "curve_calculated_setpoint";
function oe(o, e, t) {
  try {
    return tr(o, e).byKey[t];
  } catch {
    return;
  }
}
function me(o, e, t) {
  const r = oe(o, e, t);
  return r === void 0 ? void 0 : o.states[r]?.state;
}
function oo(o, e) {
  return oe(o, e, kt) !== void 0;
}
function io(o, e) {
  try {
    const t = me(o, e, kt);
    return t === void 0 ? void 0 : t === "off" ? { kind: "off" } : me(o, e, Et) === "on" ? { kind: "inherited" } : { kind: "complete" };
  } catch {
    return;
  }
}
function no(o) {
  const e = o.entities;
  if (e === void 0)
    return "";
  const t = [];
  for (const r of Object.values(e)) {
    if (r.platform !== D)
      continue;
    const i = o.states[r.entity_id];
    t.push(`${r.entity_id}=${i?.state ?? ""}@${i?.last_updated ?? ""}`);
  }
  return t.sort().join("|");
}
const so = 250, ao = 400, lo = 2500, co = [
  { key: "example.line", formula: "2 - 0.1 * x" },
  { key: "example.clamp", formula: "clamp(3 - 0.12 * x, 0.5, 2.5)" },
  { key: "example.sigmoid", formula: "3 * sigmoid((8 - x) / 3)" },
  { key: "example.steps", formula: "si(x < 5, 2, 2 - 0.15 * (x - 5))" },
  { key: "example.exp", formula: "2 * exp(-x / 12)" }
], uo = [
  { key: "example.indoor_line", formula: "1 - 0.5 * x" },
  { key: "example.indoor_sigmoid", formula: "1 - sigmoid(2 * (x - 1))" },
  { key: "example.indoor_steps", formula: "si(x < 0.5, 1, 0.5)" }
], st = { field: "formula", variable: "help.variable", examples: co }, at = { field: "indoor_formula", variable: "help.indoor_variable", examples: uo }, Tt = {
  max_offset: "field.max_offset.label",
  hysteresis: "field.hysteresis.label",
  indoor_gain: "field.indoor_gain.label",
  factor_min: "field.factor_min.label",
  factor_max: "field.factor_max.label"
};
function Mt(o) {
  if (typeof o.indoor_gap == "number")
    return o.indoor_gap;
  if (!(typeof o.setpoint != "number" || typeof o.indoor != "number"))
    return o.mode === "cool" ? o.indoor - o.setpoint : o.setpoint - o.indoor;
}
function ho(o, e) {
  const t = e.flatMap((r) => {
    const i = Mt(r);
    return i === void 0 || r.factor === void 0 ? [] : [{ uid: r.uid, name: r.name, gap: Math.round(i * 100) / 100, offset: r.factor }];
  });
  return {
    points: o.points,
    range: o.range,
    maxOffset: o.factor_max,
    handles: [],
    markers: t,
    baseLabel: l("indoor.chart_y"),
    maxLabel: l("field.factor_max.label")
  };
}
function po(o) {
  const e = /^(gap|offset)_([12])$/.exec(o);
  if (e !== null)
    return l("summary.item", {
      label: l(e[2] === "1" ? "field.point_1" : "field.point_2"),
      value: l(e[1] === "gap" ? "field.gap.label" : "field.offset.label")
    });
  const r = {
    ...Tt,
    curve_type: "field.curve_type.label",
    formula: "field.formula.label",
    indoor_enabled: "field.indoor_enabled.label",
    indoor_curve_type: "field.indoor_curve_type.label",
    indoor_formula: "field.indoor_formula.label",
    enabled: "field.enabled.label",
    use_central: "field.use_central.label"
  }[o];
  return r === void 0 ? void 0 : l(r);
}
function fo(o, e, t, r) {
  return u`<button type="button" class="chevron ${r} ${o ? "down" : "right"}" title=${e} aria-label=${e} @click=${t}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 16.6 13.2 12 8.6 7.4 10 6l6 6-6 6z"></path></svg>
  </button>`;
}
function mo(o, e, t) {
  return u`<button type="button" class="width-button layout-wide" title=${e} aria-label=${e} @click=${t}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d=${o ? "M2 12h6M5 9l3 3-3 3M22 12h-6M19 9l-3 3 3 3M12 5v14" : "M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"}></path></svg>
  </button>`;
}
function go(o) {
  try {
    const e = window.localStorage.getItem(`vtherm-setpoint-curve:layout:${o}`), t = e === null ? {} : JSON.parse(e), r = (n) => Array.isArray(n) ? n.filter((s) => typeof s == "string") : [], i = typeof t == "object" && t !== null ? t : {};
    return { wide: r(i.wide), hidden: r(i.hidden) };
  } catch {
    return { wide: [], hidden: [] };
  }
}
function _o(o, e) {
  try {
    window.localStorage.setItem(`vtherm-setpoint-curve:layout:${o}`, JSON.stringify(e));
  } catch {
  }
}
const vo = { min: -1e3, max: 1e3, step: 0.05, unit: null };
class ge extends O {
  constructor() {
    super(), this._signature = "", this._previewRequest = 0, this._loadRequest = 0, this.hass = void 0, this.narrow = !1, this.values = {}, this.errors = {}, this.draft = void 0, this._snapshot = void 0, this._changes = {}, this._preview = void 0, this._previewProblem = void 0, this._loadError = void 0, this._saving = !1, this._saveProblem = void 0, this._saved = !1, this._empty = /* @__PURE__ */ new Set(), this._layout = { wide: [], hidden: [] };
  }
  static {
    this.styles = [
      Qr,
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
    super.connectedCallback(), this._layout = go(this._layoutKey), this.hasUpdated && this.hass !== void 0 && this._load();
  }
  disconnectedCallback() {
    super.disconnectedCallback(), clearTimeout(this._previewTimer), clearTimeout(this._reloadTimer), clearTimeout(this._savedTimer);
  }
  updated(e) {
    if (!e.has("hass") || this.hass === void 0)
      return;
    const t = no(this.hass);
    if (e.get("hass") === void 0) {
      this._signature = t, this._load();
      return;
    }
    t !== this._signature && (this._signature = t, clearTimeout(this._reloadTimer), this._reloadTimer = setTimeout(() => {
      this._load();
    }, ao));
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
      const r = await sr(e);
      if (t !== this._loadRequest)
        return;
      this._snapshot = r, this._loadError = void 0, this._requestPreview();
    } catch (r) {
      t === this._loadRequest && (this._loadError = de(r));
    }
  }
  // --- valeurs -------------------------------------------------------------
  get language() {
    return this.hass?.locale?.language ?? this.hass?.language ?? "en";
  }
  format(e, t = 2) {
    return typeof e == "number" ? B(e, this.language, t) : "—";
  }
  /** Les réglages centraux, pour un thermostat qui cesse de les suivre. */
  centralFor(e) {
    return this.target === Z ? void 0 : e.central;
  }
  /** Les valeurs affichées : enregistrées, avec le brouillon par-dessus. */
  edited(e, t) {
    return Lr(t, this._changes, this.centralFor(e));
  }
  /** L'utilisateur peut-il modifier ? Les administrateurs seulement (comme la commande « save »). */
  get canEdit() {
    return this.hass?.user?.is_admin !== !1;
  }
  limit(e, t) {
    return e.limits[t] ?? vo;
  }
  // --- brouillon -----------------------------------------------------------
  /** Ajoute des modifications au brouillon, puis recalcule le graphique. */
  propose(e) {
    const t = this._snapshot, r = t === void 0 ? void 0 : this.savedValues(t);
    if (t === void 0 || r === void 0)
      return;
    this._changes = Nr(r, this._changes, e, this.centralFor(t)), this._saveProblem = void 0, this._saved = !1;
    const i = this.shownFields(this.edited(t, r));
    [...this._empty].some((n) => !i.has(n)) && (this._empty = new Set([...this._empty].filter((n) => i.has(n)))), this._schedulePreview();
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
    clearTimeout(this._previewTimer), this._previewTimer = setTimeout(() => this._requestPreview(), so);
  }
  /** Demande au plugin la courbe du brouillon. */
  _requestPreview() {
    const e = this.hass;
    if (e === void 0)
      return;
    clearTimeout(this._previewTimer);
    const t = ++this._previewRequest;
    ct(e, this.target, this._changes).then(
      (r) => {
        t === this._previewRequest && (dt(r) ? (this._preview = r, this._previewProblem = void 0, this._dropDiscardedFormula(r)) : this._previewProblem = r.error);
      },
      (r) => {
        t === this._previewRequest && (this._previewProblem = { code: de(r), field: null, details: {} });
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
    const i = e.indoor, n = this._changes.indoor_formula, s = i?.curve_type === "formula" && this._indoorEnabled();
    i !== void 0 && !s && typeof n == "string" && n !== i.formula && (t.indoor_formula = i.formula), Object.keys(t).length > 0 && this.propose(t);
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
        const t = await ar(e, this.target, this._changes);
        t.ok ? (this._snapshot = t.snapshot, this._changes = {}, this._saved = !0, clearTimeout(this._savedTimer), this._savedTimer = setTimeout(() => this._saved = !1, lo), this._requestPreview()) : this._saveProblem = t.error;
      } catch (t) {
        this._saveProblem = { code: de(t), field: null, details: {} };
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
    bt(this.hass);
    const e = this.hass;
    return e === void 0 ? u`` : this._frame(this._renderInside(e));
  }
  _renderInside(e) {
    const t = this._snapshot;
    if (t === void 0)
      return this._loadError !== void 0 ? u`<div class="card-content">
          ${w("error", Rr(this._loadError))} ${X(l("action.retry"), () => {
        this._load();
      })}
        </div>` : u`<div class="card-content"><p class="intro">${l("chart.loading")}</p></div>`;
    const r = this.savedValues(t);
    return r === void 0 ? u`<div class="card-content">${w("warning", l("error.not_found"))}</div>` : u`<div class="card-content">${this.renderContent(e, t, r)}</div>
      ${this._renderFooter()}`;
  }
  /** Le cadre de la carte : ha-card, ou un cadre simple. */
  _frame(e) {
    return C("ha-card") ? u`<ha-card .header=${this.cardTitle}>${e}</ha-card>` : u`<div class="card"><h2>${this.cardTitle}</h2>${e}</div>`;
  }
  /** Les boutons Annuler / Enregistrer, et les messages au-dessus. */
  _renderFooter() {
    if (!this.canEdit)
      return u`<div class="footer"><div class="read-only">${l("draft.read_only")}</div></div>`;
    const e = this._saveProblem, t = [
      this.dirty ? u`<div class="unsaved">${l("draft.unsaved")}</div>` : p,
      this._saved ? u`<div class="saved" role="status">${l("draft.saved")}</div>` : p,
      e === void 0 ? p : w("error", this.labelledProblem(e))
    ], r = !this.dirty || this._saving || this._empty.size > 0;
    return u`<div class="footer">
      <div class="messages">${t}</div>
      <div class="card-actions">
        ${X(l("draft.discard"), () => this._discard(), { disabled: !this.dirty || this._saving, className: "discard" })}
        ${X(l(this._saving ? "draft.saving" : "draft.save"), () => {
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
      return this._problemTarget(t) === e ? Be(t, this.language) : void 0;
  }
  /** Le texte d'un refus, précédé du nom du réglage quand il est connu. */
  labelledProblem(e) {
    const t = Be(e, this.language), r = e.field === null ? void 0 : po(e.field);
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
    const r = e.curve_type, i = [];
    if (r !== "formula")
      for (const s of [1, 2]) {
        const c = e[`gap_${s}`], a = e[`offset_${s}`];
        typeof c == "number" && typeof a == "number" && i.push([c, a]);
      }
    const n = e.max_offset;
    return {
      points: t.points,
      range: t.range,
      maxOffset: typeof n == "number" ? n : t.max_offset,
      handles: i,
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
  renderPanels(e, t, r, i) {
    const n = t.indoor_enabled === !0;
    return u`<div class="panels">
      ${this._panel("outdoor", l("panel.outdoor"), this.renderChart(e, t, r), i?.outdoor)}
      ${i === void 0 && !n ? p : this._panel(
      "indoor",
      l("section.indoor"),
      // Éteinte : pas de graphique, ce que fait la correction.
      n ? this.renderIndoorChart() : u`<p class="helper">${l("field.indoor_enabled.helper")}</p>`,
      n ? i?.indoor : void 0,
      i?.indoorSwitch,
      n
    )}
    </div>`;
  }
  /**
   * Un panneau : le titre, et en haut à droite un bouton ↔ qui l'agrandit
   * sur toute la largeur (→← pour revenir à la demi-largeur) ; le graphique ;
   * puis « Réglages » avec sa flèche (vers le bas : réglages affichés ; vers
   * la droite : masqués).
   */
  _panel(e, t, r, i, n = void 0, s = !0) {
    const c = s && this._layout.wide.includes(e), a = this._layout.hidden.includes(e);
    return u`<section class="panel ${c ? "wide" : ""}" data-panel=${e}>
      <div class="panel-head">
        <h3>${t}</h3>
        ${n ?? p}
      </div>
      <div class="panel-body">
        <div class="panel-top">
          ${s ? mo(c, l(c ? "layout.shrink" : "layout.expand"), () => this._toggleLayout("wide", e)) : p}
          ${r}
        </div>
        ${i === void 0 ? p : u`<div class="panel-settings-head">
                ${fo(!a, l(a ? "layout.show_settings" : "layout.hide_settings"), () => this._toggleLayout("hidden", e), "layout-settings")}
                <h4>${l("layout.settings")}</h4>
              </div>
              ${a ? p : u`<div class="panel-settings">${i}</div>`}`}
      </div>
    </section>`;
  }
  /** Agrandit / réduit un panneau, ou affiche / masque ses réglages ; le navigateur le retient. */
  _toggleLayout(e, t) {
    const r = this._layout[e], i = r.includes(t) ? r.filter((n) => n !== t) : [...r, t];
    this._layout = { ...this._layout, [e]: i }, _o(this._layoutKey, this._layout);
  }
  /** Où le navigateur retient la disposition : une pour les réglages centraux, une pour les thermostats. */
  get _layoutKey() {
    return this.target === Z ? "central" : "thermostat";
  }
  renderChart(e, t, r) {
    const i = this.limit(e, "gap_1"), n = this.limit(e, "offset_1"), s = typeof t.max_offset == "number" ? t.max_offset : n.max, c = {
      gapMin: i.min,
      gapMax: i.max,
      offsetMax: Math.min(n.max, s),
      gapStep: i.step,
      offsetStep: n.step
    }, a = this._previewProblem === void 0 ? this._preview?.warning : void 0;
    return u`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${this.chartModel(t)}
        .editable=${r}
        .limits=${c}
        .stale=${this._previewProblem !== void 0}
        .language=${this.language}
        .storageKey=${this.target === Z ? "central" : "thermostat"}
        .describe=${(d) => Jr(d, (h) => this.format(h))}
        .notes=${[l("chart.gap_help")]}
        @handle-change=${(d) => this._onHandle(d.detail)}
      ></vtherm-setpoint-curve-chart>
      ${a == null ? p : w("warning", Ye(a, this.language))}
    </div>`;
  }
  /** Le graphique du facteur intérieur (courbe calculée par le plugin), sous celui de la courbe. */
  renderIndoorChart() {
    const e = this._preview?.indoor;
    if (e === void 0)
      return p;
    const t = this._previewProblem === void 0 ? e.warning : null;
    return u`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${ho(e, this.previewMarkers)}
        .stale=${this._previewProblem !== void 0}
        .language=${this.language}
        .xTitle=${l("indoor.chart_x")}
        .yTitle=${l("indoor.chart_y")}
        .describe=${(r) => l("indoor.marker", { name: r.name, e: this.format(r.gap), factor: this.format(r.offset) })}
        .notes=${[l("field.indoor_enabled.helper"), l("indoor.gap_help"), l("indoor.help")]}
        storageKey="indoor"
      ></vtherm-setpoint-curve-chart>
      ${t === null ? p : w("warning", Ye(t, this.language, !0))}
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
  renderNumber(e, t, r, i, n, s, c) {
    const a = this.limit(t, i);
    return eo({
      hass: e,
      key: i,
      label: n,
      helper: c,
      disabled: !s,
      error: this.problemFor(i),
      value: this._numberValue(r, i),
      min: a.min,
      max: a.max,
      step: a.step,
      unit: a.unit ?? void 0,
      onChange: (d) => this.proposeNumber(i, d)
    });
  }
  /**
   * Les deux panneaux (courbe extérieure, correction intérieure), chacun avec
   * son graphique au-dessus de ses réglages.
   */
  renderEditor(e, t, r, i) {
    const n = r.curve_type;
    return u`
      ${this.renderGeneralProblem()}
      ${this.renderPanels(t, r, i && n !== "formula", {
      outdoor: this._renderOutdoorSettings(e, t, r, i),
      indoor: this._renderIndoorSettings(e, t, r, i),
      indoorSwitch: this._renderIndoorSwitch(r, i)
    })}
    `;
  }
  /** La courbe extérieure (type, points ou formule, maximum) et l'arrondi. */
  _renderOutdoorSettings(e, t, r, i) {
    const n = r.curve_type;
    return u`
      ${ot({
      hass: e,
      key: "curve_type",
      label: l("field.curve_type.label"),
      helper: typeof n == "string" ? l(x(`curve_type.${n}.helper`, "curve_type.line.helper")) : void 0,
      disabled: !i,
      error: this.problemFor("curve_type"),
      value: typeof n == "string" ? n : "line",
      options: (t.curve_types.length > 0 ? t.curve_types : Fe).map((s) => ({
        value: s,
        label: l(x(`curve_type.${s}`, "curve_type.line"))
      })),
      onChange: (s) => this.propose({ curve_type: s })
    })}
      ${n === "formula" ? this._renderFormula(e, t, r, i, st) : this._renderPoints(e, t, r, i)}
      ${this.renderNumber(e, t, r, "max_offset", l("field.max_offset.label"), i, l("field.max_offset.helper"))}

      <h3>${l("section.rounding")}</h3>
      ${this.renderNumber(e, t, r, "hysteresis", l("field.hysteresis.label"), i, l("field.hysteresis.helper"))}
    `;
  }
  /** L'interrupteur de la correction intérieure (toujours visible dans son panneau). */
  _renderIndoorSwitch(e, t) {
    return ro({
      key: "indoor_enabled",
      label: l("field.indoor_enabled.label"),
      disabled: !t,
      checked: e.indoor_enabled === !0,
      onChange: (r) => this.propose({ indoor_enabled: r })
    });
  }
  /** Les réglages de la correction intérieure : courbe du facteur et ses réglages. */
  _renderIndoorSettings(e, t, r, i) {
    const n = typeof r.indoor_curve_type == "string" ? r.indoor_curve_type : "line";
    return u`
      ${r.indoor_enabled === !0 ? u`
            ${"indoor_curve_type" in r ? ot({
      hass: e,
      key: "indoor_curve_type",
      label: l("field.indoor_curve_type.label"),
      helper: l(x(`indoor_type.${n}.helper`, "indoor_type.line.helper")),
      disabled: !i,
      error: this.problemFor("indoor_curve_type"),
      value: n,
      options: (t.curve_types.length > 0 ? t.curve_types : Fe).map((s) => ({
        value: s,
        label: l(x(`indoor_type.${s}`, "indoor_type.line"))
      })),
      onChange: (s) => this.propose({ indoor_curve_type: s })
    }) : p}
            ${n === "formula" ? this._renderFormula(e, t, r, i, at) : this.renderNumber(e, t, r, "indoor_gain", l("field.indoor_gain.label"), i, l("field.indoor_gain.helper"))}
            ${["factor_min", "factor_max"].map(
      (s) => this.renderNumber(e, t, r, s, l(Tt[s] ?? "field.factor_min.label"), i)
    )}
            ${n === "formula" ? p : this._renderStoredFormula(r, at)}
          ` : p}
    `;
  }
  _renderPoints(e, t, r, i) {
    const n = this.problemFor("curve");
    return u`
      <div class="points">
        ${[1, 2].map(
      (s) => u`
            <div class="point-title">${l(s === 1 ? "field.point_1" : "field.point_2")}</div>
            ${this.renderNumber(e, t, r, `gap_${s}`, l("field.gap.label"), i)}
            ${this.renderNumber(e, t, r, `offset_${s}`, l("field.offset.label"), i)}
          `
    )}
      </div>
      ${n === void 0 ? p : w("error", n)} ${this._renderStoredFormula(r, st)}
    `;
  }
  /** La formule gardée pour plus tard, en grisé, quand un autre type de courbe est choisi. */
  _renderStoredFormula(e, t) {
    const r = e[t.field];
    if (typeof r != "string" || r.trim() === "")
      return p;
    const i = t.field === "formula" ? l("field.formula.stored") : l("field.indoor_formula.stored");
    return u`<p class="stored-formula">${i} <code>${r}</code></p>`;
  }
  _renderFormula(e, t, r, i, n) {
    const s = typeof r[n.field] == "string" ? r[n.field] : "", c = n.field === "formula", a = c ? this.problemFor("curve") : void 0;
    return u`
      ${to({
      hass: e,
      key: n.field,
      label: l(c ? "field.formula.label" : "field.indoor_formula.label"),
      helper: l(c ? "field.formula.helper" : "field.indoor_formula.helper"),
      disabled: !i,
      error: this.problemFor(n.field),
      value: s,
      maxLength: t.formula_help.max_length,
      onInput: (d) => this.propose({ [n.field]: d })
    })}
      ${// Home Assistant en °F : la formule, elle, s'écrit en °C (le plugin convertit).
    H() === "°F" ? w("warning", l(c ? "formula.fahrenheit_warning" : "formula.fahrenheit_warning_indoor")) : p}
      ${a === void 0 ? p : w("error", a)} ${this._renderHelp(t, i, n)}
    `;
  }
  /** L'aide des formules : variable, opérations, fonctions et exemples. */
  _renderHelp(e, t, r) {
    const i = e.formula_help, n = u`<div class="help">
      <p>${l(r.variable)}</p>
      ${H() === "°F" ? u`<p>${l("help.fahrenheit")}</p>` : p}
      <p>${l("help.constants")}</p>
      <p>${l("help.operators")}</p>
      <strong>${l("help.functions")}</strong>
      <ul>
        ${i.functions.map((s) => {
      const c = Pr(`fn.${s.name}`);
      return u`<li><code>${c === void 0 ? s.signature : l(c)}</code></li>`;
    })}
      </ul>
      <strong>${l("help.examples")}</strong>
      <ul>
        ${r.examples.map(
      (s) => u`<li class="example">
            <span>${l("summary.item", { label: l(s.key), value: "" })}<code>${s.formula}</code></span>
            ${t ? X(l("help.use"), () => this.propose({ [r.field]: s.formula })) : p}
          </li>`
    )}
      </ul>
    </div>`;
    return C("ha-expansion-panel") ? u`<ha-expansion-panel outlined .header=${l("help.title")}>${n}</ha-expansion-panel>` : u`<details class="help"><summary>${l("help.title")}</summary>${n}</details>`;
  }
  // --- le résumé de chaque thermostat ------------------------------------------
  /**
   * Le tableau résumé, en tête de page : pour chaque thermostat, les
   * températures (demandée, pièce, extérieur), le calcul (écart, courbe, et
   * avec la correction intérieure l'écart intérieur et le facteur, puis le
   * décalage) et la consigne envoyée (avant arrondi, envoyée). Calculé par le
   * plugin avec les réglages affichés (aperçu). Les décalages sont signés :
   * − retiré de la consigne (chauffage), + ajouté (clim).
   */
  renderSummaryTable(e, t, r) {
    if (t.length === 0)
      return p;
    const i = (a) => typeof a == "number" ? this.format(a) : l("table.none"), n = (a, d) => typeof a != "number" ? l("table.none") : Math.abs(a) < 5e-3 ? this.format(0) : `${d.mode === "cool" ? "+" : "−"}${this.format(Math.abs(a))}`, s = (a) => a.enabled === !1 ? l("table.off") : `${i(a.sent)}${a.held === !0 ? "*" : ""}`, c = t.some((a) => a.enabled !== !1 && a.held === !0);
    return u`
      <h3>${e}</h3>
      <div class="table-wrap">
        <table class="summary-table">
          <thead>
            <tr class="groups">
              <th></th>
              <th colspan="3">${l("table.group.temperatures")}</th>
              <th colspan=${r ? 5 : 3} class="group-start">${l("table.group.calculation")}</th>
              <th colspan="2" class="group-start">${l("table.group.result")}</th>
            </tr>
            <tr>
              <th>${l("table.thermostat")}</th>
              <th>${l("table.setpoint")}</th>
              <th>${l("table.room")}</th>
              <th>${l("table.outdoor")}</th>
              <th class="group-start">${l("table.gap")}</th>
              <th>${l("table.curve")}</th>
              ${r ? u`<th>${l("table.indoor_gap")}</th><th>${l("table.factor")}</th>` : p}
              <th>${l("table.final")}</th>
              <th class="group-start">${l("table.unrounded")}</th>
              <th>${l("table.sent")}</th>
            </tr>
          </thead>
          <tbody>
            ${t.map(
      (a) => u`<tr>
                <td>${a.name}</td>
                <td>${i(a.setpoint)}</td>
                <td>${i(a.indoor)}</td>
                <td>${i(a.outdoor)}</td>
                <td class="group-start">${i(a.gap)}</td>
                <td>${n(a.offset, a)}</td>
                ${r ? u`<td>${i(Mt(a))}</td><td>${i(a.factor)}</td>` : p}
                <td><strong>${n(a.final_offset, a)}</strong></td>
                <td class="group-start">${i(a.unrounded)}</td>
                <td><strong>${s(a)}</strong></td>
              </tr>`
    )}
          </tbody>
        </table>
      </div>
      <p class="table-note">${l("table.sign_note")}${c ? u`<br />${l("table.held_note")}` : p}</p>
    `;
  }
  // --- la situation actuelle d'un thermostat --------------------------------
  renderNow(e, t) {
    const r = e.thermostats[t]?.diagnostic;
    if (r === void 0)
      return p;
    const i = r.attributes, n = i.status, s = [];
    if (n === "ok") {
      s.push(u`<div class="detail">${l("now.sent", { value: this.format(r.value) })}</div>`), i.held_by_hysteresis === !0 && s.push(u`<div class="detail">${l("now.held")}</div>`), i.outdoor_source === "forced" && s.push(u`<div class="detail">${l("now.outdoor_forced")}</div>`);
      const c = i.sent_per_device;
      if (typeof c == "object" && c !== null) {
        const a = Object.entries(c);
        if (new Set(a.map(([, h]) => h)).size > 1) {
          const h = a.map(([f, m]) => {
            const _ = this.hass?.states[f]?.attributes.friendly_name;
            return `${typeof _ == "string" ? _ : f} ${this.format(m)} ${H()}`;
          });
          s.push(u`<div class="detail">${l("now.per_device", { values: h.join(", ") })}</div>`);
        }
      }
    } else typeof r.value == "number" && s.push(u`<div class="detail">${l("now.sent", { value: this.format(r.value) })}</div>`);
    return u`<div class="now">
      <div class="title">${l("now.title")} · ${wt(n)}</div>
      ${s}
    </div>`;
  }
}
function bo(o, e) {
  const t = (n, s) => l("summary.item", { label: n, value: s }), r = [], i = o.curve_type;
  if (r.push(t(l("field.curve_type.label"), l(x(`curve_type.${String(i)}`, "curve_type.line")))), i === "formula")
    r.push(t(l("field.formula.label"), String(o.formula ?? "")));
  else
    for (const n of [1, 2])
      r.push(
        t(
          l(n === 1 ? "field.point_1" : "field.point_2"),
          l("summary.point", { gap: e(o[`gap_${n}`]), offset: e(o[`offset_${n}`]) })
        )
      );
  return r.push(t(l("field.max_offset.label"), `${e(o.max_offset)} ${H()}`)), r.push(t(l("field.hysteresis.label"), `${e(o.hysteresis)} ${H()}`)), r.push(
    t(
      l("section.indoor"),
      o.indoor_enabled === !0 ? o.indoor_curve_type === "formula" ? l("summary.indoor_formula", {
        formula: String(o.indoor_formula ?? ""),
        min: e(o.factor_min),
        max: e(o.factor_max)
      }) : l("summary.indoor", {
        type: l(x(`indoor_type.${String(o.indoor_curve_type ?? "line")}`, "indoor_type.line")),
        gain: e(o.indoor_gain),
        min: e(o.factor_min),
        max: e(o.factor_max)
      }) : l("summary.off")
    )
  ), r;
}
class yo extends ge {
  get target() {
    return Z;
  }
  get cardTitle() {
    return l("central.title");
  }
  savedValues(e) {
    return e.central;
  }
  renderContent(e, t, r) {
    const i = this.edited(t, r), n = Object.values(t.thermostats).filter((s) => s.settings.use_central).map((s) => s.name);
    return u`
      <p class="intro">${l("central.intro")}</p>
      <p class="intro">
        ${n.length === 0 ? l("central.no_followers") : l("central.followers", { count: n.length, names: n.join(", ") })}
      </p>
      ${this.renderSummaryTable(l("table.title"), this.previewMarkers, i.indoor_enabled === !0)}
      ${this.renderEditor(e, t, i, this.canEdit)}
    `;
  }
}
class $o extends ge {
  static {
    this.properties = {
      ...ge.properties,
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
    const i = this.edited(t, r), n = this.canEdit, s = $t(r, this.changes), c = s ? t.central : i;
    return u`
      ${this.renderNow(t, this.thermostatId)}
      ${this.renderSummaryTable(l("table.title_thermostat"), this.previewMarkers, c.indoor_enabled === !0)}
      ${it({
      key: "enabled",
      label: l("field.enabled.label"),
      helper: l("field.enabled.helper"),
      disabled: !n,
      error: this.problemFor("enabled"),
      checked: i.enabled === !0,
      onChange: (a) => this.propose({ enabled: a })
    })}
      ${it({
      key: "use_central",
      label: l("field.use_central.label"),
      helper: l("field.use_central.helper"),
      disabled: !n,
      error: this.problemFor("use_central"),
      checked: s,
      onChange: (a) => this.propose({ use_central: a })
    })}
      ${s ? this._renderInherited(t) : this.renderEditor(e, t, i, n)}
    `;
  }
  /** Le thermostat suit les réglages centraux : le graphique et un résumé, sans modification. */
  _renderInherited(e) {
    const t = bo(e.central, (r) => this.format(r));
    return u`
      ${this.renderGeneralProblem()} ${this.renderPanels(e, e.central, !1)}
      <p class="intro">${l("central.inherited")}</p>
      <ul class="summary">
        ${t.map((r) => u`<li>${r}</li>`)}
      </ul>
    `;
  }
}
class xo extends O {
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
    const r = oe(t, this.thermostatId, nt), i = r === void 0 ? "" : `${t.states[r]?.last_updated ?? ""}`;
    i !== this._sensorStamp && (this._sensorStamp = i, this._load(t));
  }
  _load(e) {
    const t = ++this._request;
    ct(e, this.thermostatId, {}).then(
      (r) => {
        t === this._request && dt(r) && (this._preview = r);
      },
      () => {
      }
    );
  }
  _format(e) {
    const t = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof e == "number" ? B(e, t) : "—";
  }
  render() {
    bt(this.hass);
    const e = this.hass;
    if (e === void 0)
      return u``;
    const t = oe(e, this.thermostatId, nt), r = t === void 0 ? void 0 : e.states[t], i = r?.attributes ?? {}, n = i.status, s = r === void 0 ? Number.NaN : Number(r.state), c = me(e, this.thermostatId, Et) === "on", a = this._preview, d = a === void 0 ? void 0 : {
      points: a.points,
      range: a.range,
      maxOffset: a.max_offset,
      handles: [],
      markers: a.markers,
      // Comme dans la configuration : décalages en négatif.
      inverted: !0
    }, h = e.locale?.language ?? e.language;
    return u`
      <div class="head">
        <span class="title">${l("widget.title")}</span>
        <span class="source">${l(c ? "widget.central" : "widget.own")}</span>
      </div>
      ${Number.isFinite(s) ? u`<div class="value">${l("widget.sent", { value: this._format(s) })}</div>` : p}
      ${n === "ok" ? u`<div class="detail">
            ${l("widget.detail", { gap: this._format(i.gap), offset: this._format(i.offset) })}
          </div>` : u`<div class="status">${wt(n)}</div>`}
      ${d === void 0 ? p : u`<vtherm-setpoint-curve-chart compact .model=${d} .language=${h}></vtherm-setpoint-curve-chart>`}
    `;
  }
}
const Pt = "vtherm-setpoint-curve-central", Ot = "vtherm-setpoint-curve-config", Lt = "vtherm-setpoint-curve-widget", wo = "vtherm-setpoint-curve-chart";
function ae(o, e) {
  customElements.get(o) === void 0 && customElements.define(o, e);
}
ae(wo, Br);
ae(Pt, yo);
ae(Ot, $o);
ae(Lt, xo);
function lt({ hass: o, thermostatId: e, thermostatType: t }) {
  return t === "over_climate" && oo(o, e);
}
const Co = {
  id: D,
  translations: vt,
  contributions: {
    general_config: [
      {
        id: `${D}.general.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: Pt,
        placement: { after: "core_heating_failure.general.main" },
        on_missing: "last",
        group: Oe.features,
        save_actions: "component"
      }
    ],
    thermostat_config: [
      {
        id: `${D}.tab.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: Ot,
        placement: { after: "core_auto_start_stop.tab.main" },
        on_missing: "last",
        group: Oe.features,
        save_actions: "component",
        visible: lt,
        status: ({ hass: o, thermostatId: e }) => io(o, e)
      }
    ],
    thermostat_widget: [
      {
        id: `${D}.widget.main`,
        component: Lt,
        size: { columns: 1, rows: 2 },
        placement: { after: "core_auto_start_stop.widget.auto_start_stop" },
        on_missing: "last",
        visible: lt
      }
    ]
  }
};
Yt(Co);
export {
  Pt as TAG_CENTRAL,
  wo as TAG_CHART,
  Ot as TAG_THERMOSTAT,
  Lt as TAG_WIDGET,
  Co as definition
};
