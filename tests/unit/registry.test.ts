import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allOffCalls, findEntities, resolveTiles } from '../../src/lib/registry.ts';
import type { Hass } from '../../src/lib/types.ts';
// @ts-expect-error plain JavaScript
import { createMockHass } from '../harness/mock-hass.js';

const hass = createMockHass() as Hass;
const find = (include: object, exclude?: string[]) => findEntities(hass, include, exclude).sort();

test('by area, through the device too, without hidden entities', () => {
  assert.deepEqual(find({ area: 'living_room', domain: 'light' }), ['light.living_room_ceiling', 'light.living_room_lamp']);
  assert.deepEqual(find({ area: 'kitchen' }), ['light.kitchen', 'light.kitchen_counter']);
});

test('by floor and label, by id or by name, and every filter must match', () => {
  assert.deepEqual(find({ floor: 'ground', domain: ['light'] }), ['light.kitchen', 'light.kitchen_counter', 'light.living_room_ceiling', 'light.living_room_lamp']);
  assert.deepEqual(find({ floor: 'Ground floor', label: 'Main light', domain: 'light' }), ['light.living_room_ceiling', 'light.living_room_lamp']);
  assert.deepEqual(find({ floor: 'upstairs', label: 'main_light' }), []);
  assert.deepEqual(find({ domain: 'light', area: 'kitchen' }, ['light.kitchen']), ['light.kitchen_counter']);
});

test('an empty filter finds nothing', () => {
  for (const empty of [{}, { area: [] }, { area: '' }]) assert.deepEqual(find(empty), []);
  assert.deepEqual(findEntities(hass, undefined), []);
});

test('entities without a state and diagnostic ones are skipped', () => {
  const more = { ...hass, entities: { ...hass.entities, 'light.gone': { entity_id: 'light.gone', area_id: 'kitchen' }, 'light.hallway': { entity_id: 'light.hallway', area_id: 'kitchen', entity_category: 'config' } } };
  assert.deepEqual(findEntities(more, { area: 'kitchen' }).sort(), ['light.kitchen', 'light.kitchen_counter']);
});

test('hand-written tiles come first and are not added twice; sorting keeps links last', () => {
  const tiles = [{ entity: 'light.kitchen_counter', name: 'Counter' }, { name: 'All lights' }];
  const labels = (sort?: 'manual' | 'name' | 'area') => resolveTiles(hass, { type: 'x', tiles, include: { floor: 'ground', domain: 'light' }, sort }).map((t) => t.label);
  assert.deepEqual(labels(), ['Counter', 'All lights', 'Kitchen', 'Living Room Ceiling', 'Living Room Lamp']);
  assert.deepEqual(labels('name'), ['Counter', 'Kitchen', 'Living Room Ceiling', 'Living Room Lamp', 'All lights']);
  assert.deepEqual(labels('area'), ['Counter', 'Kitchen', 'Living Room Ceiling', 'Living Room Lamp', 'All lights']);
});

test('"all off" groups what is on and never touches a lock or cover', () => {
  const open = { ...hass, states: { ...hass.states, 'cover.garage_door': { ...hass.states['cover.garage_door']!, state: 'open' }, 'lock.front_door': { ...hass.states['lock.front_door']!, state: 'unlocked' } } };
  assert.deepEqual(allOffCalls(open, ['light.living_room_ceiling', 'light.hallway', 'light.kitchen', 'light.porch', 'cover.garage_door', 'lock.front_door', 'climate.living_room']),
    [{ domain: 'light', entity_id: ['light.living_room_ceiling', 'light.hallway'] }]);
});
