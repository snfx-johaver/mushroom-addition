import { afterEach, describe, expect, it, vi } from "vitest";
import { LitElement, html, nothing } from "lit";
import { controlActions } from "../src/control-actions";
import type { AdditionConfig } from "../src/types";

class GestureFixture extends LitElement {
  config: AdditionConfig = {
    type: "test", entity: "light.test",
    tap_action: { action: "toggle" }, hold_action: { action: "more-info" },
    double_tap_action: { action: "navigate", navigation_path: "/test" },
  };
  isolate = true;
  visible = true;
  disabled = false;
  protected render() {
    return this.visible ? html`<button ?disabled=${this.disabled} ${controlActions(this.config, this.isolate)}>
      <span>Light</span>
    </button>` : nothing;
  }
}
customElements.define("test-control-actions", GestureFixture);

const pointer = (target: EventTarget, type: string, extra: PointerEventInit = {}) =>
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: type !== "pointerleave", composed: true, pointerType: "touch", isPrimary: true,
    pointerId: 1, button: 0, clientX: 20, clientY: 20, ...extra,
  }));
const touchTap = (target: EventTarget, detail = 1) => {
  pointer(target, "pointerdown");
  target.dispatchEvent(new Event("touchstart", { bubbles: true, composed: true }));
  pointer(target, "pointerup");
  target.dispatchEvent(new Event("touchend", { bubbles: true, composed: true }));
  pointer(target, "pointerleave");
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true, detail }));
};
async function fixture() {
  vi.useFakeTimers();
  const host = document.createElement("test-control-actions") as GestureFixture;
  const actions: Array<{ action: string; config: AdditionConfig }> = [];
  host.addEventListener("hass-action", event => actions.push((event as CustomEvent).detail));
  document.body.append(host);
  await host.updateComplete;
  return { host, button: host.shadowRoot!.querySelector("button")!, actions };
}
afterEach(() => { document.body.replaceChildren(); vi.useRealTimers(); });

