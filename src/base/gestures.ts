// Tap, hold and double tap on one button. A directive, so every card wires buttons the same way.
// Taps come from the click event: keyboards and screen readers work without extra code.
import { noChange } from 'lit';
import { Directive, directive, type ElementPart } from 'lit/directive.js';
import { hasAction, runAction, type Gesture } from '../lib/actions.ts';
import type { Actions, Hass } from '../lib/types.ts';

const HOLD_MS = 500;
const DOUBLE_MS = 250;
const MOVE_PX = 10;

export interface GestureOptions { entity?: string; actions?: Actions; hass?: Hass; onRun?: (gesture: Gesture) => void }

class GestureDirective extends Directive {
  private element?: HTMLElement;
  private options: GestureOptions = {};
  private holdTimer?: ReturnType<typeof setTimeout>;
  private tapTimer?: ReturnType<typeof setTimeout>;
  private held = false;
  private start = { x: 0, y: 0 };

  render(_options: GestureOptions): unknown { return noChange; }

  override update(part: ElementPart, [options]: [GestureOptions]): unknown {
    this.options = options;
    if (this.element !== part.element) {
      this.element = part.element as HTMLElement;
      this.listen(this.element);
    }
    return noChange;
  }

  private run(gesture: Gesture) {
    const { entity, actions, hass, onRun } = this.options;
    // the element may be gone by the time a delayed single tap fires
    if (!this.element?.isConnected) return;
    onRun?.(gesture);
    runAction(this.element, gesture, entity, actions, hass);
  }

  private listen(el: HTMLElement) {
    const cancelHold = () => clearTimeout(this.holdTimer);
    el.addEventListener('pointerdown', (e) => {
      this.held = false;
      this.start = { x: e.clientX, y: e.clientY };
      cancelHold();
      if (e.button !== 0 || !hasAction('hold', this.options.entity, this.options.actions)) return;
      this.holdTimer = setTimeout(() => { this.held = true; this.run('hold'); }, HOLD_MS);
    });
    el.addEventListener('pointermove', (e) => {
      if (Math.abs(e.clientX - this.start.x) > MOVE_PX || Math.abs(e.clientY - this.start.y) > MOVE_PX) cancelHold();
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(type, cancelHold);
    el.addEventListener('contextmenu', (e) => e.preventDefault()); // long press on Android
    el.addEventListener('click', () => {
      if (this.held) { this.held = false; return; }
      if (!hasAction('double_tap', this.options.entity, this.options.actions)) { this.run('tap'); return; }
      if (this.tapTimer) {
        clearTimeout(this.tapTimer);
        this.tapTimer = undefined;
        this.run('double_tap');
        return;
      }
      this.tapTimer = setTimeout(() => { this.tapTimer = undefined; this.run('tap'); }, DOUBLE_MS);
    });
  }
}

export const gestures = directive(GestureDirective);
