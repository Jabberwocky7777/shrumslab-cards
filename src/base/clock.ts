import type { ReactiveController, ReactiveControllerHost } from 'lit';

type Host = ReactiveControllerHost & HTMLElement & { renderSoon(): void };

/**
 * Draws a card again on the minute (or the second), only while it is on the page, visible and
 * `active`. One timer, armed after each render.
 */
export class Clock implements ReactiveController {
  private timer?: ReturnType<typeof setTimeout>;
  private readonly host: Host;
  private readonly active: () => boolean;
  private readonly every: number;

  constructor(host: Host, active: () => boolean = () => true, every = 60_000) {
    this.host = host;
    this.active = active;
    this.every = every;
    host.addController(this);
  }

  get running(): boolean { return this.timer !== undefined; }

  // timers stop while a tablet sleeps
  private awake = () => { if (!document.hidden) this.host.requestUpdate(); };

  hostConnected(): void {
    document.addEventListener('visibilitychange', this.awake);
    this.host.requestUpdate();
  }

  hostDisconnected(): void {
    document.removeEventListener('visibilitychange', this.awake);
    this.stop();
  }

  hostUpdated(): void {
    if (!this.host.isConnected || !this.active()) { this.stop(); return; }
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!document.hidden) this.host.renderSoon();
    }, this.every - (Date.now() % this.every) + 20);
  }

  private stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
