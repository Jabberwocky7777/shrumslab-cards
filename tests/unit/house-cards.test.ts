// The logic behind the security, battery, modes, climate and camera snapshot cards.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { resolveAction } from '../../src/lib/actions.ts';
import { batteryName, batteryRows, findBatteries, lastSeen } from '../../src/lib/battery.ts';
import { climateView, nudgeEnd, temperatureData, type End } from '../../src/lib/climate.ts';
import { isActive, modeActions } from '../../src/lib/modes.ts';
import { batteryOf, moveAction, moveOf, rowActions, secureAll, securityItems, securityState, toneOf } from '../../src/lib/security.ts';
import { Refresher, ratioPercent, snapshotPath } from '../../src/lib/snapshot.ts';
import type { Hass } from '../../src/lib/types.ts';

const entity = (entity_id: string, state: string, attributes: Record<string, unknown> = {}, more = {}): any => ({ entity_id, state, attributes, ...more });
const home = (entities: any[], registry: any[] = [], more = {}): Hass => ({
  states: Object.fromEntries(entities.map((e) => [e.entity_id, e])), entities: Object.fromEntries(registry.map((e) => [e.entity_id, e])), ...more }) as unknown as Hass;
const battery = (id: string, state: string, name = id) => entity(id, state, { device_class: 'battery', friendly_name: name });

test('security: what is calm, what is not', () => {
  const tone = (kind: any, state: string) => toneOf(kind, entity('sensor.x', state));
  assert.deepEqual(['locked', 'unlocked', 'unlocking', 'jammed', 'unavailable'].map((s) => tone('lock', s)), ['calm', 'warn', 'warn', 'alert', 'alert']);
  assert.deepEqual(['closed', 'open', 'closing', 'unknown'].map((s) => tone('cover', s)), ['calm', 'warn', 'warn', 'alert']);
  assert.deepEqual(['off', 'on'].map((s) => tone('contact', s)), ['calm', 'warn']);
  assert.deepEqual(['disarmed', 'armed_home', 'pending', 'triggered'].map((s) => tone('alarm', s)), ['calm', 'calm', 'warn', 'alert']);
  assert.equal(toneOf('lock', undefined), 'alert');
  const words = { open: 'Open', closed: 'Closed', unavailable: 'Away' };
  const item = (e: any) => securityState({ kind: 'contact', row: {}, entity: e, tone: 'calm' }, home([]), words);
  assert.equal(item(entity('binary_sensor.x', 'on', { device_class: 'window' })), 'Open');
  assert.equal(item(entity('binary_sensor.x', 'on', { device_class: 'smoke' })), 'On');
});

const doors = home([entity('lock.front_door', 'unlocked'), entity('lock.back_door', 'locked'), entity('lock.x', 'unavailable'), entity('cover.garage_door', 'open')]);
const rows = { type: 'x', locks: [{ entity: 'lock.front_door' }, { entity: 'lock.back_door' }, { entity: 'lock.x' }], covers: [{ entity: 'cover.garage_door' }] };

test('security: "lock all" reaches what is open, and always asks', () => {
  const items = securityItems(doors, rows);
  const lock = secureAll(items, 'lock', 'Sure?')!;
  assert.deepEqual([lock.perform_action, lock.target!.entity_id, lock.confirmation], ['lock.lock', ['lock.front_door'], { text: 'Sure?' }]);
  assert.equal(resolveAction('tap', undefined, { tap_action: lock }, doors).action, 'perform-action');
  assert.equal(secureAll(items, 'cover', 'Sure?')!.perform_action, 'cover.close_cover');
  assert.equal(secureAll(items.slice(1), 'lock', 'Sure?'), undefined);
});

