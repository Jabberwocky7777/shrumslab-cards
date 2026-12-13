// What each card's visual editor holds. Pure data, so the unit tests can check that every field
// has a label and a helper text and that edits round-trip.
import { actionFields, askedActionFields, colorFields, confirmationFields, setKey, valueField, type FormField } from '../lib/editing.ts';
import type { CardKind } from '../lib/validate.ts';
import { FEED_FIELDS } from '../lib/feed.ts';
import { en } from '../strings/en.ts';

type Obj = Record<string, any>;

export type Field =
  | FormField
  | { fields: (data: Obj) => FormField[] }
  /** Rows to add, remove and reorder, each with its own form. */
  | { list: string; scope: string; item: Field[]; blank: () => Obj; max?: number }
  /** A condition (`show_when`...). */
  | { condition: string }
  /** A closed group; with `nest` its fields live in a sub-object of the config, with texts of their own `scope`. */
  | { group: string; nest?: string; scope?: string; content: Field[] }
  /** Fields that only matter for some configs. */
  | { only: (data: Obj) => boolean; content: Field[] }
  /** The cards of the layout card. */
  | { cards: true };

/** The fields that matter for this config. */
export const fieldsFor = (fields: Field[], data: Obj): Exclude<Field, { only: unknown }>[] =>
  fields.flatMap((f) => ('only' in f ? (f.only(data) ? fieldsFor(f.content, data) : []) : [f]));

const text = { text: {} };
const bool = { boolean: {} };
const icon = { icon: {} };
const entity = (...domain: string[]) => ({ entity: domain.length ? { filter: { domain } } : {} });
const number = (min: number, max: number, step = 1, unit?: string) =>
  ({ number: { min, max, step, mode: 'box', ...(unit ? { unit_of_measurement: unit } : {}) } });
const select = (name: string) => ({
  select: { mode: 'dropdown', options: Object.entries(en.options[name]).map(([value, label]) => ({ value, label })) },
});

/** The icon picker shows the icon of the entity next to it until another one is chosen. */
const iconOf = (key = 'entity'): FormField => ({ name: 'icon', selector: icon, context: { icon_entity: key } });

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

const CHIP: Field[] = [
  { name: 'entity', selector: entity() }, { name: 'name', selector: text }, { name: 'text', selector: text }, iconOf(),
  { condition: 'show_when' }, { condition: 'warn_when' }, { condition: 'highlight_when' }, ACTIONS,
];
const CHIPS: Field = { list: 'chips', scope: 'chip', blank: () => ({}), item: CHIP };
const timeFormat: FormField = { name: 'time_format', selector: select('time_format'), ...asText('time_format') };
/** One action each, without hold and double tap. */
const runs = (...keys: string[]): Field[] => keys.map((key) => ({ fields: actionFields(key) }));

/** The alert feed. @param lists for cards that list the alerts, with buttons */
const feed = (lists: boolean): Field => ({ group: 'feed', nest: 'feed', scope: 'feed', content: [
  { name: 'entity', selector: entity() },
  { name: 'attribute', selector: text, default: 'alerts' },
  ...(lists ? [...runs('acknowledge_action'), { name: 'show_acknowledged', selector: select('show_acknowledged'), default: 'dim' }] : []),
  { group: 'fields', nest: 'fields', scope: 'feed_fields', content: Object.entries(FEED_FIELDS).map(([name, usual]) => ({ name, selector: text, default: usual })) },
] });
const isFeed = (d: Obj) => d.type === 'feed';
const STATUS_CHIPS: Field = { list: 'chips', scope: 'chip', blank: () => ({}), item: [
  { name: 'type', selector: select('chip_type'), default: 'entity' },
  { only: (d) => !isFeed(d), content: CHIP },
  { only: isFeed, content: [
    feed(true),
    { group: 'empty', nest: 'empty', scope: 'empty', content: [{ name: 'text', selector: text }, { name: 'icon', selector: icon }] },
    { name: 'auto_close_seconds', selector: number(5, 3600, 5, 's'), default: 30 },
    { group: 'feed_tap', scope: 'feed_tap', content: runs('tap_action') },
  ] },
] };

