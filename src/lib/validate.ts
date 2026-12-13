// Config checks for setConfig(). They refuse what cannot work and leave the rest alone: a card
// that was just added in the editor, with no entity yet, is valid and shows a hint instead.
// Unknown keys are never an error and never removed.
import { ratioPercent } from './snapshot.ts';
import type { BaseConfig } from './types.ts';

export class ConfigError extends Error {}

const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const GESTURES = ['tap_action', 'hold_action', 'double_tap_action'];

type Obj = Record<string, any>;
const isObject = (v: unknown): v is Obj => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const absent = (v: unknown) => v === undefined || v === null || v === '';

function entity(where: string, value: unknown) {
  if (!absent(value) && (typeof value !== 'string' || !ENTITY.test(value))) {
    throw new ConfigError(`${where}: "${String(value)}" is not an entity id such as light.kitchen`);
  }
}
function number(where: string, value: unknown, min: number, max: number) {
  if (absent(value)) return;
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) throw new ConfigError(`${where} must be a number from ${min} to ${max}`);
}
function oneOf(where: string, value: unknown, options: string[]) {
  if (!absent(value) && !options.includes(String(value))) throw new ConfigError(`${where} must be one of: ${options.join(', ')}`);
}
function actions(where: string, value: Obj) {
  for (const key of GESTURES) action(`${where}${key}`, value[key]);
}
function condition(where: string, value: unknown) {
  if (absent(value)) return;
  if (Array.isArray(value)) { value.forEach((c) => condition(where, c)); return; }
  if (!isObject(value)) throw new ConfigError(`${where} must be a condition such as { state: "on" }`);
  entity(`${where} entity`, value.entity);
  for (const key of ['any', 'all']) {
    if (value[key] === undefined) continue;
    if (!Array.isArray(value[key])) throw new ConfigError(`${where}: "${key}" must be a list of conditions`);
    condition(where, value[key]);
  }
  for (const key of ['above', 'below']) {
    if (!absent(value[key]) && !Number.isFinite(Number(value[key]))) throw new ConfigError(`${where}: "${key}" must be a number`);
  }
}
function list(where: string, value: unknown, check: (item: Obj, where: string) => void) {
  if (absent(value)) return;
  if (!Array.isArray(value)) throw new ConfigError(`${where} must be a list`);
  value.forEach((item, i) => {
    if (!isObject(item)) throw new ConfigError(`${where} #${i + 1} must be an object`);
    check(item, `${where} #${i + 1}`);
  });
}
/** Options that hold an entity each. */
const entities = (where: string, value: Obj, keys: string[]) => keys.forEach((key) => entity(`${where}${key}`, value[key]));
const action = (where: string, value: unknown) => {
  if (!absent(value) && (!isObject(value) || typeof value.action !== 'string')) throw new ConfigError(`${where} needs an "action", such as { action: more-info }`);
};
const row = (item: Obj, where: string) => { entity(`${where} entity`, item.entity); actions(`${where} `, item); };
const card = (item: unknown, where: string) => {
  if (!isObject(item) || typeof item.type !== 'string') throw new ConfigError(`${where} must be a card with a "type"`);
};

const include = (c: Obj) => {
  if (!absent(c.include) && !isObject(c.include)) throw new ConfigError('include must hold area, floor, label, domain or integration');
  if (!absent(c.exclude) && !Array.isArray(c.exclude)) throw new ConfigError('exclude must be a list of entities');
};
const feed = (where: string, value: unknown) => {
  if (absent(value)) return;
  if (!isObject(value)) throw new ConfigError(`${where} must hold an entity, such as { entity: sensor.house_alerts }`);
  entity(`${where} entity`, value.entity);
  if (!absent(value.attribute) && typeof value.attribute !== 'string') throw new ConfigError(`${where} attribute must be the name of an attribute`);
  if (!absent(value.fields) && (!isObject(value.fields) || Object.values(value.fields).some((v) => !absent(v) && typeof v !== 'string'))) {
    throw new ConfigError(`${where} fields must hold names, such as { label: title }`);
  }
  action(`${where} acknowledge_action`, value.acknowledge_action);
  oneOf(`${where} show_acknowledged`, value.show_acknowledged, ['dim', 'hide', 'show']);
};
const chips = (value: unknown, types: string[]) => list('chips', value, (chip, where) => {
  row(chip, where);
  oneOf(`${where} type`, chip.type, types);
  feed(`${where} feed`, chip.feed);
  if (!absent(chip.empty) && !isObject(chip.empty)) throw new ConfigError(`${where} empty must hold a text or an icon`);
  number(`${where} auto_close_seconds`, chip.auto_close_seconds, 5, 3600);
  for (const key of ['show_when', 'warn_when', 'highlight_when']) condition(`${where} ${key}`, chip[key]);
});

