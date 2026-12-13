// The appliance, pets, people, workout and screensaver cards, in their main states.
import { expect, test } from '@playwright/test';
import { calls, events, forget, mount, open, set } from './helpers.js';

let clean;
test.beforeEach(async ({ page }) => { clean = await open(page); });
test.afterEach(() => clean());

const run = (perform_action, entity_id) => ({ action: 'perform-action', perform_action, target: { entity_id } });
const shot = (page, info, name) => page.screenshot({ path: info.outputPath(`${name}.png`) });
const height = (page) => page.evaluate(() => window.__test.card.offsetHeight);
/** Nothing sticks out of the card sideways. */
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const smallTargets = (page) => page.evaluate(() => [...window.__test.card.shadowRoot.querySelectorAll('button')].filter((b) => {
  const r = b.getBoundingClientRect();
  const more = parseFloat(getComputedStyle(b, '::after').top) || 0;
  return r.height - 2 * more < 43.5 || r.width < 43.5;
}).map((b) => b.className));

test.describe('appliance', () => {
  const washer = { name: 'Washer', status_entity: 'sensor.washer_status', remaining_entity: 'sensor.washer_time_left', error_entity: 'event.washer_error', needs_attention_entity: 'counter.washer_loads', clear_action: run('counter.reset', 'counter.washer_loads') };
  const dryer = { name: 'Dryer', status_entity: 'sensor.dryer_status', progress_entity: 'sensor.dryer_progress' };

  test('running, with an idle one as a quiet line', async ({ page }, info) => {
    await mount(page, 'appliance-card', { title: 'Laundry', appliances: [washer, dryer] });
    await expect(page.locator('.running .left')).toHaveText('20 min left');
    await expect(page.locator('.running .status')).toHaveText('Rinse · 67%'); // 40 of 60 minutes
    await expect(page.locator('.quiet')).toContainText('Dryer');
    await expect(page.locator('.badge')).toHaveCount(0);
    expect(await smallTargets(page)).toEqual([]);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'running');
    await page.locator('.main').click();
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'sensor.washer_status' }]);
  });

  test('done, needs emptying, and the clear button', async ({ page }, info) => {
    await mount(page, 'appliance-card', { appliances: [washer, dryer], progress: 'bar' });
    await expect(page.locator('.rail')).toHaveCount(1);
    await set(page, 'counter.washer_loads', '1');
    await set(page, 'sensor.washer_status', 'finished');
    await expect(page.locator('.done .status')).toHaveText('Finished');
    await expect(page.locator('.badge')).toContainText('Needs emptying');
    await shot(page, info, 'done');
    await page.getByRole('button', { name: 'Clear: Washer' }).click();
    expect(await page.evaluate(() => window.__test.hass.calls.map((c) => [c.domain, c.service, c.target]))).toEqual([['counter', 'reset', { entity_id: 'counter.washer_loads' }]]);
  });

  test('an error of this cycle, not of the one before', async ({ page }, info) => {
    await mount(page, 'appliance-card', { appliances: [washer] });
    await expect(page.locator('.alert')).toHaveCount(0);
    await page.evaluate(() => window.__test.hass.set('event.washer_error', new Date().toISOString()));
    await expect(page.locator('.alert')).toHaveText('Door open');
    await shot(page, info, 'error');
  });

  test('hide_when_idle: no height, and back when it starts', async ({ page }) => {
    await mount(page, 'appliance-card', { appliances: [dryer], hide_when_idle: true });
    expect(await height(page)).toBe(0);
    expect(await page.evaluate(() => window.__test.card.hidden)).toBe(true);
    await set(page, 'sensor.dryer_progress', '10');
    await set(page, 'sensor.dryer_status', 'drying');
    await expect(page.locator('.status')).toHaveText('Drying · 10%');
  });

  test('time left counts down once a minute, and no timer is left behind', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
    await set(page, 'sensor.dryer_end', '2026-01-01T10:30:00+00:00');
    await set(page, 'sensor.dryer_status', 'drying');
    await mount(page, 'appliance-card', { appliances: [{ status_entity: 'sensor.dryer_status', end_time_entity: 'sensor.dryer_end' }] });
    await page.clock.runFor(1500);
    await expect(page.locator('.left')).toHaveText('30 min left');
    await page.clock.runFor(5 * 60_000);
    await expect(page.locator('.left')).toHaveText('25 min left');
    expect(await page.evaluate(() => { const { card } = window.__test; card.remove(); return card.clock.running; })).toBe(false);
  });
});

