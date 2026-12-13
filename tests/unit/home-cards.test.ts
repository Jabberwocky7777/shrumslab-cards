// The logic behind the appliance, pets, people, workout and screensaver cards.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askFirst, resolveAction } from '../../src/lib/actions.ts';
import { errorOf, needsAttention, nextCycle, phaseOf, progressOf, timeLeft } from '../../src/lib/appliance.ts';
import { ownPath } from '../../src/lib/media.ts';
import { initials, placeOf, roomName } from '../../src/lib/people.ts';
import { fedAt, isOverdue, levelOf } from '../../src/lib/pets.ts';
import { Sleep, shiftAt } from '../../src/lib/sleep.ts';
import { changeOver, sparkPath } from '../../src/lib/stats.ts';
import { formatLeft, formatSpan, momentOf, parseDuration, secondsOf } from '../../src/lib/time.ts';
import type { Hass } from '../../src/lib/types.ts';
import { SessionTimer, sessionOf, showsWorkout } from '../../src/lib/workout.ts';
import { nudged } from '../../src/base/pending.ts';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const iso = (ms: number) => new Date(NOW + ms).toISOString();
const entity = (entity_id: string, state: string, attributes: Record<string, unknown> = {}, last_changed?: string): any => ({ entity_id, state, attributes, last_changed });
const home = (...entities: any[]): Hass => ({ states: Object.fromEntries(entities.map((e) => [e.entity_id, e])) }) as unknown as Hass;

test('durations, in every way sensors write them', () => {
  assert.equal(parseDuration('45'), 2700);
  assert.equal(parseDuration('1.5', 'h'), 5400);
  assert.equal(parseDuration('90', 's'), 90);
  assert.equal(parseDuration('1:05:00'), 3900);
  assert.equal(parseDuration('12:30'), 750);
  for (const bad of ['', 'soon', undefined, null]) assert.equal(parseDuration(bad), undefined);
  assert.equal(secondsOf(entity('sensor.x', '20', { unit_of_measurement: 'min' }), NOW), 1200);
  assert.equal(secondsOf(entity('sensor.x', iso(HOUR)), NOW), 3600);
  assert.equal(secondsOf(entity('timer.x', 'active', { finishes_at: iso(5 * MIN) }), NOW), 300);
  assert.equal(secondsOf(entity('timer.x', 'paused', { remaining: '0:04:00' }), NOW), 240);
  assert.equal(secondsOf(entity('timer.x', 'idle'), NOW), undefined);
  assert.equal(secondsOf(entity('sensor.x', 'unavailable'), NOW), undefined);
  assert.equal(secondsOf(undefined, NOW), undefined);
});

test('a number is never taken for a date', () => {
  assert.equal(momentOf(entity('sensor.x', '5')), undefined);
  assert.equal(momentOf(entity('sensor.x', '2026-01-01T11:00:00+00:00')), NOW - HOUR);
  assert.equal(momentOf(entity('input_datetime.x', '2026-01-01 11:00:00', { has_date: true, timestamp: (NOW - HOUR) / 1000 })), NOW - HOUR);
});

test('times as text', () => {
  assert.deepEqual([0, 30, 60, 61, 3600, 3660, 5400].map(formatLeft), ['0 min', '1 min', '1 min', '1 min', '1 h', '1 h 1 min', '1 h 30 min']);
  assert.deepEqual([0, 59_000, MIN, 59 * MIN, HOUR, 3.9 * HOUR, 47 * HOUR, 49 * HOUR].map(formatSpan), ['', '', '1 min', '59 min', '1 h', '3 h', '47 h', '2 d']);
});

test('appliance: what it is doing', () => {
  const phase = (state: string, more = {}) => phaseOf(home(entity('sensor.washer_status', state)), { status_entity: 'sensor.washer_status', ...more });
  assert.deepEqual(['on', 'Running', 'rinse', 'spinning', 'off', 'power_off', 'complete', 'End', 'pause', 'unavailable', 'unknown'].map((s) => phase(s)),
    ['running', 'running', 'running', 'running', 'idle', 'idle', 'done', 'done', 'paused', 'unavailable', 'unavailable']);
  assert.equal(phase('step_7', { running_when: { state: 'step_7' } }), 'running');
  assert.equal(phase('running', { running_when: { state: 'step_7' } }), 'idle', 'an own condition replaces the guess');
  assert.equal(phase('ready', { done_when: { state: 'ready' } }), 'done');
  assert.equal(phaseOf(home(), {}), 'unavailable');
});

