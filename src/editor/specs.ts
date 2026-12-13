// What each card's visual editor holds. Pure data, so the unit tests can check that every field
// has a label and a helper text and that edits round-trip.
import { actionFields, colorFields, confirmationFields, valueField, type FormField } from '../lib/editing.ts';
import type { CardKind } from '../lib/validate.ts';
import { en } from '../strings/en.ts';

type Obj = Record<string, any>;

export type Field =
  | FormField
  | { fields: (data: Obj) => FormField[] }
  /** Rows to add, remove and reorder, each with its own form. */
  | { list: string; scope: string; item: Field[]; blank: () => Obj; max?: number }
  /** A condition (`show_when`...). */
  | { condition: string }
  /** A closed group; with `nest` its fields live in a sub-object of the config. */
  | { group: string; nest?: string; content: Field[] }
  /** The cards of the layout card. */
  | { cards: true };

const text = { text: {} };
const bool = { boolean: {} };
const icon = { icon: {} };
const entity = (...domain: string[]) => ({ entity: domain.length ? { filter: { domain } } : {} });
const number = (min: number, max: number, step = 1, unit?: string) =>
  ({ number: { min, max, step, mode: 'box', ...(unit ? { unit_of_measurement: unit } : {}) } });
const select = (name: string) => ({
  select: { mode: 'dropdown', options: Object.entries(en.options[name]).map(([value, label]) => ({ value, label })) },
});

const ACTIONS: Field = {
  group: 'actions',
  content: ['tap_action', 'hold_action', 'double_tap_action'].map((key) => ({ fields: actionFields(key) })),
};
const look = (accent: number[], ...more: Field[]): Field => ({
  group: 'look',
  content: [
    { name: 'theme', selector: select('theme'), default: 'shrumslab' },
    { fields: colorFields('accent', accent) },
    ...more,
    { name: 'debug', selector: bool, default: false },
  ],
});

const MUSIC = [111, 214, 203];
const STAT = [143, 179, 255];
const LIGHT = [242, 196, 109];

/** The pickers give lists; a config may hold one value as plain text. */
const asList = (name: string): Pick<FormField, 'get'> =>
  ({ get: (d) => (d[name] === undefined ? undefined : Array.isArray(d[name]) ? d[name] : [d[name]]) });
const asText = (name: string): Pick<FormField, 'get'> => ({ get: (d) => (d[name] === undefined ? undefined : String(d[name])) });

export const CONDITION_FIELDS: Field[] = [
  { name: 'entity', selector: entity() },
  { fields: valueField('state') },
  { fields: valueField('state_not') },
  { name: 'above', selector: number(-1e9, 1e9, 0.01) },
  { name: 'below', selector: number(-1e9, 1e9, 0.01) },
  { name: 'attribute', selector: text },
];

export const COLUMN_FIELDS: Field[] = [{ name: 'weight', selector: number(0.5, 10, 0.1), default: 1 }];

const DOMAINS = ['light', 'switch', 'fan', 'input_boolean', 'media_player', 'cover', 'lock', 'climate', 'scene', 'script', 'binary_sensor'];

// The columns option is a number or "auto", which a dropdown can only give as text.
const columnsField: FormField = {
  name: 'columns', selector: select('columns'), default: '2', ...asText('columns'),
  set: (d, v) => {
    const { columns: _old, ...rest } = d;
    return !v || v === '2' ? rest : { ...rest, columns: v === 'auto' ? v : Number(v) };
  },
};

