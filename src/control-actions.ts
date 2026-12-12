import { nothing } from "lit";
import { AsyncDirective } from "lit/async-directive.js";
import { directive, PartType, type ElementPart, type PartInfo } from "lit/directive.js";
import { handleAction } from "./helpers";
import type { AdditionConfig } from "./types";

type Gesture = "tap" | "hold" | "double_tap";
type GestureHandlers = Partial<Record<Gesture, () => void>>;
type ActionSurfaceConfig = Pick<AdditionConfig, "type" | "entity" | "tap_action" | "hold_action" | "double_tap_action">;

// Keep gesture state on the element across hass updates, and cancel pending work on removal.
class ControlActions extends AsyncDirective {
  private element?: HTMLElement;
  private config?: ActionSurfaceConfig;
  private isolate = true;
  private handlers?: GestureHandlers;
  private holdTimer?: number;
  private tapTimer?: number;
  private held = false;
  private pointer?: { id: number; x: number; y: number; touch: boolean };
  private suppressTouchClick = false;
  private doubleTapped = false;
  private cancelled = false;

  constructor(info: PartInfo) {
    super(info);
    if (info.type !== PartType.ELEMENT) throw new Error("Control actions require an element");
  }

  render(config: ActionSurfaceConfig, isolate = true, handlers?: GestureHandlers) {
    void config; void isolate; void handlers; return nothing;
  }

  update(part: ElementPart, [config, isolate = true, handlers]: [ActionSurfaceConfig, boolean?, GestureHandlers?]) {
    if (this.config && (this.config.entity !== config.entity ||
      (["tap_action", "hold_action", "double_tap_action"] as const).some(key =>
        JSON.stringify(this.config?.[key]) !== JSON.stringify(config[key])))) {
      const pressed = Boolean(this.pointer);
      this.cancel();
      this.cancelled = pressed;
      this.held = false;
    }
    this.config = config;
    this.isolate = isolate;
    this.handlers = handlers;
    if (!this.element) {
      this.element = part.element as HTMLElement;
      this.listen(true);
    }
    return nothing;
  }

  private run(gesture: Gesture): void {
    if (!this.config || this.element?.matches(":disabled") || !this.isConnected) return;
    if (this.handlers?.[gesture]) { this.handlers[gesture](); return; }
    const action = this.config[`${gesture}_action`];
    // Card surfaces retain their existing HA event contract, including no-op actions.
    if (this.isolate && (!action || action.action === "none")) return;
    handleAction(this.element!, {
      ...this.config,
      entity: typeof action?.entity === "string" ? action.entity : this.config.entity,
    }, gesture);
  }

  private clearHold(): void {
    window.clearTimeout(this.holdTimer);
    this.holdTimer = undefined;
  }

  private clearTap(): void {
    window.clearTimeout(this.tapTimer);
    this.tapTimer = undefined;
  }

  private hasAction(gesture: Gesture): boolean {
    const action = this.config?.[`${gesture}_action`];
    return Boolean(this.handlers?.[gesture] || (action && action.action !== "none"));
  }

  private cancel(): void {
    this.clearHold();
    this.clearTap();
    this.pointer = undefined;
    this.cancelled = true;
  }

  private activateTap(allowDoubleTap: boolean): void {
    if (!allowDoubleTap || !this.hasAction("double_tap")) {
      this.clearTap();
      this.run("tap");
    } else if (this.tapTimer !== undefined) {
      this.clearTap();
      this.doubleTapped = true;
      this.run("double_tap");
    } else {
      this.tapTimer = window.setTimeout(() => { this.tapTimer = undefined; this.run("tap"); }, 300);
    }
  }

  private readonly onEvent = (event: Event): void => {
    if ((event.type === "keydown" || event.type === "keyup") && event.target !== this.element) return;
    if (this.isolate) event.stopPropagation();
    if (this.element?.matches(":disabled")) return;
    switch (event.type) {
      case "pointerdown": {
        const pointer = event as PointerEvent;
        if (pointer.button !== 0 && pointer.button !== undefined) return;
        if ((pointer.pointerType && pointer.isPrimary === false) || (this.pointer && this.pointer.id !== pointer.pointerId)) {
          this.cancel();
          return;
        }
        this.clearHold();
        this.held = false;
        this.cancelled = false;
        this.doubleTapped = false;
        this.suppressTouchClick = false;
        this.pointer = { id: pointer.pointerId, x: pointer.clientX, y: pointer.clientY,
          touch: pointer.pointerType === "touch" };
        if (this.hasAction("hold")) {
          this.holdTimer = window.setTimeout(() => {
            this.held = true;
            this.clearTap();
            this.run("hold");
          }, 500);
        }
        break;
      }
      case "pointermove": {
        const pointer = event as PointerEvent;
        if (this.pointer && this.pointer.id === pointer.pointerId &&
          Math.hypot(pointer.clientX - this.pointer.x, pointer.clientY - this.pointer.y) > 10) this.cancel();
        break;
      }
      case "pointerup": {
        const pointer = event as PointerEvent;
        if (this.pointer && this.pointer.id !== pointer.pointerId) return;
        if (this.pointer && Math.hypot(pointer.clientX - this.pointer.x, pointer.clientY - this.pointer.y) > 10) {
          this.cancel();
        }
        const touchTap = this.pointer?.touch && !this.cancelled && !this.held;
        this.clearHold();
        this.pointer = undefined;
        if (touchTap) {
          // Touch browsers can consume the first click to establish hover.
          this.suppressTouchClick = true;
          this.activateTap(true);
        }
        break;
      }
      case "pointercancel":
      case "pointerleave":
        // Touch pointers leave after release, before the browser delivers the click.
        if (event.type === "pointerleave" && !this.pointer) break;
        this.cancel();
        break;
      case "touchcancel":
        this.cancel();
        break;
      case "click": {
        if (this.suppressTouchClick) { this.suppressTouchClick = false; return; }
        if (this.cancelled) return;
        if (this.held) return;
        const click = event as MouseEvent;
        // Native keyboard/assistive clicks have no pointer click count.
        this.activateTap(Boolean(click.detail));
        break;
      }
      case "dblclick":
        if (this.doubleTapped) { this.doubleTapped = false; return; }
        this.clearTap();
        if (!this.held && !this.cancelled) this.run("double_tap");
        break;
      case "keydown": {
        const key = event as KeyboardEvent;
        if (key.key === "Enter" || key.key === " ") {
          key.preventDefault();
          if (!key.repeat) {
            this.clearTap();
            this.held = false;
            this.cancelled = false;
            this.suppressTouchClick = false;
            this.run("tap");
          }
        }
        break;
      }
      case "keyup":
      case "contextmenu":
        event.preventDefault();
        break;
    }
  };

  private listen(add: boolean): void {
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerleave",
      "click", "dblclick", "keydown", "keyup", "contextmenu",
      "touchstart", "touchmove", "touchend", "touchcancel", "mousedown", "mouseup"]) {
      if (add) this.element?.addEventListener(type, this.onEvent, { passive: type.startsWith("touch") });
      else this.element?.removeEventListener(type, this.onEvent);
    }
  }

  protected disconnected(): void {
    this.cancel();
    this.listen(false);
  }

  protected reconnected(): void {
    this.cancelled = false; this.held = false; this.suppressTouchClick = false; this.listen(true);
  }
}

export const controlActions = directive(ControlActions);
