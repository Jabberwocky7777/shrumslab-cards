// Daily values for the stat-bars card, from Home Assistant's statistics or, when an entity has
// none, from its history. Days are the server's days: that is how the recorder groups them.
import type { Hass, StatType } from './types.ts';

export interface StatRow { start: number | string; max?: number | null; mean?: number | null; sum?: number | null; change?: number | null }
export interface HistoryRow { s: string; lu?: number; lc?: number }
export interface DayBar { key: string; value: number | null; today: boolean; overGoal: boolean; height: number }

/** The calendar day of a moment in a time zone, as 2026-01-31. */
export function dayKey(time: number | Date, zone?: string): string {
  const options: Intl.DateTimeFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' };
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', { ...options, timeZone: zone }).formatToParts(time);
  } catch {
    parts = new Intl.DateTimeFormat('en-US', options).formatToParts(time);
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The last `days` day keys, today last. Calendar arithmetic, so clock changes cannot skip a day. */
export function lastDays(now: number, days: number, zone?: string): string[] {
  const [y, m, d] = dayKey(now, zone).split('-').map(Number);
  return Array.from({ length: days }, (_x, i) => new Date(Date.UTC(y, m - 1, d - (days - 1 - i))).toISOString().slice(0, 10));
}

/** Milliseconds until the day changes in the zone (accurate to the second). */
export function msToMidnight(now: number, zone?: string): number {
  const today = dayKey(now, zone);
  let low = 0;
  let high = 25 * 3600_000; // a day can be 25 hours long
  while (high - low > 1000) {
    const mid = (low + high) / 2;
    if (dayKey(now + mid, zone) === today) low = mid;
    else high = mid;
  }
  return Math.ceil(high);
}

const finite = (v: unknown): number | null =>
  (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

export function statsToDays(rows: StatRow[], type: StatType, zone?: string): Map<string, number> {
  const days = new Map<string, number>();
  for (const row of rows) {
    const value = finite(row[type]);
    const time = typeof row.start === 'number' ? row.start : Date.parse(row.start);
    if (value !== null && Number.isFinite(time)) days.set(dayKey(time, zone), value);
  }
  return days;
}

/** The same four measures from raw states. `change` adds up the increases, so a counter may reset. */
export function historyToDays(rows: HistoryRow[], type: StatType, zone?: string): Map<string, number> {
  const groups = new Map<string, number[]>();
  const change = new Map<string, number>();
  let previous: number | null = null;
  for (const row of rows) {
    const value = finite(row.s);
    const time = (row.lu ?? row.lc ?? NaN) * 1000;
    if (value === null || !Number.isFinite(time)) continue;
    const key = dayKey(time, zone);
    const group = groups.get(key);
    if (group) group.push(value);
    else groups.set(key, [value]);
    const step: number = previous === null ? 0 : value >= previous ? value - previous : Math.max(value, 0);
    change.set(key, (change.get(key) ?? 0) + step);
    previous = value;
  }
  const days = new Map<string, number>();
  for (const [key, values] of groups) {
    if (type === 'max') days.set(key, values.reduce((a, b) => Math.max(a, b)));
    else if (type === 'mean') days.set(key, values.reduce((a, b) => a + b, 0) / values.length);
    else if (type === 'sum') days.set(key, values[values.length - 1]);
    else days.set(key, change.get(key) ?? 0);
  }
  return days;
}

/**
 * The bars: one per day, heights relative to the highest value or the goal. The statistics of
 * today lag behind by up to an hour, so for `max` the entity's own state counts too.
 */
export function toBars(values: Map<string, number>, options: {
  now: number; days: number; zone?: string; goal?: number; type?: StatType; current?: number | null;
}): DayBar[] {
  const { now, days, zone, goal, type = 'max', current } = options;
  const keys = lastDays(now, days, zone);
  const list = keys.map((key, i) => {
    let value = values.get(key) ?? null;
    const today = i === keys.length - 1;
    if (today && type === 'max' && current !== null && current !== undefined) value = Math.max(value ?? current, current);
    return { key, value, today };
  });
  const top = Math.max(0, ...list.map((b) => b.value ?? 0), goal && goal > 0 ? goal : 0);
  return list.map((b) => ({
    ...b,
    overGoal: Boolean(goal && goal > 0 && b.value !== null && b.value >= goal),
    height: top > 0 && b.value !== null ? Math.max(0, b.value) / top : 0,
  }));
}

/** An SVG path through the days that have a value, drawn in a box of `width` by `height`. */
export function sparkPath(values: (number | null)[], width: number, height: number): string {
  const known = values.flatMap((v, i) => (v === null ? [] : [{ v, i }]));
  if (known.length < 2) return '';
  const low = Math.min(...known.map((p) => p.v));
  const high = Math.max(...known.map((p) => p.v));
  const round = (n: number) => Math.round(n * 10) / 10;
  return known.map(({ v, i }, n) => `${n ? 'L' : 'M'}${round((i / (values.length - 1)) * width)} ${round(high === low ? height / 2 : height - ((v - low) / (high - low)) * height)}`).join('');
}

/** How much a value changed from the first to the last day that has one. */
export function changeOver(values: (number | null)[]): number | undefined {
  const known = values.filter((v): v is number => v !== null);
  return known.length < 2 ? undefined : known[known.length - 1] - known[0];
}

/** Reads the daily values: statistics first, then history when the entity has none. */
export async function loadDays(hass: Hass, entityId: string, type: StatType, days: number, now: number): Promise<Map<string, number>> {
  const zone = hass.config?.time_zone;
  // one day extra: the first day needs a starting point for `change`, and zones differ
  const start = new Date(now - (days + 1) * 86_400_000).toISOString();
  try {
    const stats = await hass.callWS<Record<string, StatRow[]>>({
      type: 'recorder/statistics_during_period',
      start_time: start,
      statistic_ids: [entityId],
      period: 'day',
      types: [type],
    });
    const values = statsToDays(stats?.[entityId] ?? [], type, zone);
    if (values.size) return values;
  } catch { /* no recorder statistics: try the history */ }
  const history = await hass.callWS<Record<string, HistoryRow[]>>({
    type: 'history/history_during_period',
    start_time: start,
    end_time: new Date(now).toISOString(),
    entity_ids: [entityId],
    minimal_response: true,
    no_attributes: true,
    significant_changes_only: false,
  });
  return historyToDays(history?.[entityId] ?? [], type, zone);
}
