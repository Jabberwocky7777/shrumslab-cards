// What a washer, dryer or dishwasher is doing, worked out from whatever entities it has.
import { isEmptyCondition, matches } from './conditions.ts';
import { UNAVAILABLE, formatState, words } from './format.ts';
import { changedAt, momentOf, secondsOf } from './time.ts';
import type { ApplianceConfig, Hass, HassEntity } from './types.ts';

const RUNNING = /^(on|run|running|active|in_?use|started|pre_?wash(ing)?|wash(ing)?|main_wash|rins(e|ing)|spin(ning)?|dry(ing)?|cool(ing|_down)|heat(ing)?|soak(ing)?|steam(ing)?|cook(ing)?|clean(ing)?|detecting|wrinkle_care)$/;
const PAUSED = /^paused?$/;
const DONE = /^(done|finish(ed)?|complete(d)?|end(ed)?|cycle_complete)$/;
const FINE = new Set(['', 'ok', 'none', 'no', 'off', '0', 'normal', 'ready', 'no_error', 'no_errors', 'no error', 'no problem', 'clear', 'unknown', 'unavailable']);

export type Phase = 'running' | 'paused' | 'done' | 'idle' | 'unavailable';
/** One run of the machine, remembered only while the page is open. `total` is its length in seconds. */
export interface Cycle { start: number; total?: number; over?: boolean }

export function phaseOf(hass: Hass, config: ApplianceConfig): Phase {
  const id = config.status_entity;
  const entity = id ? hass.states[id] : undefined;
  const own = (when: ApplianceConfig['running_when'], fallback: RegExp) =>
    (isEmptyCondition(when) ? Boolean(entity) && fallback.test(entity!.state.toLowerCase()) : matches(when, hass, id));
  if (own(config.running_when, RUNNING)) return 'running';
  if (own(config.done_when, DONE)) return 'done';
  if (entity && PAUSED.test(entity.state.toLowerCase())) return 'paused';
  return !entity || UNAVAILABLE.has(entity.state) ? 'unavailable' : 'idle';
}

/** Seconds left, from the sensor that says so or from the end time. */
export function timeLeft(hass: Hass, config: ApplianceConfig, now: number): number | undefined {
  for (const id of [config.remaining_entity, config.end_time_entity]) {
    const left = id ? secondsOf(hass.states[id], now) : undefined;
    if (left !== undefined) return Math.max(0, left);
  }
  return undefined;
}

/** Follows the machine from one state to the next. */
export function nextCycle(cycle: Cycle | undefined, phase: Phase, left: number | undefined, status: HassEntity | undefined, now: number): Cycle | undefined {
  if (phase !== 'running' && phase !== 'paused') return cycle && { ...cycle, over: true };
  const fresh = !cycle || cycle.over;
  const start = fresh ? Math.min(now, changedAt(status) ?? now) : cycle!.start;
  // a machine that finds it needs longer gets a longer cycle
  const total = left === undefined ? (fresh ? undefined : cycle!.total) : Math.max(fresh ? 0 : cycle!.total ?? 0, left + (phase === 'running' ? (now - start) / 1000 : 0));
  return { start, total };
}

/** From 0 to 1: what the machine says itself, else the time that has passed. */
export function progressOf(hass: Hass, config: ApplianceConfig, cycle: Cycle | undefined, left: number | undefined): number | undefined {
  const entity = config.progress_entity ? hass.states[config.progress_entity] : undefined;
  const own = entity && entity.state !== '' ? Number(entity.state) : NaN;
  if (Number.isFinite(own)) return Math.min(1, Math.max(0, own / 100));
  if (left === undefined || !cycle?.total) return undefined;
  return Math.min(1, Math.max(0, 1 - left / cycle.total));
}

/** A counter above zero, or a helper that is on. */
export function needsAttention(hass: Hass, config: ApplianceConfig): boolean {
  const state = config.needs_attention_entity ? hass.states[config.needs_attention_entity]?.state : undefined;
  return state === 'on' || Number(state) > 0;
}

/** What went wrong. An event counts only when it is newer than the start of the cycle. */
export function errorOf(hass: Hass, config: ApplianceConfig, cycle: Cycle | undefined): string | undefined {
  const entity = config.error_entity ? hass.states[config.error_entity] : undefined;
  if (!entity) return undefined;
  if (entity.entity_id.startsWith('event.')) {
    const at = momentOf(entity);
    return at !== undefined && cycle && at >= cycle.start ? words(String(entity.attributes.event_type ?? '')) || undefined : undefined;
  }
  const state = entity.state.toLowerCase();
  if (FINE.has(state)) return undefined;
  return state === 'on' ? entity.attributes.friendly_name ?? 'Error' : formatState(entity, hass);
}
