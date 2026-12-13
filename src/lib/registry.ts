// The automatic tiles of the tile-grid card: entities by area, floor, label and domain, from the
// registries Home Assistant gives every card. No extra requests.
import { BULK_DOMAINS, domainOf, isSensitive } from './actions.ts';
import { UNAVAILABLE, nameOf } from './format.ts';
import type { Hass, HassEntity, IncludeConfig, TileConfig, TileGridConfig } from './types.ts';

const list = (v: string | string[] | undefined): string[] => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v]);
export const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

export function areaOf(hass: Hass, entityId: string): string | undefined {
  const entry = hass.entities?.[entityId];
  return entry?.area_id || (entry?.device_id ? hass.devices?.[entry.device_id]?.area_id : undefined) || undefined;
}

/** Device id -> its entities. Made once per registry: cards ask on every state change. */
const byDevice = new WeakMap<object, Map<string, string[]>>();

/** The other entities of the same device, such as the battery sensor of a lock. */
export function siblings(hass: Hass, entityId: string, domain?: string): string[] {
  const { entities } = hass;
  const device = entities?.[entityId]?.device_id;
  if (!entities || !device) return [];
  let index = byDevice.get(entities);
  if (!index) {
    index = new Map();
    for (const id of Object.keys(entities)) {
      const key = entities[id].device_id;
      if (!key) continue;
      const list = index.get(key);
      if (list) list.push(id);
      else index.set(key, [id]);
    }
    byDevice.set(entities, index);
  }
  return (index.get(device) ?? []).filter((id) => id !== entityId && (!domain || domainOf(id) === domain));
}

export const areaName = (hass: Hass, areaId?: string): string | undefined => (areaId ? hass.areas?.[areaId]?.name ?? areaId : undefined);

function labelsOf(hass: Hass, entityId: string): string[] {
  const entry = hass.entities?.[entityId];
  return [...(entry?.labels ?? []), ...((entry?.device_id && hass.devices?.[entry.device_id]?.labels) || [])];
}

/** An id, or the name a person would type for it: "Reading lamps" finds reading_lamps. */
const has = (wanted: string[], id: string | undefined, name?: string) =>
  Boolean(id) && wanted.some((w) => w === id || slug(w) === id || (name !== undefined && slug(w) === slug(name)));

/** The entities an include filter finds. Every filter that is set must match; an empty filter finds nothing. */
export function findEntities(hass: Hass, include: IncludeConfig | undefined, exclude: string[] = []): string[] {
  const wanted = includeFilter(hass, include);
  if (!wanted) return [];
  const skip = new Set(exclude);
  return Object.keys(hass.entities ?? {}).filter((id) => {
    const entry = hass.entities![id];
    // disabled entities have no state; hidden and diagnostic ones are not for dashboards
    return !skip.has(id) && !entry.hidden && !entry.entity_category && Boolean(hass.states[id]) && wanted(id);
  });
}

/** Whether an entity matches every filter that is set, or undefined when none is. */
export function includeFilter(hass: Hass, include: IncludeConfig | undefined): ((id: string) => boolean) | undefined {
  const areas = list(include?.area);
  const floors = list(include?.floor);
  const labels = list(include?.label);
  const domains = list(include?.domain);
  const integrations = list(include?.integration);
  if (![areas, floors, labels, domains, integrations].some((l) => l.length)) return undefined;
  return (id) => {
    if (integrations.length && !has(integrations, hass.entities?.[id]?.platform)) return false;
    if (domains.length && !domains.includes(domainOf(id))) return false;
    const area = areaOf(hass, id);
    if (areas.length && !has(areas, area, areaName(hass, area))) return false;
    const floor = (area && hass.areas?.[area]?.floor_id) || undefined;
    if (floors.length && !has(floors, floor, floor && hass.floors?.[floor]?.name)) return false;
    return !labels.length || labelsOf(hass, id).some((l) => has(labels, l));
  };
}

export interface ResolvedTile extends TileConfig { area?: string; label: string }

/** Every tile of the grid: the hand-written ones, then the ones the filter finds, sorted. */
export function resolveTiles(hass: Hass, config: TileGridConfig): ResolvedTile[] {
  const manual = config.tiles ?? [];
  const taken = new Set(manual.map((t) => t.entity).filter(Boolean));
  const auto = findEntities(hass, config.include, config.exclude).filter((id) => !taken.has(id));
  const resolve = (tile: TileConfig): ResolvedTile => ({
    ...tile,
    label: tile.name || (tile.entity ? nameOf(hass.states[tile.entity], tile.entity) : ''),
    area: tile.entity ? areaOf(hass, tile.entity) : undefined,
  });
  const byName = (a: ResolvedTile, b: ResolvedTile) => a.label.localeCompare(b.label, undefined, { numeric: true });
  const byArea = (a: ResolvedTile, b: ResolvedTile) =>
    (areaName(hass, a.area) ?? '￿').localeCompare(areaName(hass, b.area) ?? '￿') || byName(a, b);
  const written = manual.map(resolve);
  const found = auto.map((entity) => resolve({ entity })).sort(byName);
  if (!config.sort || config.sort === 'manual') return [...written, ...found];
  // links ("All lights ›") have nothing to sort by: they stay at the end
  const entities = [...written.filter((t) => t.entity), ...found].sort(config.sort === 'area' ? byArea : byName);
  return [...entities, ...written.filter((t) => !t.entity)];
}

const OFF = new Set(['off', 'idle', 'standby', 'closed', 'locked', 'disarmed', 'not_home', 'docked']);
const HAS_ON = new Set(['light', 'switch', 'fan', 'input_boolean', 'media_player', 'humidifier', 'automation', 'script',
  'remote', 'binary_sensor', 'group', 'siren', 'climate', 'cover', 'lock', 'valve', 'alarm_control_panel', 'vacuum', 'person', 'timer']);

/** Whether the tile shows as "on": open and unlocked count, plain sensors never do. */
export const isOn = (entity?: HassEntity): boolean =>
  Boolean(entity) && HAS_ON.has(domainOf(entity!.entity_id)) && !UNAVAILABLE.has(entity!.state) && !OFF.has(entity!.state);

/** What "all off" turns off, per domain. Never a lock, cover, alarm, siren or valve. */
export function allOffCalls(hass: Hass, ids: string[]): { domain: string; entity_id: string[] }[] {
  const groups = new Map<string, string[]>();
  for (const id of ids) {
    if (!isOn(hass.states[id]) || !BULK_DOMAINS.has(domainOf(id)) || isSensitive(id, hass)) continue;
    groups.set(domainOf(id), [...(groups.get(domainOf(id)) ?? []), id]);
  }
  return [...groups].map(([domain, entity_id]) => ({ domain, entity_id }));
}
