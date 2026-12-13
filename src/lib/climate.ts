// What a thermostat shows and how its buttons change it, for one target and for a low and a high one.
import { nudged } from '../base/pending.ts';
import { domainOf } from './actions.ts';
import { UNAVAILABLE } from './format.ts';
import type { HassEntity } from './types.ts';

export type End = 'temperature' | 'target_temp_low' | 'target_temp_high';

const number = (v: unknown): number | undefined => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));

export interface ClimateView { away: boolean; current?: number; humidity?: number; action?: string; ends: End[]; modes: string[] }

export function climateView(entity: HassEntity | undefined): ClimateView {
  if (!entity || UNAVAILABLE.has(entity.state)) return { away: true, ends: [], modes: [] };
  const a = entity.attributes;
  const has = (end: End) => number(a[end]) !== undefined;
  const range: End[] = ['target_temp_low', 'target_temp_high'];
  return {
    away: false,
    current: number(a.current_temperature),
    humidity: number(a.current_humidity),
    action: typeof a.hvac_action === 'string' && a.hvac_action !== 'off' ? a.hvac_action : undefined,
    ends: entity.state === 'off' ? [] : has('temperature') ? ['temperature'] : range.every(has) ? range : [],
    modes: (Array.isArray(a.hvac_modes) ? a.hvac_modes : Array.isArray(a.operation_list) ? a.operation_list : []).map(String),
  };
}

/** One step for one end. The low one never passes the high one. */
export function nudgeEnd(entity: HassEntity, end: End, direction: number, now: (end: End) => number): number {
  const a = entity.attributes;
  const min = number(a.min_temp) ?? -Infinity;
  const max = number(a.max_temp) ?? Infinity;
  return nudged(now(end), direction, Number(a.target_temp_step) || 0.5,
    end === 'target_temp_high' ? Math.max(min, now('target_temp_low')) : min,
    end === 'target_temp_low' ? Math.min(max, now('target_temp_high')) : max);
}

/** Home Assistant wants both ends of a range, also when one has changed. */
export const temperatureData = (entity: HassEntity, end: End, now: (end: End) => number): Record<string, unknown> =>
  ({ entity_id: entity.entity_id, ...(end === 'temperature' ? { temperature: now(end) } : { target_temp_low: now('target_temp_low'), target_temp_high: now('target_temp_high') }) });

/** The service that picks a mode. A water heater calls it an operation mode. */
export const modeCall = (entity: HassEntity, mode: string): [string, string, Record<string, unknown>] =>
  (domainOf(entity.entity_id) === 'water_heater'
    ? ['water_heater', 'set_operation_mode', { entity_id: entity.entity_id, operation_mode: mode }]
    : ['climate', 'set_hvac_mode', { entity_id: entity.entity_id, hvac_mode: mode }]);