test.describe('pets', () => {
  const cat = { icon_or_picture: 'mdi:cat' };
  const config = {
    pets: [
      { ...cat, name: 'Cat 1', last_fed_entity: 'sensor.cat_1_last_fed', visits_entity: 'sensor.cat_1_visits', weight_entity: 'sensor.cat_1_weight', feed_action: run('script.turn_on', 'script.feed_cat_1') },
      { ...cat, name: 'Cat 2', last_fed_entity: 'sensor.cat_2_hours_since_fed', visits_entity: 'sensor.cat_2_visits', weight_entity: 'sensor.cat_2_weight', feed_action: run('script.turn_on', 'script.feed_cat_2') },
    ], feed_all_action: run('script.turn_on', 'script.feed_all_pets'),
    litter: { level_entity: 'sensor.litter_level', drawer_entity: 'sensor.litter_drawer', status_entity: 'sensor.litter_status' },
  };

  test('fed recently and overdue, visits and weight', async ({ page }, info) => {
    await mount(page, 'pets-card', config);
    await expect(page.locator('.fed')).toHaveText(['Fed 3 h ago', 'Fed 13 h ago']);
    await expect(page.locator('.fed.late')).toHaveCount(1);
    await expect(page.locator('.visits')).toHaveText(['3 visits today', '1 visit today']);
    await expect(page.locator('.change')).toHaveText(['+0.2 lb in 30 days', '−0.4 lb in 30 days']);
    await expect(page.locator('.weight path')).toHaveCount(2);
    expect(await smallTargets(page)).toEqual([]);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'pets');
  });

  test('feeding asks first, unless that is turned off', async ({ page }) => {
    await mount(page, 'pets-card', config);
    await page.getByRole('button', { name: 'Feed Cat 1' }).click();
    await page.getByRole('button', { name: 'Feed all' }).click();
    expect(await events(page)).toEqual([{ type: 'confirm', text: 'Feed Cat 1 now?' }, { type: 'confirm', text: 'Feed all pets now?' }]);
    expect(await calls(page)).toEqual([]);
    await mount(page, 'pets-card', { pets: [{ ...config.pets[0], feed_confirmation: false }] });
    await page.getByRole('button', { name: 'Feed Cat 1' }).click();
    expect((await calls(page)).map((c) => c.service)).toEqual(['script.turn_on']);
  });

  test('litter low and drawer full', async ({ page }, info) => {
    await mount(page, 'pets-card', { litter: config.litter });
    await expect(page.locator('.level.warn')).toHaveCount(0);
    await set(page, 'sensor.litter_level', '12');
    await set(page, 'sensor.litter_drawer', '85');
    await expect(page.locator('.level.warn')).toHaveCount(2);
    await shot(page, info, 'litter');
  });

  test('the weights are read once, then every 30 minutes', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
    await mount(page, 'pets-card', config);
    const asked = () => page.evaluate(() => window.__test.hass.messages.length);
    await set(page, 'sensor.cat_1_weight', '10.5');
    await page.clock.runFor(29 * 60_000);
    expect(await asked()).toBe(2); // one for each pet
    await page.clock.runFor(2 * 60_000);
    expect(await asked()).toBe(4);
    await page.evaluate(() => window.__test.card.remove());
    await page.clock.runFor(40 * 60_000);
    expect(await asked()).toBe(4);
  });
});

test.describe('people', () => {
  const people = [
    { entity: 'person.alex', room_entity: 'sensor.alex_room' },
    { entity: 'person.sam', battery_entity: 'sensor.sam_phone_battery', find_action: run('script.turn_on', 'script.ring_phone') },
    { entity: 'person.robin' },
  ];
  for (const layout of ['row', 'list', 'chips']) {
    test(`${layout}: home in a room, away and in a zone`, async ({ page }, info) => {
      await mount(page, 'people-card', { people, layout });
      await expect(page.locator('.place')).toHaveText(['Living Room', 'Away', 'Work']);
      await expect(page.locator('.home .name')).toHaveText(['Alex']);
      await expect(page.locator('.low')).toHaveText('14%');
      await expect(page.locator('.since')).toHaveText(layout === 'chips' ? [] : ['for 2 h', 'for 50 min']);
      await expect(page.locator('.find')).toHaveCount(layout === 'chips' ? 0 : 1);
      expect(await smallTargets(page)).toEqual([]);
      expect(await fits(page)).toBe(true);
      await shot(page, info, layout);
    });
  }

  test('details on a tap, and the phone rings only after a question', async ({ page }) => {
    await mount(page, 'people-card', { people });
    await page.locator('.main').first().click();
    await page.locator('.find').click();
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'person.alex' }, { type: 'confirm', text: 'Make the phone of Sam ring?' }]);
    expect(await calls(page)).toEqual([]);
  });

  test('a picture from Home Assistant, and initials for anything else', async ({ page }) => {
    await set(page, 'person.alex', undefined, { entity_picture: '/tests/harness/album-art.svg' });
    await mount(page, 'people-card', { people: [{ entity: 'person.alex' }, { entity: 'person.sam', picture: 'https://example.com/sam.jpg' }] });
    await expect(page.locator('img')).toHaveCount(1);
    await expect(page.locator('.avatar span').last()).toHaveText('S');
  });
});

