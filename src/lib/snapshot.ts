// When a camera picture is asked for again, and its shape.
import { ownPath } from './media.ts';
import type { HassEntity } from './types.ts';

/** Runs `refresh` every so often, only while `active`. A slow picture is waited for, not piled up. */
export class Refresher {
  private timer?: ReturnType<typeof setTimeout>;
  private last = -Infinity;
  private waiting = false;
  private active = false;
  private readonly refresh: () => boolean;
  every: number;

  /** @param refresh asks for a picture; false when there is none to ask for */
  constructor(refresh: () => boolean, every: number) {
    this.refresh = refresh;
    this.every = every;
  }

  setActive(active: boolean): void {
    if (active === this.active) return;
    this.active = active;
    clearTimeout(this.timer);
    if (active) this.next();
  }

  /** The picture came, or failed. */
  done(): void { this.waiting = false; }

  /** Something else to show: do not wait for the next turn. */
  restart(): void {
    this.last = -Infinity;
    this.waiting = false;
    clearTimeout(this.timer);
    if (this.active) this.next();
  }

  private next() {
    const now = Date.now();
    const wait = this.last + this.every - now;
    if (wait > 0) {
      this.timer = setTimeout(() => this.next(), wait);
      return;
    }
    if (!this.waiting || now - this.last >= this.every * 4) {
      this.waiting = this.refresh();
      this.last = now;
      this.timer = setTimeout(() => this.next(), this.every);
    } else this.timer = setTimeout(() => this.next(), 1000);
  }
}

/** The camera's picture on Home Assistant, with a number that makes the browser ask again. */
export function snapshotPath(entity: HassEntity | undefined, now: number): string | undefined {
  const path = ownPath(entity?.attributes.entity_picture);
  return path && entity!.state !== 'unavailable' ? `${path}${path.includes('?') ? '&' : '?'}t=${now}` : undefined;
}

/** "16:9", "4/3", "1.5" or "75%" as the height in percent of the width. */
export function ratioPercent(value: unknown): number | undefined {
  const text = String(value ?? '').trim();
  const pair = /^(\d+(?:\.\d+)?)\s*[:/x]\s*(\d+(?:\.\d+)?)$/.exec(text);
  const percent = pair ? (Number(pair[2]) / Number(pair[1])) * 100 : /^\d+(\.\d+)?%$/.test(text) ? parseFloat(text) : text ? 100 / Number(text) : NaN;
  return Number.isFinite(percent) && percent >= 10 && percent <= 400 ? Math.round(percent * 100) / 100 : undefined;
}
