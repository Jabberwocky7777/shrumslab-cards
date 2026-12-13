// The alert feed: a list of alerts read from one attribute of one entity, so a new alert in Home
// Assistant needs no change of the dashboard. Everything in that list is treated as untrusted:
// every field is checked here, and what does not fit is left out without an error.
import { parseColor, type Rgba } from './color.ts';
import type { ActionConfig, FeedConfig, Hass } from './types.ts';

/** Where each field is found in an item, unless the config says otherwise. */
export const FEED_FIELDS = {
  id: 'id', label: 'label', color: 'css_color', icon: 'icon', priority: 'priority', entity: 'entity',
  acknowledged: 'acknowledged', area: 'area', navigation_path: 'navigation_path',
};

export interface FeedItem {
  /** Unique in the list, also when ids are missing or used twice. */
  key: string;
  /** Empty when the item has none: it can't be acknowledged then. */
  id: string;
  label: string;
  /** Missing when it was no valid colour: shown in the warning colour. */
  color?: Rgba;
  icon?: string;
  priority: number;
  entity?: string;
  acknowledged: boolean;
  area?: string;
  path?: string;
}

export interface LegendItem { color?: Rgba; name?: string; meaning?: string; effect?: string }

type Log = (...args: unknown[]) => void;
type Raw = Record<string, unknown>;

const MAX_TEXT = 200;
const MAX_ID = 255;
const ICON = /^[\w-]{1,40}:[\w-]{1,80}$/;
const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
/** A page of this Home Assistant: "/…" or "#…", but not "//another.site". */
const PATH = /^(#|\/(?![/\\]))[^\s\\]*$/;
const YES = ['true', 'on', 'yes', '1'];

const isObject = (v: unknown): v is Raw => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** A string or a number as text; nothing else is. */
function plain(value: unknown): string {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)) ? String(value).trim() : '';
}
const numberOf = (value: unknown): number => {
  const n = Number(plain(value));
  return Number.isFinite(n) ? n : 0;
};
const short = (value: unknown): string => {
  const text = plain(value);
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
};
const matching = (value: unknown, re: RegExp): string | undefined => {
  const text = plain(value);
  return text.length <= MAX_ID && re.test(text) ? text : undefined;
};

/** The objects in an attribute that should hold a list of them. */
function objects(hass: Pick<Hass, 'states'>, entity: string | undefined, attribute: string, log?: Log): Raw[] {
  if (!entity) return [];
  const list: unknown = hass.states[entity]?.attributes?.[attribute];
  if (!Array.isArray(list)) {
    log?.('feed:', entity, 'has no list in', attribute);
    return [];
  }
  return list.filter((raw, i): raw is Raw => isObject(raw) || (log?.('feed: item', i, 'is not an object'), false));
}

/** Every usable alert, also the acknowledged ones: most important first, then by label, acknowledged last. */
export function readFeed(hass: Pick<Hass, 'states'>, feed: FeedConfig | undefined, log?: Log): FeedItem[] {
  if (!feed) return [];
  const from = { ...FEED_FIELDS, ...Object.fromEntries(Object.entries(feed.fields ?? {}).filter(([, v]) => v)) };
  const keys = new Set<string>();
  const items: FeedItem[] = [];
  for (const raw of objects(hass, feed.entity, feed.attribute || 'alerts', log)) {
    const label = short(raw[from.label]);
    if (!label) {
      log?.('feed: an item without a label is left out', raw);
      continue;
    }
    const id = plain(raw[from.id]);
    let key = id;
    for (let n = 1; !key || keys.has(key); n++) key = `${id}#${n}`;
    keys.add(key);
    const color = parseColor(raw[from.color]);
    if (!color) log?.('feed:', label, 'has no valid colour');
    items.push({
      key, label, color,
      id: id.length <= MAX_ID ? id : '', // cut short it would be another alert
      icon: matching(raw[from.icon], ICON),
      priority: numberOf(raw[from.priority]),
      entity: matching(raw[from.entity], ENTITY),
      acknowledged: YES.includes(String(raw[from.acknowledged]).toLowerCase()),
      area: short(raw[from.area]) || undefined,
      path: matching(raw[from.navigation_path], PATH),
    });
  }
  return items.sort((a, b) => Number(a.acknowledged) - Number(b.acknowledged) || b.priority - a.priority || a.label.localeCompare(b.label));
}

export const isActive = (item: FeedItem): boolean => !item.acknowledged;

/** The alerts a list shows: without the acknowledged ones when the config hides them. */
export const shownItems = (items: FeedItem[], feed: FeedConfig): FeedItem[] => (feed.show_acknowledged === 'hide' ? items.filter(isActive) : items);

/** The entity is missing or unavailable: an empty list then does not mean that all is well. */
export const feedAway = (hass: Pick<Hass, 'states'>, feed?: FeedConfig): boolean =>
  Boolean(feed?.entity) && (hass.states[feed!.entity!]?.state ?? 'unavailable') === 'unavailable';

const ID = /\{id\}/g;
const fill = (value: unknown, id: string): unknown => {
  // a function, because "$&" in an id means something to replace()
  if (typeof value === 'string') return value.replace(ID, () => id);
  if (Array.isArray(value)) return value.map((v) => fill(v, id));
  return isObject(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, id)])) : value;
};

/**
 * The acknowledge action of one alert: `{id}` in the values of its `data` becomes the alert's id.
 * Keys, the action's name and its target stay as they are. Run it with the helper in actions.ts,
 * which checks the result like any other action.
 */
export function acknowledgeAction(feed: FeedConfig, item: FeedItem): ActionConfig | undefined {
  const action = feed.acknowledge_action;
  if (!action?.action || action.action === 'none' || item.acknowledged || !item.id) return undefined;
  return action.data ? { ...action, data: fill(action.data, item.id) as Record<string, unknown> } : action;
}

/** Where "Go to" leads: the alert's page, or the details of its entity. */
export function goToAction(item: FeedItem): ActionConfig | undefined {
  if (item.path) return { action: 'navigate', navigation_path: item.path };
  return item.entity ? { action: 'more-info', entity: item.entity } : undefined;
}

/** The colour key: what is written in the card, then what Home Assistant keeps next to the alerts. */
export function readLegend(hass: Pick<Hass, 'states'>, entries: unknown, feed: FeedConfig | undefined, attribute = 'legend', log?: Log): LegendItem[] {
  const own = Array.isArray(entries) ? entries.filter(isObject) : [];
  return [...own, ...objects(hass, feed?.entity, attribute, log)]
    .map((raw) => ({ color: parseColor(raw.color), name: short(raw.name) || undefined, meaning: short(raw.meaning) || undefined, effect: short(raw.effect) || undefined }))
    .filter((item) => item.name || item.meaning);
}
