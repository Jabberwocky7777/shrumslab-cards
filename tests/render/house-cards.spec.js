// The security, battery, modes, climate and camera snapshot cards, in their main states.
import { expect, test } from '@playwright/test';
import { calls, events, forget, mount, open, set } from './helpers.js';

let clean;
test.beforeEach(async ({ page }) => { clean = await open(page); });
test.afterEach(() => clean());

const run = (perform_action, entity_id) => ({ action: 'perform-action', perform_action, target: { entity_id } });
const shot = (page, info, name) => page.screenshot({ path: info.outputPath(`${name}.png`) });
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const smallTargets = (page) => page.evaluate(() => [...window.__test.card.shadowRoot.querySelectorAll('button')].filter((b) => {
  const r = b.getBoundingClientRect();
  const more = parseFloat(getComputedStyle(b, '::after').top) || 0;
  return r.height - 2 * more < 43.5 || r.width < 43.5;
}).map((b) => b.className));
const confirmed = (page) => page.evaluate(() => { window.__test.confirm = true; });

test.describe('security', () => {
  const config = { title: 'Doors', locks: [{ entity: 'lock.front_door' }, { entity: 'lock.back_door' }], covers: [{ entity: 'cover.garage_door' }],
    contacts: [{ entity: 'binary_sensor.back_window' }, { entity: 'binary_sensor.front_window' }], alarm_entity: 'alarm_control_panel.home', show_lock_all: true, show_close_all: true };

  test('all secure: calm, and no buttons', async ({ page }, info) => {
    await mount(page, 'security-card', config);
    await expect(page.locator('.summary')).toHaveText('All locked and closed');
    await expect(page.locator('.row')).toHaveCount(6);
    await expect(page.locator('.row.calm')).toHaveCount(6);
    await expect(page.locator('.state').nth(2)).toHaveText('Locked for 12 min');
    await expect(page.locator('.battery')).toHaveText('24%'); // found on the lock's device
    await expect(page.locator('.move, .all')).toHaveCount(0);
    expect(await smallTargets(page)).toEqual([]);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'secure');
    for (let i = 0; i < 6; i++) await page.locator('.main').nth(i).click();
    expect((await events(page)).map((e) => e.type)).toEqual(Array(6).fill('more-info'));
    expect(await calls(page)).toEqual([]);
  });

  test('something open: lock all and close all ask first', async ({ page }, info) => {
    await set(page, 'lock.front_door', 'unlocked');
    await set(page, 'lock.back_door', 'jammed');
    await set(page, 'cover.garage_door', 'open');
    await set(page, 'binary_sensor.back_window', 'on');
    await mount(page, 'security-card', config);
    await expect(page.locator('.summary')).toHaveText('4 need attention');
    await expect(page.locator('.row.warn')).toHaveCount(3);
    await expect(page.locator('.row.alert')).toHaveCount(1);
    await shot(page, info, 'open');
    await page.getByRole('button', { name: 'Lock all' }).click();
    await page.getByRole('button', { name: 'Close all' }).click();
    expect((await events(page)).map((e) => e.type)).toEqual(['confirm', 'confirm']);
    expect(await calls(page)).toEqual([]);
    await confirmed(page);
    await page.getByRole('button', { name: 'Close all' }).click();
    expect((await calls(page)).map((c) => c.service)).toEqual(['cover.close_cover']);
    await expect(page.locator('.summary')).toHaveText('3 need attention');
  });

  test('allow_unlock: a button for each lock and door, behind a question', async ({ page }, info) => {
    await mount(page, 'security-card', { ...config, allow_unlock: true });
    await expect(page.locator('.move')).toHaveText(['Unlock', 'Unlock', 'Open']);
    await shot(page, info, 'allowed');
    await page.getByRole('button', { name: 'Unlock Front Door' }).click();
    const asked = await events(page);
    expect(asked.map((e) => e.type)).toEqual(['confirm']);
    expect(JSON.stringify(asked)).toContain('Unlock Front Door?');
    expect(await calls(page)).toEqual([]);
  });
});

