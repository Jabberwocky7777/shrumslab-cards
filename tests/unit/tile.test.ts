import assert from 'node:assert/strict';
import test from 'node:test';
import { coverIcon, tileSubtitle } from '../../src/lib/tile.ts';

const e = (entity_id: string, state: string, attributes = {}) => ({ entity_id, state, attributes });
const hass = { states: {} } as any;

test('the second line of a tile', () => {
  assert.equal(tileSubtitle(e('light.a', 'on', { brightness: 128 }), hass), '50%');
  assert.equal(tileSubtitle(e('light.a', 'on', { brightness: 128 }), hass, false), '');
  assert.equal(tileSubtitle(e('fan.a', 'on', { percentage: 33.4 }), hass), 'On · 33%');
  assert.equal(tileSubtitle(e('fan.a', 'on'), hass), 'On');
  assert.equal(tileSubtitle(e('fan.a', 'off', { percentage: 0 }), hass), 'Off');
  assert.equal(tileSubtitle(e('cover.a', 'open', { current_position: 40 }), hass), 'Open · 40%');
  assert.equal(tileSubtitle(e('cover.a', 'open', { current_position: 100 }), hass), 'Open');
  assert.equal(tileSubtitle(e('cover.a', 'closed', { current_position: 0 }), hass), 'Closed');
  assert.equal(tileSubtitle(e('cover.a', 'opening', { current_position: null }), hass), 'Opening');
  assert.equal(tileSubtitle(e('switch.a', 'on'), hass), '');
  assert.equal(tileSubtitle(undefined, hass), '');
});

test('cover icons follow the kind and the state', () => {
  assert.equal(coverIcon(e('cover.a', 'open', { device_class: 'garage' })), 'mdi:garage-open');
  assert.equal(coverIcon(e('cover.a', 'closed')), 'mdi:window-shutter');
});