test('appliance: time left', () => {
  const hass = home(entity('sensor.washer_time_left', '30', { unit_of_measurement: 'min' }), entity('sensor.dryer_end', iso(10 * MIN)), entity('sensor.gone', 'unknown'), entity('sensor.x', iso(-MIN)));
  assert.equal(timeLeft(hass, { remaining_entity: 'sensor.washer_time_left', end_time_entity: 'sensor.dryer_end' }, NOW), 1800);
  assert.equal(timeLeft(hass, { remaining_entity: 'sensor.gone', end_time_entity: 'sensor.dryer_end' }, NOW), 600);
  assert.equal(timeLeft(hass, { end_time_entity: 'sensor.x' }, NOW), 0);
  assert.equal(timeLeft(hass, {}, NOW), undefined);
});

test('appliance: progress follows the cycle, remembered from its start', () => {
  const status = (at: number) => entity('sensor.s', 'running', {}, iso(at));
  let cycle = nextCycle(undefined, 'running', 3600, status(0), NOW);
  assert.deepEqual(cycle, { start: NOW, total: 3600 });
  cycle = nextCycle(cycle, 'running', 1800, status(0), NOW + 30 * MIN);
  assert.equal(progressOf(home(), {}, cycle, 1800), 0.5);
  cycle = nextCycle(cycle, 'running', 3600, status(0), NOW + 30 * MIN); // it needs half an hour more
  assert.equal(cycle!.total, 5400);
  cycle = nextCycle(cycle, 'paused', 3600, status(0), NOW + 90 * MIN);
  assert.equal(cycle!.total, 5400, 'a pause makes the cycle no longer');
  cycle = nextCycle(cycle, 'idle', undefined, status(0), NOW + 2 * HOUR);
  assert.equal(cycle!.over, true);
  assert.deepEqual(nextCycle(cycle, 'running', 600, status(3 * HOUR), NOW + 3 * HOUR), { start: NOW + 3 * HOUR, total: 600 });
  // opened halfway: the time since the status changed counts
  assert.equal(nextCycle(undefined, 'running', 1200, status(-40 * MIN), NOW)!.total, 3600);
  assert.equal(nextCycle(undefined, 'idle', undefined, undefined, NOW), undefined);
});

test('appliance: its own progress sensor wins', () => {
  const hass = home(entity('sensor.p', '42'), entity('sensor.gone', 'unknown'), entity('sensor.other', '120'));
  const cycle = { start: NOW, total: 100 };
  assert.equal(progressOf(hass, { progress_entity: 'sensor.p' }, cycle, 50), 0.42);
  assert.equal(progressOf(hass, { progress_entity: 'sensor.gone' }, cycle, 50), 0.5);
  assert.equal(progressOf(hass, { progress_entity: 'sensor.other' }, undefined, undefined), 1);
  assert.equal(progressOf(hass, {}, undefined, 50), undefined);
});

test('appliance: emptying and errors', () => {
  const needs = (state: string) => needsAttention(home(entity('counter.washer_loads', state)), { needs_attention_entity: 'counter.washer_loads' });
  assert.deepEqual(['0', '2', 'on', 'off', 'unavailable'].map(needs), [false, true, true, false, false]);
  assert.equal(needsAttention(home(), {}), false);
  const error = (e: any, cycle?: any) => errorOf(home(e), { error_entity: e.entity_id }, cycle);
  assert.equal(error(entity('sensor.e', 'no_error')), undefined);
  assert.equal(error(entity('sensor.e', 'OK')), undefined);
  assert.equal(error(entity('sensor.e', 'drain_error')), 'Drain error');
  assert.equal(error(entity('binary_sensor.e', 'off')), undefined);
  assert.equal(error(entity('binary_sensor.e', 'on', { friendly_name: 'Door open' })), 'Door open');
  const event = entity('event.e', iso(5 * MIN), { event_type: 'door_open' });
  assert.equal(error(event, { start: NOW }), 'Door open');
  assert.equal(error(event, { start: NOW + HOUR }), undefined, 'from an earlier cycle');
  assert.equal(error(event), undefined);
});

