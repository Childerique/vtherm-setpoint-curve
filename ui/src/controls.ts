/**
 * Les champs des écrans : ceux de Home Assistant, ou des champs simples.
 *
 * Dans Home Assistant, les écrans utilisent ses propres composants
 * (<ha-selector>, <ha-switch>, <ha-button>...) : même apparence et même thème
 * que le reste de l'interface. Ces composants sont chargés par Home Assistant ;
 * s'ils ne sont pas (encore) là, on dessine des champs HTML simples à la place,
 * pour que l'écran reste utilisable.
 */

import { selectorOf } from "@vtherm/dashboard-sdk";
import type { Hass } from "@vtherm/dashboard-sdk";
import { css, html, nothing } from "lit";
import type { TemplateResult } from "lit";

/** Le composant de Home Assistant est-il défini dans la page ? */
export function isDefined(tag: string): boolean {
  return customElements.get(tag) !== undefined;
}

/** Les styles des champs, à ajouter à ceux de l'écran. */
export const controlStyles = css`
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

interface Common {
  readonly hass: Hass;
  readonly key: string;
  readonly label: string;
  readonly helper?: string | undefined;
  readonly disabled: boolean;
  readonly error?: string | undefined;
}

function renderError(error: string | undefined): TemplateResult | typeof nothing {
  return error === undefined ? nothing : html`<div class="field-error" role="alert">${error}</div>`;
}

/** Un nombre. `onChange` reçoit undefined quand le champ est vidé. */
export function numberField(
  options: Common & {
    readonly value: number | undefined;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly unit?: string | undefined;
    readonly onChange: (value: number | undefined) => void;
  },
): TemplateResult {
  const { hass, key, label, helper, disabled, error, value, min, max, step, unit, onChange } = options;
  if (isDefined("ha-selector")) {
    const selector = selectorOf({ type: "number", key, min, max, step, ...(unit === undefined ? {} : { unit }) });
    return html`<div class="field" data-key=${key}>
      <ha-selector
        .hass=${hass}
        .selector=${selector}
        .value=${value}
        .label=${label}
        .helper=${helper}
        .disabled=${disabled}
        .required=${true}
        @value-changed=${(event: CustomEvent<{ value: unknown }>) => onChange(toNumber(event.detail?.value))}
      ></ha-selector>
      ${renderError(error)}
    </div>`;
  }
  return html`<div class="field" data-key=${key}>
    <label class="plain-label" for=${key}>${label}${unit === undefined ? "" : ` (${unit})`}</label>
    <input
      class="plain-input"
      id=${key}
      type="number"
      min=${min}
      max=${max}
      step=${step}
      .value=${value === undefined ? "" : String(value)}
      ?disabled=${disabled}
      @change=${(event: Event) => onChange(toNumber((event.target as HTMLInputElement).value))}
    />
    ${helper === undefined ? nothing : html`<div class="helper">${helper}</div>`} ${renderError(error)}
  </div>`;
}

/** Un nombre lu dans un champ : undefined s'il est vide ou illisible. */
export function toNumber(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(",", "."));
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

/** Un texte sur une ligne (la formule). */
export function textField(
  options: Common & { readonly value: string; readonly maxLength: number; readonly onInput: (value: string) => void },
): TemplateResult {
  const { hass, key, label, helper, disabled, error, value, maxLength, onInput } = options;
  if (isDefined("ha-selector")) {
    return html`<div class="field" data-key=${key}>
      <ha-selector
        .hass=${hass}
        .selector=${selectorOf({ type: "text", key })}
        .value=${value}
        .label=${label}
        .helper=${helper}
        .disabled=${disabled}
        .required=${true}
        @value-changed=${(event: CustomEvent<{ value: unknown }>) => onInput(String(event.detail?.value ?? ""))}
      ></ha-selector>
      ${renderError(error)}
    </div>`;
  }
  return html`<div class="field" data-key=${key}>
    <label class="plain-label" for=${key}>${label}</label>
    <input
      class="plain-input formula"
      id=${key}
      type="text"
      spellcheck="false"
      autocomplete="off"
      maxlength=${maxLength}
      .value=${value}
      ?disabled=${disabled}
      @input=${(event: Event) => onInput((event.target as HTMLInputElement).value)}
    />
    ${helper === undefined ? nothing : html`<div class="helper">${helper}</div>`} ${renderError(error)}
  </div>`;
}

/** Un choix dans une liste. */
export function selectField(
  options: Common & {
    readonly value: string;
    readonly options: readonly { readonly value: string; readonly label: string }[];
    readonly onChange: (value: string) => void;
  },
): TemplateResult {
  const { hass, key, label, helper, disabled, error, value, onChange } = options;
  if (isDefined("ha-selector")) {
    const selector = selectorOf({ type: "select", key, options: options.options, mode: "list" });
    return html`<div class="field" data-key=${key}>
      <ha-selector
        .hass=${hass}
        .selector=${selector}
        .value=${value}
        .label=${label}
        .helper=${helper}
        .disabled=${disabled}
        .required=${true}
        @value-changed=${(event: CustomEvent<{ value: unknown }>) => {
          const chosen = event.detail?.value;
          if (typeof chosen === "string" && chosen !== "") {
            onChange(chosen);
          }
        }}
      ></ha-selector>
      ${renderError(error)}
    </div>`;
  }
  return html`<div class="field" data-key=${key}>
    <label class="plain-label" for=${key}>${label}</label>
    <select
      class="plain-input"
      id=${key}
      ?disabled=${disabled}
      @change=${(event: Event) => onChange((event.target as HTMLSelectElement).value)}
    >
      ${options.options.map(
        (option) => html`<option value=${option.value} ?selected=${option.value === value}>${option.label}</option>`,
      )}
    </select>
    ${helper === undefined ? nothing : html`<div class="helper">${helper}</div>`} ${renderError(error)}
  </div>`;
}

/**
 * Une liste d'entités, choisies parmi certains types (domains : « number »,
 * « input_number »...). Avec Home Assistant : son sélecteur d'entités ; sinon
 * une case de texte, les identifiants séparés par des virgules.
 */
export function entityListField(
  options: Common & {
    readonly value: readonly string[];
    readonly domains: readonly string[];
    readonly onChange: (value: string[]) => void;
  },
): TemplateResult {
  const { hass, key, label, helper, disabled, error, value, domains, onChange } = options;
  if (isDefined("ha-selector")) {
    const selector = selectorOf({ type: "entity_list", key, domains, reorder: false });
    return html`<div class="field" data-key=${key}>
      <ha-selector
        .hass=${hass}
        .selector=${selector}
        .value=${[...value]}
        .label=${label}
        .helper=${helper}
        .disabled=${disabled}
        .required=${false}
        @value-changed=${(event: CustomEvent<{ value: unknown }>) => onChange(toList(event.detail?.value))}
      ></ha-selector>
      ${renderError(error)}
    </div>`;
  }
  return html`<div class="field" data-key=${key}>
    <label class="plain-label" for=${key}>${label}</label>
    <input
      class="plain-input"
      id=${key}
      type="text"
      spellcheck="false"
      autocomplete="off"
      placeholder=${domains.map((domain) => `${domain}.…`).join(", ")}
      .value=${value.join(", ")}
      ?disabled=${disabled}
      @change=${(event: Event) => onChange(toList((event.target as HTMLInputElement).value))}
    />
    ${helper === undefined ? nothing : html`<div class="helper">${helper}</div>`} ${renderError(error)}
  </div>`;
}

/**
 * Une liste d'identifiants d'entités : celle du sélecteur, ou un texte où ils
 * sont séparés par des virgules, des points-virgules ou des espaces. Les vides
 * sont retirés.
 */
export function toList(value: unknown): string[] {
  const items = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[\s,;]+/) : [];
  return items.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter((item) => item !== "");
}

/** Un interrupteur, avec son nom et son explication à gauche. */
export function switchField(
  options: Omit<Common, "hass"> & { readonly checked: boolean; readonly onChange: (value: boolean) => void },
): TemplateResult {
  const { key, label, helper, disabled, error, checked, onChange } = options;
  const control = isDefined("ha-switch")
    ? html`<ha-switch
        .checked=${checked}
        .disabled=${disabled}
        aria-label=${label}
        @change=${(event: Event) => onChange((event.target as HTMLInputElement).checked)}
      ></ha-switch>`
    : html`<input
        type="checkbox"
        aria-label=${label}
        .checked=${checked}
        ?disabled=${disabled}
        @change=${(event: Event) => onChange((event.target as HTMLInputElement).checked)}
      />`;
  return html`<div class="switch-row" data-key=${key}>
      <div>
        <div class="label">${label}</div>
        ${helper === undefined ? nothing : html`<div class="helper">${helper}</div>`}
      </div>
      ${control}
    </div>
    ${renderError(error)}`;
}

/**
 * Un interrupteur seul, sans texte autour (par exemple dans la ligne d'un
 * titre) : label est lu par les lecteurs d'écran et affiché au survol.
 */
export function inlineSwitch(
  options: Omit<Common, "hass" | "helper"> & { readonly checked: boolean; readonly onChange: (value: boolean) => void },
): TemplateResult {
  const { key, label, disabled, checked, onChange } = options;
  const control = isDefined("ha-switch")
    ? html`<ha-switch
        .checked=${checked}
        .disabled=${disabled}
        aria-label=${label}
        @change=${(event: Event) => onChange((event.target as HTMLInputElement).checked)}
      ></ha-switch>`
    : html`<input
        type="checkbox"
        aria-label=${label}
        .checked=${checked}
        ?disabled=${disabled}
        @change=${(event: Event) => onChange((event.target as HTMLInputElement).checked)}
      />`;
  return html`<span class="switch-inline" data-key=${key} title=${label}>${control}</span>`;
}

/** Un bouton. `primary` : le bouton principal (Enregistrer). */
export function button(
  label: string,
  onClick: () => void,
  options: { readonly disabled?: boolean; readonly primary?: boolean; readonly className?: string } = {},
): TemplateResult {
  const disabled = options.disabled ?? false;
  const className = options.className ?? "";
  if (isDefined("ha-button")) {
    return html`<ha-button
      class=${className}
      appearance=${options.primary === true ? "filled" : "plain"}
      .disabled=${disabled}
      @click=${onClick}
      >${label}</ha-button
    >`;
  }
  return html`<button class="plain ${options.primary === true ? "primary" : ""} ${className}" ?disabled=${disabled} @click=${onClick}>
    ${label}
  </button>`;
}

/** Un message encadré (erreur, avertissement, information). */
export function alert(type: "error" | "warning" | "info" | "success", content: unknown): TemplateResult {
  if (isDefined("ha-alert")) {
    return html`<ha-alert alert-type=${type}>${content}</ha-alert>`;
  }
  return html`<div class="plain-alert ${type}" role=${type === "error" ? "alert" : "status"}>${content}</div>`;
}
