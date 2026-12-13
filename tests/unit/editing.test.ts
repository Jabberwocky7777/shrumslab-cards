import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLUMN_FIELDS, CONDITION_FIELDS, SPECS, fieldsFor, type Field } from '../../src/editor/specs.ts';
import { applyForm, deepEqual, fromRows, moveItem, readField, setKey, toRows, type FormField } from '../../src/lib/editing.ts';
import type { CardKind } from '../../src/lib/validate.ts';
import { en, fieldText } from '../../src/strings/en.ts';
// @ts-expect-error plain JavaScript
import { family, house, phone, tablet } from '../../demo/layouts.js';

type Obj = Record<string, any>;
const form = (fields: Field[], data: Obj): FormField[] => fieldsFor(fields, data).flatMap((f) => ('selector' in f ? [f] : 'fields' in f ? f.fields(data) : []));
const show = (fields: FormField[], data: Obj) => Object.fromEntries(fields.map((f) => [f.name, readField(f, data)]));

/** Every form of an editor with the part of the config it edits. */
function walk(fields: Field[], data: Obj, scope: string, visit: (fields: FormField[], data: Obj, scope: string) => void) {
  visit(form(fields, data), data, scope);
  for (const f of fieldsFor(fields, data)) {
    if ('list' in f) for (const item of data[f.list]?.length ? data[f.list] : [f.blank()]) walk(f.item, item, f.scope, visit);
    if ('group' in f) walk(f.content, f.nest ? data[f.nest] ?? {} : data, f.scope ?? scope, visit);
    if ('condition' in f) for (const row of toRows(data[f.condition]).rows) if (!row.any && !row.all) walk(CONDITION_FIELDS, row, 'condition', visit);
  }
}

const cards: Obj[] = [tablet, family, house, phone].flatMap((layout: Obj) => [layout, layout.header, ...layout.columns.flatMap((c: Obj) => c.cards), ...(layout.extra_cards ?? [])]);
const kindOf = (c: Obj) => c.type.replace(/^custom:shrumslab-/, '').replace(/-card$/, '') as CardKind;

test('every field of every editor has a label and a helper text', () => {
  const everything = { accent: [1, 2, 3], goal_color: [1, 2, 3], confirmation: true, tap_action: { action: 'toggle', confirmation: true }, hold_action: { action: 'toggle' }, double_tap_action: { action: 'url' },
    feed_action: { action: 'toggle' }, feed_all_action: { action: 'toggle' }, find_action: { action: 'toggle' }, fan_action: { action: 'toggle' }, layout: 'grid',
    feed: { acknowledge_action: { action: 'toggle' } }, chips: [{}, { type: 'feed', tap_action: { action: 'toggle' } }] };
  const check = (fields: FormField[], _d: Obj, scope: string) => {
    for (const f of fields) {
      const [label, helper] = fieldText(scope, f.label ?? f.name);
      assert.ok(label && label !== f.name && helper, `${scope}.${f.label ?? f.name}`);
    }
  };
  for (const [kind, fields] of Object.entries(SPECS)) walk(fields, everything, kind, check);
  walk(CONDITION_FIELDS, {}, 'condition', check);
  walk(COLUMN_FIELDS, {}, 'panel-layout', check);
  for (const spec of Object.values(SPECS)) {
    for (const f of fieldsFor(spec, everything)) {
      const key = 'list' in f ? f.list : 'condition' in f ? f.condition : 'group' in f ? f.group : '';
      if (key) assert.ok((en.editor as Obj)[key], key);
    }
  }
});

test('opening an editor and changing nothing changes nothing', () => {
  for (const config of cards) {
    walk(SPECS[kindOf(config)], config, kindOf(config), (fields, data) => assert.equal(applyForm(fields, data, show(fields, data)), data));
  }
});

test('a feed with every option opens and closes without a change, and leaves out what is usual', () => {
  const feed = { entity: 'sensor.house_alerts', attribute: 'list', fields: { label: 'title', mine: 'x' }, acknowledge_action: { action: 'perform-action', perform_action: 'script.alert_acknowledge', data: { id: '{id}' } }, show_acknowledged: 'hide' };
  const configs: Obj[] = [
    { type: 'custom:shrumslab-attention-card', feed, severity_priority: { alert: 900 } },
    { type: 'custom:shrumslab-status-bar-card', chips: [{ type: 'feed', feed, empty: { text: 'All clear' }, auto_close_seconds: 60 }] },
    { type: 'custom:shrumslab-legend-card', entries: [{ color: '#ff0000', name: 'Red' }, { color: [0, 0, 255], name: 'Blue', effect: 'pulse' }], feed, legend_attribute: 'key', layout: 'grid', columns: 3 },
    { type: 'custom:shrumslab-screensaver', feed, edge: 'all' },
  ];
  for (const config of configs) walk(SPECS[kindOf(config)], config, kindOf(config), (fields, data) => assert.equal(applyForm(fields, data, show(fields, data)), data));
  const group = SPECS.attention.find((f) => 'group' in f && f.group === 'feed') as any;
  const fields = form(group.content, { attribute: 'list' });
  assert.deepEqual(applyForm(fields, { attribute: 'list' }, { ...show(fields, {}), attribute: 'alerts' }), {});
});

