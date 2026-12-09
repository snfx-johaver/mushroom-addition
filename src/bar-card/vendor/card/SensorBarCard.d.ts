import type { HomeAssistant } from "../../../types";

export class SensorBarCard extends HTMLElement {
  static getConfigElement(): Promise<HTMLElement>;
  setConfig(config: Record<string, unknown>): void;
  set hass(value: HomeAssistant | undefined);
  getCardSize(): number;
}
