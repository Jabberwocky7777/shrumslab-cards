import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayKey, historyToDays, lastDays, loadDays, msToMidnight, statsToDays, toBars } from '../../src/lib/stats.ts';

const NOW = Date.parse('2026-03-10T15:00:00Z');

test('days follow the time zone, across clock changes', () => {
  assert.equal(dayKey(Date.parse('2026-03-10T03:00:00Z'), 'America/New_York'), '2026-03-09');
  assert.deepEqual(lastDays(NOW, 3, 'America/New_York'), ['2026-03-08', '2026-03-09', '2026-03-10']); // 8 March has 23 hours
  assert.equal(lastDays(Date.parse('2026-01-01T12:00:00Z'), 2, 'UTC')[0], '2025-12-31');
  assert.ok(Math.abs(msToMidnight(NOW, 'UTC') - 9 * 3600_000) <= 1000);
});

test('statistics become one value per day', () => {
  const rows = [{ start: Date.parse('2026-03-09T00:00:00Z'), max: 5 }, { start: '2026-03-10T00:00:00Z', max: 7 }, { start: NOW, max: null }];
  assert.deepEqual([...statsToDays(rows, 'max', 'UTC')], [['2026-03-09', 5], ['2026-03-10', 7]]);
  assert.equal(statsToDays(rows, 'mean', 'UTC').size, 0);
});

test('history: max, mean, last value, and a change that survives a reset', () => {
  const at = (iso: string) => Date.parse(iso) / 1000;
  const rows = [
    { s: '10', lu: at('2026-03-09T10:00:00Z') }, { s: '14', lu: at('2026-03-09T20:00:00Z') },
    { s: 'unavailable', lu: at('2026-03-09T21:00:00Z') }, { s: '2', lu: at('2026-03-10T01:00:00Z') }, { s: '5', lu: at('2026-03-10T02:00:00Z') },
  ];
  assert.deepEqual([...historyToDays(rows, 'max', 'UTC').values()], [14, 5]);
  assert.deepEqual([...historyToDays(rows, 'mean', 'UTC').values()], [12, 3.5]);
  assert.deepEqual([...historyToDays(rows, 'sum', 'UTC').values()], [14, 5]);
  assert.deepEqual([...historyToDays(rows, 'change', 'UTC').values()], [4, 5]);
});

test('bars scale to the highest of the values and the goal', () => {
  const values = new Map([['2026-03-08', 50], ['2026-03-09', 100]]);
  const bars = toBars(values, { now: NOW, days: 3, zone: 'UTC', goal: 80, current: 40 });
  assert.deepEqual(bars.map((b) => [b.value, b.height, b.overGoal, b.today]), [[50, 0.5, false, false], [100, 1, true, false], [40, 0.4, false, true]]);
  assert.equal(toBars(values, { now: NOW, days: 3, zone: 'UTC', goal: 200 })[1].height, 0.5);
  assert.equal(toBars(values, { now: NOW, days: 3, zone: 'UTC', type: 'change', current: 999 })[2].value, null, "a meter's state is not today's change");
  assert.ok(toBars(new Map(), { now: NOW, days: 7, zone: 'UTC' }).every((b) => b.value === null && b.height === 0));
});

test('history is asked only when there are no statistics', async () => {
  const asked: string[] = [];
  const hass = (stats: () => unknown) => ({
    config: { time_zone: 'UTC' },
    callWS: async (m: any) => {
      asked.push(m.type);
      return m.type.startsWith('recorder/') ? stats() : { 'sensor.steps_today': [{ s: '3', lu: NOW / 1000 }] };
    },
  }) as any;
  const load = (h: any) => loadDays(h, 'sensor.steps_today', 'max', 7, NOW);
  assert.equal((await load(hass(() => ({ 'sensor.steps_today': [{ start: NOW, max: 9 }] })))).get('2026-03-10'), 9);
  assert.deepEqual(asked, ['recorder/statistics_during_period']);
  assert.equal((await load(hass(() => ({})))).get('2026-03-10'), 3);
  assert.equal((await load(hass(() => { throw new Error('no recorder'); }))).get('2026-03-10'), 3);
});