test.describe('workout', () => {
  const config = {
    status_entity: 'sensor.treadmill_status', speed_entity: 'sensor.treadmill_speed', distance_entity: 'sensor.treadmill_distance', steps_entity: 'sensor.treadmill_steps',
    target_speed_entity: 'number.treadmill_target_speed', speed_presets: [1, 1.5, 2], start_action: run('button.press', 'button.treadmill_start'),
    pause_action: run('button.press', 'button.treadmill_pause'), stop_action: run('button.press', 'button.treadmill_stop'), reconnect_action: run('button.press', 'button.treadmill_reconnect'),
  };

  test('no height while idle, and the session when it runs', async ({ page }, info) => {
    await mount(page, 'workout-card', config);
    expect(await height(page)).toBe(0);
    await set(page, 'sensor.treadmill_speed', '1.5');
    await set(page, 'sensor.treadmill_status', 'running');
    await expect(page.locator('.speed')).toHaveText('1.5mph');
    await expect(page.locator('.state')).toHaveText('Active');
    await expect(page.locator('.fact')).toHaveText([/^Time0:0\d$/, 'Distance0.84 mi', 'Steps1,920']);
    await expect(page.locator('.pill.on')).toHaveText('1.5');
    await expect(page.locator('.act')).toHaveText(['Pause', 'Stop']);
    expect(await smallTargets(page)).toEqual(['head']); // the name: the same details are behind every number
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'running');
    await set(page, 'sensor.treadmill_status', 'unavailable');
    await expect.poll(() => height(page)).toBe(0);
  });

  test('speeds: one call after the last tap, inside the limits', async ({ page }) => {
    await set(page, 'sensor.treadmill_status', 'running');
    await mount(page, 'workout-card', config);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Faster' }).click();
    await expect(page.locator('.target')).toHaveText('1.8');
    await expect.poll(() => calls(page)).toEqual([{ service: 'number.set_value', entity_id: 'number.treadmill_target_speed', value: 1.8 }]);
    await page.getByRole('button', { name: '2', exact: true }).click();
    await expect.poll(async () => (await calls(page)).at(-1).value).toBe(2);
  });

  test('paused: the time waits', async ({ page }, info) => {
    await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
    await mount(page, 'workout-card', config);
    await set(page, 'sensor.treadmill_status', 'running');
    await page.clock.runFor(65_000);
    await expect(page.locator('.time b')).toHaveText('1:05');
    await set(page, 'sensor.treadmill_status', 'paused');
    await page.clock.runFor(60_000);
    await expect(page.locator('.time b')).toHaveText('1:05');
    await expect(page.locator('.act')).toHaveText(['Resume', 'Stop']);
    await shot(page, info, 'paused');
    expect(await page.evaluate(() => window.__test.card.clock.running)).toBe(false);
  });

  test('disconnected, with a button to connect again', async ({ page }, info) => {
    await set(page, 'sensor.treadmill_status', 'unavailable');
    await mount(page, 'workout-card', { ...config, hide_when_idle: false });
    await expect(page.locator('.state')).toHaveText('Disconnected');
    await shot(page, info, 'disconnected');
    await forget(page);
    await page.getByRole('button', { name: 'Reconnect' }).click();
    expect((await calls(page)).map((c) => c.service)).toEqual(['button.press']);
  });
});