export const SPECS: Record<CardKind, Field[]> = {
  'now-playing': [
    { name: 'entity', selector: entity('media_player') },
    { name: 'speaker_name', selector: text },
    { name: 'layout', selector: select('layout'), default: 'full' },
    { name: 'art_size', selector: number(48, 400, 4, 'px'), default: 176 },
    { name: 'volume_entity', selector: entity('media_player') },
    { name: 'show_source', selector: bool, default: false },
    { name: 'show_up_next', selector: bool, default: false },
    { name: 'show_favorite', selector: bool, default: false },
    { name: 'show_queue', selector: bool, default: false },
    { name: 'show_search', selector: bool, default: false },
    { name: 'show_crossfade', selector: bool, default: false },
    { fields: (d) => (d.show_crossfade ? [{ name: 'crossfade_entity', selector: entity('switch', 'input_boolean') }] : []) },
    { list: 'buttons', scope: 'button', max: 4, blank: () => ({ name: 'Button', icon: 'mdi:star' }), item: [
      { name: 'name', selector: text }, { name: 'icon', selector: icon }, ACTIONS,
    ] },
    ACTIONS,
    look(MUSIC),
  ],
  'stat-bars': [
    { name: 'entity', selector: entity('sensor', 'input_number', 'counter', 'number') },
    { name: 'name', selector: text },
    { name: 'goal', selector: number(0, 1e9, 0.01) },
    { name: 'stat_type', selector: select('stat_type'), default: 'max' },
    { name: 'days', selector: number(2, 31), default: 7 },
    { name: 'highlight_goal', selector: bool, default: true },
    { name: 'status_entity', selector: entity() },
    { name: 'secondary_entity', selector: entity() },
    { name: 'secondary_name', selector: text },
    ACTIONS,
    look(STAT, { fields: colorFields('goal_color', MUSIC) }),
  ],
  'tile-grid': [
    { name: 'title', selector: text },
    columnsField,
    { list: 'tiles', scope: 'tile', blank: () => ({}), item: [
      { name: 'entity', selector: entity() }, { name: 'name', selector: text }, { name: 'icon', selector: icon },
      { name: 'style', selector: select('style'), default: 'default' }, ACTIONS,
    ] },
    { group: 'include', nest: 'include', content: [
      { name: 'domain', selector: { select: { multiple: true, custom_value: true, mode: 'dropdown', options: DOMAINS } }, ...asList('domain') },
      { name: 'area', selector: { area: { multiple: true } }, ...asList('area') },
      { name: 'floor', selector: { floor: { multiple: true } }, ...asList('floor') },
      { name: 'label', selector: { label: { multiple: true } }, ...asList('label') },
    ] },
    { name: 'exclude', selector: { entity: { multiple: true } } },
    { name: 'sort', selector: select('sort'), default: 'manual' },
    { name: 'group_by', selector: select('group_by'), default: 'none' },
    { name: 'show_all_off', selector: bool, default: true },
    { name: 'show_brightness', selector: bool, default: true },
    look(LIGHT),
  ],
  'status-bar': [
    { name: 'show_clock', selector: bool, default: true },
    { name: 'time_format', selector: select('time_format'), ...asText('time_format') },
    { name: 'show_ampm', selector: bool, default: true },
    { name: 'show_date', selector: bool, default: true },
    { name: 'weather', selector: entity('weather', 'sensor') },
    { name: 'weather_text', selector: text },
    { list: 'chips', scope: 'chip', blank: () => ({}), item: [
      { name: 'entity', selector: entity() }, { name: 'name', selector: text }, { name: 'text', selector: text }, { name: 'icon', selector: icon },
      { condition: 'show_when' }, { condition: 'warn_when' }, { condition: 'highlight_when' }, ACTIONS,
    ] },
    look(MUSIC),
  ],
  'mini-tile': [
    { name: 'entity', selector: entity() },
    { name: 'mode', selector: select('mode'), default: 'auto' },
    { name: 'name', selector: text },
    { name: 'icon', selector: icon },
    { name: 'show_buttons', selector: bool, default: false },
    { name: 'active_name', selector: text },
    { condition: 'active_when' },
    { fields: confirmationFields },
    ACTIONS,
    look(MUSIC),
  ],
  attention: [
    { name: 'title', selector: text },
    { list: 'items', scope: 'item', blank: () => ({ severity: 'warn' }), item: [
      { name: 'entity', selector: entity() }, { condition: 'when' }, { name: 'text', selector: text },
      { name: 'severity', selector: select('severity'), default: 'warn' }, { name: 'icon', selector: icon }, ACTIONS,
    ] },
    { name: 'show_when_empty', selector: bool, default: false },
    { name: 'empty_text', selector: text },
    look(STAT),
  ],
  'panel-layout': [
    { cards: true },
    { name: 'fit', selector: bool, default: true },
    { name: 'stack_below', selector: number(0, 3000, 10, 'px'), default: 700 },
    { name: 'gap', selector: number(0, 60, 1, 'px'), default: 14, get: (d) => (d.gap === undefined ? undefined : parseFloat(d.gap)) },
    { name: 'padding', selector: text, ...asText('padding') },
    { name: 'max_height', selector: text, ...asText('max_height') },
    { name: 'theme', selector: select('theme'), default: 'shrumslab' },
  ],
};
