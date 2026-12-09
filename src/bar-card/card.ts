import { css, html, nothing, type CSSResultGroup, type TemplateResult } from "lit";
import { MushroomAdditionCard } from "../card";
import { getCatalogItem } from "../catalog";
import { displayName } from "../helpers";
import { renderAutomaticPresentation, type RenderContext } from "../renderers";
import type { AdditionConfig, CatalogItem, HomeAssistant } from "../types";

export const BAR_CARD_TAG = "mushroom-addition-bar-card";
export const BAR_CARD_FEATURE_TAG = "mushroom-addition-bar-card-feature";
const BAR_CARD_EDITOR_TAG = "mushroom-addition-bar-card-editor";
const BAR_CARD_RUNTIME_TAG = "mushroom-addition-bar-card-runtime";
const BAR_CARD_RUNTIME_INNER_TAG = "mushroom-addition-bar-card-upstream-runtime";
const BAR_CARD_FEATURE_INNER_TAG = "mushroom-addition-bar-card-upstream-feature";
const BAR_CARD_CONTROLS_TAG = "mushroom-addition-bar-card-controls";
const BAR_CARD_FEATURE_CONTROLS_TAG = "mushroom-addition-bar-card-feature-controls";

type BarFeatureContext = { entity_id?: string; area_id?: string };
type BarFeatureDefinition = {
  type: string;
  name: string;
  isSupported: (hass: HomeAssistant, context: BarFeatureContext) => boolean;
  configurable: boolean;
};
type BarRuntimeElement = HTMLElement & {
  hass?: HomeAssistant;
  setConfig(config: Record<string, unknown>): void;
  getCardSize(): number;
};
type BarFeatureElement = HTMLElement & {
  hass?: HomeAssistant;
  context?: BarFeatureContext;
  color?: string;
  position?: string;
  setConfig(config: Record<string, unknown>): void;
};
type BarCardEditorElement = HTMLElement & {
  hass?: HomeAssistant;
  setConfig(config: AdditionConfig): void;
};

declare global {
  interface Window {
    customCardFeatures?: BarFeatureDefinition[];
  }
}

const descriptor: CatalogItem = (() => {
  const item = getCatalogItem(BAR_CARD_TAG);
  if (!item) throw new Error("Missing Bar Card catalog entry.");
  return item;
})();

let runtimePromise: Promise<void> | undefined;
let featurePromise: Promise<void> | undefined;

const ensureRuntimeLoaded = (): Promise<void> => {
  if (!runtimePromise) {
    runtimePromise = import("./vendor/card/SensorBarCard.js")
      .then(({ SensorBarCard }) => {
        const registered = customElements.get(BAR_CARD_RUNTIME_INNER_TAG);
        if (registered && registered !== SensorBarCard) {
          throw new Error("Bar Card runtime custom element is already registered.");
        }
        if (!registered) customElements.define(BAR_CARD_RUNTIME_INNER_TAG, SensorBarCard);
      })
      .catch((error: unknown) => {
        runtimePromise = undefined;
        throw new Error("Unable to load the Bar Card runtime.", { cause: error });
      });
  }
  return runtimePromise;
};

const ensureFeatureLoaded = (): Promise<void> => {
  if (!featurePromise) {
    featurePromise = import("./vendor/feature/SensorBarCardPlusFeature.js")
      .then(({ SensorBarCardPlusFeature }) => {
        const registered = customElements.get(BAR_CARD_FEATURE_INNER_TAG);
        if (registered && registered !== SensorBarCardPlusFeature) {
          throw new Error("Bar Card feature custom element is already registered.");
        }
        if (!registered) customElements.define(BAR_CARD_FEATURE_INNER_TAG, SensorBarCardPlusFeature);
      })
      .catch((error: unknown) => {
        featurePromise = undefined;
        throw new Error("Unable to load the Bar Card Tile feature.", { cause: error });
      });
  }
  return featurePromise;
};

class BarCardRuntimeHost extends HTMLElement {
  private readonly runtimeContainer: HTMLDivElement;
  private runtime?: BarRuntimeElement;
  private _hass?: HomeAssistant;
  private config?: Record<string, unknown>;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = "<style>:host{display:block;min-width:0}.runtime{min-width:0}</style><div class=\"runtime\"></div>";
    this.runtimeContainer = root.querySelector(".runtime") as HTMLDivElement;
  }

  public setConfig(config: Record<string, unknown>): void {
    this.config = config;
    if (this.runtime) this.runtime.setConfig(config);
  }

  public set hass(value: HomeAssistant | undefined) {
    this._hass = value;
    if (this.runtime) this.runtime.hass = value;
  }

  public connectedCallback(): void {
    void this.mountRuntime();
  }

  public getCardSize(): number {
    return this.runtime?.getCardSize() ?? 2;
  }

  private async mountRuntime(): Promise<void> {
    try {
      await ensureRuntimeLoaded();
      if (!this.isConnected || this.runtime) return;
      this.runtime = document.createElement(BAR_CARD_RUNTIME_INNER_TAG) as BarRuntimeElement;
      this.runtimeContainer.replaceChildren(this.runtime);
      this.runtime.hass = this._hass;
      if (this.config) this.runtime.setConfig(this.config);
    } catch (error) {
      console.error("Mushroom Addition: unable to load Bar Card runtime", error);
      this.runtimeContainer.textContent = "Unable to load Bar Card. Check the browser console for details.";
    }
  }

}