/** Where entities are. */
const PLACES: Field[] = [
  { name: 'area', selector: { area: { multiple: true } }, ...asList('area') },
  { name: 'floor', selector: { floor: { multiple: true } }, ...asList('floor') },
  { name: 'label', selector: { label: { multiple: true } }, ...asList('label') },
];
const several = (options: string[]) => ({ select: { multiple: true, custom_value: true, mode: 'dropdown', options } });
const securityRows = (list: string, domain: string): Field => ({ list, scope: 'security_row', blank: () => ({}), item: [
  { name: 'entity', selector: entity(domain) }, { name: 'name', selector: text },
  { name: 'battery_entity', selector: { entity: { filter: { domain: 'sensor', device_class: 'battery' } } } }, ACTIONS,
] });

const DOMAINS = ['light', 'switch', 'fan', 'input_boolean', 'media_player', 'cover', 'lock', 'climate', 'scene', 'script', 'binary_sensor',
  'humidifier', 'water_heater', 'vacuum', 'lawn_mower', 'valve', 'siren', 'remote', 'automation', 'button', 'input_button', 'sensor', 'person', 'timer'];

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
      { name: 'entity', selector: entity() }, { name: 'name', selector: text }, iconOf(),
      { name: 'style', selector: select('style'), default: 'default' }, ACTIONS,
    ] },
    { group: 'include', nest: 'include', content: [
      { name: 'domain', selector: several(DOMAINS), ...asList('domain') },
      ...PLACES,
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
    timeFormat,
    { name: 'show_ampm', selector: bool, default: true },
    { name: 'show_date', selector: bool, default: true },
    { name: 'weather', selector: entity('weather', 'sensor') },
    { name: 'weather_text', selector: text },
    STATUS_CHIPS,
    look(MUSIC),
  ],
  'mini-tile': [
    { name: 'entity', selector: entity() },
    { name: 'mode', selector: select('mode'), default: 'auto' },
    { name: 'name', selector: text },
    iconOf(),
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
      { name: 'severity', selector: select('severity'), default: 'warn' }, iconOf(), ACTIONS,
    ] },
    feed(true),
    { only: (d) => Boolean(d.feed), content: [{ group: 'severity_priority', nest: 'severity_priority', scope: 'severity_priority', content: [
      { name: 'alert', selector: number(-1e6, 1e6), default: 300 }, { name: 'warn', selector: number(-1e6, 1e6), default: 200 }, { name: 'info', selector: number(-1e6, 1e6), default: 100 },
    ] }] },
    { name: 'show_when_empty', selector: bool, default: false },
    { name: 'empty_text', selector: text },
    look(STAT),
  ],
  legend: [
    { name: 'title', selector: text },
    { list: 'entries', scope: 'entry', blank: () => ({ color: [255, 0, 0], name: '' }), item: [
      { fields: (d) => [{ name: 'color', selector: typeof d.color === 'string' ? text : { color_rgb: {} } }] },
      { name: 'name', selector: text }, { name: 'meaning', selector: text }, { name: 'effect', selector: text },
    ] },
    feed(false),
    { only: (d) => Boolean(d.feed), content: [{ name: 'legend_attribute', selector: text, default: 'legend' }] },
    { name: 'layout', selector: select('legend_layout'), default: 'list' },
    { fields: (d) => (d.layout === 'grid' ? [{ name: 'columns', selector: number(1, 12), default: 2 }] : []) },
    { name: 'compact', selector: bool, default: false },
    look(MUSIC),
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
  appliance: [
    { name: 'title', selector: text },
    { list: 'appliances', scope: 'appliance', blank: () => ({}), item: [
      { name: 'status_entity', selector: entity() }, { name: 'name', selector: text }, iconOf('status_entity'),
      { name: 'remaining_entity', selector: entity('sensor', 'number', 'timer') },
      { name: 'end_time_entity', selector: entity('sensor', 'input_datetime', 'timer') },
      { name: 'progress_entity', selector: entity('sensor', 'number') },
      { condition: 'running_when' }, { condition: 'done_when' },
      { name: 'needs_attention_entity', selector: entity('counter', 'binary_sensor', 'input_boolean', 'sensor') },
      { name: 'attention_text', selector: text },
      ...runs('clear_action'),
      { name: 'error_entity', selector: entity('sensor', 'binary_sensor', 'event') },
      ACTIONS,
    ] },
    { name: 'progress', selector: select('progress'), default: 'ring' },
    { name: 'hide_when_idle', selector: bool, default: false },
    look(STAT),
  ],
  pets: [
    { name: 'title', selector: text },
    { list: 'pets', scope: 'pet', blank: () => ({}), item: [
      { name: 'name', selector: text },
      { name: 'icon_or_picture', selector: text },
      { name: 'last_fed_entity', selector: entity('sensor', 'input_datetime', 'button', 'input_button', 'event') },
      { name: 'visits_entity', selector: entity('sensor', 'counter') },
      { name: 'weight_entity', selector: entity('sensor') },
      { fields: askedActionFields('feed_action', 'feed_confirmation') },
      ACTIONS,
    ] },
    { name: 'overdue_after', selector: number(0, 1000, 0.5, 'h'), default: 12 },
    { fields: askedActionFields('feed_all_action', 'feed_all_confirmation') },
    { group: 'litter', nest: 'litter', content: [
      { name: 'level_entity', selector: entity('sensor', 'number') },
      { name: 'low_below', selector: number(0, 100, 1, '%'), default: 20 },
      { name: 'drawer_entity', selector: entity('sensor', 'number') },
      { name: 'full_above', selector: number(0, 100, 1, '%'), default: 80 },
      { name: 'status_entity', selector: entity() },
    ] },
    look(MUSIC),
  ],
  people: [
    { name: 'title', selector: text },
    { name: 'layout', selector: select('people_layout'), default: 'row' },
    { list: 'people', scope: 'person', blank: () => ({}), item: [
      { name: 'entity', selector: entity('person', 'device_tracker') }, { name: 'name', selector: text }, { name: 'picture', selector: text },
      { name: 'room_entity', selector: entity('sensor', 'input_select', 'input_text') },
      { name: 'battery_entity', selector: entity('sensor') },
      { fields: askedActionFields('find_action', 'find_confirmation') },
      ACTIONS,
    ] },
    { name: 'battery_warn_below', selector: number(0, 100, 1, '%'), default: 20 },
    look(MUSIC),
  ],
  workout: [
    { name: 'status_entity', selector: entity() },
    { name: 'name', selector: text },
    { name: 'speed_entity', selector: entity('sensor', 'number') },
    { name: 'distance_entity', selector: entity('sensor') },
    { name: 'steps_entity', selector: entity('sensor') },
    { name: 'time_entity', selector: entity('sensor', 'timer') },
    { name: 'target_speed_entity', selector: entity('number', 'input_number') },
    { name: 'speed_presets', selector: several(['1', '1.5', '2', '2.5', '3', '4', '5', '6']),
      get: (d) => d.speed_presets?.map?.(String),
      set: (d, v?: string[]) => setKey(d, 'speed_presets', (v ?? []).map((n) => Number(String(n).replace(',', '.'))).filter((n) => Number.isFinite(n))) },
    { name: 'speed_step', selector: number(0.1, 10, 0.1) },
    ...runs('start_action', 'pause_action', 'stop_action', 'reconnect_action'),
    { name: 'hide_when_idle', selector: bool, default: true },
    { condition: 'show_when' }, { condition: 'running_when' }, { condition: 'paused_when' },
    ACTIONS,
    look(MUSIC),
  ],
  screensaver: [
    { name: 'idle_seconds', selector: number(5, 86_400, 5, 's'), default: 120 },
    { name: 'dim', selector: { number: { min: 0, max: 1, step: 0.01, mode: 'slider' } }, default: 0.94 },
    { name: 'shift_seconds', selector: number(0, 86_400, 5, 's'), default: 60 },
    timeFormat,
    { name: 'show_date', selector: bool, default: true },
    { name: 'media_player', selector: entity('media_player') },
    CHIPS,
    feed(false),
    { only: (d) => Boolean(d.feed), content: [{ name: 'edge', selector: select('edge'), default: 'top' }] },
    { condition: 'sleep_when' }, { condition: 'wake_when' }, { condition: 'pause_when' },
    { name: 'pause_on_popup', selector: bool, default: false },
    ...runs('on_sleep_action', 'on_wake_action'),
    look(MUSIC),
  ],
  security: [
    { name: 'title', selector: text },
    securityRows('locks', 'lock'),
    securityRows('covers', 'cover'),
    securityRows('contacts', 'binary_sensor'),
    { name: 'alarm_entity', selector: entity('alarm_control_panel') },
    { name: 'show_lock_all', selector: bool, default: false },
    { name: 'show_close_all', selector: bool, default: false },
    { name: 'allow_unlock', selector: bool, default: false },
    { name: 'battery_warn_below', selector: number(0, 100, 1, '%'), default: 20 },
    look(MUSIC),
  ],
  battery: [
    { name: 'title', selector: text },
    { name: 'show', selector: select('show'), default: 'all' },
    { name: 'limit', selector: number(1, 500), default: 8 },
    { group: 'battery_include', nest: 'include', content: [...PLACES, { name: 'integration', selector: several(['matter', 'mobile_app', 'mqtt', 'zha', 'zwave_js']), ...asList('integration') }] },
    { name: 'entities', selector: { entity: { multiple: true, filter: { domain: ['sensor', 'binary_sensor', 'device_tracker', 'vacuum', 'lock', 'climate', 'remote'] } } } },
    { name: 'exclude', selector: { entity: { multiple: true } } },
    { name: 'warn_below', selector: number(0, 100, 1, '%'), default: 20 },
    { name: 'alert_below', selector: number(0, 100, 1, '%'), default: 10 },
    { list: 'overrides', scope: 'override', blank: () => ({ domain: 'lock', warn_below: 30 }), item: [
      { name: 'domain', selector: { select: { custom_value: true, mode: 'dropdown', options: ['lock', 'binary_sensor', 'climate', 'cover', 'device_tracker', 'remote', 'vacuum'] } } },
      { name: 'warn_below', selector: number(0, 100, 1, '%') }, { name: 'alert_below', selector: number(0, 100, 1, '%') },
    ] },
    { name: 'show_last_seen', selector: bool, default: true },
    { name: 'offline_entity', selector: entity('sensor') },
    ACTIONS,
    look(MUSIC),
  ],
  modes: [
    { name: 'title', selector: text },
    { list: 'modes', scope: 'mode', blank: () => ({}), item: [
      { name: 'entity', selector: entity() }, { name: 'name', selector: text }, iconOf(),
      { condition: 'active_when' }, { fields: confirmationFields }, ACTIONS,
    ] },
    { name: 'layout', selector: select('modes_layout'), default: 'row' },
    { fields: (d) => (d.layout === 'grid' ? [{ name: 'columns', selector: number(1, 12), default: 2 }] : []) },
    { name: 'compact', selector: bool, default: false },
    look(MUSIC),
  ],
  climate: [
    { name: 'title', selector: text },
    { list: 'thermostats', scope: 'thermostat', blank: () => ({}), item: [
      { name: 'entity', selector: entity('climate', 'water_heater') }, { name: 'name', selector: text },
      ...runs('fan_action'), { condition: 'fan_active_when' }, ACTIONS,
    ] },
    { name: 'show_modes', selector: bool, default: false },
    look(MUSIC),
  ],
  'camera-snapshot': [
    { name: 'entity', selector: entity('camera', 'image') },
    { name: 'name', selector: text },
    { name: 'show_name', selector: bool, default: true },
    { name: 'refresh_seconds', selector: number(5, 3600, 1, 's'), default: 10 },
    { name: 'activity_entity', selector: entity('sensor', 'event', 'input_datetime') },
    { name: 'motion_entity', selector: entity('binary_sensor', 'input_boolean') },
    { name: 'aspect_ratio', selector: text, default: '16:9', ...asText('aspect_ratio') },
    { name: 'fit', selector: select('camera_fit'), default: 'cover' },
    ACTIONS,
    look(MUSIC),
  ],
};