test('security: nothing opens without allow_unlock, and nothing without a question', () => {
  const [front, back, , garage] = securityItems(doors, rows);
  const open = { ...rows, allow_unlock: true };
  for (const item of [front, back, garage]) assert.equal(moveOf(item, rows), undefined);
  for (const loose of ['true', 1]) assert.equal(moveOf(back, { ...rows, allow_unlock: loose as any }), undefined);
  assert.deepEqual([front, back, garage].map((i) => moveOf(i, open)), ['lock', 'unlock', 'close']);
  assert.equal(moveOf({ ...back, entity: entity('lock.back_door', 'locked', { code_format: 'number' }) }, open), undefined);
  for (const move of ['lock', 'unlock', 'open', 'close'] as const) assert.ok(moveAction(move, 'lock.front_door', 'Sure?').confirmation);

  const unlock = { action: 'perform-action', perform_action: 'lock.unlock', target: { entity_id: 'lock.front_door' }, confirmation: true };
  const own = { entity: 'lock.front_door', tap_action: unlock, hold_action: { action: 'toggle', confirmation: true }, double_tap_action: { action: 'navigate', navigation_path: '/x' } };
  const strict = rowActions(doors, own, rows);
  assert.deepEqual([strict.tap_action!.action, strict.hold_action, strict.double_tap_action!.action], ['more-info', undefined, 'navigate']);
  assert.equal(rowActions(doors, own, open).tap_action, unlock);
  const unasked = rowActions(doors, { entity: 'lock.front_door', tap_action: { ...unlock, confirmation: undefined } }, open);
  assert.equal(resolveAction('tap', 'lock.front_door', unasked, doors).action, 'more-info');
});

test('security: the battery comes from the row, the entity or its device', () => {
  const hass = home([entity('lock.front_door', 'locked', { battery_level: 55 }), entity('lock.back_door', 'locked'), battery('sensor.back_door_battery', '24'), battery('sensor.other', '9'), entity('lock.x', 'locked')],
    [{ entity_id: 'lock.back_door', device_id: 'd' }, { entity_id: 'sensor.back_door_battery', device_id: 'd' }]);
  assert.deepEqual([{ entity: 'lock.front_door' }, { entity: 'lock.back_door' }, { entity: 'lock.front_door', battery_entity: 'sensor.other' }, { entity: 'lock.x' }].map((r) => batteryOf(hass, r)), [55, 24, 9, undefined]);
});

const cells = home([
  battery('sensor.back_door_battery', '24', 'Back Door Battery'), battery('sensor.remote_battery', '7', 'Remote battery level'), battery('binary_sensor.remote_battery_low', 'on'),
  battery('binary_sensor.smoke_battery', 'off', 'Smoke'), battery('sensor.old_battery', 'unavailable', 'Old'), battery('sensor.phone_battery', '64', 'Phone'), battery('sensor.x', '50'), entity('lock.back_door', 'locked'), entity('sensor.other', '5'),
], [
  { entity_id: 'lock.back_door', device_id: 'a' }, { entity_id: 'sensor.back_door_battery', device_id: 'a', platform: 'zwave_js', entity_category: 'diagnostic', labels: ['doors'] },
  { entity_id: 'sensor.remote_battery', device_id: 'b', platform: 'zha' }, { entity_id: 'binary_sensor.remote_battery_low', device_id: 'b', platform: 'zha' },
  { entity_id: 'sensor.x', hidden: true, platform: 'zha' },
], { devices: { a: { id: 'a', area_id: 'garage' } }, areas: { garage: { area_id: 'garage', name: 'Garage', floor_id: 'ground' } } });
const found = (config: any) => findBatteries(cells, { type: 'x', ...config }).map((b) => b.id);