class BarCardFeatureHost extends HTMLElement {
  private feature?: BarFeatureElement;
  private _hass?: HomeAssistant;
  private _context?: BarFeatureContext;
  private _color?: string;
  private _position?: string;
  private config?: Record<string, unknown>;

  public static getStubConfig(): Record<string, unknown> {
    return { type: `custom:${BAR_CARD_FEATURE_TAG}` };
  }

  public static async getConfigElement(): Promise<HTMLElement> {
    const { createConfigEditor } = await import("./vendor/editor-loader.js");
    return createConfigEditor(BAR_CARD_FEATURE_CONTROLS_TAG);
  }

  public setConfig(config: Record<string, unknown>): void {
    this.config = config;
    if (this.feature) this.feature.setConfig(config);
  }

  public set hass(value: HomeAssistant | undefined) {
    this._hass = value;
    if (this.feature) this.feature.hass = value;
  }

  public set context(value: BarFeatureContext | undefined) {
    this._context = value;
    if (this.feature) this.feature.context = value;
  }

  public set color(value: string | undefined) {
    this._color = value;
    if (this.feature) this.feature.color = value;
  }

  public set position(value: string | undefined) {
    this._position = value;
    if (this.feature) this.feature.position = value;
  }

  public connectedCallback(): void {
    void this.mountFeature();
  }

  private async mountFeature(): Promise<void> {
    try {
      await ensureFeatureLoaded();
      if (!this.isConnected || this.feature) return;
      this.feature = document.createElement(BAR_CARD_FEATURE_INNER_TAG) as BarFeatureElement;
      this.replaceChildren(this.feature);
      this.feature.hass = this._hass;
      this.feature.context = this._context;
      this.feature.color = this._color;
      this.feature.position = this._position;
      if (this.config) this.feature.setConfig(this.config);
    } catch (error) {
      console.error("Mushroom Addition: unable to load Bar Card Tile feature", error);
      this.textContent = "Unable to load the Bar Card Tile feature. Check the browser console for details.";
    }
  }

}

class MushroomBarCardEditor extends HTMLElement {
  private readonly commonEditor: BarCardEditorElement;
  private readonly controlsContainer: HTMLDivElement;
  private controls?: BarCardEditorElement;
  private _hass?: HomeAssistant;
  private config?: AdditionConfig;
  private controlsPromise?: Promise<void>;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `
      <style>
        :host{display:block}
        .editor-stack{display:grid;gap:12px}
        .feature-editor{display:block;margin-top:8px}
        .load-error{color:var(--error-color);padding:12px}
      </style>
      <div class="editor-stack">
        <mushroom-addition-editor></mushroom-addition-editor>
        <ha-expansion-panel>
          <div slot="header">Bar Card settings</div>
          <div class="feature-editor"></div>
        </ha-expansion-panel>
      </div>`;
    this.commonEditor = root.querySelector("mushroom-addition-editor") as BarCardEditorElement;
    this.controlsContainer = root.querySelector(".feature-editor") as HTMLDivElement;
    this.commonEditor.addEventListener("config-changed", this.onConfigChanged);
  }

  public set hass(value: HomeAssistant | undefined) {
    this._hass = value;
    this.commonEditor.hass = value;
    if (this.controls) this.controls.hass = value;
  }

  public setConfig(config: AdditionConfig): void {
    this.config = config;
    this.commonEditor.setConfig(config);
    if (this.controls) this.controls.setConfig(config);
  }

  public connectedCallback(): void {
    void this.loadControls();
  }

  private readonly onConfigChanged = (event: Event): void => {
    event.stopPropagation();
    const detail = (event as CustomEvent<{ config?: AdditionConfig }>).detail;
    if (!detail?.config) return;
    this.dispatchEvent(new CustomEvent("config-changed", {
      bubbles: true,
      composed: true,
      detail,
    }));
  };

  private async loadControls(): Promise<void> {
    if (!this.controlsPromise) {
      this.controlsPromise = (async () => {
        try {
          const { createConfigEditor } = await import("./vendor/editor-loader.js");
          this.controls = await createConfigEditor(BAR_CARD_CONTROLS_TAG) as BarCardEditorElement;
          this.controls.addEventListener("config-changed", this.onConfigChanged);
          this.controlsContainer.replaceChildren(this.controls);
          this.controls.hass = this._hass;
          if (this.config) this.controls.setConfig(this.config);
        } catch (error) {
          console.error("Mushroom Addition: unable to load Bar Card visual editor", error);
          const message = document.createElement("div");
          message.className = "load-error";
          message.setAttribute("role", "alert");
          message.textContent = "Unable to load Bar Card settings. Check the browser console for details.";
          this.controlsContainer.replaceChildren(message);
        }
      })();
    }
    await this.controlsPromise;
  }

}

