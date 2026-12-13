import assert from 'node:assert/strict';
import { test } from 'node:test';
import { batteryRows, findBatteries } from '../../src/lib/battery.ts';
import { climateView, modeCall } from '../../src/lib/climate.ts';
import { suggestion } from '../../src/lib/suggest.ts';
import type { Hass } from '../../src/lib/types.ts';
import { validate, type CardKind } from '../../src/lib/validate.ts';
import { SPECS } from '../../src/editor/specs.ts';

const home = (...list: [string, string, object?][]): Hass =>
  ({ states: Object.fromEntries(list.map(([entity_id, state, attributes = {}]) => [entity_id, { entity_id, state, attributes }])) }) as unknown as Hass;

test('the picker suggests cards that suit an entity, and only those', () => {
  const hass = home(['media_player.x', 'idle'], ['light.x', 'on'], ['climate.x', 'heat'], ['water_heater.x', 'eco'], ['lock.x', 'locked'], ['camera.x', 'idle'], ['image.x', ''],
    ['person.x', 'home'], ['scene.x', ''], ['cover.x', 'open', { device_class: 'garage' }], ['cover.y', 'open', { device_class: 'blind' }], ['binary_sensor.x', 'on', { device_class: 'window' }],
    ['binary_sensor.y', 'on', { device_class: 'motion' }], ['sensor.x', '20', { device_class: 'battery' }], ['sensor.y', '5', { state_class: 'total_increasing' }], ['sensor.z', '70', { state_class: 'measurement' }]);
  const kinds = Object.keys(SPECS) as CardKind[];
  const of = (id: string) => kinds.filter((kind) => {
    const found = suggestion(`shrumslab-${kind}-card`, kind, hass, id);
    if (found) validate(kind, found.config as any);
    return found;
  }).sort();
  assert.deepEqual(of('media_player.x'), ['now-playing']);
  assert.deepEqual(of('light.x'), ['tile-grid']);
  assert.deepEqual(of('climate.x'), ['climate', 'mini-tile']);
  assert.deepEqual(of('water_heater.x'), ['climate']);
  for (const id of ['lock.x', 'cover.x', 'binary_sensor.x']) assert.deepEqual(of(id), ['security'], id);
  for (const id of ['camera.x', 'image.x']) assert.deepEqual(of(id), ['camera-snapshot'], id);
  assert.deepEqual(of('person.x'), ['people']);
  assert.deepEqual(of('scene.x'), ['mini-tile', 'modes']);
  assert.deepEqual(of('sensor.x'), ['battery']);
  assert.deepEqual(of('sensor.y'), ['stat-bars']);
  for (const id of ['cover.y', 'binary_sensor.y', 'sensor.z', 'sensor.gone']) assert.deepEqual(of(id), [], id);
});

test('a water heater is a thermostat with services of its own', () => {
  const heater: any = { entity_id: 'water_heater.x', state: 'eco', attributes: { temperature: 120, operation_list: ['off', 'eco'] } };
  assert.deepEqual([climateView(heater).ends, climateView(heater).modes], [['temperature'], ['off', 'eco']]);
  assert.deepEqual(modeCall(heater, 'off'), ['water_heater', 'set_operation_mode', { entity_id: 'water_heater.x', operation_mode: 'off' }]);
  assert.equal(modeCall({ ...heater, entity_id: 'climate.x' }, 'off')[1], 'set_hvac_mode');
});

test('a battery can be an attribute of the entity itself', () => {
  const hass = home(['vacuum.x', 'docked', { battery_level: 55 }], ['device_tracker.x', 'home', { battery: 8 }], ['lock.x', 'locked']);
  const rows = batteryRows(hass, findBatteries(hass, { type: 'x', entities: ['vacuum.x', 'device_tracker.x', 'lock.x'] }));
  assert.deepEqual(rows.map((r) => [r.id, r.level, r.away]), [['device_tracker.x', 8, false], ['vacuum.x', 55, false], ['lock.x', undefined, true]]);
});