test('batteries: found by class, one per device, without hidden ones', () => {
  assert.deepEqual(found({}), ['sensor.back_door_battery', 'sensor.remote_battery', 'binary_sensor.smoke_battery', 'sensor.old_battery', 'sensor.phone_battery']);
  assert.deepEqual(found({ include: { integration: 'zha' } }), ['sensor.remote_battery']);
  assert.deepEqual(found({ include: { area: 'Garage' } }), ['sensor.back_door_battery']);
  assert.deepEqual(found({ include: { label: 'doors', floor: 'ground' } }), ['sensor.back_door_battery']);
  assert.deepEqual(found({ entities: ['sensor.x'] }), ['sensor.x']);
  assert.deepEqual(found({ entities: ['sensor.x'], include: { integration: 'zha' } }), ['sensor.x', 'sensor.remote_battery']);
  assert.ok(!found({ exclude: ['sensor.phone_battery'] }).includes('sensor.phone_battery'));
  assert.deepEqual(['Back Door Battery', 'Remote battery level', 'Battery', 'Battery box'].map(batteryName), ['Back Door', 'Remote', 'Battery', 'Battery box']);
});

test('batteries: lowest first, with limits by kind of device', () => {
  const of = (config: any) => batteryRows(cells, findBatteries(cells, { type: 'x', ...config }));
  const all = of({ overrides: [{ domain: 'lock', warn_below: 30 }] });
  assert.deepEqual(all.map((r) => [r.name, r.tone, r.away]), [['Remote', 'alert', false], ['Back Door', 'warn', false], ['Phone', 'calm', false], ['Smoke', 'calm', false], ['Old', 'calm', true]]);
  assert.equal(all[1].area, 'Garage');
  assert.equal(of({}).find((r) => r.name === 'Back Door')!.tone, 'calm');
  assert.equal(batteryRows(cells, findBatteries(cells, { type: 'x', entities: ['binary_sensor.remote_battery_low', 'sensor.remote_battery'] }))[0].binary, 'low');
  assert.equal(lastSeen(entity('sensor.x', '1', {}, { last_changed: '2026-01-01T00:00:00Z', last_updated: '2026-01-02T00:00:00Z' })), Date.parse('2026-01-02T00:00:00Z'));
  assert.equal(lastSeen(undefined), undefined);
});

test('batteries: 2000 entities are searched and sorted quickly', () => {
  const many = Array.from({ length: 2000 }, (_x, i) => battery(`sensor.x${i}`, String(i % 100)));
  const hass = home(many, many.map((e, i) => ({ entity_id: e.entity_id, device_id: `d${i}` })));
  const start = performance.now();
  assert.equal(batteryRows(hass, findBatteries(hass, { type: 'x' })).length, 2000);
  const took = performance.now() - start;
  assert.ok(took < 1000, `${took} ms`);
});

test('modes: lit while on, running or when the condition says so', () => {
  const hass = home([entity('input_boolean.guest_mode', 'on'), entity('script.dinner_time', 'on'), entity('scene.evening', '2026-01-01T00:00:00'), entity('light.kitchen', 'on')]);
  assert.equal(isActive(hass, { entity: 'input_boolean.guest_mode' }), true);
  assert.equal(isActive(hass, { entity: 'script.dinner_time' }), true);
  assert.equal(isActive(hass, { entity: 'scene.evening' }), false);
  assert.equal(isActive(hass, { entity: 'scene.evening', active_when: { entity: 'light.kitchen', state: 'on' } }), true);
  assert.equal(isActive(hass, { name: 'Link' }), false);
});

test('modes: helpers toggle, scripts run, and locks keep their rule', () => {
  assert.deepEqual(modeActions({ entity: 'script.dinner_time', confirmation: true }).tap_action,
    { action: 'perform-action', perform_action: 'script.turn_on', target: { entity_id: 'script.dinner_time' }, confirmation: true });
  const tap = (id: string, mode = {}) => resolveAction('tap', id, modeActions({ entity: id, ...mode })).action;
  assert.equal(tap('input_boolean.guest_mode'), 'toggle');
  assert.equal(tap('script.dinner_time', { tap_action: { action: 'more-info' } }), 'more-info');
  assert.equal(tap('lock.front_door', { tap_action: { action: 'toggle' } }), 'more-info');
});