describe("shared touch actions", () => {
  it("activates on touch release even when the browser never sends a click", async () => {
    const { host, button, actions } = await fixture();
    host.config = { ...host.config, double_tap_action: { action: "none" } };
    host.requestUpdate(); await host.updateComplete;
    pointer(button, "pointerdown");
    pointer(button, "pointerup");
    pointer(button, "pointerleave");
    expect(actions.map(action => action.action)).toEqual(["tap"]);
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    expect(actions.map(action => action.action)).toEqual(["tap"]);
  });

  it("recognizes touch double-taps without compatibility clicks", async () => {
    const { button, actions } = await fixture();
    pointer(button, "pointerdown");
    pointer(button, "pointerup");
    await vi.advanceTimersByTimeAsync(100);
    pointer(button, "pointerdown");
    pointer(button, "pointerup");
    await vi.advanceTimersByTimeAsync(400);
    expect(actions.map(action => action.action)).toEqual(["double_tap"]);
  });

  it("preserves mouse and keyboard activation after a touch with no click", async () => {
    const { host, button, actions } = await fixture();
    host.config = { ...host.config, double_tap_action: { action: "none" } };
    host.requestUpdate(); await host.updateComplete;
    pointer(button, "pointerdown");
    pointer(button, "pointerup");
    pointer(button, "pointerdown", { pointerType: "mouse" });
    pointer(button, "pointerup", { pointerType: "mouse" });
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    pointer(button, "pointerdown");
    pointer(button, "pointerup");
    button.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    expect(actions.map(action => action.action)).toEqual(["tap", "tap", "tap", "tap"]);
  });

  it("recognizes two touch taps without a native double-click event", async () => {
    const { button, actions } = await fixture();
    touchTap(button);
    await vi.advanceTimersByTimeAsync(100);
    touchTap(button);
    await vi.advanceTimersByTimeAsync(600);
    expect(actions.map(action => action.action)).toEqual(["double_tap"]);
  });

  it("does not duplicate the double action when the browser also emits dblclick", async () => {
    const { button, actions } = await fixture();
    touchTap(button);
    touchTap(button, 2);
    button.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
    await vi.advanceTimersByTimeAsync(600);
    expect(actions.map(action => action.action)).toEqual(["double_tap"]);
  });

  it("keeps both rapid taps when no double-tap action is configured", async () => {
    const { host, button, actions } = await fixture();
    host.config = { ...host.config, double_tap_action: { action: "none" } };
    host.requestUpdate(); await host.updateComplete;
    touchTap(button);
    touchTap(button, 2);
    expect(actions.map(action => action.action)).toEqual(["tap", "tap"]);
  });

  it("fires a hold once, survives live updates, and suppresses the release click", async () => {
    const { host, button, actions } = await fixture();
    pointer(button, "pointerdown");
    await vi.advanceTimersByTimeAsync(250);
    host.config = { ...host.config };
    host.requestUpdate(); await host.updateComplete;
    await vi.advanceTimersByTimeAsync(300);
    pointer(button, "pointerup");
    pointer(button, "pointerleave");
    button.click();
    await vi.advanceTimersByTimeAsync(400);
    expect(actions.map(action => action.action)).toEqual(["hold"]);
  });

  it.each(["pointermove", "pointerleave", "pointercancel", "touchcancel"])(
    "cancels holds, pending taps and release clicks after %s", async interruption => {
      const { button, actions } = await fixture();
      touchTap(button);
      pointer(button, "pointerdown");
      pointer(button, interruption, { clientY: 50 });
      pointer(button, "pointerup", { clientY: 50 });
      pointer(button, "pointerleave");
      button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      button.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
      await vi.advanceTimersByTimeAsync(700);
      expect(actions).toEqual([]);
    },
  );

  it("ignores a secondary finger and cancels the original hold", async () => {
    const { button, actions } = await fixture();
    pointer(button, "pointerdown");
    pointer(button, "pointerdown", { pointerId: 2, isPrimary: false });
    pointer(button, "pointerup", { pointerId: 2, isPrimary: false });
    pointer(button, "pointerup");
    button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    await vi.advanceTimersByTimeAsync(700);
    expect(actions).toEqual([]);
  });

  it("does not let another pointer's release end an active hold", async () => {
    const { button, actions } = await fixture();
    pointer(button, "pointerdown");
    pointer(button, "pointerup", { pointerId: 2, isPrimary: false });
    await vi.advanceTimersByTimeAsync(501);
    expect(actions.map(action => action.action)).toEqual(["hold"]);
  });

  it.each(["hold", "tap"])("cancels pending %s actions on removal and reconnects cleanly", async gesture => {
    const { host, button, actions } = await fixture();
    if (gesture === "hold") pointer(button, "pointerdown"); else touchTap(button);
    host.remove();
    await vi.advanceTimersByTimeAsync(700);
    expect(actions).toEqual([]);
    document.body.append(host);
    await host.updateComplete;
    touchTap(button);
    await vi.advanceTimersByTimeAsync(301);
    expect(actions.map(action => action.action)).toEqual(["tap"]);
  });

  it("does not run a pending tap against a replacement entity", async () => {
    const { host, button, actions } = await fixture();
    touchTap(button);
    host.config = { ...host.config, entity: "light.other" };
    host.requestUpdate(); await host.updateComplete;
    await vi.advanceTimersByTimeAsync(400);
    expect(actions).toEqual([]);
    touchTap(button);
    await vi.advanceTimersByTimeAsync(301);
    expect(actions[0].config.entity).toBe("light.other");
  });

  it("keeps compatibility touch and mouse events off parent controls without cancelling scrolling", async () => {
    const { host, button } = await fixture();
    const parentGesture = vi.fn();
    for (const type of ["touchstart", "touchmove", "touchend", "mousedown", "mouseup"]) {
      host.addEventListener(type, parentGesture);
      const event = new Event(type, { bubbles: true, composed: true, cancelable: true });
      button.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(parentGesture).not.toHaveBeenCalled();
  });

  it("preserves dashboard gestures on card surfaces and immediate keyboard activation", async () => {
    const { host, button, actions } = await fixture();
    host.isolate = false;
    host.requestUpdate(); await host.updateComplete;
    const dashboard = vi.fn();
    host.addEventListener("touchstart", dashboard);
    button.dispatchEvent(new Event("touchstart", { bubbles: true, composed: true }));
    button.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    button.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter", repeat: true }));
    await vi.advanceTimersByTimeAsync(400);
    expect(dashboard).toHaveBeenCalledOnce();
    expect(actions.map(action => action.action)).toEqual(["tap"]);
  });
});