test.describe('battery', () => {
  test('lowest first, with limits, and all of them on a tap', async ({ page }, info) => {
    await set(page, 'sensor.offline_devices', '2 offline: Heater, Plug');
    await mount(page, 'battery-card', { limit: 4, overrides: [{ domain: 'lock', warn_below: 30 }], offline_entity: 'sensor.offline_devices' });
    await expect(page.locator('.row')).toHaveCount(4);
    await expect(page.locator('.name').first()).toHaveText('Remote');
    const levels = (await page.locator('.value').allTextContents()).map(parseFloat);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    const bar = (part) => page.locator('.row', { hasText: 'Back Door' }).locator(part).evaluate((e) => e.getBoundingClientRect().width);
    expect(await bar('.rail')).toBeGreaterThan(100);
    expect(await bar('.fill') / await bar('.rail')).toBeCloseTo(0.24, 2);
    await expect(page.locator('.row.alert')).toHaveCount(1);
    await expect(page.locator('.row', { hasText: 'Back Door' })).toHaveClass(/warn/); // 24%, under the 30% for locks
    await expect(page.locator('.offline')).toContainText('2 offline: Heater, Plug');
    expect(await smallTargets(page)).toEqual([]);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'batteries');
    await page.getByRole('button', { name: /^Show all/ }).click();
    await expect(page.locator('.name').last()).toHaveText('Old Sensor'); // the one that does not answer
    await shot(page, info, 'batteries-all');
    await page.getByRole('button', { name: 'Show less' }).click();
    await expect(page.locator('.row')).toHaveCount(4);
    await page.locator('.row').first().click();
    const [info1] = await events(page);
    expect(info1.type).toBe('more-info');
    expect(JSON.stringify(info1)).toContain('sensor.remote_battery');
  });

  test('only low ones, and none', async ({ page }) => {
    await mount(page, 'battery-card', { show: 'low', entities: ['sensor.remote_battery', 'sensor.phone_battery'] });
    await expect(page.locator('.row')).toHaveCount(1);
    await set(page, 'sensor.remote_battery', '100');
    await expect(page.locator('.none')).toHaveText('All batteries are fine.');
  });

  test('a home with 200 batteries draws a few and stays quick', async ({ page }) => {
    await page.evaluate(() => {
      const { hass } = window.__test;
      for (let i = 0; i < 200; i++) hass.states[`sensor.x${i}`] = { entity_id: `sensor.x${i}`, state: String(50 + (i % 50)), attributes: { device_class: 'battery', friendly_name: `Sensor ${i}` } };
    });
    await mount(page, 'battery-card', {});
    await expect(page.locator('.row')).toHaveCount(8);
    await page.locator('.more').click();
    await expect(page.locator('.row')).toHaveCount(68);
    const ms = await page.evaluate(() => {
      const { hass, card } = window.__test;
      const start = performance.now();
      for (let i = 0; i < 100; i++) card.hass = { ...hass, states: { ...hass.states, 'light.kitchen': { ...hass.states['light.kitchen'] } } };
      return performance.now() - start;
    });
    expect(ms).toBeLessThan(500); // a state change elsewhere in the home costs next to nothing
  });
});

test.describe('modes', () => {
  const modes = [{ entity: 'input_boolean.guest_mode' }, { entity: 'input_boolean.vacation' }, { entity: 'scene.evening', active_when: { entity: 'light.living_room_lamp', state: 'on' } },
    { entity: 'script.dinner_time', confirmation: { text: 'Is it ready?' } }];

  for (const [name, config] of Object.entries({ row: {}, wrap: { layout: 'wrap' }, grid: { layout: 'grid', columns: 2, title: 'Modes' }, compact: { compact: true } })) {
    test(`${name}: on and off`, async ({ page }, info) => {
      await set(page, 'light.living_room_lamp', 'on');
      await set(page, 'input_boolean.guest_mode', 'off');
      await mount(page, 'modes-card', { modes, ...config });
      await expect(page.locator('.pill.on')).toHaveText(['Vacation', 'Evening']);
      expect(await smallTargets(page)).toEqual([]);
      expect(await fits(page)).toBe(true);
      await shot(page, info, name);
    });
  }

  test('a helper toggles, a script runs after its question and lights while it runs', async ({ page }) => {
    await set(page, 'input_boolean.guest_mode', 'off');
    await mount(page, 'modes-card', { modes, layout: 'wrap' });
    await page.getByRole('button', { name: 'Guest Mode' }).click();
    await expect(page.locator('.pill').first()).toHaveClass(/on/);
    await page.getByRole('button', { name: 'Dinner Time' }).click();
    expect(JSON.stringify(await events(page))).toContain('Is it ready?');
    expect(await calls(page)).toHaveLength(1);
    await confirmed(page);
    await page.getByRole('button', { name: 'Dinner Time' }).click();
    expect((await calls(page)).map((c) => c.service).pop()).toBe('script.turn_on');
    await expect(page.locator('.pill').last()).toHaveClass(/on/);
  });
});

