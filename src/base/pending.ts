import type { ReactiveController, ReactiveControllerHost } from 'lit';

const SEND_MS = 600;
const SETTLE_MS = 5000;

/**
 * A number set with plus and minus buttons: shown at once, sent once after the last tap, and
 * forgotten when Home Assistant reports it or after a while.
 */
export class Pending implements ReactiveController {
  value?: number;
  private timer?: ReturnType<typeof setTimeout>;
  private readonly host: ReactiveControllerHost;

  constructor(host: ReactiveControllerHost) {
    this.host = host;
    host.addController(this);
  }

  set(value: number, send: (value: number) => void): void {
    this.value = value;
    this.host.requestUpdate();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      send(value);
      this.timer = setTimeout(() => this.clear(), SETTLE_MS);
    }, SEND_MS);
  }

  /** What the entity says now. */
  report(value: unknown): void { if (this.value !== undefined && Number(value) === this.value) this.clear(); }

  clear(): void {
    clearTimeout(this.timer);
    if (this.value === undefined) return;
    this.value = undefined;
    this.host.requestUpdate();
  }

  hostDisconnected(): void { this.clear(); }
}

/** One step up or down from a value, inside its limits. */
export function nudged(value: number, direction: number, step: number, min = -Infinity, max = Infinity): number {
  return Math.min(max, Math.max(min, Math.round((value + direction * step) * 100) / 100));
}
