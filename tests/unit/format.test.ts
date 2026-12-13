import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockParts, fillTemplate, formatNumber, formatState, msToNextMinute, uses12Hour } from '../../src/lib/format.ts';
import { miniTileActions, miniTileMode } from '../../src/lib/mini-tile.ts';

const entity = (state: string, attributes: object = {}) => ({ entity_id: 'sensor.phone_battery', state, attributes: { friendly_name: 'Phone', ...attributes } });

test('states and numbers', () => {
  const us: any = { locale: { language: 'en-US' } };
  assert.equal(formatState(entity('64', { unit_of_measurement: '%' }), us), '64%');
  assert.equal(formatState(entity('12345.6', { unit_of_measurement: 'kWh' }), us), '12,346 kWh');
  assert.equal(formatState(entity('not_home')), 'Not home');
  assert.equal(formatState(undefined), 'Unavailable');
  assert.equal(formatState(entity('x'), { formatEntityState: () => 'From HA' } as any), 'From HA');
  assert.equal(formatNumber(1234.5, { locale: { language: 'en', number_format: 'decimal_comma' } } as any, 1), '1.234,5');
  assert.equal(formatNumber(1234.5, { locale: { language: 'en', number_format: 'none' } } as any, 1), '1234.5');
});

test('templates fill in values and leave the rest alone', () => {
  assert.equal(fillTemplate('{name}: {state} ({attr:level}) {other}', entity('on', { level: 3 })), 'Phone: On (3) {other}');
  assert.equal(fillTemplate('{attr:none}|{attr:list}', entity('on', { list: ['a', 'b'] })), '|a, b');
  assert.equal(fillTemplate('{state}', entity('{name}')), '{name}', 'a state is never a template itself');
});

test('the clock', () => {
  const date = new Date('2026-01-01T00:05:00Z');
  assert.deepEqual(clockParts(date, true, 'UTC'), { time: '12:05', ampm: 'AM' });
  assert.deepEqual(clockParts(date, false, 'UTC'), { time: '00:05', ampm: '' });
  assert.equal(uses12Hour('24', { locale: { time_format: '12' } } as any), false);
  assert.equal(uses12Hour(undefined, { locale: { time_format: '12' } } as any), true);
  assert.equal(uses12Hour(undefined, { locale: { time_format: 'language', language: 'de' } } as any), false);
  assert.equal(msToNextMinute(Date.parse('2026-01-01T00:00:59.500Z')), 500);
});

test('mini tile: the mode, and a confirmation that covers the default action', () => {
  const mode = (entity?: string, m?: any) => miniTileMode({ type: 'x', entity, mode: m });
  assert.deepEqual([mode('climate.living_room'), mode('script.dinner_time'), mode(undefined), mode('sensor.x'), mode('sensor.x', 'action')], ['climate', 'action', 'action', 'generic', 'action']);
  const tap = (config: object) => miniTileActions({ type: 'x', ...config }).tap_action;
  assert.deepEqual(tap({ entity: 'switch.x', confirmation: true }), { action: 'toggle', confirmation: true });
  assert.deepEqual(tap({ entity: 'lock.x', confirmation: true }), { action: 'more-info' });
  assert.deepEqual(tap({ entity: 'switch.x', confirmation: true, tap_action: { action: 'toggle', confirmation: { text: 'Sure?' } } }), { action: 'toggle', confirmation: { text: 'Sure?' } });
});
