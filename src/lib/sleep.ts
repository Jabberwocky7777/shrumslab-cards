// When the screensaver sleeps and wakes. No timers or DOM in here: the card tells it what happened.
export interface SleepInput {
  now: number;
  idleMs: number;
  /** Editing, or a condition says to stay awake. */
  paused: boolean;
  sleepWhen: boolean;
  wakeWhen: boolean;
}

export class Sleep {
  asleep = false;
  private lastActivity: number;
  private sleepWhen?: boolean;
  private wakeWhen?: boolean;

  constructor(now: number) { this.lastActivity = now; }

  /** A touch, pointer or key. */
  activity(now: number): void {
    this.lastActivity = now;
    this.asleep = false;
  }

  /** Applies the conditions and the idle time. `sleep_when` and `wake_when` act when they turn true. */
  update({ now, idleMs, paused, sleepWhen, wakeWhen }: SleepInput): boolean {
    const wake = wakeWhen && this.wakeWhen === false;
    const sleep = sleepWhen && this.sleepWhen === false;
    this.wakeWhen = wakeWhen;
    this.sleepWhen = sleepWhen;
    if (paused || wake) this.activity(now);
    else if (sleep || now - this.lastActivity >= idleMs) this.asleep = true;
    return this.asleep;
  }

  /** How long until it is time to look again. */
  wait(now: number, idleMs: number): number { return Math.max(250, this.lastActivity + idleMs - now); }
}

/** Where the clock moves to, so it never stays on the same pixels: a small round of eight places. */
export function shiftAt(now: number, everyMs: number): [number, number] {
  const places: [number, number][] = [[0, 0], [12, -8], [20, 6], [8, 16], [-8, 10], [-20, 2], [-14, -12], [2, -18]];
  return places[Math.floor(now / Math.max(1000, everyMs)) % places.length];
}