if (!customElements.get(BAR_CARD_RUNTIME_TAG)) customElements.define(BAR_CARD_RUNTIME_TAG, BarCardRuntimeHost);
if (!customElements.get(BAR_CARD_FEATURE_TAG)) customElements.define(BAR_CARD_FEATURE_TAG, BarCardFeatureHost);
if (!customElements.get(BAR_CARD_EDITOR_TAG)) customElements.define(BAR_CARD_EDITOR_TAG, MushroomBarCardEditor);

export class MushroomBarCard extends MushroomAdditionCard {
  protected descriptor: CatalogItem = descriptor;
  private runtimeConfigSignature?: string;
  public static styles: CSSResultGroup = [
    MushroomAdditionCard.styles,
    css`
      .bar-card-shell { min-width: 0; padding: 12px; }
      .bar-card-heading { margin-bottom: 12px; }
      .bar-card-runtime { display: block; min-width: 0; }
      .bar-card-runtime > * { min-width: 0; }
    `,
  ];

  public static getStubConfig(hass?: HomeAssistant): AdditionConfig {
    const entity = Object.values(hass?.states ?? {}).find((state) =>
      state.entity_id.startsWith("sensor.")
      && state.state.trim() !== ""
      && state.state !== "unknown"
      && state.state !== "unavailable"
      && Number.isFinite(Number(state.state)),
    );

    return {
      type: `custom:${BAR_CARD_TAG}`,
      ...(entity ? { entity: entity.entity_id } : {}),
    };
  }

  public static async getConfigElement(): Promise<HTMLElement> {
    return document.createElement(BAR_CARD_EDITOR_TAG);
  }

  public getCardSize(): number {
    return this.renderRoot.querySelector<BarRuntimeElement>(BAR_CARD_RUNTIME_TAG)?.getCardSize() ?? 2;
  }

  protected render(): TemplateResult | typeof nothing {
    if (!this.config || !this.hass) {
      return this.config
        ? html`<ha-card><div class="preview">Mushroom Addition preview</div></ha-card>`
        : nothing;
    }

    const entity = this.config.entity ? this.hass.states[this.config.entity] : undefined;
    const presentation = { rendered: false };
    const context: RenderContext = {
      config: this.config,
      descriptor: this.descriptor,
      hass: this.hass,
      entity,
      presentation,
      actionSurface: (classes, content) => this.renderSharedSurface(classes, content),
      service: (domain, service, data) => void this.hass?.callService(domain, service, data),
    };

    return html`
      <ha-card class="mushroom-addition-card${this.config.card_shadow ? " card-shadow" : ""}">
        <div class="bar-card-shell">
          <div class="bar-card-heading">${renderAutomaticPresentation(context, {
            primary: displayName(this.config, entity, this.hass) || this.descriptor.name,
          })}</div>
          <mushroom-addition-bar-card-runtime
            class="bar-card-runtime"
            .hass=${this.hass}>
          </mushroom-addition-bar-card-runtime>
        </div>
      </ha-card>`;
  }

  protected updated(): void {
    super.updated();
    const runtime = this.renderRoot.querySelector<HTMLElement & {
      hass?: HomeAssistant;
      setConfig(config: Record<string, unknown>): void;
    }>(BAR_CARD_RUNTIME_TAG);
    if (!runtime || !this.config) return;
    runtime.hass = this.hass;
    const config = this.runtimeConfig(this.config);
    const signature = JSON.stringify(config);
    if (signature !== this.runtimeConfigSignature) {
      this.runtimeConfigSignature = signature;
      runtime.setConfig(config);
    }
  }

  private runtimeConfig(config: AdditionConfig): Record<string, unknown> {
    const barConfig: Record<string, unknown> = {
      ...config,
      type: `custom:${BAR_CARD_RUNTIME_INNER_TAG}`,
    };
    for (const key of [
      "name",
      "icon",
      "icon_type",
      "primary_info",
      "secondary_info",
      "secondary",
      "multiline_secondary",
      "fill_container",
      "card_shadow",
      "layout",
    ]) delete barConfig[key];
    return barConfig;
  }
}

export function registerBarCardFeature(): void {
  window.customCardFeatures ??= [];
  if (window.customCardFeatures.some((feature) => feature.type === BAR_CARD_FEATURE_TAG)) return;
  window.customCardFeatures.push({
    type: BAR_CARD_FEATURE_TAG,
    name: "Bar Card",
    isSupported: (_hass, context) =>
      typeof context?.entity_id === "string" && /^[a-z0-9_]+\.[a-z0-9_]+$/.test(context.entity_id.trim())
      || typeof context?.area_id === "string" && context.area_id.trim().length > 0,
    configurable: true,
  });
}
