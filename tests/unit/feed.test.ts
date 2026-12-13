// The alert feed: what is read from an entity is never trusted.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveAction } from '../../src/lib/actions.ts';
import { attentionRows } from '../../src/lib/attention.ts';
import { parseColor, sameColor, toCss } from '../../src/lib/color.ts';
import { acknowledgeAction, feedAway, goToAction, isActive, readFeed, readLegend, shownItems } from '../../src/lib/feed.ts';
import type { FeedConfig, Hass } from '../../src/lib/types.ts';
import { validate } from '../../src/lib/validate.ts';

const ENTITY = 'sensor.house_alerts';
const home = (attributes: Record<string, unknown>, state = '1'): Hass =>
  ({ states: { [ENTITY]: { entity_id: ENTITY, state, attributes } } }) as unknown as Hass;
const read = (alerts: unknown, feed: FeedConfig = {}, log?: (...args: unknown[]) => void) => readFeed(home({ alerts }), { entity: ENTITY, ...feed }, log);
const css = (value: unknown) => { const c = parseColor(value); return c && toCss(c); };

test('colours: every way to write one', () => {
  for (const red of ['#f00', '#FF0000', '#ff0000ff', 'red', ' Red ', 'rgb(255,0,0)', 'rgb(255 0 0)', 'rgba(255, 0, 0, 1)', 'rgb(255 0 0 / 100%)', 'hsl(0, 100%, 50%)', 'hsl(360deg 100% 50%)', [255, 0, 0]]) {
    assert.equal(css(red), 'rgb(255, 0, 0)', String(red));
  }
  assert.equal(css('hsl(240, 100%, 50%)'), 'rgb(0, 0, 255)');
  assert.equal(css('hsl(120, 100%, 25%)'), 'rgb(0, 128, 0)');
  assert.equal(css('rgba(1, 2, 3, 0.5)'), 'rgba(1, 2, 3, 0.5)');
  assert.equal(css('#0008'), 'rgba(0, 0, 0, 0.533)');
  assert.equal(css([0.4, 127.6, 255]), 'rgb(0, 128, 255)');
  assert.ok(sameColor(parseColor('#ffa500'), parseColor('orange')));
  assert.ok(!sameColor(undefined, undefined));
});

test('colours: hostile and broken values are never passed on', () => {
  const bad = ['red; background:url(https://example.com/x)', 'url(https://example.com/x)', 'expression(alert(1))', 'javascript:alert(1)', 'var(--x)', 'red}', 'red/**/', 'r\\65 d',
    'rgb(1,2,3);color:red', 'rgb(1,2)', 'rgb(1,2,3,4,5)', 'rgb(256,0,0)', 'rgb(-1,0,0)', 'rgb(calc(1),0,0)', 'rgb(1e9,0,0)', 'rgba(0,0,0,2)', 'hsl(0,200%,50%)', 'hsl(0,1,1)', '#ff', '#fffff', '#ggg', 'ff0000',
    'inherit', 'initial', 'currentcolor', 'transparent', 'constructor', '__proto__', 'tostring', '', ' ', `#${'f'.repeat(100_000)}`, `rgb(${' '.repeat(100_000)}1,2,3)`, `red${' '.repeat(100)}`,
    [1, 2], [1, 2, 3, 4], [1, 2, 256], [-1, 0, 0], ['1', '2', '3'], [NaN, 0, 0], [null, 0, 0], ['red;', 0, 0], [[1], 2, 3], {}, { toString: () => 'red' }, null, undefined, 5, true];
  for (const value of bad) assert.equal(parseColor(value), undefined, String(JSON.stringify(value)).slice(0, 60));
});

test('a good list: fields, order, acknowledged last', () => {
  const items = read([
    { id: 'b', label: 'Bravo', css_color: 'red', priority: 5 },
    { id: 'seen', label: 'Seen', priority: 999, acknowledged: true },
    { id: 'a', label: 'Alpha', priority: '5', icon: 'mdi:door', entity: 'lock.front_door', area: 'Hall', navigation_path: '/lovelace/doors' },
    { id: 7, label: 'Top', priority: 10, acknowledged: false },
  ]);
  assert.deepEqual(items.map((i) => i.label), ['Top', 'Alpha', 'Bravo', 'Seen']);
  assert.equal(items[0].id, '7');
  assert.deepEqual(items[1], { key: 'a', id: 'a', label: 'Alpha', color: undefined, icon: 'mdi:door', priority: 5, entity: 'lock.front_door', acknowledged: false, area: 'Hall', path: '/lovelace/doors' });
  assert.equal(items.filter(isActive).length, 3);
  assert.equal(shownItems(items, { show_acknowledged: 'hide' }).length, 3);
  assert.equal(shownItems(items, {}).length, 4);
});

