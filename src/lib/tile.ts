// The small second line of a tile.
import { domainOf } from './actions.ts';
import { formatState } from './format.ts';
import { isOn } from './registry.ts';
import type { Hass, HassEntity } from './types.ts';

/** Tiles whose colour already says everything. */
const PLAIN = new Set(['switch', 'input_boolean', 'script', 'scene', 'button', 'input_button']);

const percent = (v: unknown): number | undefined => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v);
  return Number.isFinite(n) ? Math.round(n) : undefined;
};

export function tileSubtitle(entity: HassEntity | undefined, hass: Hass, showBrightness = true): string {
  if (!entity) return '';
  const domain = domainOf(entity.entity_id);
  const a = entity.attributes;
  if (domain === 'light') return isOn(entity) && showBrightness && a.brightness ? `${Math.max(1, Math.round((a.brightness / 255) * 100))}%` : '';
  if (PLAIN.has(domain)) return '';
  const state = formatState(entity, hass);
  if (domain === 'fan') {
    const speed = percent(a.percentage);
    return isOn(entity) && speed ? `${state} · ${speed}%` : state;
  }
  if (domain === 'cover' || domain === 'valve') {
    // "Open" and "Closed" say it all at the ends
    const position = percent(a.current_position);
    return position !== undefined && position > 0 && position < 100 ? `${state} · ${position}%` : state;
  }
  return state;
}

/** Garage doors and gates have an icon of their own, open and closed. */
export function coverIcon(entity: HassEntity): string {
  const closed = entity.state === 'closed';
  switch (entity.attributes.device_class) {
    case 'garage': return closed ? 'mdi:garage' : 'mdi:garage-open';
    case 'gate': return closed ? 'mdi:gate' : 'mdi:gate-open';
    case 'door': return closed ? 'mdi:door-closed' : 'mdi:door-open';
    default: return closed ? 'mdi:window-shutter' : 'mdi:window-shutter-open';
  }
}