test('an edit keeps unknown keys and every other option', () => {
  const config = { type: 'custom:shrumslab-tile-grid-card', columns: 3, grid_options: { columns: 6 }, my_key: [1], include: { label: 'one_label' } };
  const fields = form(SPECS['tile-grid'], config);
  const next = applyForm(fields, config, { ...show(fields, config), title: 'Lights' });
  assert.deepEqual(next, { ...config, title: 'Lights' });
  assert.deepEqual(applyForm(fields, next, { ...show(fields, next), title: '' }), config);
  assert.deepEqual(applyForm(fields, config, { ...show(fields, config), columns: 'auto' }).columns, 'auto');
  assert.ok(!('columns' in applyForm(fields, config, { ...show(fields, config), columns: '2' })), 'the default is left out');
});

test('actions: "ask first" reads and writes the confirmation', () => {
  const item = (SPECS['tile-grid'].find((f) => 'list' in f && f.list === 'tiles') as any).item as Field[];
  const actions = (item.find((f) => 'group' in f) as any).content as Field[];
  const edit = (data: Obj, change: Obj) => { const f = form(actions, data); return applyForm(f, data, { ...show(f, data), ...change }); };
  const on = edit({ entity: 'lock.front_door', tap_action: { action: 'toggle' } }, { tap_action__confirm: true });
  assert.deepEqual(on.tap_action, { action: 'toggle', confirmation: true });
  const text = edit(on, { tap_action__text: 'Unlock?' });
  assert.deepEqual(text.tap_action.confirmation, { text: 'Unlock?' });
  assert.deepEqual(edit(text, { tap_action__text: '' }).tap_action.confirmation, true);
  assert.deepEqual(edit(text, { tap_action__confirm: false }).tap_action, { action: 'toggle' });
  assert.ok(!form(actions, {}).some((f) => f.name.endsWith('__confirm')), 'nothing to confirm by default');
});

test('an action that asks first by default is only written when it should not', () => {
  const item = (SPECS.pets.find((f) => 'list' in f) as any).item as Field[];
  const pet = { feed_action: { action: 'toggle' } };
  const fields = form(item, pet);
  assert.equal(show(fields, pet).feed_confirmation, true);
  const off = applyForm(fields, pet, { ...show(fields, pet), feed_confirmation: false });
  assert.deepEqual(off, { ...pet, feed_confirmation: false });
  assert.deepEqual(applyForm(fields, off, { ...show(fields, off), feed_confirmation: true }), pet);
});

test('speed buttons are numbers in the config and text in the picker', () => {
  const fields = form(SPECS.workout, {});
  const next = applyForm(fields, {}, { ...show(fields, {}), speed_presets: ['1', '1,5', 'fast'] });
  assert.deepEqual(next, { speed_presets: [1, 1.5] });
  assert.deepEqual(show(fields, next).speed_presets, ['1', '1.5']);
});

test('conditions round-trip however they were written', () => {
  const one = { state: 'on' };
  const two = { entity: 'lock.front_door', state: 'unlocked' };
  assert.deepEqual(fromRows(toRows(one)), one);
  assert.deepEqual(fromRows(toRows({ any: [one, two] })), { any: [one, two] });
  assert.deepEqual(fromRows(toRows({ all: [one, two] })), { all: [one, two] });
  assert.deepEqual(fromRows(toRows([one, two])), { all: [one, two] });
  const clever = { any: [one], all: [two] };
  assert.deepEqual(fromRows(toRows(clever)), clever);
  const outer = { entity: 'sensor.x', any: [one, two] };
  assert.deepEqual(fromRows(toRows(outer)), outer);
  assert.equal(fromRows({ mode: 'any', rows: [], rest: {} }), undefined);
});

test('helpers', () => {
  assert.deepEqual(moveItem([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(moveItem([1, 2], 0, -1), [1, 2]);
  assert.deepEqual(setKey({ a: 1, b: 2 }, 'a', undefined), { b: 2 });
  assert.deepEqual(setKey({ a: 1 }, 'a', 0), { a: 0 });
  assert.ok(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }));
  assert.ok(!deepEqual([], {}));
});