test.describe('climate', () => {
  const thermostats = [{ entity: 'climate.living_room', fan_action: run('switch.toggle', 'switch.fan_socket'), fan_active_when: { entity: 'switch.fan_socket', state: 'on' } }, { entity: 'climate.bedroom' }, { entity: 'climate.office' }];

  test('heating, idle with two targets, and cooling', async ({ page }, info) => {
    await set(page, 'switch.fan_socket', 'off');
    await mount(page, 'climate-card', { thermostats, show_modes: true });
    await expect(page.locator('.cue')).toHaveText(['Heat · Heating', 'Heat cool · Idle', 'Cool · Cooling']);
    await expect(page.locator('.row.heating')).toHaveCount(1);
    await expect(page.locator('.row.cooling')).toHaveCount(1);
    await expect(page.locator('.end')).toHaveCount(4);
    await expect(page.locator('.modes').first().locator('.mode')).toHaveText(['Off', 'Heat', 'Cool']);
    expect(await smallTargets(page)).toEqual([]);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'climate');
    await page.getByRole('button', { name: 'Living Room Fan' }).click();
    await expect(page.locator('.fan')).toHaveClass(/on/);
    await page.locator('.mode', { hasText: 'Off' }).first().click();
    expect((await calls(page)).pop()).toMatchObject({ service: 'climate.set_hvac_mode', hvac_mode: 'off' });
    await expect(page.locator('.row').first().locator('.end')).toHaveCount(0);
  });

  test('plus and minus send once, for one target and for one end of two', async ({ page }) => {
    await mount(page, 'climate-card', { thermostats });
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: /^Living Room\s+Warmer$/ }).click();
    await expect(page.locator('.target b').first()).toHaveText('73°');
    await expect.poll(async () => (await calls(page)).length).toBe(1);
    expect((await calls(page))[0]).toMatchObject({ service: 'climate.set_temperature', temperature: 73 });
    await forget(page);
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Bedroom Heat to Warmer' }).click();
    await expect.poll(async () => (await calls(page)).length).toBe(1);
    expect((await calls(page))[0]).toMatchObject({ service: 'climate.set_temperature', target_temp_low: 66, target_temp_high: 72 });
  });
});

test.describe('camera snapshot', () => {
  const config = { entity: 'camera.driveway', activity_entity: 'sensor.driveway_activity', motion_entity: 'binary_sensor.driveway_motion' };

  test('with and without motion', async ({ page }, info) => {
    const logged = [];
    page.on('console', (m) => logged.push(m.text()));
    await mount(page, 'camera-snapshot-card', { ...config, debug: true });
    await expect(page.locator('img:not(.out)')).toHaveCount(1);
    await expect(page.locator('.bar')).toHaveText(/Driveway\s*Last activity 3 min ago/);
    const box = await page.locator('.box').boundingBox();
    expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
    await shot(page, info, 'calm');
    await set(page, 'binary_sensor.driveway_motion', 'on');
    await expect(page.locator('ha-card.motion')).toHaveCount(1);
    await shot(page, info, 'motion');
    await page.locator('.box').click();
    expect((await events(page)).map((e) => e.type)).toEqual(['more-info']);
    expect(logged.join()).not.toContain('token');
    await set(page, 'camera.driveway', 'unavailable');
    await expect(page.locator('.empty')).toHaveText('Unavailable');
    await expect(page.locator('img')).toHaveCount(0);
  });

  test('asks every refresh_seconds, only while it is on the screen', async ({ page }) => {
    await page.clock.install();
    const asked = [];
    page.on('request', (r) => { if (r.url().includes('&t=')) asked.push(1); });
    await mount(page, 'camera-snapshot-card', { ...config, refresh_seconds: 5 });
    const turn = async (ms) => { await page.clock.runFor(ms); await page.waitForTimeout(200); };
    await expect(page.locator('img:not(.out)')).toHaveCount(1);
    expect(asked).toHaveLength(1);
    await turn(5500);
    expect(asked).toHaveLength(2);
    await turn(5500);
    expect(asked).toHaveLength(3);
    await page.evaluate(() => { window.__test.card.style.marginTop = '5000px'; });
    await page.waitForTimeout(300);
    const before = asked.length;
    await turn(60_000);
    expect(asked).toHaveLength(before);
    await page.evaluate(() => { window.__test.card.style.marginTop = ''; });
    await page.waitForTimeout(300);
    await turn(100);
    expect(asked).toHaveLength(before + 1);
    await page.evaluate(() => window.__test.card.remove());
    await turn(60_000);
    expect(asked).toHaveLength(before + 1);
  });
});
