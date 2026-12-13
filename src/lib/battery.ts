// Finds the batteries of a home and sorts them, lowest first.
import { domainOf } from './actions.ts';
import { UNAVAILABLE, nameOf } from './format.ts';
import { areaName, areaOf, includeFilter, siblings } from './registry.ts';
import type { BatteryConfig, Hass, HassEntity } from './types.ts';
import type { Tone } from './security.ts';

export interface Battery { id: string; name: string; area?: string; warn: number; alert: number }

const isBattery = (hass: Hass, id: string) =>
  hass.states[id]?.attributes.device_class === 'battery' && ['sensor', 'binary_sensor'].includes(domainOf(id));

/** "Front door battery level" is the battery of the front door. */
export const batteryName = (name: string): string => name.replace(/\s+battery(\s+(level|low|percentage|state))?$/i, '') || name;

/**
 * The batteries to watch. Without `include` and `entities` that is every battery. Only looks at the
 * registries, so it runs again when those change and not with every state.
 */
export function findBatteries(hass: Hass, config: BatteryConfig): Battery[] {
  const chosen = config.entities ?? [];
  const wanted = includeFilter(hass, config.include);
  const skip = new Set([...(config.exclude ?? []), ...chosen]);
  const all = wanted || !chosen.length;
  const found = all ? Object.keys(hass.states).filter((id) =>
    isBattery(hass, id) && !skip.has(id) && !hass.entities?.[id]?.hidden && (!wanted || wanted(id))
    // a device with a level does not need its "battery low" as well
    && !(domainOf(id) === 'binary_sensor' && siblings(hass, id, 'sensor').some((s) => isBattery(hass, s)))) : [];
  return [...chosen, ...found].map((id) => {
    const domains = new Set([domainOf(id), ...siblings(hass, id).map(domainOf)]);
    const own = (config.overrides ?? []).find((o) => o.domain && domains.has(o.domain));
    return {
      id,
      name: batteryName(nameOf(hass.states[id], id)),
      area: areaName(hass, areaOf(hass, id)),
      warn: Number(own?.warn_below ?? config.warn_below ?? 20),
      alert: Number(own?.alert_below ?? config.alert_below ?? 10),
    };
  });
}

export interface BatteryRow extends Battery { entity?: HassEntity; level?: number; binary?: 'low' | 'ok'; tone: Tone; away: boolean }

/** With its level: lowest first, then the ones that do not answer. */
export function batteryRows(hass: Hass, batteries: Battery[]): BatteryRow[] {
  const rows = batteries.map((battery): BatteryRow => {
    const entity = hass.states[battery.id];
    if (!entity || UNAVAILABLE.has(entity.state)) return { ...battery, entity, tone: 'calm', away: true };
    if (domainOf(battery.id) === 'binary_sensor') {
      const low = entity.state === 'on';
      return { ...battery, entity, binary: low ? 'low' : 'ok', tone: low ? 'alert' : 'calm', away: false };
    }
    // a phone or vacuum chosen by hand holds its level in an attribute
    const value = domainOf(battery.id) === 'sensor' ? entity.state : entity.attributes.battery_level ?? entity.attributes.battery ?? '';
    const level = value === '' ? NaN : Number(value);
    if (!Number.isFinite(level)) return { ...battery, entity, tone: 'calm', away: true };
    return { ...battery, entity, level, tone: level < battery.alert ? 'alert' : level < battery.warn ? 'warn' : 'calm', away: false };
  });
  const rank = (r: BatteryRow) => (r.away ? 1000 : r.level ?? (r.binary === 'low' ? -1 : 101));
  return rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** When it last reported. Older versions of Home Assistant only know when it changed. */
export function lastSeen(entity: HassEntity | undefined): number | undefined {
  const at = Date.parse(entity?.last_reported ?? entity?.last_updated ?? entity?.last_changed ?? '');
  return Number.isFinite(at) ? at : undefined;
}
