// A treadmill or walking pad session: what it is doing, and for how long it has been running.
import { isEmptyCondition, matches } from './conditions.ts';
import { UNAVAILABLE } from './format.ts';
import { changedAt } from './time.ts';
import type { Hass, HassEntity, WorkoutConfig } from './types.ts';

const RUNNING = /^(on|run(ning)?|active|walk(ing)?|start(ed|ing)?|in_?use|moving|manual|auto(matic)?)$/;
const PAUSED = /^paus(e|ed|ing)$/;

export type Session = 'running' | 'paused' | 'idle' | 'disconnected';

export function sessionOf(hass: Hass, config: Partial<WorkoutConfig>): Session {
  const id = config.status_entity;
  const entity = id ? hass.states[id] : undefined;
  if (!entity || UNAVAILABLE.has(entity.state)) return 'disconnected';
  const own = (when: WorkoutConfig['running_when'], fallback: RegExp) =>
    (isEmptyCondition(when) ? fallback.test(entity.state.toLowerCase()) : matches(when, hass, id));
  if (own(config.paused_when, PAUSED)) return 'paused';
  return own(config.running_when, RUNNING) ? 'running' : 'idle';
}

/** Adds up the time a session runs, without its pauses. Remembered only while the page is open. */
export class SessionTimer {
  private done = 0;
  private since?: number;
  private active = false;

  update(session: Session, status: HassEntity | undefined, now: number): void {
    if (session === 'running') {
      if (this.since === undefined) {
        // opened in the middle of a walk: it began when the status changed
        this.since = Math.min(now, changedAt(status) ?? now);
      }
      this.active = true;
      return;
    }
    if (this.since !== undefined) this.done += now - this.since;
    this.since = undefined;
    if (session === 'idle') this.reset();
  }

  private reset() {
    this.done = 0;
    this.active = false;
  }

  /** Undefined before a session has run. */
  seconds(now: number): number | undefined {
    if (!this.active) return undefined;
    return (this.done + (this.since === undefined ? 0 : Math.max(0, now - this.since))) / 1000;
  }
}

/** Whether the card shows: its own condition, else everything but idle and disconnected. */
export function showsWorkout(hass: Hass, config: Partial<WorkoutConfig>, session: Session): boolean {
  if (!isEmptyCondition(config.show_when)) return matches(config.show_when, hass, config.status_entity);
  return config.hide_when_idle === false || session === 'running' || session === 'paused';
}
