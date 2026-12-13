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
const ye = ["top_tab", "tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], mt = [1, 2, 3, "full"], gt = [1, 2, 3];
class _t extends Error {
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
const vt = ["top_tab", "tab_page", "global_page", "general_config", "thermostat_config"], bt = ["tab_page", "global_page", "global_widget", "general_config", "thermostat_config", "thermostat_widget"], se = ["first", "last", "before", "after", "replace", "remove"], $t = ["order", "priority", "position", "weight"];
function x(s) {
  return typeof s == "object" && s !== null && !Array.isArray(s);
}
function w(s) {
  return typeof s == "string" && s.trim() !== "";
}
function b(s) {
  return typeof s == "string" ? JSON.stringify(s) : String(s);
}
function yt(s, e, t) {
  if (!x(s))
    return t.push({ path: e, message: "The placement must be an object with one form: first, last, before, after, replace or remove" }), !1;
  const r = Object.keys(s), i = r.filter((a) => !se.includes(a));
  for (const a of i)
    t.push({ path: `${e}.${a}`, message: `Unknown placement form '${a}', expected one of ${se.join(", ")}. A numeric order is not supported` });
  const o = r.filter((a) => se.includes(a));
  if (o.length !== 1)
    return t.push({ path: e, message: `A placement has exactly one form, found ${o.length === 0 ? "none" : o.join(" and ")}` }), !1;
  const n = o[0], c = s[n];
  return (n === "first" || n === "last") && c !== !0 ? (t.push({ path: `${e}.${n}`, message: `The value of '${n}' must be true, got ${b(c)}` }), !1) : n !== "first" && n !== "last" && !w(c) ? (t.push({ path: `${e}.${n}`, message: `The value of '${n}' must be the identifier of a contribution, got ${b(c)}` }), !1) : i.length === 0;
}
function xe(s, e, t, r) {
  e in s && !w(s[e]) && r.push({ path: `${t}.${e}`, message: `'${e}' must be a non-empty string, got ${b(s[e])}` });
}
function ie(s, e, t, r, i) {
  w(s[e]) || r.push({ path: `${t}.${e}`, message: `'${e}' is required: ${i}` });
}
const Y = ["general_config", "thermostat_config"];
function xt(s, e, t, r) {
  Y.includes(s) ? e !== "component" && e !== "dashboard" && r.push({ path: t, message: `'save_actions' must be "component" or "dashboard", got ${b(e)}` }) : r.push({ path: t, message: `'save_actions' is only accepted by the contributions of ${Y.join(" and ")}` });
}
function we(s, e, t, r, i) {
  Y.includes(s) ? i !== void 0 && r.push({ path: `${t}.${e}`, message: i }) : r.push({ path: `${t}.${e}`, message: `'${e}' is only accepted by the contributions of ${Y.join(" and ")}` });
}
const Se = ["global_widget", "thermostat_widget"], Ae = ["columns", "rows"];
function wt(s, e, t, r) {
  if (!Se.includes(s)) {
    r.push({ path: t, message: `'size' is only accepted by the contributions of ${Se.join(" and ")}` });
    return;
  }
  if (!x(e)) {
    r.push({ path: t, message: `'size' must be an object with 'columns' and 'rows', got ${b(e)}` });
    return;
  }
  for (const i of Object.keys(e).filter((o) => !Ae.includes(o)))
    r.push({ path: `${t}.${i}`, message: `Unknown key '${i}' of 'size', expected ${Ae.join(" or ")}` });
  "columns" in e && !mt.includes(e.columns) && r.push({ path: `${t}.columns`, message: `'columns' must be 1, 2, 3 or "full", got ${b(e.columns)}` }), "rows" in e && !gt.includes(e.rows) && r.push({ path: `${t}.rows`, message: `'rows' must be 1, 2 or 3, got ${b(e.rows)}` });
}
function St(s, e, t, r, i) {
  if (!x(t)) {
    i.push({ path: r, message: "A contribution must be an object" });
    return;
  }
  const o = `${s}.`, n = t.id;
  w(n) ? (!n.startsWith(o) || n.length === o.length) && i.push({ path: `${r}.id`, message: `The identifier ${b(n)} must start with the identifier of the plugin and a dot, followed by a name (${o}<name>)` }) : i.push({ path: `${r}.id`, message: "'id' is required and must be a non-empty string" });
  for (const a of $t)
    a in t && i.push({ path: `${r}.${a}`, message: "A numeric order is not supported, declare the position with 'placement'" });
  let c = !1;
  return "placement" in t && (yt(t.placement, `${r}.placement`, i), c = x(t.placement) && "remove" in t.placement), "on_missing" in t && t.on_missing !== "last" && t.on_missing !== "skip" && i.push({ path: `${r}.on_missing`, message: `'on_missing' must be "last" or "skip", got ${b(t.on_missing)}` }), "visible" in t && typeof t.visible != "function" && i.push({ path: `${r}.visible`, message: "'visible' must be a function" }), c || (vt.includes(e) && ie(t, "title", r, i, "the key of the title in the translation catalog of the plugin"), bt.includes(e) && ie(t, "component", r, i, "the tag name of the custom element"), e === "tab_page" && ie(t, "tab", r, i, "the identifier of the top tab where the entry is shown"), e === "top_tab" && "zone" in t && t.zone !== "start" && t.zone !== "end" && i.push({ path: `${r}.zone`, message: `'zone' must be "start" or "end", got ${b(t.zone)}` }), "save_actions" in t && xt(e, t.save_actions, `${r}.save_actions`, i), "status" in t && we(e, "status", r, i, typeof t.status == "function" ? void 0 : "'status' must be a function"), "feature" in t && we(e, "feature", r, i, w(t.feature) ? void 0 : "'feature' must be a non-empty string: the key of the value that turns the feature on"), "size" in t && wt(e, t.size, `${r}.size`, i), xe(t, "icon", r, i), xe(t, "group", r, i)), w(n) ? n : void 0;
}
function At(s) {
  const e = [];
  if (!x(s))
    return [{ path: "definition", message: "The definition must be an object with an 'id' and 'contributions'" }];
  const t = s.id;
  w(t) || e.push({ path: "id", message: "'id' is required and must be a non-empty string" });
  const r = s.translations;
  (!x(r) || !x(r.english)) && e.push({ path: "translations", message: "'translations' is required and must be made with defineTranslations: a plugin needs at least an English catalog" });
  const i = s.contributions;
  if (!x(i))
    return e.push({ path: "contributions", message: "'contributions' is required and must be an object with the contributions by hook" }), e;
  for (const [o, n] of Object.entries(i)) {
    if (!ye.includes(o)) {
      e.push({ path: `contributions.${o}`, message: `Unknown hook '${o}', expected one of ${ye.join(", ")}` });
      continue;
    }
    if (!Array.isArray(n)) {
      e.push({ path: `contributions.${o}`, message: "The contributions of a hook must be a list" });
      continue;
    }
    const c = /* @__PURE__ */ new Map();
    n.forEach((a, d) => {
      const h = `contributions.${o}[${d}]`, p = St(w(t) ? t : "", o, a, h, e);
      if (p !== void 0) {
        const g = c.get(p);
        g !== void 0 ? e.push({ path: `${h}.id`, message: `The identifier ${b(p)} is already used by contributions.${o}[${g}]` }) : c.set(p, d);
      }
    });
  }
  return e;
}
function Ct(s) {
  const e = At(s);
  if (e.length > 0)
    throw new _t(e);
}
class kt extends Error {
  constructor() {
    super("The Versatile Thermostat dashboard was not found in this page: window.VThermUiPluginRegistry is missing. A plugin module must be loaded by the dashboard."), this.name = "DashboardNotFoundError";
  }
}
const Et = "VThermUiPluginRegistry";
function Tt() {
  const s = globalThis[Et];
  if (s === void 0)
    throw new kt();
  return s;
}
function Mt(s) {
  Ct(s), Tt().register(s);
}
function ae(s) {
  return s.trim().toLowerCase().replace(/_/g, "-");
}
function Ce(s) {
  const e = ae(s), t = e.split("-")[0] ?? e;
  return [...new Set([e, t, "en"].filter((r) => r !== ""))];
}
function Pt(s) {
  return typeof s == "function";
}
function Ot(s) {
  const e = Object.keys(s), t = s.default, r = Object.prototype.toString.call(s) === "[object Module]" && "default" in s, i = e.length === 1 && e[0] === "default" && typeof t == "object" && t !== null && typeof t.other != "string";
  return r || i ? t : s;
}
function Nt(s, e, t) {
  const r = new Intl.PluralRules(e).select(t);
  return s[r] ?? s.other;
}
function Rt(s, e = {}) {
  const t = /* @__PURE__ */ new Map([["en", s]]), r = /* @__PURE__ */ new Map();
  for (const [d, h] of Object.entries(e))
    Pt(h) ? r.set(ae(d), h) : t.set(ae(d), h);
  const i = [], o = /* @__PURE__ */ new Set();
  let n = "en";
  const c = (d) => {
    const h = `${d.code}|${d.language}|${d.key}|${d.detail ?? ""}`;
    o.has(h) || (o.add(h), i.push(d));
  }, a = (d, h, p = {}) => {
    const g = Ce(d);
    for (const m of g) {
      const v = t.get(m)?.[h];
      if (v === void 0)
        continue;
      m === "en" && g.some(($) => $ !== "en" && t.has($)) && c({ code: "fallback", language: d, key: h });
      let re;
      if (typeof v == "string")
        re = v;
      else {
        const $ = p.count;
        typeof $ != "number" && c({ code: "missing_param", language: d, key: h, detail: "count" }), re = Nt(v, m, typeof $ == "number" ? $ : Number.NaN);
      }
      return re.replace(/\{(\w+)\}/g, ($, be) => {
        const $e = p[be];
        return $e === void 0 ? (c({ code: "missing_param", language: d, key: h, detail: be }), $) : String($e);
      });
    }
    return c({ code: "missing_key", language: d, key: h }), h;
  };
  return {
    english: s,
    catalogs: e,
    t: (d, h) => a(n, d, h),
    get language() {
      return n;
    },
    async setLanguage(d) {
      n = d, await Promise.all(Ce(d).filter((h) => r.has(h) && !t.has(h)).map(async (h) => {
        try {
          const p = await r.get(h)();
          t.set(h, Ot(p));
        } catch (p) {
          r.delete(h), c({ code: "load_failed", language: h, key: "", detail: p instanceof Error ? p.message : String(p) });
        }
      }));
    },
    resolve: a,
    get warnings() {
      return i;
    }
  };
}
const ke = {
  features: "core:features"
}, Ut = "versatile_thermostat", Ee = Object.freeze({ deviceId: void 0, entities: Object.freeze([]), climate: void 0, byKey: Object.freeze({}) });
function Lt(s, e) {
  const t = s.devices, r = s.entities;
  if (t === void 0 || r === void 0 || typeof e != "string" || e === "")
    return Ee;
  const i = Object.values(t).find((a) => (a.identifiers ?? []).some((d) => d[0] === Ut && d[1] === e));
  if (i === void 0)
    return Ee;
  const o = [], n = {};
  let c;
  for (const a of Object.values(r)) {
    if (a.device_id !== i.id)
      continue;
    const d = a.entity_id.slice(0, Math.max(0, a.entity_id.indexOf("."))), h = typeof a.translation_key == "string" && a.translation_key !== "" ? a.translation_key : void 0;
    o.push({ entityId: a.entity_id, domain: d, translationKey: h, platform: a.platform }), h !== void 0 && !(h in n) && (n[h] = a.entity_id), d === "climate" && c === void 0 && (c = a.entity_id);
  }
  return { deviceId: i.id, entities: o, climate: c, byKey: n };
}
const qt = ["sensor", "binary_sensor"];
function Te(s) {
  const e = s.domains ?? [], t = s.device_classes ?? [];
  if (t.length === 0)
    return e.length === 0 ? void 0 : [{ domain: [...e] }];
  const r = s.device_class_domains ?? qt, i = e.length === 0 ? [...r] : e.filter((n) => r.includes(n)), o = e.filter((n) => !r.includes(n));
  return [
    ...i.length === 0 ? [] : [{ domain: i, device_class: [...t] }],
    ...o.length === 0 ? [] : [{ domain: o }]
  ];
}
function q(s, e) {
  return e === void 0 ? {} : { [s]: e };
}
function he(s) {
  switch (s.type) {
    case "boolean":
      return { boolean: {} };
    case "number":
    case "integer":
      return {
        number: {
          ...q("min", s.min),
          ...q("max", s.max),
          step: s.step ?? (s.type === "integer" ? 1 : "any"),
          mode: "box",
          ...q("unit_of_measurement", s.unit)
        }
      };
    case "text":
      return { text: s.multiline === !0 ? { multiline: !0 } : {} };
    case "text_list":
      return { text: { multiple: !0 } };
    case "entity":
      return { entity: { ...q("filter", Te(s)) } };
    case "entity_list":
      return { entity: { multiple: !0, reorder: s.reorder ?? !0, ...q("filter", Te(s)) } };
    case "select":
      return { select: { options: s.options.map((e) => ({ value: e.value, label: e.label })), mode: s.mode ?? "dropdown" } };
    case "duration":
      return { duration: {} };
    case "time":
      return { time: {} };
    case "template":
      return { template: {} };
  }
}
const zt = "vtherm_setpoint_curve/get", Ft = "vtherm_setpoint_curve/preview", It = "vtherm_setpoint_curve/save", Ye = "central", F = "vtherm_setpoint_curve", Dt = ["line", "logistic", "formula"];
function jt(s) {
  return s.callWS({ type: zt });
}
function Ze(s, e, t) {
  return s.callWS({ type: Ft, target: e, changes: t });
}
function Ht(s, e, t) {
  return s.callWS({ type: It, target: e, changes: t });
}
function Xe(s) {
  return "points" in s && Array.isArray(s.points);
}
function oe(s) {
  if (typeof s == "object" && s !== null) {
    const e = s.code;
    if (e === "unknown_command")
      return "not_loaded";
    if (typeof e == "string" && e !== "")
      return e;
  }
  return "connection";
}
const K = globalThis, pe = K.ShadowRoot && (K.ShadyCSS === void 0 || K.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, fe = /* @__PURE__ */ Symbol(), Me = /* @__PURE__ */ new WeakMap();
let Je = class {
  constructor(e, t, r) {
    if (this._$cssResult$ = !0, r !== fe) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = e, this.t = t;
  }
  get styleSheet() {
    let e = this.o;
    const t = this.t;
    if (pe && e === void 0) {
      const r = t !== void 0 && t.length === 1;
      r && (e = Me.get(t)), e === void 0 && ((this.o = e = new CSSStyleSheet()).replaceSync(this.cssText), r && Me.set(t, e));
    }
    return e;
  }
  toString() {
    return this.cssText;
  }
};
const Vt = (s) => new Je(typeof s == "string" ? s : s + "", void 0, fe), J = (s, ...e) => {
  const t = s.length === 1 ? s[0] : e.reduce((r, i, o) => r + ((n) => {
    if (n._$cssResult$ === !0) return n.cssText;
    if (typeof n == "number") return n;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + n + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(i) + s[o + 1], s[0]);
  return new Je(t, s, fe);
}, Wt = (s, e) => {
  if (pe) s.adoptedStyleSheets = e.map((t) => t instanceof CSSStyleSheet ? t : t.styleSheet);
  else for (const t of e) {
    const r = document.createElement("style"), i = K.litNonce;
    i !== void 0 && r.setAttribute("nonce", i), r.textContent = t.cssText, s.appendChild(r);
  }
}, Pe = pe ? (s) => s : (s) => s instanceof CSSStyleSheet ? ((e) => {
  let t = "";
  for (const r of e.cssRules) t += r.cssText;
  return Vt(t);
})(s) : s;
const { is: Gt, defineProperty: Bt, getOwnPropertyDescriptor: Kt, getOwnPropertyNames: Yt, getOwnPropertySymbols: Zt, getPrototypeOf: Xt } = Object, Q = globalThis, Oe = Q.trustedTypes, Jt = Oe ? Oe.emptyScript : "", Qt = Q.reactiveElementPolyfillSupport, I = (s, e) => s, le = { toAttribute(s, e) {
  switch (e) {
    case Boolean:
      s = s ? Jt : null;
      break;
    case Object:
    case Array:
      s = s == null ? s : JSON.stringify(s);
  }
  return s;
}, fromAttribute(s, e) {
  let t = s;
  switch (e) {
    case Boolean:
      t = s !== null;
      break;
    case Number:
      t = s === null ? null : Number(s);
      break;
    case Object:
    case Array:
      try {
        t = JSON.parse(s);
      } catch {
        t = null;
      }
  }
  return t;
} }, Qe = (s, e) => !Gt(s, e), Ne = { attribute: !0, type: String, converter: le, reflect: !1, useDefault: !1, hasChanged: Qe };
Symbol.metadata ??= /* @__PURE__ */ Symbol("metadata"), Q.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let N = class extends HTMLElement {
  static addInitializer(e) {
    this._$Ei(), (this.l ??= []).push(e);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(e, t = Ne) {
    if (t.state && (t.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(e) && ((t = Object.create(t)).wrapped = !0), this.elementProperties.set(e, t), !t.noAccessor) {
      const r = /* @__PURE__ */ Symbol(), i = this.getPropertyDescriptor(e, r, t);
      i !== void 0 && Bt(this.prototype, e, i);
    }
  }
  static getPropertyDescriptor(e, t, r) {
    const { get: i, set: o } = Kt(this.prototype, e) ?? { get() {
      return this[t];
    }, set(n) {
      this[t] = n;
    } };
    return { get: i, set(n) {
      const c = i?.call(this);
      o?.call(this, n), this.requestUpdate(e, c, r);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(e) {
    return this.elementProperties.get(e) ?? Ne;
  }
  static _$Ei() {
    if (this.hasOwnProperty(I("elementProperties"))) return;
    const e = Xt(this);
    e.finalize(), e.l !== void 0 && (this.l = [...e.l]), this.elementProperties = new Map(e.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(I("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(I("properties"))) {
      const t = this.properties, r = [...Yt(t), ...Zt(t)];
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
      for (const i of r) t.unshift(Pe(i));
    } else e !== void 0 && t.push(Pe(e));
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
    return Wt(e, this.constructor.elementStyles), e;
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
      const o = (r.converter?.toAttribute !== void 0 ? r.converter : le).toAttribute(t, r.type);
      this._$Em = e, o == null ? this.removeAttribute(i) : this.setAttribute(i, o), this._$Em = null;
    }
  }
  _$AK(e, t) {
    const r = this.constructor, i = r._$Eh.get(e);
    if (i !== void 0 && this._$Em !== i) {
      const o = r.getPropertyOptions(i), n = typeof o.converter == "function" ? { fromAttribute: o.converter } : o.converter?.fromAttribute !== void 0 ? o.converter : le;
      this._$Em = i;
      const c = n.fromAttribute(t, o.type);
      this[i] = c ?? this._$Ej?.get(i) ?? c, this._$Em = null;
    }
  }
  requestUpdate(e, t, r, i = !1, o) {
    if (e !== void 0) {
      const n = this.constructor;
      if (i === !1 && (o = this[e]), r ??= n.getPropertyOptions(e), !((r.hasChanged ?? Qe)(o, t) || r.useDefault && r.reflect && o === this._$Ej?.get(e) && !this.hasAttribute(n._$Eu(e, r)))) return;
      this.C(e, t, r);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(e, t, { useDefault: r, reflect: i, wrapped: o }, n) {
    r && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(e) && (this._$Ej.set(e, n ?? t ?? this[e]), o !== !0 || n !== void 0) || (this._$AL.has(e) || (this.hasUpdated || r || (t = void 0), this._$AL.set(e, t)), i === !0 && this._$Em !== e && (this._$Eq ??= /* @__PURE__ */ new Set()).add(e));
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
        for (const [i, o] of this._$Ep) this[i] = o;
        this._$Ep = void 0;
      }
      const r = this.constructor.elementProperties;
      if (r.size > 0) for (const [i, o] of r) {
        const { wrapped: n } = o, c = this[i];
        n !== !0 || this._$AL.has(i) || c === void 0 || this.C(i, void 0, o, c);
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
N.elementStyles = [], N.shadowRootOptions = { mode: "open" }, N[I("elementProperties")] = /* @__PURE__ */ new Map(), N[I("finalized")] = /* @__PURE__ */ new Map(), Qt?.({ ReactiveElement: N }), (Q.reactiveElementVersions ??= []).push("2.1.2");
const me = globalThis, Re = (s) => s, Z = me.trustedTypes, Ue = Z ? Z.createPolicy("lit-html", { createHTML: (s) => s }) : void 0, et = "$lit$", y = `lit$${Math.random().toFixed(9).slice(2)}$`, tt = "?" + y, er = `<${tt}>`, P = document, D = () => P.createComment(""), j = (s) => s === null || typeof s != "object" && typeof s != "function", ge = Array.isArray, tr = (s) => ge(s) || typeof s?.[Symbol.iterator] == "function", ne = `[ 	
\f\r]`, z = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, Le = /-->/g, qe = />/g, C = RegExp(`>|${ne}(?:([^\\s"'>=/]+)(${ne}*=${ne}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), ze = /'/g, Fe = /"/g, rt = /^(?:script|style|textarea|title)$/i, st = (s) => (e, ...t) => ({ _$litType$: s, strings: e, values: t }), u = st(1), _ = st(2), U = /* @__PURE__ */ Symbol.for("lit-noChange"), f = /* @__PURE__ */ Symbol.for("lit-nothing"), Ie = /* @__PURE__ */ new WeakMap(), T = P.createTreeWalker(P, 129);
function it(s, e) {
  if (!ge(s) || !s.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return Ue !== void 0 ? Ue.createHTML(e) : e;
}
const rr = (s, e) => {
  const t = s.length - 1, r = [];
  let i, o = e === 2 ? "<svg>" : e === 3 ? "<math>" : "", n = z;
  for (let c = 0; c < t; c++) {
    const a = s[c];
    let d, h, p = -1, g = 0;
    for (; g < a.length && (n.lastIndex = g, h = n.exec(a), h !== null); ) g = n.lastIndex, n === z ? h[1] === "!--" ? n = Le : h[1] !== void 0 ? n = qe : h[2] !== void 0 ? (rt.test(h[2]) && (i = RegExp("</" + h[2], "g")), n = C) : h[3] !== void 0 && (n = C) : n === C ? h[0] === ">" ? (n = i ?? z, p = -1) : h[1] === void 0 ? p = -2 : (p = n.lastIndex - h[2].length, d = h[1], n = h[3] === void 0 ? C : h[3] === '"' ? Fe : ze) : n === Fe || n === ze ? n = C : n === Le || n === qe ? n = z : (n = C, i = void 0);
    const m = n === C && s[c + 1].startsWith("/>") ? " " : "";
    o += n === z ? a + er : p >= 0 ? (r.push(d), a.slice(0, p) + et + a.slice(p) + y + m) : a + y + (p === -2 ? c : m);
  }
  return [it(s, o + (s[t] || "<?>") + (e === 2 ? "</svg>" : e === 3 ? "</math>" : "")), r];
};
class H {
  constructor({ strings: e, _$litType$: t }, r) {
    let i;
    this.parts = [];
    let o = 0, n = 0;
    const c = e.length - 1, a = this.parts, [d, h] = rr(e, t);
    if (this.el = H.createElement(d, r), T.currentNode = this.el.content, t === 2 || t === 3) {
      const p = this.el.content.firstChild;
      p.replaceWith(...p.childNodes);
    }
    for (; (i = T.nextNode()) !== null && a.length < c; ) {
      if (i.nodeType === 1) {
        if (i.hasAttributes()) for (const p of i.getAttributeNames()) if (p.endsWith(et)) {
          const g = h[n++], m = i.getAttribute(p).split(y), v = /([.?@])?(.*)/.exec(g);
          a.push({ type: 1, index: o, name: v[2], strings: m, ctor: v[1] === "." ? ir : v[1] === "?" ? or : v[1] === "@" ? nr : ee }), i.removeAttribute(p);
        } else p.startsWith(y) && (a.push({ type: 6, index: o }), i.removeAttribute(p));
        if (rt.test(i.tagName)) {
          const p = i.textContent.split(y), g = p.length - 1;
          if (g > 0) {
            i.textContent = Z ? Z.emptyScript : "";
            for (let m = 0; m < g; m++) i.append(p[m], D()), T.nextNode(), a.push({ type: 2, index: ++o });
            i.append(p[g], D());
          }
        }
      } else if (i.nodeType === 8) if (i.data === tt) a.push({ type: 2, index: o });
      else {
        let p = -1;
        for (; (p = i.data.indexOf(y, p + 1)) !== -1; ) a.push({ type: 7, index: o }), p += y.length - 1;
      }
      o++;
    }
  }
  static createElement(e, t) {
    const r = P.createElement("template");
    return r.innerHTML = e, r;
  }
}
function L(s, e, t = s, r) {
  if (e === U) return e;
  let i = r !== void 0 ? t._$Co?.[r] : t._$Cl;
  const o = j(e) ? void 0 : e._$litDirective$;
  return i?.constructor !== o && (i?._$AO?.(!1), o === void 0 ? i = void 0 : (i = new o(s), i._$AT(s, t, r)), r !== void 0 ? (t._$Co ??= [])[r] = i : t._$Cl = i), i !== void 0 && (e = L(s, i._$AS(s, e.values), i, r)), e;
}
class sr {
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
    const { el: { content: t }, parts: r } = this._$AD, i = (e?.creationScope ?? P).importNode(t, !0);
    T.currentNode = i;
    let o = T.nextNode(), n = 0, c = 0, a = r[0];
    for (; a !== void 0; ) {
      if (n === a.index) {
        let d;
        a.type === 2 ? d = new V(o, o.nextSibling, this, e) : a.type === 1 ? d = new a.ctor(o, a.name, a.strings, this, e) : a.type === 6 && (d = new ar(o, this, e)), this._$AV.push(d), a = r[++c];
      }
      n !== a?.index && (o = T.nextNode(), n++);
    }
    return T.currentNode = P, i;
  }
  p(e) {
    let t = 0;
    for (const r of this._$AV) r !== void 0 && (r.strings !== void 0 ? (r._$AI(e, r, t), t += r.strings.length - 2) : r._$AI(e[t])), t++;
  }
}
class V {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(e, t, r, i) {
    this.type = 2, this._$AH = f, this._$AN = void 0, this._$AA = e, this._$AB = t, this._$AM = r, this.options = i, this._$Cv = i?.isConnected ?? !0;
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
    e = L(this, e, t), j(e) ? e === f || e == null || e === "" ? (this._$AH !== f && this._$AR(), this._$AH = f) : e !== this._$AH && e !== U && this._(e) : e._$litType$ !== void 0 ? this.$(e) : e.nodeType !== void 0 ? this.T(e) : tr(e) ? this.k(e) : this._(e);
  }
  O(e) {
    return this._$AA.parentNode.insertBefore(e, this._$AB);
  }
  T(e) {
    this._$AH !== e && (this._$AR(), this._$AH = this.O(e));
  }
  _(e) {
    this._$AH !== f && j(this._$AH) ? this._$AA.nextSibling.data = e : this.T(P.createTextNode(e)), this._$AH = e;
  }
  $(e) {
    const { values: t, _$litType$: r } = e, i = typeof r == "number" ? this._$AC(e) : (r.el === void 0 && (r.el = H.createElement(it(r.h, r.h[0]), this.options)), r);
    if (this._$AH?._$AD === i) this._$AH.p(t);
    else {
      const o = new sr(i, this), n = o.u(this.options);
      o.p(t), this.T(n), this._$AH = o;
    }
  }
  _$AC(e) {
    let t = Ie.get(e.strings);
    return t === void 0 && Ie.set(e.strings, t = new H(e)), t;
  }
  k(e) {
    ge(this._$AH) || (this._$AH = [], this._$AR());
    const t = this._$AH;
    let r, i = 0;
    for (const o of e) i === t.length ? t.push(r = new V(this.O(D()), this.O(D()), this, this.options)) : r = t[i], r._$AI(o), i++;
    i < t.length && (this._$AR(r && r._$AB.nextSibling, i), t.length = i);
  }
  _$AR(e = this._$AA.nextSibling, t) {
    for (this._$AP?.(!1, !0, t); e !== this._$AB; ) {
      const r = Re(e).nextSibling;
      Re(e).remove(), e = r;
    }
  }
  setConnected(e) {
    this._$AM === void 0 && (this._$Cv = e, this._$AP?.(e));
  }
}
class ee {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(e, t, r, i, o) {
    this.type = 1, this._$AH = f, this._$AN = void 0, this.element = e, this.name = t, this._$AM = i, this.options = o, r.length > 2 || r[0] !== "" || r[1] !== "" ? (this._$AH = Array(r.length - 1).fill(new String()), this.strings = r) : this._$AH = f;
  }
  _$AI(e, t = this, r, i) {
    const o = this.strings;
    let n = !1;
    if (o === void 0) e = L(this, e, t, 0), n = !j(e) || e !== this._$AH && e !== U, n && (this._$AH = e);
    else {
      const c = e;
      let a, d;
      for (e = o[0], a = 0; a < o.length - 1; a++) d = L(this, c[r + a], t, a), d === U && (d = this._$AH[a]), n ||= !j(d) || d !== this._$AH[a], d === f ? e = f : e !== f && (e += (d ?? "") + o[a + 1]), this._$AH[a] = d;
    }
    n && !i && this.j(e);
  }
  j(e) {
    e === f ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, e ?? "");
  }
}
class ir extends ee {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(e) {
    this.element[this.name] = e === f ? void 0 : e;
  }
}
class or extends ee {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(e) {
    this.element.toggleAttribute(this.name, !!e && e !== f);
  }
}
class nr extends ee {
  constructor(e, t, r, i, o) {
    super(e, t, r, i, o), this.type = 5;
  }
  _$AI(e, t = this) {
    if ((e = L(this, e, t, 0) ?? f) === U) return;
    const r = this._$AH, i = e === f && r !== f || e.capture !== r.capture || e.once !== r.once || e.passive !== r.passive, o = e !== f && (r === f || i);
    i && this.element.removeEventListener(this.name, this, r), o && this.element.addEventListener(this.name, this, e), this._$AH = e;
  }
  handleEvent(e) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, e) : this._$AH.handleEvent(e);
  }
}
class ar {
  constructor(e, t, r) {
    this.element = e, this.type = 6, this._$AN = void 0, this._$AM = t, this.options = r;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(e) {
    L(this, e);
  }
}
const lr = me.litHtmlPolyfillSupport;
lr?.(H, V), (me.litHtmlVersions ??= []).push("3.3.3");
const cr = (s, e, t) => {
  const r = t?.renderBefore ?? e;
  let i = r._$litPart$;
  if (i === void 0) {
    const o = t?.renderBefore ?? null;
    r._$litPart$ = i = new V(e.insertBefore(D(), o), o, void 0, t ?? {});
  }
  return i._$AI(s), i;
};
const _e = globalThis;
class M extends N {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const e = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= e.firstChild, e;
  }
  update(e) {
    const t = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(e), this._$Do = cr(t, this.renderRoot, this.renderOptions);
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
M._$litElement$ = !0, M.finalized = !0, _e.litElementHydrateSupport?.({ LitElement: M });
const dr = _e.litElementPolyfillSupport;
dr?.({ LitElement: M });
(_e.litElementVersions ??= []).push("4.2.2");
function S(s) {
  return customElements.get(s) !== void 0;
}
const ur = J`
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
function O(s) {
  return s === void 0 ? f : u`<div class="field-error" role="alert">${s}</div>`;
}
function hr(s) {
  const { hass: e, key: t, label: r, helper: i, disabled: o, error: n, value: c, min: a, max: d, step: h, unit: p, onChange: g } = s;
  if (S("ha-selector")) {
    const m = he({ type: "number", min: a, max: d, step: h, ...p === void 0 ? {} : { unit: p } });
    return u`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${m}
        .value=${c}
        .label=${r}
        .helper=${i}
        .disabled=${o}
        .required=${!0}
        @value-changed=${(v) => g(De(v.detail?.value))}
      ></ha-selector>
      ${O(n)}
    </div>`;
  }
  return u`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}${p === void 0 ? "" : ` (${p})`}</label>
    <input
      class="plain-input"
      id=${t}
      type="number"
      min=${a}
      max=${d}
      step=${h}
      .value=${c === void 0 ? "" : String(c)}
      ?disabled=${o}
      @change=${(m) => g(De(m.target.value))}
    />
    ${i === void 0 ? f : u`<div class="helper">${i}</div>`} ${O(n)}
  </div>`;
}
function De(s) {
  if (typeof s == "number")
    return Number.isFinite(s) ? s : void 0;
  if (typeof s == "string" && s.trim() !== "") {
    const e = Number(s.replace(",", "."));
    return Number.isFinite(e) ? e : void 0;
  }
}
function pr(s) {
  const { hass: e, key: t, label: r, helper: i, disabled: o, error: n, value: c, maxLength: a, onInput: d } = s;
  return S("ha-selector") ? u`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${he({ type: "text" })}
        .value=${c}
        .label=${r}
        .helper=${i}
        .disabled=${o}
        .required=${!0}
        @value-changed=${(h) => d(String(h.detail?.value ?? ""))}
      ></ha-selector>
      ${O(n)}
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
      ?disabled=${o}
      @input=${(h) => d(h.target.value)}
    />
    ${i === void 0 ? f : u`<div class="helper">${i}</div>`} ${O(n)}
  </div>`;
}
function fr(s) {
  const { hass: e, key: t, label: r, helper: i, disabled: o, error: n, value: c, onChange: a } = s;
  if (S("ha-selector")) {
    const d = he({ type: "select", options: s.options, mode: "list" });
    return u`<div class="field" data-key=${t}>
      <ha-selector
        .hass=${e}
        .selector=${d}
        .value=${c}
        .label=${r}
        .helper=${i}
        .disabled=${o}
        .required=${!0}
        @value-changed=${(h) => {
      const p = h.detail?.value;
      typeof p == "string" && p !== "" && a(p);
    }}
      ></ha-selector>
      ${O(n)}
    </div>`;
  }
  return u`<div class="field" data-key=${t}>
    <label class="plain-label" for=${t}>${r}</label>
    <select
      class="plain-input"
      id=${t}
      ?disabled=${o}
      @change=${(d) => a(d.target.value)}
    >
      ${s.options.map(
    (d) => u`<option value=${d.value} ?selected=${d.value === c}>${d.label}</option>`
  )}
    </select>
    ${i === void 0 ? f : u`<div class="helper">${i}</div>`} ${O(n)}
  </div>`;
}
function ce(s) {
  const { key: e, label: t, helper: r, disabled: i, error: o, checked: n, onChange: c } = s, a = S("ha-switch") ? u`<ha-switch
        .checked=${n}
        .disabled=${i}
        aria-label=${t}
        @change=${(d) => c(d.target.checked)}
      ></ha-switch>` : u`<input
        type="checkbox"
        aria-label=${t}
        .checked=${n}
        ?disabled=${i}
        @change=${(d) => c(d.target.checked)}
      />`;
  return u`<div class="switch-row" data-key=${e}>
      <div>
        <div class="label">${t}</div>
        ${r === void 0 ? f : u`<div class="helper">${r}</div>`}
      </div>
      ${a}
    </div>
    ${O(o)}`;
}
function G(s, e, t = {}) {
  const r = t.disabled ?? !1, i = t.className ?? "";
  return S("ha-button") ? u`<ha-button
      class=${i}
      appearance=${t.primary === !0 ? "filled" : "plain"}
      .disabled=${r}
      @click=${e}
      >${s}</ha-button
    >` : u`<button class="plain ${t.primary === !0 ? "primary" : ""} ${i}" ?disabled=${r} @click=${e}>
    ${s}
  </button>`;
}
function k(s, e) {
  return S("ha-alert") ? u`<ha-alert alert-type=${s}>${e}</ha-alert>` : u`<div class="plain-alert ${s}" role=${s === "error" ? "alert" : "status"}>${e}</div>`;
}
const ot = "curve_enabled", nt = "curve_use_central", je = "curve_calculated_setpoint";
function X(s, e, t) {
  try {
    return Lt(s, e).byKey[t];
  } catch {
    return;
  }
}
function de(s, e, t) {
  const r = X(s, e, t);
  return r === void 0 ? void 0 : s.states[r]?.state;
}
function mr(s, e) {
  return X(s, e, ot) !== void 0;
}
function gr(s, e) {
  try {
    const t = de(s, e, ot);
    return t === void 0 ? void 0 : t === "off" ? { kind: "off" } : de(s, e, nt) === "on" ? { kind: "inherited" } : { kind: "complete" };
  } catch {
    return;
  }
}
function _r(s) {
  const e = s.entities;
  if (e === void 0)
    return "";
  const t = [];
  for (const r of Object.values(e)) {
    if (r.platform !== F)
      continue;
    const i = s.states[r.entity_id];
    t.push(`${r.entity_id}=${i?.state ?? ""}@${i?.last_updated ?? ""}`);
  }
  return t.sort().join("|");
}
const ve = {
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
  "curve_type.logistic": "S curve (original function)",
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
  "chart.marker": "{name}: gap {gap} °C → shift {offset} °C",
  "chart.marker_no_value": "{name}: gap {gap} °C → no value",
  "chart.gap_help": "Gap = setpoint − outdoor temperature when heating, outdoor temperature − setpoint when cooling.",
  "chart.loading": "Loading the curve…",
  "chart.stale": "The curve shown is the last valid one.",
  // Situation actuelle
  "now.title": "Now",
  "now.flow": "Setpoint {setpoint} °C, outdoor {outdoor} °C → gap {gap} °C → shift {offset} °C → sent {sent} °C",
  "now.sent": "Sent to the air conditioner: {value} °C",
  "now.held": "Kept by the rounding hysteresis.",
  "now.outdoor_forced": "Outdoor temperature imposed in the plugin options.",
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
  // Widget
  "widget.title": "Setpoint curve",
  "widget.sent": "Sent {value} °C",
  "widget.detail": "Gap {gap} °C · shift {offset} °C",
  "widget.central": "Central settings",
  "widget.own": "Own settings"
}, vr = {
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
  "curve_type.logistic": "Courbe en S (fonction d'origine)",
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
  "chart.marker": "{name} : écart {gap} °C → décalage {offset} °C",
  "chart.marker_no_value": "{name} : écart {gap} °C → pas de valeur",
  "chart.gap_help": "Écart = consigne − température extérieure en chauffage, température extérieure − consigne en clim.",
  "chart.loading": "Chargement de la courbe…",
  "chart.stale": "La courbe affichée est la dernière valide.",
  "now.title": "En ce moment",
  "now.flow": "Consigne {setpoint} °C, extérieur {outdoor} °C → écart {gap} °C → décalage {offset} °C → envoyé {sent} °C",
  "now.sent": "Envoyé au climatiseur : {value} °C",
  "now.held": "Gardé par l'hystérésis d'arrondi.",
  "now.outdoor_forced": "Température extérieure imposée dans les options du plugin.",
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
  "widget.title": "Courbe de consigne",
  "widget.sent": "Envoyé {value} °C",
  "widget.detail": "Écart {gap} °C · décalage {offset} °C",
  "widget.central": "Réglages centraux",
  "widget.own": "Réglages propres"
}, at = Rt(ve, { fr: vr }), l = at.t;
function br(s) {
  return s in ve ? s : void 0;
}
function A(s, e) {
  return s in ve ? s : e;
}
const $r = [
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
function lt(s, e, t) {
  return t !== void 0 && s.use_central === !0 && e.use_central === !1 ? { ...t, enabled: s.enabled, use_central: !1 } : s;
}
function yr(s, e, t) {
  return { ...lt(s, e, t), ...e };
}
function xr(s, e, t, r) {
  const i = { ...e, ...t };
  if (ct(s, i))
    for (const n of $r)
      delete i[n];
  const o = lt(s, i, r);
  for (const [n, c] of Object.entries(i))
    n !== "use_central" && o[n] === c && delete i[n];
  return i.use_central === s.use_central && delete i.use_central, i;
}
function ct(s, e) {
  return (e.use_central ?? s.use_central) === !0;
}
function W(s, e, t = 2) {
  if (!Number.isFinite(s))
    return "—";
  try {
    return new Intl.NumberFormat(e || "en", { maximumFractionDigits: t }).format(s);
  } catch {
    return String(Math.round(s * 10 ** t) / 10 ** t);
  }
}
function He(s, e) {
  if (!(e > 0))
    return s;
  const t = Math.max(0, Math.ceil(-Math.log10(e)) + 1);
  return Number((Math.round(s / e) * e).toFixed(t));
}
function wr(s, e) {
  const t = {};
  for (const [r, i] of Object.entries(s))
    typeof i == "number" ? t[r] = r === "position" ? i : W(i, e) : typeof i == "string" && (t[r] = i);
  return t;
}
function Ve(s, e) {
  const t = wr(s.details, e);
  return s.code.startsWith("curve_formula_") ? Sr(s.code.slice(14), t) : l(A(`error.${s.code}`, "error.unknown"), t);
}
function Sr(s, e) {
  const t = { position: "?", text: "", ...e };
  return l(A(`error.formula.${s}`, "error.formula.unknown"), t);
}
function Ar(s, e) {
  return l("warning.formula", {
    gap: W(s.gap, e),
    reason: l(A(`error.formula.${s.code}`, "error.formula.unknown"))
  });
}
function Cr(s) {
  return l(A(`error.${s}`, "error.connection"));
}
function dt(s) {
  return l(typeof s == "string" ? A(`status.${s}`, "status.unknown") : "status.unknown");
}
const kr = 250, Er = 400, Tr = 2500, Mr = [
  { key: "example.line", formula: "2 - 0.1 * x" },
  { key: "example.clamp", formula: "clamp(3 - 0.12 * x, 0.5, 2.5)" },
  { key: "example.sigmoid", formula: "3 * sigmoid((8 - x) / 3)" },
  { key: "example.steps", formula: "si(x < 5, 2, 2 - 0.15 * (x - 5))" },
  { key: "example.exp", formula: "2 * exp(-x / 12)" }
], ut = {
  max_offset: "field.max_offset.label",
  hysteresis: "field.hysteresis.label",
  indoor_gain: "field.indoor_gain.label",
  factor_min: "field.factor_min.label",
  factor_max: "field.factor_max.label"
};
function Pr(s) {
  const e = /^(gap|offset)_([12])$/.exec(s);
  if (e !== null)
    return l("summary.item", {
      label: l(e[2] === "1" ? "field.point_1" : "field.point_2"),
      value: l(e[1] === "gap" ? "field.gap.label" : "field.offset.label")
    });
  const r = {
    ...ut,
    curve_type: "field.curve_type.label",
    formula: "field.formula.label",
    indoor_enabled: "field.indoor_enabled.label",
    enabled: "field.enabled.label",
    use_central: "field.use_central.label"
  }[s];
  return r === void 0 ? void 0 : l(r);
}
const Or = { min: -1e3, max: 1e3, step: 0.05, unit: null };
class ue extends M {
  constructor() {
    super(), this._signature = "", this._previewRequest = 0, this._loadRequest = 0, this.hass = void 0, this.narrow = !1, this.values = {}, this.errors = {}, this.draft = void 0, this._snapshot = void 0, this._changes = {}, this._preview = void 0, this._previewProblem = void 0, this._loadError = void 0, this._saving = !1, this._saveProblem = void 0, this._saved = !1, this._empty = /* @__PURE__ */ new Set();
  }
  static {
    this.styles = [
      ur,
      J`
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
    const t = _r(this.hass);
    if (e.get("hass") === void 0) {
      this._signature = t, this._load();
      return;
    }
    t !== this._signature && (this._signature = t, clearTimeout(this._reloadTimer), this._reloadTimer = setTimeout(() => {
      this._load();
    }, Er));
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
      const r = await jt(e);
      if (t !== this._loadRequest)
        return;
      this._snapshot = r, this._loadError = void 0, this._requestPreview();
    } catch (r) {
      t === this._loadRequest && (this._loadError = oe(r));
    }
  }
  // --- valeurs -------------------------------------------------------------
  get language() {
    return this.hass?.locale?.language ?? this.hass?.language ?? "en";
  }
  format(e, t = 2) {
    return typeof e == "number" ? W(e, this.language, t) : "—";
  }
  /** Les réglages centraux, pour un thermostat qui cesse de les suivre. */
  centralFor(e) {
    return this.target === Ye ? void 0 : e.central;
  }
  /** Les valeurs affichées : enregistrées, avec le brouillon par-dessus. */
  edited(e, t) {
    return yr(t, this._changes, this.centralFor(e));
  }
  /** L'utilisateur peut-il modifier ? Les administrateurs seulement (comme la commande « save »). */
  get canEdit() {
    return this.hass?.user?.is_admin !== !1;
  }
  limit(e, t) {
    return e.limits[t] ?? Or;
  }
  // --- brouillon -----------------------------------------------------------
  /** Ajoute des modifications au brouillon, puis recalcule le graphique. */
  propose(e) {
    const t = this._snapshot, r = t === void 0 ? void 0 : this.savedValues(t);
    if (t === void 0 || r === void 0)
      return;
    this._changes = xr(r, this._changes, e, this.centralFor(t)), this._saveProblem = void 0, this._saved = !1;
    const i = this.shownFields(this.edited(t, r));
    [...this._empty].some((o) => !i.has(o)) && (this._empty = new Set([...this._empty].filter((o) => i.has(o)))), this._schedulePreview();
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
    clearTimeout(this._previewTimer), this._previewTimer = setTimeout(() => this._requestPreview(), kr);
  }
  /** Demande au plugin la courbe du brouillon. */
  _requestPreview() {
    const e = this.hass;
    if (e === void 0)
      return;
    clearTimeout(this._previewTimer);
    const t = ++this._previewRequest;
    Ze(e, this.target, this._changes).then(
      (r) => {
        t === this._previewRequest && (Xe(r) ? (this._preview = r, this._previewProblem = void 0, this._dropDiscardedFormula(r)) : this._previewProblem = r.error);
      },
      (r) => {
        t === this._previewRequest && (this._previewProblem = { code: oe(r), field: null, details: {} });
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
        const t = await Ht(e, this.target, this._changes);
        t.ok ? (this._snapshot = t.snapshot, this._changes = {}, this._saved = !0, clearTimeout(this._savedTimer), this._savedTimer = setTimeout(() => this._saved = !1, Tr), this._requestPreview()) : this._saveProblem = t.error;
      } catch (t) {
        this._saveProblem = { code: oe(t), field: null, details: {} };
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
    return e === void 0 ? u`` : this._frame(this._renderInside(e));
  }
  _renderInside(e) {
    const t = this._snapshot;
    if (t === void 0)
      return this._loadError !== void 0 ? u`<div class="card-content">
          ${k("error", Cr(this._loadError))} ${G(l("action.retry"), () => {
        this._load();
      })}
        </div>` : u`<div class="card-content"><p class="intro">${l("chart.loading")}</p></div>`;
    const r = this.savedValues(t);
    return r === void 0 ? u`<div class="card-content">${k("warning", l("error.not_found"))}</div>` : u`<div class="card-content">${this.renderContent(e, t, r)}</div>
      ${this._renderFooter()}`;
  }
  /** Le cadre de la carte : ha-card, ou un cadre simple. */
  _frame(e) {
    return S("ha-card") ? u`<ha-card .header=${this.cardTitle}>${e}</ha-card>` : u`<div class="card"><h2>${this.cardTitle}</h2>${e}</div>`;
  }
  /** Les boutons Annuler / Enregistrer, et les messages au-dessus. */
  _renderFooter() {
    if (!this.canEdit)
      return u`<div class="footer"><div class="read-only">${l("draft.read_only")}</div></div>`;
    const e = this._saveProblem, t = [
      this.dirty ? u`<div class="unsaved">${l("draft.unsaved")}</div>` : f,
      this._saved ? u`<div class="saved" role="status">${l("draft.saved")}</div>` : f,
      e === void 0 ? f : k("error", this.labelledProblem(e))
    ], r = !this.dirty || this._saving || this._empty.size > 0;
    return u`<div class="footer">
      <div class="messages">${t}</div>
      <div class="card-actions">
        ${G(l("draft.discard"), () => this._discard(), { disabled: !this.dirty || this._saving, className: "discard" })}
        ${G(l(this._saving ? "draft.saving" : "draft.save"), () => {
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
      return this._problemTarget(t) === e ? Ve(t, this.language) : void 0;
  }
  /** Le texte d'un refus, précédé du nom du réglage quand il est connu. */
  labelledProblem(e) {
    const t = Ve(e, this.language), r = e.field === null ? void 0 : Pr(e.field);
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
      return f;
    const t = this._problemTarget(e);
    return t !== void 0 && this._currentShown().has(t) ? f : k("error", this.labelledProblem(e));
  }
  // --- le graphique ---------------------------------------------------------
  /** Le modèle du graphique : la courbe calculée et les points des réglages affichés. */
  chartModel(e) {
    const t = this._preview;
    if (t === void 0)
      return;
    const r = e.curve_type, i = [];
    if (r !== "formula")
      for (const n of [1, 2]) {
        const c = e[`gap_${n}`], a = e[`offset_${n}`];
        typeof c == "number" && typeof a == "number" && i.push([c, a]);
      }
    const o = e.max_offset;
    return {
      points: t.points,
      range: t.range,
      maxOffset: typeof o == "number" ? o : t.max_offset,
      handles: i,
      markers: t.markers
    };
  }
  renderChart(e, t, r) {
    const i = this.limit(e, "gap_1"), o = this.limit(e, "offset_1"), n = typeof t.max_offset == "number" ? t.max_offset : o.max, c = {
      gapMin: i.min,
      gapMax: i.max,
      offsetMax: Math.min(o.max, n),
      gapStep: i.step,
      offsetStep: o.step
    }, a = this._previewProblem === void 0 ? this._preview?.warning : void 0;
    return u`<div class="chart">
      <vtherm-setpoint-curve-chart
        .model=${this.chartModel(t)}
        .editable=${r}
        .limits=${c}
        .stale=${this._previewProblem !== void 0}
        .language=${this.language}
        @handle-change=${(d) => this._onHandle(d.detail)}
      ></vtherm-setpoint-curve-chart>
      <p class="gap-help">${l("chart.gap_help")}</p>
      ${a == null ? f : k("warning", Ar(a, this.language))}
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
  renderNumber(e, t, r, i, o, n, c) {
    const a = this.limit(t, i);
    return hr({
      hass: e,
      key: i,
      label: o,
      helper: c,
      disabled: !n,
      error: this.problemFor(i),
      value: this._numberValue(r, i),
      min: a.min,
      max: a.max,
      step: a.step,
      unit: a.unit ?? void 0,
      onChange: (d) => this.proposeNumber(i, d)
    });
  }
  /** Le graphique et tous les réglages communs (courbe, arrondi, correction intérieure). */
  renderEditor(e, t, r, i) {
    const o = r.curve_type;
    return u`
      ${this.renderChart(t, r, i && o !== "formula")} ${this.renderGeneralProblem()}
      <h3>${l("section.curve")}</h3>
      ${fr({
      hass: e,
      key: "curve_type",
      label: l("field.curve_type.label"),
      helper: typeof o == "string" ? l(A(`curve_type.${o}.helper`, "curve_type.line.helper")) : void 0,
      disabled: !i,
      error: this.problemFor("curve_type"),
      value: typeof o == "string" ? o : "line",
      options: (t.curve_types.length > 0 ? t.curve_types : Dt).map((n) => ({
        value: n,
        label: l(A(`curve_type.${n}`, "curve_type.line"))
      })),
      onChange: (n) => this.propose({ curve_type: n })
    })}
      ${o === "formula" ? this._renderFormula(e, t, r, i) : this._renderPoints(e, t, r, i)}
      ${this.renderNumber(e, t, r, "max_offset", l("field.max_offset.label"), i, l("field.max_offset.helper"))}

      <h3>${l("section.rounding")}</h3>
      ${this.renderNumber(e, t, r, "hysteresis", l("field.hysteresis.label"), i, l("field.hysteresis.helper"))}

      <h3>${l("section.indoor")}</h3>
      ${ce({
      key: "indoor_enabled",
      label: l("field.indoor_enabled.label"),
      helper: l("field.indoor_enabled.helper"),
      disabled: !i,
      error: this.problemFor("indoor_enabled"),
      checked: r.indoor_enabled === !0,
      onChange: (n) => this.propose({ indoor_enabled: n })
    })}
      ${r.indoor_enabled === !0 ? u`${["indoor_gain", "factor_min", "factor_max"].map(
      (n) => this.renderNumber(e, t, r, n, l(ut[n] ?? "field.indoor_gain.label"), i)
    )}` : f}
    `;
  }
  _renderPoints(e, t, r, i) {
    const o = this.problemFor("curve");
    return u`
      <div class="points">
        ${[1, 2].map(
      (n) => u`
            <div class="point-title">${l(n === 1 ? "field.point_1" : "field.point_2")}</div>
            ${this.renderNumber(e, t, r, `gap_${n}`, l("field.gap.label"), i)}
            ${this.renderNumber(e, t, r, `offset_${n}`, l("field.offset.label"), i)}
          `
    )}
      </div>
      ${o === void 0 ? f : k("error", o)} ${this._renderStoredFormula(r)}
    `;
  }
  /** La formule gardée pour plus tard, en grisé, quand un autre type de courbe est choisi. */
  _renderStoredFormula(e) {
    const t = e.formula;
    return typeof t != "string" || t.trim() === "" ? f : u`<p class="stored-formula">${l("field.formula.stored")} <code>${t}</code></p>`;
  }
  _renderFormula(e, t, r, i) {
    const o = typeof r.formula == "string" ? r.formula : "", n = this.problemFor("curve");
    return u`
      ${pr({
      hass: e,
      key: "formula",
      label: l("field.formula.label"),
      helper: l("field.formula.helper"),
      disabled: !i,
      error: this.problemFor("formula"),
      value: o,
      maxLength: t.formula_help.max_length,
      onInput: (c) => this.propose({ formula: c })
    })}
      ${n === void 0 ? f : k("error", n)} ${this._renderHelp(t, i)}
    `;
  }
  /** L'aide des formules : variable, opérations, fonctions et exemples. */
  _renderHelp(e, t) {
    const r = e.formula_help, i = u`<div class="help">
      <p>${l("help.variable")}</p>
      <p>${l("help.constants")}</p>
      <p>${l("help.operators")}</p>
      <strong>${l("help.functions")}</strong>
      <ul>
        ${r.functions.map((o) => {
      const n = br(`fn.${o.name}`);
      return u`<li><code>${n === void 0 ? o.signature : l(n)}</code></li>`;
    })}
      </ul>
      <strong>${l("help.examples")}</strong>
      <ul>
        ${Mr.map(
      (o) => u`<li class="example">
            <span>${l("summary.item", { label: l(o.key), value: "" })}<code>${o.formula}</code></span>
            ${t ? G(l("help.use"), () => this.propose({ formula: o.formula })) : f}
          </li>`
    )}
      </ul>
    </div>`;
    return S("ha-expansion-panel") ? u`<ha-expansion-panel outlined .header=${l("help.title")}>${i}</ha-expansion-panel>` : u`<details class="help"><summary>${l("help.title")}</summary>${i}</details>`;
  }
  // --- la situation actuelle d'un thermostat --------------------------------
  renderNow(e, t) {
    const r = e.thermostats[t]?.diagnostic;
    if (r === void 0)
      return f;
    const i = r.attributes, o = i.status, n = [];
    return o === "ok" ? (n.push(u`<div class="detail">
        ${l("now.flow", {
      setpoint: this.format(i.vtherm_setpoint),
      outdoor: this.format(i.outdoor_temperature),
      gap: this.format(i.gap),
      offset: this.format(i.offset),
      sent: this.format(r.value)
    })}
      </div>`), i.held_by_hysteresis === !0 && n.push(u`<div class="detail">${l("now.held")}</div>`), i.outdoor_source === "forced" && n.push(u`<div class="detail">${l("now.outdoor_forced")}</div>`)) : typeof r.value == "number" && n.push(u`<div class="detail">${l("now.sent", { value: this.format(r.value) })}</div>`), u`<div class="now">
      <div class="title">${l("now.title")} · ${dt(o)}</div>
      ${n}
    </div>`;
  }
}
function Nr(s, e) {
  const t = (o, n) => l("summary.item", { label: o, value: n }), r = [], i = s.curve_type;
  if (r.push(t(l("field.curve_type.label"), l(A(`curve_type.${String(i)}`, "curve_type.line")))), i === "formula")
    r.push(t(l("field.formula.label"), String(s.formula ?? "")));
  else
    for (const o of [1, 2])
      r.push(
        t(
          l(o === 1 ? "field.point_1" : "field.point_2"),
          l("summary.point", { gap: e(s[`gap_${o}`]), offset: e(s[`offset_${o}`]) })
        )
      );
  return r.push(t(l("field.max_offset.label"), `${e(s.max_offset)} °C`)), r.push(t(l("field.hysteresis.label"), `${e(s.hysteresis)} °C`)), r.push(
    t(
      l("section.indoor"),
      s.indoor_enabled === !0 ? l("summary.indoor", {
        gain: e(s.indoor_gain),
        min: e(s.factor_min),
        max: e(s.factor_max)
      }) : l("summary.off")
    )
  ), r;
}
class Rr extends ue {
  get target() {
    return Ye;
  }
  get cardTitle() {
    return l("central.title");
  }
  savedValues(e) {
    return e.central;
  }
  renderContent(e, t, r) {
    const i = Object.values(t.thermostats).filter((o) => o.settings.use_central).map((o) => o.name);
    return u`
      <p class="intro">${l("central.intro")}</p>
      <p class="intro">
        ${i.length === 0 ? l("central.no_followers") : l("central.followers", { count: i.length, names: i.join(", ") })}
      </p>
      ${this.renderEditor(e, t, this.edited(t, r), this.canEdit)}
    `;
  }
}
class Ur extends ue {
  static {
    this.properties = {
      ...ue.properties,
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
    const i = this.edited(t, r), o = this.canEdit, n = ct(r, this.changes);
    return u`
      ${this.renderNow(t, this.thermostatId)}
      ${ce({
      key: "enabled",
      label: l("field.enabled.label"),
      helper: l("field.enabled.helper"),
      disabled: !o,
      error: this.problemFor("enabled"),
      checked: i.enabled === !0,
      onChange: (c) => this.propose({ enabled: c })
    })}
      ${ce({
      key: "use_central",
      label: l("field.use_central.label"),
      helper: l("field.use_central.helper"),
      disabled: !o,
      error: this.problemFor("use_central"),
      checked: n,
      onChange: (c) => this.propose({ use_central: c })
    })}
      ${n ? this._renderInherited(t) : this.renderEditor(e, t, i, o)}
    `;
  }
  /** Le thermostat suit les réglages centraux : le graphique et un résumé, sans modification. */
  _renderInherited(e) {
    const t = Nr(e.central, (r) => this.format(r));
    return u`
      ${this.renderChart(e, e.central, !1)} ${this.renderGeneralProblem()}
      <p class="intro">${l("central.inherited")}</p>
      <ul class="summary">
        ${t.map((r) => u`<li>${r}</li>`)}
      </ul>
    `;
  }
}
const Lr = { width: 640, height: 280 }, qr = { width: 320, height: 110 }, zr = 260, Fr = 1e3;
function Ir(s, e) {
  const t = e ? qr : Lr;
  if (s === void 0 || !Number.isFinite(s) || s <= 0)
    return { ...t };
  const r = Math.round(Math.min(Fr, Math.max(zr, s)));
  return { width: r, height: e ? t.height : r < 500 ? 220 : t.height };
}
function We(s, e) {
  if (!(s > 0) || !(e > 0))
    return 1;
  const t = s / e, r = 10 ** Math.floor(Math.log10(t)), i = t / r;
  return (i <= 1 ? 1 : i <= 2 ? 2 : i <= 5 ? 5 : 10) * r;
}
function Ge(s, e, t) {
  const r = [];
  if (!(t > 0) || !(e >= s))
    return r;
  for (let i = Math.ceil(s / t) * t; i <= e + t * 1e-9 && (r.push(Number(i.toFixed(6))), !(r.length > 100)); i += t)
    ;
  return r;
}
function Be(s, e = !1, t) {
  const { width: r, height: i } = Ir(t, e), [o, n] = s.range[1] > s.range[0] ? s.range : [s.range[0], s.range[0] + 1], c = [
    ...s.points.map(([, m]) => m).filter((m) => m !== null),
    ...s.handles.map(([, m]) => m),
    ...s.markers.map((m) => m.offset).filter((m) => m !== null)
  ].filter((m) => Number.isFinite(m)), a = Math.max(0, ...c) || 1, d = s.maxOffset > 0 && s.maxOffset <= a * 1.5, h = d ? Math.max(s.maxOffset, a) * 1.1 : a * 1.2, p = We(h, e ? 2 : 4), g = Math.ceil(h / p - 1e-9) * p;
  return {
    width: r,
    height: i,
    left: e ? 26 : 46,
    right: r - (e ? 6 : 14),
    top: e ? 6 : 14,
    bottom: i - (e ? 18 : 40),
    xMin: o,
    xMax: n,
    yMax: g,
    // Environ une graduation tous les 70 pixels.
    xTicks: Ge(o, n, We(n - o, Math.max(3, Math.round(r / 70)))),
    yTicks: Ge(0, g, p),
    showMax: d
  };
}
function R(s, e) {
  return s.left + (e - s.xMin) / (s.xMax - s.xMin) * (s.right - s.left);
}
function E(s, e) {
  return s.bottom - e / s.yMax * (s.bottom - s.top);
}
function Dr(s, e, t) {
  const r = s.xMin + (e - s.left) / (s.right - s.left) * (s.xMax - s.xMin), i = (s.bottom - t) / (s.bottom - s.top) * s.yMax;
  return [r, i];
}
function jr(s, e) {
  const t = [];
  let r = [];
  for (const [i, o] of e) {
    if (o === null || !Number.isFinite(o)) {
      r.length > 0 && t.push(r.join(" ")), r = [];
      continue;
    }
    const n = R(s, i).toFixed(1), c = E(s, Math.min(o, s.yMax)).toFixed(1);
    r.push(`${r.length === 0 ? "M" : "L"}${n} ${c}`);
  }
  return r.length > 0 && t.push(r.join(" ")), t;
}
function B(s, e, t) {
  return Math.min(t, Math.max(e, s));
}
class Hr extends M {
  static {
    this.styles = J`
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
      stroke: var(--accent-color, var(--primary-color));
      stroke-dasharray: 3 3;
    }
    .marker {
      fill: var(--accent-color, var(--primary-color));
      stroke: var(--card-background-color, #fff);
      stroke-width: 2;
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
    .legend {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      font-size: 0.875rem;
      color: var(--secondary-text-color);
    }
    .legend li::before {
      content: "● ";
      color: var(--accent-color, var(--primary-color));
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
      _dragging: { state: !0 },
      _width: { state: !0 }
    };
  }
  constructor() {
    super(), this.model = void 0, this.editable = !1, this.compact = !1, this.stale = !1, this.limits = void 0, this.language = "", this._dragging = void 0, this._width = void 0;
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
    e.has("editable") && !this.editable && (this._dragging = void 0, this._frozen = void 0);
  }
  _format(e) {
    return W(e, this.language);
  }
  render() {
    const e = this.model;
    if (e === void 0)
      return u`<p class="note">${l("chart.loading")}</p>`;
    const t = this._frozen ?? Be(e, this.compact, this._width), r = [
      this.compact ? "compact" : "",
      this.stale ? "stale" : "",
      this.editable ? "editable" : "",
      this._dragging === void 0 ? "" : "dragging"
    ].join(" ");
    return u`
      <svg
        class=${r}
        viewBox="0 0 ${t.width} ${t.height}"
        role="group"
        aria-label=${l("chart.label")}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${this._onPointerUp}
      >
        ${this._renderAxes(t)} ${this._renderMax(t, e)}
        ${jr(t, e.points).map((i) => _`<path class="curve" d=${i}></path>`)}
        ${e.markers.map((i) => this._renderMarker(t, i))}
        ${e.handles.map((i, o) => this._renderHandle(t, i, o))}
      </svg>
      ${this.compact ? f : this._renderLegend(t, e)}
    `;
  }
  _renderAxes(e) {
    const t = this.compact;
    return _`
      ${e.yTicks.map(
      (r) => _`
          <line class="grid" x1=${e.left} x2=${e.right} y1=${E(e, r)} y2=${E(e, r)}></line>
          <text class="label" x=${e.left - 6} y=${E(e, r) + 4} text-anchor="end">${this._format(r)}</text>`
    )}
      ${e.xTicks.map(
      (r) => _`
          <line class="grid" x1=${R(e, r)} x2=${R(e, r)} y1=${e.top} y2=${e.bottom}></line>
          <text class="label" x=${R(e, r)} y=${e.bottom + (t ? 13 : 16)} text-anchor="middle">${this._format(r)}</text>`
    )}
      <line class="axis" x1=${e.left} x2=${e.right} y1=${e.bottom} y2=${e.bottom}></line>
      <line class="axis" x1=${e.left} x2=${e.left} y1=${e.top} y2=${e.bottom}></line>
      ${t ? f : _`
            <text class="title" x=${(e.left + e.right) / 2} y=${e.height - 4} text-anchor="middle">${l("chart.axis.gap")}</text>
            <text class="title" transform="translate(12 ${(e.top + e.bottom) / 2}) rotate(-90)" text-anchor="middle">${l("chart.axis.offset")}</text>`}
    `;
  }
  _renderMax(e, t) {
    if (!e.showMax)
      return f;
    const r = E(e, t.maxOffset);
    return _`
      <line class="max" x1=${e.left} x2=${e.right} y1=${r} y2=${r}></line>
      ${this.compact ? f : _`<text class="label" x=${e.right - 4} y=${r - 5} text-anchor="end">${l("chart.max", { value: this._format(t.maxOffset) })}</text>`}
    `;
  }
  _renderMarker(e, t) {
    if (t.gap < e.xMin || t.gap > e.xMax)
      return f;
    const r = R(e, t.gap), i = t.offset;
    if (i === null)
      return _`<line class="marker-line" x1=${r} x2=${r} y1=${e.top} y2=${e.bottom}></line>`;
    const o = E(e, Math.min(i, e.yMax));
    return _`
      <line class="marker-line" x1=${r} x2=${r} y1=${o} y2=${e.bottom}></line>
      <circle class="marker" cx=${r} cy=${o} r=${this.compact ? 4 : 6}>
        <title>${this._markerText(t)}</title>
      </circle>
      ${// Sur un écran étroit, les noms se chevaucheraient : ils restent dans la légende.
    this.compact || e.width < 500 ? f : _`<text class="marker-name" x=${r + 9} y=${o - 9}>${t.name}</text>`}
    `;
  }
  _markerText(e) {
    const t = this._format(e.gap);
    return e.offset === null ? l("chart.marker_no_value", { name: e.name, gap: t }) : l("chart.marker", { name: e.name, gap: t, offset: this._format(e.offset) });
  }
  _renderHandle(e, [t, r], i) {
    const o = R(e, B(t, e.xMin, e.xMax)), n = E(e, B(r, 0, e.yMax)), c = l("chart.handle", { index: i + 1, gap: this._format(t), offset: this._format(r) }), a = this.editable ? _`<circle class="handle-zone" cx=${o} cy=${n} r="18" tabindex="0" role="button" aria-label=${c}
          @pointerdown=${(d) => this._onPointerDown(d, i)}
          @keydown=${(d) => this._onKey(d, i)}></circle>` : _`<circle class="handle-zone" cx=${o} cy=${n} r="10"><title>${c}</title></circle>`;
    return _`
      ${a}
      <circle class="handle" cx=${o} cy=${n} r=${this.compact ? 4 : 8}></circle>
      ${this.compact ? f : _`<text class="handle-number" x=${o} y=${n + 4} text-anchor="middle">${i + 1}</text>`}
    `;
  }
  _renderLegend(e, t) {
    return u`
      ${t.markers.length === 0 ? f : u`<ul class="legend">
            ${t.markers.map((r) => u`<li>${this._markerText(r)}</li>`)}
          </ul>`}
      ${!e.showMax && t.maxOffset > 0 ? u`<p class="note">${l("chart.max_outside", { value: this._format(t.maxOffset) })}</p>` : f}
      ${this.stale ? u`<p class="note">${l("chart.stale")}</p>` : f}
    `;
  }
  // --- déplacement des points ----------------------------------------------
  _onPointerDown(e, t) {
    if (!this.editable || this.model === void 0)
      return;
    e.preventDefault(), this._frozen = Be(this.model, this.compact, this._width), this._dragging = t;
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
      const [o, n] = Dr(r, i[0], i[1]);
      this._emit(t, o, n);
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
    const o = e.shiftKey ? 10 : 1, c = {
      ArrowLeft: [-i.gapStep * o, 0],
      ArrowRight: [i.gapStep * o, 0],
      ArrowUp: [0, i.offsetStep * o],
      ArrowDown: [0, -i.offsetStep * o]
    }[e.key];
    c !== void 0 && (e.preventDefault(), this._emit(t, r[0] + c[0], r[1] + c[1]));
  }
  /** Envoie le nouveau point, arrondi aux pas et gardé dans les bornes. */
  _emit(e, t, r) {
    const i = this.limits;
    if (i === void 0)
      return;
    const o = {
      index: e,
      gap: He(B(t, i.gapMin, i.gapMax), i.gapStep),
      offset: He(B(r, 0, i.offsetMax), i.offsetStep)
    };
    this.dispatchEvent(new CustomEvent("handle-change", { detail: o, bubbles: !0, composed: !0 }));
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
class Vr extends M {
  constructor() {
    super(), this._request = 0, this.hass = void 0, this.narrow = !1, this.thermostatId = "", this._preview = void 0;
  }
  static {
    this.styles = J`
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
    const r = X(t, this.thermostatId, je), i = r === void 0 ? "" : `${t.states[r]?.last_updated ?? ""}`;
    i !== this._sensorStamp && (this._sensorStamp = i, this._load(t));
  }
  _load(e) {
    const t = ++this._request;
    Ze(e, this.thermostatId, {}).then(
      (r) => {
        t === this._request && Xe(r) && (this._preview = r);
      },
      () => {
      }
    );
  }
  _format(e) {
    const t = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    return typeof e == "number" ? W(e, t) : "—";
  }
  render() {
    const e = this.hass;
    if (e === void 0)
      return u``;
    const t = X(e, this.thermostatId, je), r = t === void 0 ? void 0 : e.states[t], i = r?.attributes ?? {}, o = i.status, n = r === void 0 ? Number.NaN : Number(r.state), c = de(e, this.thermostatId, nt) === "on", a = this._preview, d = a === void 0 ? void 0 : {
      points: a.points,
      range: a.range,
      maxOffset: a.max_offset,
      handles: [],
      markers: a.markers
    }, h = e.locale?.language ?? e.language;
    return u`
      <div class="head">
        <span class="title">${l("widget.title")}</span>
        <span class="source">${l(c ? "widget.central" : "widget.own")}</span>
      </div>
      ${Number.isFinite(n) ? u`<div class="value">${l("widget.sent", { value: this._format(n) })}</div>` : f}
      ${o === "ok" ? u`<div class="detail">
            ${l("widget.detail", { gap: this._format(i.gap), offset: this._format(i.offset) })}
          </div>` : u`<div class="status">${dt(o)}</div>`}
      ${d === void 0 ? f : u`<vtherm-setpoint-curve-chart compact .model=${d} .language=${h}></vtherm-setpoint-curve-chart>`}
    `;
  }
}
const ht = "vtherm-setpoint-curve-central", pt = "vtherm-setpoint-curve-config", ft = "vtherm-setpoint-curve-widget", Wr = "vtherm-setpoint-curve-chart";
function te(s, e) {
  customElements.get(s) === void 0 && customElements.define(s, e);
}
te(Wr, Hr);
te(ht, Rr);
te(pt, Ur);
te(ft, Vr);
function Ke({ hass: s, thermostatId: e, thermostatType: t }) {
  return t === "over_climate" && mr(s, e);
}
const Gr = {
  id: F,
  translations: at,
  contributions: {
    general_config: [
      {
        id: `${F}.general.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: ht,
        placement: { after: "core_heating_failure.general.main" },
        on_missing: "last",
        group: ke.features,
        save_actions: "component"
      }
    ],
    thermostat_config: [
      {
        id: `${F}.tab.main`,
        title: "contribution.title",
        icon: "mdi:chart-bell-curve-cumulative",
        component: pt,
        placement: { after: "core_auto_start_stop.tab.main" },
        on_missing: "last",
        group: ke.features,
        save_actions: "component",
        visible: Ke,
        status: ({ hass: s, thermostatId: e }) => gr(s, e)
      }
    ],
    thermostat_widget: [
      {
        id: `${F}.widget.main`,
        component: ft,
        size: { columns: 1, rows: 2 },
        placement: { after: "core_auto_start_stop.widget.auto_start_stop" },
        on_missing: "last",
        visible: Ke
      }
    ]
  }
};
Mt(Gr);
export {
  ht as TAG_CENTRAL,
  Wr as TAG_CHART,
  pt as TAG_THERMOSTAT,
  ft as TAG_WIDGET,
  Gr as definition
};