test('pets: time since fed, from each kind of entity', () => {
  const fed = (e: any) => fedAt(e, NOW);
  assert.equal(fed(entity('sensor.f', iso(-3 * HOUR), { device_class: 'timestamp' })), NOW - 3 * HOUR);
  assert.equal(fed(entity('button.f', iso(-HOUR))), NOW - HOUR);
  assert.equal(fed(entity('event.f', iso(-HOUR))), NOW - HOUR);
  assert.equal(fed(entity('sensor.f', '2.5')), NOW - 2.5 * HOUR);
  assert.equal(fed(entity('sensor.f', '2.5', { unit_of_measurement: 'h' })), NOW - 2.5 * HOUR);
  assert.equal(fed(entity('sensor.f', '30', { unit_of_measurement: 'min' })), NOW - 30 * MIN);
  assert.equal(fed(entity('input_datetime.f', 'x', { has_date: true, timestamp: NOW / 1000 })), NOW);
  for (const none of [undefined, entity('button.f', 'unknown'), entity('sensor.f', 'unavailable'), entity('sensor.f', 'never')]) assert.equal(fed(none), undefined);
  assert.equal(isOverdue(NOW - 13 * HOUR, 12, NOW), true);
  assert.equal(isOverdue(NOW - 11 * HOUR, 12, NOW), false);
  assert.equal(isOverdue(NOW - 99 * HOUR, 0, NOW), false);
  assert.equal(isOverdue(undefined, 12, NOW), false);
});

test('pets: litter and weight', () => {
  assert.deepEqual(levelOf(entity('sensor.l', '15'), 20, true), { percent: 15, warn: true });
  assert.deepEqual(levelOf(entity('sensor.l', '90'), 80, false), { percent: 90, warn: true });
  assert.deepEqual(levelOf(entity('sensor.l', '50'), 80, false), { percent: 50, warn: false });
  assert.deepEqual(levelOf(entity('sensor.l', 'unknown'), 20, true), { warn: false });
  assert.equal(changeOver([null, 10, null, 10.5, null]), 0.5);
  assert.equal(changeOver([null, 10, null]), undefined);
  assert.equal(sparkPath([0, null, 10], 100, 20), 'M0 20L100 0');
  assert.equal(sparkPath([5, 5], 100, 20), 'M0 10L100 10');
  assert.equal(sparkPath([5, null], 100, 20), '');
});

test('people: rooms by id or name, zones and away', () => {
  const hass = { ...home(entity('person.alex', 'home'), entity('person.sam', 'not_home'), entity('person.robin', 'Work'), entity('person.x', 'unknown'), entity('sensor.alex_room', 'living_room')),
    areas: { living_room: { area_id: 'living_room', name: 'Living Room' }, a1: { area_id: 'a1', name: 'Café Corner' } } } as unknown as Hass;
  assert.deepEqual(['living_room', 'Living Room', 'living room', 'a1', 'Café Corner', 'attic_room', 'not_home', 'unknown', ''].map((s) => roomName(hass, s)),
    ['Living Room', 'Living Room', 'Living Room', 'Café Corner', 'Café Corner', 'Attic room', undefined, undefined, undefined]);
  assert.deepEqual(placeOf(hass, { entity: 'person.alex', room_entity: 'sensor.alex_room' }), { home: true, known: true, text: 'Living Room' });
  assert.deepEqual(placeOf(hass, { entity: 'person.alex' }), { home: true, known: true, text: undefined });
  assert.deepEqual(placeOf(hass, { entity: 'person.sam', room_entity: 'sensor.alex_room' }), { home: false, known: true, text: undefined });
  assert.equal(placeOf(hass, { entity: 'person.robin' }).text, 'Work');
  assert.equal(placeOf(hass, { entity: 'person.x' }).known, false);
  assert.deepEqual([initials('Alex'), initials('Alex van Example'), initials(''), initials('é b')], ['A', 'AE', '', 'ÉB']);
});

test('pictures only come from Home Assistant', () => {
  assert.equal(ownPath('/local/cat.jpg'), '/local/cat.jpg');
  for (const no of ['https://example.com/x.jpg', '//example.com/x.jpg', '/.//example.com/x.jpg', 'mdi:cat', undefined, 5]) assert.equal(ownPath(no), undefined);
});

test('workout: states and when the card shows', () => {
  const at = (state: string, more = {}) => sessionOf(home(entity('sensor.t', state)), { status_entity: 'sensor.t', ...more });
  assert.deepEqual(['running', 'On', 'paused', 'idle', 'standby', 'unavailable'].map((s) => at(s)), ['running', 'running', 'paused', 'idle', 'idle', 'disconnected']);
  assert.equal(at('mode_2', { running_when: { state: 'mode_2' } }), 'running');
  assert.equal(at('mode_3', { paused_when: { state: 'mode_3' } }), 'paused');
  assert.equal(sessionOf(home(), {}), 'disconnected');
  const hass = home(entity('sensor.t', 'idle'), entity('input_boolean.b', 'on'));
  assert.deepEqual((['running', 'paused', 'idle', 'disconnected'] as const).map((s) => showsWorkout(hass, {}, s)), [true, true, false, false]);
  assert.equal(showsWorkout(hass, { hide_when_idle: false }, 'idle'), true);
  assert.equal(showsWorkout(hass, { show_when: { entity: 'input_boolean.b', state: 'on' } }, 'disconnected'), true);
  assert.equal(showsWorkout(hass, { show_when: { entity: 'input_boolean.b', state: 'off' } }, 'running'), false);
});