test.describe('screensaver', () => {
  const T0 = new Date('2026-01-01T10:24:00Z');
  const saver = { type: 'custom:shrumslab-screensaver', idle_seconds: 60, media_player: 'media_player.living_room_speaker', chips: [{ entity: 'lock.front_door', icon: 'mdi:lock', text: '{name} {state}' }],
    on_sleep_action: run('script.turn_on', 'script.dinner_time'), on_wake_action: { action: 'perform-action', perform_action: 'lock.unlock', target: { entity_id: 'lock.front_door' } } };
  const columns = [{ cards: [{ type: 'custom:shrumslab-tile-grid-card', tiles: [{ entity: 'light.kitchen' }] }] }];
  const cover = (page) => page.locator('.cover:not(.leaving)');

  test.beforeEach(async ({ page }) => { await page.clock.install({ time: T0 }); });

  test('covers the whole screen from inside a layout, and wakes without pressing what is under it', async ({ page }, info) => {
    await mount(page, 'panel-layout', { columns, extra_cards: [saver] });
    await page.clock.runFor(59_000);
    await expect(cover(page)).toHaveCount(0);
    await page.clock.runFor(3000);
    const { width, height: tall } = page.viewportSize();
    expect(await cover(page).boundingBox()).toEqual({ x: 0, y: 0, width, height: tall });
    await expect(page.locator('.cover .time')).toHaveText('10:25AM');
    await expect(page.locator('.song')).toHaveText('Paper Lanterns');
    await expect(page.locator('.cover .chip')).toHaveText('Front Door Locked');
    await page.waitForTimeout(250); // the fade
    expect(await page.locator('.cover').evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
    await shot(page, info, 'asleep');
    const before = await calls(page);
    expect(before.map((c) => c.service)).toEqual(['script.turn_on']);

    await page.mouse.click(60, 60); // on the light tile
    await expect(cover(page)).toHaveCount(0);
    await page.clock.runFor(1000);
    await expect(page.locator('.cover')).toHaveCount(0);
    expect(await calls(page)).toEqual(before);
    expect(await events(page)).toEqual([]); // a lock never opens by itself, and nobody is there for a dialog
    await page.mouse.click(60, 60); // awake: the tile works again
    await page.clock.runFor(500);
    expect((await calls(page)).at(-1).service).toBe('light.toggle');
  });

  test('a key and a long press wake it too', async ({ page }) => {
    await mount(page, 'screensaver', saver);
    const sleep = async () => { await page.clock.runFor(62_000); await expect(cover(page)).toHaveCount(1); };
    await sleep();
    await page.keyboard.press('Enter');
    await expect(cover(page)).toHaveCount(0);
    await sleep();
    await page.mouse.move(200, 200);
    await page.mouse.down();
    await page.clock.runFor(3000);
    await expect(page.locator('.leaving')).toHaveCount(1); // until the finger is up
    await page.mouse.up();
    await page.clock.runFor(1000);
    await expect(page.locator('.cover')).toHaveCount(0);
  });

  test.describe('on a touch screen', () => {
    test.use({ hasTouch: true });
    test('the touch that wakes it does nothing else', async ({ page }) => {
      await mount(page, 'panel-layout', { columns, extra_cards: [saver] });
      await page.clock.runFor(62_000);
      await expect(cover(page)).toHaveCount(1);
      const before = await calls(page);
      await page.touchscreen.tap(60, 60);
      await expect(cover(page)).toHaveCount(0);
      await page.clock.runFor(1000);
      expect(await calls(page)).toEqual(before);
      await page.touchscreen.tap(60, 60);
      await page.clock.runFor(500);
      expect((await calls(page)).at(-1).service).toBe('light.toggle');
    });
  });

  test('conditions: sleep, wake and stay awake', async ({ page }) => {
    const presence = (state) => ({ entity: 'binary_sensor.room_presence', state });
    await mount(page, 'screensaver', { ...saver, sleep_when: presence('off'), wake_when: presence('on'), pause_when: { entity: 'input_boolean.guest_mode', state: 'on' } });
    await page.clock.runFor(2000);
    await set(page, 'binary_sensor.room_presence', 'off');
    await page.clock.runFor(1100);
    await expect(cover(page)).toHaveCount(1);
    await set(page, 'binary_sensor.room_presence', 'on');
    await page.clock.runFor(1100);
    await expect(page.locator('.cover')).toHaveCount(0);
    await set(page, 'input_boolean.guest_mode', 'on');
    await page.clock.runFor(200_000);
    await expect(page.locator('.cover')).toHaveCount(0);
  });

  test('moves the clock, stays away from editing and the picker, and leaves nothing behind', async ({ page }) => {
    await mount(page, 'screensaver', { ...saver, shift_seconds: 30 });
    expect(await height(page)).toBe(0);
    await page.clock.runFor(62_000);
    const at = () => page.locator('.content').evaluate((e) => e.style.transform);
    const first = await at();
    await page.clock.runFor(31_000);
    expect(await at()).not.toBe(first);
    await page.evaluate(() => { window.__test.card.preview = true; });
    await expect(page.locator('.cover')).toHaveCount(0);
    await expect(page.locator('.hint')).toContainText('after 60 seconds');
    await page.clock.runFor(200_000);
    await expect(page.locator('.cover')).toHaveCount(0);

    await page.evaluate(async (c) => { document.getElementById('view').inert = true; await window.mount(c); }, saver);
    await page.clock.runFor(200_000);
    await expect(page.locator('.cover')).toHaveCount(0);
    await expect(page.locator('.hint')).toBeVisible();

    const pressed = await page.evaluate(() => {
      const view = document.getElementById('view');
      view.inert = false;
      view.replaceChildren();
      let seen = 0;
      const b = document.body.appendChild(document.createElement('button'));
      b.addEventListener('click', () => { seen++; });
      b.click();
      return seen;
    });
    expect(pressed).toBe(1);
  });
});