test('other field names and another attribute', () => {
  const hass = home({ list: [{ key: 'x', title: 'Hello', rgb: [1, 2, 3], weight: 4, seen: 'True' }] });
  const [item] = readFeed(hass, { entity: ENTITY, attribute: 'list', fields: { id: 'key', label: 'title', color: 'rgb', priority: 'weight', acknowledged: 'seen', icon: '' } });
  assert.deepEqual([item.id, item.label, item.color, item.priority, item.acknowledged], ['x', 'Hello', [1, 2, 3, 1], 4, true]);
});

test('a missing, broken or hostile list never throws', () => {
  for (const alerts of [undefined, null, 'text', 5, {}, { length: 3 }, [], [null, 1, 'x', [], [[]]], [{}], [{ label: '' }], [{ label: {} }], [{ label: ['x'] }]]) assert.deepEqual(read(alerts), []);
  assert.deepEqual(readFeed({ states: {} }, { entity: ENTITY }), []);
  assert.deepEqual(readFeed({ states: {} }, {}), []);
  assert.deepEqual(readFeed({ states: {} }, undefined), []);
  const [odd] = read([{ id: {}, label: 'Odd', css_color: 'url(x)', priority: 'high', icon: 'javascript:alert(1) x', entity: '<b>', acknowledged: 'maybe', area: {}, navigation_path: 'javascript:alert(1)' }]);
  assert.deepEqual(odd, { key: '#1', id: '', label: 'Odd', color: undefined, icon: undefined, priority: 0, entity: undefined, acknowledged: false, area: undefined, path: undefined });
  for (const path of ['//example.com', '/\\example.com', 'https://example.com', 'data:text/html,x', '/a b', '/a\n']) {
    assert.equal(read([{ label: 'x', navigation_path: path }])[0].path, path === '/a\n' ? '/a' : undefined, path);
  }
  assert.equal(read([{ label: 'x', navigation_path: '#doors' }])[0].path, '#doors');
  assert.equal(read([{ label: 'L'.repeat(100_000) }])[0].label.length, 201);
  assert.equal(read([{ label: 'x', id: 'i'.repeat(300) }])[0].id, '', 'a long id is not cut into another one');
  assert.deepEqual(read([{ label: 'x', priority: '1e999' }, { label: 'y', priority: 1 }]).map((i) => i.label), ['y', 'x']);
});

test('keys stay unique, so a button never belongs to another alert', () => {
  const items = read([{ label: 'a' }, { label: 'b' }, { id: 'x', label: 'c' }, { id: 'x', label: 'd' }, { id: 'x#1', label: 'e' }]);
  assert.equal(new Set(items.map((i) => i.key)).size, 5);
});

test('what is left out is logged only to the log it gets', () => {
  const lines: unknown[][] = [];
  read([1, { id: 'x' }, { label: 'ok', css_color: 'nope' }], {}, (...args) => lines.push(args));
  assert.equal(lines.length, 3);
});

const ack = (action: any, id: string, more = {}) => {
  const feed = { entity: ENTITY, acknowledge_action: action };
  return acknowledgeAction(feed, { ...read([{ id, label: 'x' }])[0], ...more });
};

test('{id} goes into the values of data, and nowhere else', () => {
  const action = { action: 'perform-action', perform_action: 'script.alert_acknowledge', target: { area_id: '{id}' }, data: { id: '{id}', '{id}': 1, n: 5, deep: { list: ['{id}', 'a-{id}-{id}'] } } };
  const copy = structuredClone(action);
  assert.deepEqual(ack(action, 'door'), { ...action, data: { id: 'door', '{id}': 1, n: 5, deep: { list: ['door', 'a-door-door'] } } });
  assert.deepEqual(action, copy, 'the config stays as it was');
});

test('an id cannot add keys or reach beyond its value', () => {
  const action = { action: 'perform-action', perform_action: 'script.alert_acknowledge', data: { id: '{id}' } };
  for (const id of ['x", "entity_id": "lock.front_door', "x'}, 'y': {'z", '{id}', "$& $1 $` $'", '__proto__', '{{ states }}', 'a\nb: c']) {
    const made = ack(action, id)!;
    assert.deepEqual(Object.keys(made), Object.keys(action));
    assert.deepEqual(Object.keys(made.data!), ['id']);
    assert.equal(made.data!.id, id);
  }
});