const CHECKS: Record<CardKind, (c: Obj) => void> = {
  'now-playing': (c) => {
    entity('entity', c.entity);
    entity('volume_entity', c.volume_entity);
    entity('crossfade_entity', c.crossfade_entity);
    oneOf('layout', c.layout, ['full', 'compact']);
    number('art_size', c.art_size, 48, 600);
    list('buttons', c.buttons, row);
    if (c.buttons?.length > 4) throw new ConfigError('buttons: 4 at most');
  },
  'stat-bars': (c) => {
    for (const key of ['entity', 'status_entity', 'secondary_entity']) entity(key, c[key]);
    number('goal', c.goal, 0, 1e12);
    number('days', c.days, 1, 31);
    oneOf('stat_type', c.stat_type, ['max', 'sum', 'mean', 'change']);
  },
  'tile-grid': (c) => {
    if (!absent(c.columns) && c.columns !== 'auto') number('columns', c.columns, 1, 12);
    list('tiles', c.tiles, (t, where) => { row(t, where); oneOf(`${where} style`, t.style, ['default', 'outline']); });
    include(c);
    oneOf('sort', c.sort, ['name', 'area', 'manual']);
    oneOf('group_by', c.group_by, ['none', 'area']);
  },
  'status-bar': (c) => {
    oneOf('time_format', c.time_format, ['12', '24']);
    entity('weather', c.weather);
    chips(c.chips, ['entity', 'feed']);
  },
  'mini-tile': (c) => {
    entity('entity', c.entity);
    oneOf('mode', c.mode, ['auto', 'climate', 'action', 'generic']);
    condition('active_when', c.active_when);
  },
  attention: (c) => {
    list('items', c.items, (item, where) => {
      row(item, where);
      condition(`${where} when`, item.when);
      oneOf(`${where} severity`, item.severity, ['info', 'warn', 'alert']);
    });
    feed('feed', c.feed);
    if (absent(c.severity_priority)) return;
    if (!isObject(c.severity_priority)) throw new ConfigError('severity_priority must hold numbers for alert, warn and info');
    for (const key of ['alert', 'warn', 'info']) number(`severity_priority ${key}`, c.severity_priority[key], -1e9, 1e9);
  },
  'panel-layout': (c) => {
    if (!absent(c.header)) card(c.header, 'header');
    list('columns', c.columns, (column, where) => {
      number(`${where} weight`, column.weight, 0.1, 100);
      list(`${where} cards`, column.cards, card);
    });
    list('extra_cards', c.extra_cards, card);
    number('stack_below', c.stack_below, 0, 10000);
  },
  appliance: (c) => {
    oneOf('progress', c.progress, ['ring', 'bar']);
    list('appliances', c.appliances, (a, where) => {
      entities(`${where} `, a, ['status_entity', 'remaining_entity', 'end_time_entity', 'progress_entity', 'needs_attention_entity', 'error_entity']);
      for (const key of ['running_when', 'done_when']) condition(`${where} ${key}`, a[key]);
      actions(`${where} `, a);
      action(`${where} clear_action`, a.clear_action);
    });
  },
  pets: (c) => {
    list('pets', c.pets, (pet, where) => {
      entities(`${where} `, pet, ['weight_entity', 'visits_entity', 'last_fed_entity']);
      actions(`${where} `, pet);
      action(`${where} feed_action`, pet.feed_action);
    });
    number('overdue_after', c.overdue_after, 0, 1000);
    action('feed_all_action', c.feed_all_action);
    if (absent(c.litter)) return;
    if (!isObject(c.litter)) throw new ConfigError('litter must hold level_entity, drawer_entity or status_entity');
    entities('litter ', c.litter, ['level_entity', 'drawer_entity', 'status_entity']);
    for (const key of ['low_below', 'full_above']) number(`litter ${key}`, c.litter[key], 0, 100);
  },
  people: (c) => {
    oneOf('layout', c.layout, ['row', 'list', 'chips']);
    number('battery_warn_below', c.battery_warn_below, 0, 100);
    list('people', c.people, (person, where) => {
      row(person, where);
      entities(`${where} `, person, ['room_entity', 'battery_entity']);
      action(`${where} find_action`, person.find_action);
    });
  },
  workout: (c) => {
    entities('', c, ['status_entity', 'speed_entity', 'distance_entity', 'steps_entity', 'time_entity', 'target_speed_entity']);
    for (const key of ['running_when', 'paused_when', 'show_when']) condition(key, c[key]);
    for (const key of ['start_action', 'pause_action', 'stop_action', 'reconnect_action']) action(key, c[key]);
    number('speed_step', c.speed_step, 0.01, 100);
    if (!absent(c.speed_presets) && !Array.isArray(c.speed_presets)) throw new ConfigError('speed_presets must be a list of numbers');
    for (const n of c.speed_presets || []) number('speed_presets', n, 0, 1000);
  },
  security: (c) => {
    for (const key of ['locks', 'covers', 'contacts']) list(key, c[key], (r, where) => { row(r, where); entity(`${where} battery_entity`, r.battery_entity); });
    entity('alarm_entity', c.alarm_entity);
    number('battery_warn_below', c.battery_warn_below, 0, 100);
  },
  battery: (c) => {
    include(c);
    if (!absent(c.entities) && !Array.isArray(c.entities)) throw new ConfigError('entities must be a list of entities');
    for (const id of c.entities || []) entity('entities', id);
    oneOf('show', c.show, ['low', 'all']);
    number('limit', c.limit, 1, 500);
    const limits = (where: string, v: Obj) => { for (const key of ['warn_below', 'alert_below']) number(`${where}${key}`, v[key], 0, 100); };
    limits('', c);
    list('overrides', c.overrides, (o, where) => limits(`${where} `, o));
    entity('offline_entity', c.offline_entity);
  },
  modes: (c) => {
    list('modes', c.modes, (mode, where) => { row(mode, where); condition(`${where} active_when`, mode.active_when); });
    oneOf('layout', c.layout, ['row', 'wrap', 'grid']);
    number('columns', c.columns, 1, 12);
  },
  legend: (c) => {
    list('entries', c.entries, () => {});
    feed('feed', c.feed);
    if (!absent(c.legend_attribute) && typeof c.legend_attribute !== 'string') throw new ConfigError('legend_attribute must be the name of an attribute');
    oneOf('layout', c.layout, ['list', 'grid']);
    number('columns', c.columns, 1, 12);
  },
  climate: (c) => {
    list('thermostats', c.thermostats, (item, where) => {
      row(item, where);
      action(`${where} fan_action`, item.fan_action);
      condition(`${where} fan_active_when`, item.fan_active_when);
    });
  },
  'camera-snapshot': (c) => {
    entities('', c, ['entity', 'activity_entity', 'motion_entity']);
    number('refresh_seconds', c.refresh_seconds, 5, 3600);
    oneOf('fit', c.fit, ['cover', 'contain']);
    if (!absent(c.aspect_ratio) && ratioPercent(c.aspect_ratio) === undefined) throw new ConfigError('aspect_ratio must be a shape such as 16:9');
  },
  screensaver: (c) => {
    number('idle_seconds', c.idle_seconds, 5, 86_400);
    number('dim', c.dim, 0, 1);
    number('shift_seconds', c.shift_seconds, 0, 86_400);
    oneOf('time_format', c.time_format, ['12', '24']);
    entity('media_player', c.media_player);
    chips(c.chips, ['entity']); // alerts have their own place here: `feed`
    feed('feed', c.feed);
    oneOf('edge', c.edge, ['top', 'all', 'none']);
    for (const key of ['sleep_when', 'wake_when', 'pause_when']) condition(key, c[key]);
    for (const key of ['on_sleep_action', 'on_wake_action']) action(key, c[key]);
  },
};

export type CardKind = 'legend' | 'security' | 'battery' | 'modes' | 'climate' | 'camera-snapshot'
  | 'appliance' | 'pets' | 'people' | 'workout' | 'screensaver' | 'now-playing' | 'stat-bars' | 'tile-grid' | 'status-bar' | 'mini-tile' | 'attention' | 'panel-layout';

export function validate(kind: CardKind, config: unknown): void {
  if (!isObject(config)) throw new ConfigError('The card has no configuration');
  oneOf('theme', (config as BaseConfig).theme, ['shrumslab', 'auto']);
  actions('', config);
  CHECKS[kind](config);
}