test('climate: one target, two, or none', () => {
  const view = (state: string, a: object) => climateView(entity('climate.x', state, a as any));
  assert.deepEqual(view('heat', { temperature: 20, target_temp_low: null }).ends, ['temperature']);
  assert.deepEqual(view('heat_cool', { temperature: null, target_temp_low: 18, target_temp_high: 24 }).ends, ['target_temp_low', 'target_temp_high']);
  assert.deepEqual(view('off', { temperature: 20 }).ends, []);
  assert.deepEqual(view('fan_only', { temperature: null }).ends, []);
  assert.equal(view('heat', { hvac_action: 'heating' }).action, 'heating');
  assert.equal(view('unavailable', { temperature: 20 }).away, true);
  assert.equal(climateView(undefined).away, true);
});

test('climate: heat_cool moves one end, keeps the other, and they never cross', () => {
  const t = entity('climate.x', 'heat_cool', { target_temp_low: 68, target_temp_high: 70, target_temp_step: 1, min_temp: 60, max_temp: 71 });
  const values: Record<string, number> = { target_temp_low: 68, target_temp_high: 70 };
  const now = (end: End) => values[end];
  values.target_temp_low = nudgeEnd(t, 'target_temp_low', 1, now);
  assert.deepEqual(temperatureData(t, 'target_temp_low', now), { entity_id: 'climate.x', target_temp_low: 69, target_temp_high: 70 });
  values.target_temp_low = nudgeEnd(t, 'target_temp_low', 1, now);
  assert.equal(nudgeEnd(t, 'target_temp_low', 1, now), 70);
  assert.equal(nudgeEnd(t, 'target_temp_high', -1, now), 70);
  values.target_temp_high = 71;
  assert.equal(nudgeEnd(t, 'target_temp_high', 1, now), 71);
  const one = entity('climate.x', 'heat', { temperature: 20 });
  assert.equal(nudgeEnd(one, 'temperature', 1, () => 20), 20.5);
  assert.deepEqual(temperatureData(one, 'temperature', () => 20.5), { entity_id: 'climate.x', temperature: 20.5 });
});

test('camera: refreshes on time, only while active, and waits for a slow picture', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1_000_000 });
  try {
    let asked = 0;
    const refresher = new Refresher(() => { asked++; return true; }, 10_000);
    mock.timers.tick(60_000);
    assert.equal(asked, 0);
    refresher.setActive(true);
    assert.equal(asked, 1);
    refresher.done();
    mock.timers.tick(10_000);
    assert.equal(asked, 2);
    for (let i = 0; i < 25; i++) mock.timers.tick(1000); // the second one does not come
    assert.equal(asked, 2);
    refresher.done();
    mock.timers.tick(1000);
    assert.equal(asked, 3);
    for (let i = 0; i < 41; i++) mock.timers.tick(1000); // and is given up after four turns
    assert.equal(asked, 4);
    refresher.done();
    refresher.setActive(false);
    mock.timers.tick(3000);
    refresher.setActive(true);
    assert.equal(asked, 4, 'back too soon');
    mock.timers.tick(10_000);
    assert.equal(asked, 5);
    refresher.restart();
    assert.equal(asked, 6);
    refresher.setActive(false);
    mock.timers.tick(100_000);
    assert.equal(asked, 6);
  } finally {
    mock.timers.reset();
  }
});

test('camera: the address stays on Home Assistant', () => {
  const at = (entity_picture: unknown, state = 'idle') => snapshotPath(entity('camera.x', state, { entity_picture }), 5);
  assert.equal(at('/api/camera_proxy/camera.x?token=demo'), '/api/camera_proxy/camera.x?token=demo&t=5');
  assert.equal(at('/local/x.jpg'), '/local/x.jpg?t=5');
  for (const no of ['https://example.com/x.jpg', '//example.com/x.jpg', undefined]) assert.equal(at(no), undefined);
  assert.equal(at('/local/x.jpg', 'unavailable'), undefined);
  assert.deepEqual(['16:9', '4/3', '2', '75%', 1, 'wide', '', '0:9', '1000:1'].map(ratioPercent), [56.25, 75, 50, 75, 100, undefined, undefined, undefined, undefined]);
});