test('the result still goes through the safety rule', () => {
  const action = { action: 'perform-action', perform_action: 'homeassistant.toggle', data: { entity_id: '{id}' } };
  const run = (id: string, more = {}) => resolveAction('tap', undefined, { tap_action: ack({ ...action, ...more }, id) });
  assert.equal(run('light.kitchen').action, 'perform-action');
  for (const id of ['lock.front_door', 'light.kitchen, lock.front_door', 'LOCK.front_door']) assert.equal(run(id).action, 'more-info', id);
  assert.equal(run('lock.front_door', { confirmation: true }).confirmation, true);
});

test('no acknowledge button without an action or an id, or once it is done', () => {
  const action = { action: 'perform-action', perform_action: 'script.alert_acknowledge' };
  assert.ok(ack(action, 'x'));
  assert.equal(ack(undefined, 'x'), undefined);
  assert.equal(ack({ action: 'none' }, 'x'), undefined);
  assert.equal(ack(action, ''), undefined);
  assert.equal(ack(action, 'x', { acknowledged: true }), undefined);
});

test('"Go to": the page, else the details, else nothing', () => {
  const to = (raw: object) => goToAction(read([{ label: 'x', ...raw }])[0]);
  assert.deepEqual(to({ navigation_path: '/a/b', entity: 'light.kitchen' }), { action: 'navigate', navigation_path: '/a/b' });
  assert.deepEqual(to({ navigation_path: 'javascript:x', entity: 'light.kitchen' }), { action: 'more-info', entity: 'light.kitchen' });
  assert.equal(to({}), undefined);
});

test('attention: the card\'s own items sort in by severity', () => {
  const hass = home({ alerts: [{ id: '1', label: 'Feed 250', priority: 250 }, { id: '2', label: 'Feed 50', priority: 50 }, { id: '3', label: 'Done', priority: 999, acknowledged: true }] });
  hass.states['light.kitchen'] = { entity_id: 'light.kitchen', state: 'on', attributes: {} };
  const items = (['info', 'warn', 'alert'] as const).map((severity) => ({ entity: 'light.kitchen', text: severity, severity }));
  const config = { type: 'x', items, feed: { entity: ENTITY } };
  assert.deepEqual(attentionRows(config, hass).map((r) => r.text), ['alert', 'Feed 250', 'warn', 'info', 'Feed 50', 'Done']);
  assert.deepEqual(attentionRows({ ...config, severity_priority: { info: 500 } }, hass).map((r) => r.text)[0], 'info');
  assert.deepEqual(attentionRows({ type: 'x', items }, hass).map((r) => r.text), ['alert', 'warn', 'info']);
});

test('legend: own entries first, then those of the entity, broken ones left out', () => {
  const hass = home({ legend: [{ color: 'blue', name: 'Blue', meaning: 'Laundry', effect: 'pulse' }, null, { color: 'red' }, { color: 'red;', meaning: 'Odd' }] });
  assert.deepEqual(readLegend(hass, [{ color: [255, 0, 0], name: 'Red' }], { entity: ENTITY }), [
    { color: [255, 0, 0, 1], name: 'Red', meaning: undefined, effect: undefined },
    { color: [0, 0, 255, 1], name: 'Blue', meaning: 'Laundry', effect: 'pulse' },
    { color: undefined, name: undefined, meaning: 'Odd', effect: undefined },
  ]);
  assert.deepEqual(readLegend(hass, 'x', undefined), []);
});

test('an entity that is gone is not "all is well"', () => {
  assert.ok(feedAway({ states: {} }, { entity: ENTITY }));
  assert.ok(feedAway(home({}, 'unavailable'), { entity: ENTITY }));
  assert.ok(!feedAway(home({}), { entity: ENTITY }));
  assert.ok(!feedAway({ states: {} }, {}));
});

test('config checks', () => {
  const bad = (kind: any, config: object) => assert.throws(() => validate(kind, { type: 'x', ...config }), JSON.stringify(config));
  bad('attention', { feed: 'sensor.x' });
  bad('attention', { feed: { entity: 'nope' } });
  bad('attention', { feed: { fields: { id: 5 } } });
  bad('attention', { feed: { acknowledge_action: { perform_action: 'x' } } });
  bad('attention', { feed: { show_acknowledged: 'maybe' } });
  bad('attention', { severity_priority: { alert: 'high' } });
  bad('status-bar', { chips: [{ type: 'other' }] });
  bad('status-bar', { chips: [{ type: 'feed', auto_close_seconds: 1 }] });
  bad('screensaver', { chips: [{ type: 'feed' }] });
  bad('screensaver', { edge: 'left' });
  bad('legend', { entries: ['red'] });
  bad('legend', { layout: 'row' });
  validate('legend', { type: 'x', entries: [{ color: 'red' }], feed: { entity: ENTITY } });
});
