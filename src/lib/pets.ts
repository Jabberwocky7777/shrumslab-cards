// When a pet was fed, from the many ways Home Assistant can tell it.
import { UNAVAILABLE } from './format.ts';
import { momentOf, parseDuration } from './time.ts';
import type { HassEntity } from './types.ts';

/**
 * The moment of the last meal: a timestamp sensor, a button or event (their state is when they were
 * last pressed), a date helper, or a sensor that counts the hours since.
 */
export function fedAt(entity: HassEntity | undefined, now: number): number | undefined {
  if (!entity || UNAVAILABLE.has(entity.state)) return undefined;
  const moment = momentOf(entity);
  if (moment !== undefined) return moment;
  const since = parseDuration(entity.state, entity.attributes.unit_of_measurement ?? 'h');
  return since === undefined ? undefined : now - since * 1000;
}

export const isOverdue = (fed: number | undefined, hours: number, now: number): boolean =>
  fed !== undefined && hours > 0 && now - fed > hours * 3_600_000;

export interface Level { percent?: number; warn: boolean }

/** A bar of the litter box. `low` warns below the limit, otherwise above it. */
export function levelOf(entity: HassEntity | undefined, limit: number, low: boolean): Level {
  const n = !entity || entity.state === '' ? NaN : Number(entity.state);
  if (!Number.isFinite(n)) return { warn: false };
  return { percent: Math.min(100, Math.max(0, n)), warn: low ? n < limit : n > limit };
}
