import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeItems } from '../../src/lib/attention.ts';
import { conditionEntities, isEmptyCondition, matches } from '../../src/lib/conditions.ts';

const states: any = {
  'lock.front_door': { entity_id: 'lock.front_door', state: 'unlocked', attributes: { battery_level: 12 } },
  'sensor.phone_battery': { entity_id: 'sensor.phone_battery', state: '64', attributes: {} },
  'binary_sensor.back_window': { entity_id: 'binary_sensor.back_window', state: 'on', attributes: {} },
};
const hass = { states };

test('state, state_not, above and below', () => {
  assert.ok(matches({ state: 'unlocked' }, hass, 'lock.front_door'));
  assert.ok(matches({ state: ['open', 'unlocked'] }, hass, 'lock.front_door'));
  assert.ok(!matches({ state_not: ['open', 'unlocked'] }, hass, 'lock.front_door'));
  assert.ok(matches({ above: 60, below: 70 }, hass, 'sensor.phone_battery'));
  assert.ok(!matches({ above: 64 }, hass, 'sensor.phone_battery'));
  assert.ok(!matches({ below: 100 }, hass, 'lock.front_door'), 'text is never below a number');
  assert.ok(matches({ attribute: 'battery_level', below: 20 }, hass, 'lock.front_door'));
  assert.ok(matches({ above: 0 }, { states: { 'a.b': { state: '5' } } } as any, 'a.b'), 'zero is a limit');
});

test('lists, any and all', () => {
  const window = { entity: 'binary_sensor.back_window', state: 'on' };
  assert.ok(matches([{ state: 'unlocked' }, window], hass, 'lock.front_door'));
  assert.ok(!matches([{ state: 'locked' }, window], hass, 'lock.front_door'));
  assert.ok(matches({ any: [{ state: 'locked' }, window] }, hass, 'lock.front_door'));
  assert.ok(!matches({ all: [{ state: 'locked' }, window] }, hass, 'lock.front_door'));
  assert.ok(matches({ entity: 'lock.front_door', any: [{ state: 'unlocked' }] }, hass, 'sensor.phone_battery'), 'children use the outer entity');
  assert.deepEqual(conditionEntities({ any: [window, { all: [{ entity: 'lock.front_door', state: 'x' }] }] }), ['binary_sensor.back_window', 'lock.front_door']);
});

test('missing entities are unavailable and empty conditions never match', () => {
  assert.ok(matches({ state: 'unavailable' }, hass, 'sensor.gone'));
  assert.ok(!matches({ above: -1 }, hass, 'sensor.gone'));
  for (const empty of [undefined, null, {}, [], { any: [] }, { state: '' }, { entity: 'lock.front_door' }]) {
    assert.ok(isEmptyCondition(empty as any));
    assert.ok(!matches(empty as any, hass, 'lock.front_door'));
  }
});

test('attention items: only the matching ones, worst first', () => {
  const items: any[] = [
    { entity: 'sensor.phone_battery', when: { above: 50 }, severity: 'info', text: 'a' },
    { entity: 'binary_sensor.back_window', text: 'b' }, // no condition: while it is on
    { entity: 'lock.front_door', when: { state: 'locked' }, severity: 'alert', text: 'c' },
    { entity: 'lock.front_door', when: { state: 'unlocked' }, severity: 'alert', text: 'd' },
    { text: 'no entity, no condition' },
  ];
  assert.deepEqual(activeItems(items, hass).map((i) => i.text), ['d', 'b', 'a']);
  assert.deepEqual(activeItems([], hass), []);
});