test('workout: the session timer leaves out the pauses', () => {
  const timer = new SessionTimer();
  const status = (ms: number) => entity('sensor.t', 'x', {}, iso(ms));
  assert.equal(timer.seconds(NOW), undefined);
  timer.update('running', status(-2 * MIN), NOW); // opened two minutes into the walk
  assert.equal(timer.seconds(NOW), 120);
  timer.update('paused', status(MIN), NOW + MIN);
  assert.equal(timer.seconds(NOW + 10 * MIN), 180);
  timer.update('running', status(10 * MIN), NOW + 10 * MIN);
  assert.equal(timer.seconds(NOW + 11 * MIN), 240);
  timer.update('disconnected', status(11 * MIN), NOW + 11 * MIN); // a short loss of connection
  timer.update('running', status(12 * MIN), NOW + 12 * MIN);
  assert.equal(timer.seconds(NOW + 12 * MIN), 240);
  timer.update('idle', status(13 * MIN), NOW + 13 * MIN);
  assert.equal(timer.seconds(NOW + 13 * MIN), undefined);
  timer.update('running', status(20 * MIN), NOW + 20 * MIN);
  assert.equal(timer.seconds(NOW + 21 * MIN), 60);
});

test('plus and minus stay on the steps and inside the limits', () => {
  assert.equal(nudged(1.1, 1, 0.1), 1.2);
  assert.equal(nudged(3.95, 1, 0.1, 0.5, 4), 4);
  assert.equal(nudged(0.5, -1, 0.1, 0.5, 4), 0.5);
});

test('screensaver: sleeps after the idle time, or when a condition turns true', () => {
  const sleep = new Sleep(0);
  const step = (now: number, more = {}) => sleep.update({ now, idleMs: 1000, paused: false, sleepWhen: false, wakeWhen: false, ...more });
  assert.equal(step(500), false);
  assert.equal(sleep.wait(500, 1000), 500);
  sleep.activity(900);
  assert.equal(step(1500), false);
  assert.equal(step(1900), true);
  sleep.activity(2000);
  assert.equal(sleep.asleep, false);
  assert.equal(step(2100, { sleepWhen: true }), true);
  sleep.activity(2200);
  assert.equal(step(2300, { sleepWhen: true }), false, 'a touch wins from a condition that was already true');
  assert.equal(step(3300, { sleepWhen: true }), true);
  assert.equal(step(3400, { sleepWhen: true, wakeWhen: true }), false);
  assert.equal(step(4400, { wakeWhen: true }), true, 'idle again');
  assert.equal(step(4500, { paused: true }), false);
  assert.equal(step(9000, { paused: true }), false);
  assert.equal(step(9500), false);
  assert.equal(step(10_000), true);
});

test('screensaver: a condition that is true from the start waits for the idle time', () => {
  const sleep = new Sleep(0);
  assert.equal(sleep.update({ now: 1, idleMs: 1000, paused: false, sleepWhen: true, wakeWhen: false }), false);
});

test('screensaver: the clock moves around and comes back', () => {
  const places = Array.from({ length: 9 }, (_x, i) => shiftAt(i * 60_000, 60_000).join());
  assert.equal(new Set(places).size, 8);
  assert.equal(places[8], places[0]);
});

test('askFirst: a confirmation unless it is turned off, and never less than the safety rule', () => {
  const run = { action: 'perform-action', perform_action: 'script.turn_on' };
  assert.deepEqual(askFirst(run, true, 'Sure?'), { ...run, confirmation: { text: 'Sure?' } });
  assert.deepEqual(askFirst(run, false), run);
  assert.deepEqual(askFirst({ ...run, confirmation: { text: 'Own' } }), { ...run, confirmation: { text: 'Own' } });
  assert.deepEqual(askFirst({ action: 'navigate', navigation_path: '/x' }), { action: 'navigate', navigation_path: '/x' });
  assert.equal(askFirst(undefined), undefined);
  const open = { action: 'perform-action', perform_action: 'cover.open_cover', target: { entity_id: 'cover.garage_door' } };
  assert.equal(resolveAction('tap', undefined, { tap_action: askFirst(open, false) }).action, 'more-info');
});
