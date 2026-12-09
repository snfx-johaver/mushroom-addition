import type { HomeAssistant } from "../../../types";

export function supportsSensorBarFeature(
  hass: HomeAssistant,
  context: { entity_id?: string; area_id?: string },
): boolean;

export class SensorBarCardPlusFeature extends HTMLElement {
  static getStubConfig(): Record<string, unknown>;
  static getConfigElement(): Promise<HTMLElement>;
  setConfig(config: Record<string, unknown>): void;
  set hass(value: HomeAssistant | undefined);
  set context(value: { entity_id?: string; area_id?: string } | undefined);
  set color(value: string | undefined);
  set position(value: string | undefined);
}
