// Moments and durations: "45 min", "3 h", from whatever kind of entity reports them.
import { domainOf } from './actions.ts';
import { UNAVAILABLE } from './format.ts';
import type { HassEntity } from './types.ts';

export const MINUTE = 60_000;
const UNITS: Record<string, number> = {
  ms: 0.001, s: 1, sec: 1, second: 1, seconds: 1, min: 60, m: 60, mins: 60, minute: 60, minutes: 60,
  h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, d: 86_400, day: 86_400, days: 86_400,
};

/** Seconds from "1:05:00", "12:30" (minutes and seconds) or a number in `unit`. */
export function parseDuration(value: unknown, unit = 'min'): number | undefined {
  const text = String(value ?? '').trim();
  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(text)) return text.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const n = text === '' ? NaN : Number(text);
  return Number.isFinite(n) ? n * (UNITS[unit.toLowerCase()] ?? 60) : undefined;
}

/** When something happened or will happen: a timestamp sensor, a button, an event or a date helper. */
export function momentOf(entity: HassEntity | undefined): number | undefined {
  if (!entity || UNAVAILABLE.has(entity.state)) return undefined;
  const a = entity.attributes;
  if (domainOf(entity.entity_id) === 'input_datetime' && a.has_date && Number(a.timestamp) > 0) return Number(a.timestamp) * 1000;
  if (domainOf(entity.entity_id) === 'timer') return entity.state === 'active' ? finite(Date.parse(a.finishes_at ?? '')) : undefined;
  // only a whole date: Date.parse reads a bare "5" as a month
  return /^\d{4}-\d\d-\d\d/.test(entity.state) ? finite(Date.parse(entity.state)) : undefined;
}
const finite = (n: number) => (Number.isFinite(n) ? n : undefined);

/** How many seconds a duration entity says; a moment counts from now. */
export function secondsOf(entity: HassEntity | undefined, now: number): number | undefined {
  if (!entity || UNAVAILABLE.has(entity.state)) return undefined;
  const moment = momentOf(entity);
  if (moment !== undefined) return (moment - now) / 1000;
  if (domainOf(entity.entity_id) === 'timer') return entity.state === 'paused' ? parseDuration(entity.attributes.remaining) : undefined;
  return parseDuration(entity.state, entity.attributes.unit_of_measurement ?? 'min');
}

/** Since when the entity is in this state. */
export const changedAt = (entity: HassEntity | undefined): number | undefined => finite(Date.parse(entity?.last_changed ?? ''));

/** "1 h 5 min": what is left, rounded up so the last minute is "1 min". */
export function formatLeft(seconds: number): string {
  const minutes = Math.max(0, Math.ceil(seconds / 60 - 0.02));
  const h = Math.floor(minutes / 60);
  return [h ? `${h} h` : '', minutes % 60 || !h ? `${minutes % 60} min` : ''].filter(Boolean).join(' ');
}

/** "12 min", "3 h", "2 d": how long ago, in its largest unit. Empty for less than a minute. */
export function formatSpan(ms: number): string {
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 1) return '';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.floor(hours / 24)} d`;
}
