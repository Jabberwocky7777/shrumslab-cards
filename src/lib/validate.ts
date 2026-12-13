// Config checks for setConfig(). They refuse what cannot work and leave the rest alone: a card
// that was just added in the editor, with no entity yet, is valid and shows a hint instead.
// Unknown keys are never an error and never removed.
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
  for (const key of GESTURES) {
    if (absent(value[key])) continue;
    if (!isObject(value[key]) || typeof value[key].action !== 'string') throw new ConfigError(`${where}${key} needs an "action", such as { action: more-info }`);
  }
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
const row = (item: Obj, where: string) => { entity(`${where} entity`, item.entity); actions(`${where} `, item); };
const card = (item: unknown, where: string) => {
  if (!isObject(item) || typeof item.type !== 'string') throw new ConfigError(`${where} must be a card with a "type"`);
};

const CHECKS: Record<string, (c: Obj) => void> = {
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
    if (!absent(c.include) && !isObject(c.include)) throw new ConfigError('include must hold area, floor, label or domain');
    if (!absent(c.exclude) && !Array.isArray(c.exclude)) throw new ConfigError('exclude must be a list of entities');
    oneOf('sort', c.sort, ['name', 'area', 'manual']);
    oneOf('group_by', c.group_by, ['none', 'area']);
  },
  'status-bar': (c) => {
    oneOf('time_format', c.time_format, ['12', '24']);
    entity('weather', c.weather);
    list('chips', c.chips, (chip, where) => {
      row(chip, where);
      for (const key of ['show_when', 'warn_when', 'highlight_when']) condition(`${where} ${key}`, chip[key]);
    });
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
};

export type CardKind = 'now-playing' | 'stat-bars' | 'tile-grid' | 'status-bar' | 'mini-tile' | 'attention' | 'panel-layout';

export function validate(kind: CardKind, config: unknown): void {
  if (!isObject(config)) throw new ConfigError('The card has no configuration');
  oneOf('theme', (config as BaseConfig).theme, ['shrumslab', 'auto']);
  actions('', config);
  CHECKS[kind](config);
}
