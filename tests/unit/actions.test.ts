import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SENSITIVE_DOMAINS, defaultTap, isSensitive, resolveAction, runAction } from '../../src/lib/actions.ts';
import type { ActionConfig, Hass } from '../../src/lib/types.ts';

const tap = (entity: string | undefined, tap_action?: ActionConfig, hass?: Hass) => resolveAction('tap', entity, { tap_action }, hass);

test('lights toggle, sensors open their details, and nothing happens without an entity', () => {
  assert.deepEqual(defaultTap('light.kitchen'), { action: 'toggle' });
  assert.deepEqual(defaultTap('script.dinner_time'), { action: 'toggle' });
  assert.deepEqual(defaultTap('sensor.steps_today'), { action: 'more-info' });
  assert.deepEqual(defaultTap(undefined), { action: 'none' });
  assert.equal(resolveAction('hold', 'light.kitchen').action, 'more-info');
  assert.equal(resolveAction('double_tap', 'light.kitchen').action, 'none');
});

test('every sensitive domain opens more-info by default', () => {
  for (const domain of ['lock', 'cover', 'alarm_control_panel', 'siren', 'valve']) {
    assert.ok(SENSITIVE_DOMAINS.has(domain));
    assert.deepEqual(tap(`${domain}.example`), { action: 'more-info' });
  }
});

test('a toggle on a lock or cover needs a confirmation, else it opens more-info', () => {
  for (const id of ['lock.front_door', 'cover.garage_door', 'alarm_control_panel.example', 'siren.example']) {
    assert.deepEqual(tap(id, { action: 'toggle' }), { action: 'more-info', entity: id });
    assert.deepEqual(tap(id, { action: 'toggle', confirmation: false }), { action: 'more-info', entity: id });
    assert.deepEqual(tap(id, { action: 'toggle', confirmation: true }), { action: 'toggle', confirmation: true });
  }
  for (const gesture of ['hold', 'double_tap'] as const) {
    assert.equal(resolveAction(gesture, 'lock.front_door', { [`${gesture}_action`]: { action: 'toggle' } }).action, 'more-info');
  }
});

test('nobody is exempt from the confirmation of a sensitive action', () => {
  assert.deepEqual(tap('lock.front_door', { action: 'toggle', confirmation: { text: 'Sure?', exemptions: [{ user: 'x' }] } }),
    { action: 'toggle', confirmation: { text: 'Sure?' } });
});

test('services cannot reach a sensitive device around the rule', () => {
  const run = (perform_action: string, more: object = {}) => tap(undefined, { action: 'perform-action', perform_action, ...more });
  const opens = { action: 'more-info', entity: 'lock.front_door' };
  assert.deepEqual(run('lock.unlock', { target: { entity_id: 'lock.front_door' } }), opens);
  assert.deepEqual(run('Lock.unlock', { target: { entity_id: ['LOCK.front_door'] } }), opens);
  assert.deepEqual(run('homeassistant.toggle', { data: { entity_id: 'light.kitchen, lock.front_door' } }), opens);
  assert.deepEqual(run('scene.apply', { data: { entities: { 'lock.front_door': 'unlocked' } } }), opens);
  assert.deepEqual(run('cover.open_cover', { target: { area_id: 'garage' } }), { action: 'none' });
  assert.deepEqual(run('homeassistant.turn_on', { target: { area_id: 'garage' } }), { action: 'none' });
  assert.deepEqual(run('homeassistant.turn_off', { target: { entity_id: 'all' } }), { action: 'none' });
  assert.deepEqual(tap(undefined, { action: 'call-service', service: 'lock.unlock', service_data: { entity_id: 'lock.front_door' } }), opens);
  assert.equal(run('lock.unlock', { target: { entity_id: 'lock.front_door' }, confirmation: true }).action, 'perform-action');
});

test('a group with a lock in it counts as a lock', () => {
  const group = (id: string, members: string[]) => ({ [id]: { entity_id: id, state: 'on', attributes: { entity_id: members } } });
  const hass = { states: { ...group('group.outer', ['group.inner']), ...group('group.inner', ['light.kitchen', 'lock.front_door']), ...group('group.lights', ['light.kitchen']) } } as unknown as Hass;
  assert.ok(isSensitive('group.outer', hass));
  assert.ok(!isSensitive('group.lights', hass));
  assert.equal(tap('group.outer', { action: 'toggle' }, hass).action, 'more-info');
});

test('harmless actions pass as they are', () => {
  const light = { action: 'perform-action', perform_action: 'light.turn_on', target: { area_id: 'kitchen' } };
  assert.deepEqual(tap(undefined, light), light);
  assert.deepEqual(tap(undefined, { action: 'navigate', navigation_path: '#lights' }), { action: 'navigate', navigation_path: '#lights' });
  assert.deepEqual(tap('light.kitchen', { action: 'none' }), { action: 'none' });
  assert.deepEqual(tap('light.kitchen', { action: 'call-service', service: 'light.toggle' }), { action: 'perform-action', service: 'light.toggle' });
  assert.equal(tap('light.kitchen', { action: 'something-new' }).action, 'more-info');
});

test('runAction sends the safe action to Home Assistant', () => {
  const node = new EventTarget();
  const events: any[] = [];
  node.addEventListener('hass-action', (e) => events.push((e as CustomEvent).detail));
  runAction(node, 'tap', 'cover.garage_door', { tap_action: { action: 'toggle' } });
  runAction(node, 'tap', undefined, {});
  assert.deepEqual(events, [{ action: 'tap', config: { entity: 'cover.garage_door', tap_action: { action: 'more-info', entity: 'cover.garage_door' } } }]);
});
