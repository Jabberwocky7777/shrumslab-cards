// The built bundle in a page with a mock Home Assistant, on a tablet and on a phone.
import { expect, test } from '@playwright/test';
import { calls, events, forget, mount, open, set } from './helpers.js';

let clean;
test.beforeEach(async ({ page }) => { clean = await open(page); });
test.afterEach(() => clean());

test('every card is in the picker, with a preview made from real entities', async ({ page }) => {
  const list = await page.evaluate(() => window.customCards);
  expect(list).toHaveLength(18);
  // Home Assistant shows the previews in an inert box
  await page.evaluate(() => { document.getElementById('view').inert = true; });
  for (const { type, name, description, preview, documentationURL } of list) {
    expect(Boolean(name && description && preview && documentationURL)).toBe(true);
    const result = await page.evaluate(async (tag) => {
      const stub = customElements.get(tag).getStubConfig(window.__test.hass);
      await window.mount({ type: `custom:${tag}`, ...stub });
      await new Promise((r) => { setTimeout(r, 80); });
      return { stub: JSON.stringify(stub), height: window.__test.card.offsetHeight, columns: window.__test.card.getGridOptions().columns };
    }, type);
    expect(await page.evaluate((tag) => window.customCards.find((c) => c.type === tag).getEntitySuggestion(window.__test.hass, 'sensor.gone'), type)).toBe(null);
    if (type === 'shrumslab-battery-card') expect(await page.locator('.row').count()).toBeGreaterThan(0); // finds them by itself
    else expect(result.stub, type).toMatch(/"[a-z_]+\.[a-z_]+"/);
    expect(result.height, type).toBeGreaterThan(30);
    expect(result.columns, type).toBeTruthy();
  }
});

test('every card survives an empty home and missing entities', async ({ page }) => {
  const texts = await page.evaluate(async () => {
    const found = {};
    for (const { type } of window.customCards) {
      const card = document.createElement(type);
      card.setConfig({ type: `custom:${type}`, ...customElements.get(type).getStubConfig({ states: {} }) });
      document.getElementById('view').replaceChildren(card);
      card.hass = { states: {}, callWS: async () => ({}), callService: async () => {} };
      await card.updateComplete;
      for (const entity of ['light.gone', 'climate.gone', 'media_player.gone']) {
        card.setConfig({ type: `custom:${type}`, entity, weather: 'weather.gone', tiles: [{ entity }], chips: [{ entity }], items: [{ entity, when: { state: 'unavailable' } }],
          appliances: [{ status_entity: entity, error_entity: entity }], pets: [{ last_fed_entity: entity, weight_entity: entity }], litter: { level_entity: entity },
          people: [{ entity, room_entity: entity, battery_entity: entity }], status_entity: entity, speed_entity: entity, hide_when_idle: false,
          locks: [{ entity }], modes: [{ entity }], thermostats: [{ entity }], entities: [entity], motion_entity: entity, activity_entity: entity, feed: { entity } });
        await card.updateComplete;
      }
      found[type] = card.shadowRoot.textContent;
    }
    return found;
  });
  for (const card of ['now-playing-card', 'stat-bars-card', 'tile-grid-card', 'status-bar-card', 'mini-tile-card', 'attention-card', 'appliance-card', 'pets-card', 'people-card', 'security-card', 'battery-card', 'climate-card', 'camera-snapshot-card']) {
    expect(texts[`shrumslab-${card}`], card).toContain('Unavailable');
  }
});

test.describe('stat bars', () => {
  test('under and over the goal', async ({ page }) => {
    await mount(page, 'stat-bars-card', { entity: 'sensor.steps_today', goal: 8000, status_entity: 'binary_sensor.washing_machine', secondary_entity: 'sensor.steps_week' });
    await expect(page.locator('.day')).toHaveCount(7);
    await expect(page.locator('.number b')).toHaveText('6,482');
    await expect(page.locator('.bar.over')).toHaveCount(3);
    await expect(page.locator('.fill.over')).toHaveCount(0);
    await expect(page.locator('.second')).toContainText('41,250 steps');
    await set(page, 'sensor.steps_today', '9001');
    await expect(page.locator('.fill.over')).toHaveCount(1);
    await expect(page.locator('.today .bar.over')).toHaveCount(1);
    expect(await page.evaluate(() => window.__test.hass.messages.length)).toBe(1);
  });

  test('no history yet, and unavailable', async ({ page }) => {
    await mount(page, 'stat-bars-card', { entity: 'sensor.new_counter', stat_type: 'change' });
    await expect(page.locator('.chart')).toHaveText('No history yet');
    await expect(page.locator('.number')).toContainText('Unavailable');
    expect(await page.evaluate(() => window.__test.hass.messages.map((m) => m.type))).toEqual(['recorder/statistics_during_period', 'history/history_during_period']);
  });

  test('asks again after 15 minutes and at midnight, not before', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T23:50:00Z') });
    await mount(page, 'stat-bars-card', { entity: 'sensor.steps_today' });
    const asked = () => page.evaluate(() => window.__test.hass.messages.length);
    await page.clock.runFor(9 * 60_000);
    expect(await asked()).toBe(1);
    await page.clock.runFor(2 * 60_000); // past midnight
    expect(await asked()).toBe(2);
    await page.clock.runFor(13 * 60_000);
    expect(await asked()).toBe(2);
    await page.clock.runFor(3 * 60_000);
    expect(await asked()).toBe(3);
  });
});

test.describe('tile grid', () => {
  test('tap toggles, hold opens the details, links navigate', async ({ page }) => {
    await mount(page, 'tile-grid-card', { title: 'Lights', tiles: [
      { entity: 'light.kitchen' }, { entity: 'light.hallway' }, { entity: 'light.porch' }, { name: 'More ›', tap_action: { action: 'navigate', navigation_path: '#more' } },
    ] });
    const kitchen = page.locator('.tile', { hasText: 'Kitchen' });
    expect((await kitchen.boundingBox()).height).toBe(56);
    await expect(kitchen).not.toHaveClass(/ on/);
    await kitchen.click();
    await expect(kitchen).toHaveClass(/ on/);
    await expect(kitchen).toContainText('80%');
    await expect(page.locator('.tile', { hasText: 'Porch' })).toContainText('Unavailable');
    await kitchen.click({ delay: 650 });
    await page.locator('.tile', { hasText: 'More' }).click();
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'light.kitchen' }, { type: 'navigate', path: '#more' }]);
    expect((await calls(page)).map((c) => c.service)).toEqual(['light.toggle']);
    await page.getByRole('button', { name: 'All off' }).click();
    expect((await calls(page)).at(-1)).toEqual({ service: 'light.turn_off', entity_id: ['light.kitchen', 'light.hallway'] });
    await expect(page.getByRole('button', { name: 'All off' })).toHaveCount(0);
  });

  test('a second tile answers at once too', async ({ page }) => {
    await mount(page, 'tile-grid-card', { tiles: [{ entity: 'light.kitchen' }, { entity: 'light.bedroom' }] });
    await page.locator('.tile').nth(0).click();
    await page.locator('.tile').nth(1).click();
    await expect(page.locator('.tile.on')).toHaveCount(2, { timeout: 500 });
  });

  test('double tap, with a single tap still working', async ({ page }) => {
    await mount(page, 'tile-grid-card', { tiles: [{ entity: 'light.kitchen', double_tap_action: { action: 'navigate', navigation_path: '#twice' } }] });
    await page.locator('.tile').dblclick();
    await page.waitForTimeout(400);
    expect(await events(page)).toEqual([{ type: 'navigate', path: '#twice' }]);
    expect(await calls(page)).toEqual([]);
    await page.locator('.tile').click();
    await expect(page.locator('.tile.on')).toHaveCount(1);
  });

  test('locks and garage doors never move with one tap', async ({ page }) => {
    await mount(page, 'tile-grid-card', { tiles: [{ entity: 'lock.front_door' }, { entity: 'cover.garage_door', tap_action: { action: 'toggle' } }] });
    for (const i of [0, 1]) await page.locator('.tile').nth(i).click();
    expect(await calls(page)).toEqual([]);
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'lock.front_door' }, { type: 'more-info', entity: 'cover.garage_door' }]);
    await forget(page);
    await mount(page, 'tile-grid-card', { tiles: [{ entity: 'cover.garage_door', tap_action: { action: 'toggle', confirmation: true } }] });
    await page.locator('.tile').click(); // the user says no
    expect(await calls(page)).toEqual([]);
    expect((await events(page))[0].type).toBe('confirm');
    await page.evaluate(() => { window.__test.confirm = true; });
    await page.locator('.tile').click();
    expect((await calls(page)).map((c) => c.service)).toEqual(['cover.toggle']);
  });

  test('fans show their speed, covers their position; only the fan and the helper switch on a tap', async ({ page }) => {
    const tiles = ['fan.ceiling', 'cover.bedroom_blinds', 'cover.garage_door', 'input_boolean.guest_mode', 'switch.fan_socket'].map((entity) => ({ entity }));
    await mount(page, 'tile-grid-card', { tiles });
    const tile = page.locator('.tile');
    await expect(tile.locator('.sub')).toHaveText(['On · 66%', 'Open · 40%', 'Closed']);
    for (const i of [0, 1, 2, 3, 4]) await tile.nth(i).click();
    expect((await calls(page)).map((c) => `${c.service} ${c.entity_id}`)).toEqual(['fan.toggle fan.ceiling', 'input_boolean.toggle input_boolean.guest_mode', 'switch.toggle switch.fan_socket']);
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'cover.bedroom_blinds' }, { type: 'more-info', entity: 'cover.garage_door' }]);
    await expect(tile.first().locator('.sub')).toHaveText('Off');
    await forget(page);
    await tile.first().click({ delay: 650 });
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'fan.ceiling' }]);
    expect(await calls(page)).toEqual([]);
  });

  test('automatic tiles with area headings, and as many columns as fit', async ({ page }) => {
    await mount(page, 'tile-grid-card', { columns: 'auto', include: { floor: 'Ground floor', domain: 'light' }, exclude: ['light.kitchen_counter'], group_by: 'area' }, { width: 366 });
    await expect(page.locator('.group')).toHaveText(['Kitchen', 'Living Room']);
    await expect(page.locator('.tile')).toHaveCount(3);
    expect(await page.locator('.grid').nth(1).locator('.tile').evaluateAll((all) => new Set(all.map((x) => x.offsetLeft)).size)).toBe(2);
  });
});

test('an entity without an icon gets the one Home Assistant shows for it', async ({ page }) => {
  await page.evaluate(() => {
    customElements.define('ha-state-icon', class extends HTMLElement { set stateObj(s) { this.textContent = s.attributes.device_class; } });
  });
  await mount(page, 'tile-grid-card', { tiles: [{ entity: 'binary_sensor.back_window' }, { entity: 'binary_sensor.back_window', icon: 'mdi:star' }] });
  await expect(page.locator('ha-state-icon')).toHaveText('window');
  await expect(page.locator('.tile ha-icon')).toHaveCount(1);
});

test.describe('status bar', () => {
  test('the clock ticks on the minute, chips warn and hide', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T09:59:30Z') });
    await mount(page, 'status-bar-card', { weather: 'weather.home', chips: [
      { entity: 'lock.front_door', text: '{name} {state}', warn_when: { state: 'unlocked' } },
      { entity: 'sensor.phone_battery', show_when: { below: 20 } },
      { entity: 'binary_sensor.washing_machine', text: 'Washing', highlight_when: { state: 'on' } },
    ] });
    await expect(page.locator('.clock')).toHaveText('9:59AM');
    await expect(page.locator('.date')).toHaveText('Thursday, January 1');
    await expect(page.locator('.weather')).toHaveText('55° outside');
    await expect(page.locator('.chip')).toHaveText(['Front Door Locked', 'Washing']);
    await expect(page.locator('.chip.highlight')).toHaveText('Washing');
    await page.clock.runFor(31_000);
    await expect(page.locator('.clock')).toHaveText('10:00AM');
    await set(page, 'lock.front_door', 'unlocked');
    await page.clock.runFor(1100);
    await expect(page.locator('.chip.warn')).toHaveText('Front Door Unlocked');
    await page.locator('.chip.warn').click();
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'lock.front_door' }]);
  });

  test('24 hours, without the date', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T15:05:00Z') });
    await mount(page, 'status-bar-card', { time_format: 24, show_date: false });
    await expect(page.locator('.left')).toHaveText('15:05');
    expect((await page.locator('.bar').boundingBox()).height).toBe(40);
  });
});

test.describe('mini tile', () => {
  test('climate: temperature, range, and several taps make one call', async ({ page }) => {
    await mount(page, 'mini-tile-card', { entity: 'climate.bedroom' });
    await expect(page.locator('.sub')).toHaveText('Bedroom · 64°–72°');
    await mount(page, 'mini-tile-card', { entity: 'climate.living_room', show_buttons: true });
    await expect(page.locator('.temperature')).toHaveText('68°44%');
    expect((await page.locator('ha-card').boundingBox()).height).toBe(64);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Warmer' }).click();
    await expect(page.locator('.sub')).toHaveText('Living Room · 73°');
    await page.waitForTimeout(800);
    expect(await calls(page)).toEqual([{ service: 'climate.set_temperature', entity_id: 'climate.living_room', temperature: 73 }]);
  });

  test('action: runs, asks first, and lights up while active', async ({ page }) => {
    await mount(page, 'mini-tile-card', { entity: 'script.dinner_time', confirmation: true, active_when: { state: 'on' }, active_name: 'Dinner is ready' });
    await page.evaluate(() => { window.__test.confirm = true; });
    await page.locator('.main').click();
    expect((await events(page))[0].type).toBe('confirm');
    await expect(page.locator('ha-card')).toHaveClass(/active/);
    await expect(page.locator('.name')).toHaveText('Dinner is ready');
  });

  test('anything else: icon, name and state', async ({ page }) => {
    await mount(page, 'mini-tile-card', { entity: 'sensor.phone_battery' });
    await expect(page.locator('.text')).toHaveText('Phone battery64%');
  });
});

test.describe('attention', () => {
  const items = [
    { entity: 'sensor.offline_devices', when: { state_not: 'None' }, text: '{state}', severity: 'info' },
    { entity: 'lock.front_door', when: { state: 'unlocked' }, text: 'Front door unlocked', severity: 'alert' },
    { entity: 'binary_sensor.back_window', when: { state: 'on' }, text: '{name} open' },
  ];

  test('takes no room while all is well, and comes back when something happens', async ({ page }) => {
    await mount(page, 'attention-card', { items });
    const height = () => page.evaluate(() => window.__test.card.offsetHeight);
    expect(await height()).toBe(0);
    expect(await page.evaluate(() => window.__test.card.hidden)).toBe(true);
    await set(page, 'sensor.offline_devices', '2 offline: Heater (24h), Plug (3h)');
    await set(page, 'binary_sensor.back_window', 'on');
    await set(page, 'lock.front_door', 'unlocked');
    await expect(page.locator('.item')).toHaveText(['Front door unlocked', 'Back Window open', '2 offline: Heater (24h), Plug (3h)']);
    expect(await height()).toBeGreaterThan(140);
  });

  test('an optional all-good line', async ({ page }) => {
    await mount(page, 'attention-card', { items, show_when_empty: true, empty_text: 'All quiet' });
    await expect(page.locator('.empty')).toHaveText('All quiet');
  });
});

test('theme: auto uses Home Assistant\'s colours, --shrum-* variables win, and accent colours the active parts', async ({ page }) => {
  const background = () => page.locator('ha-card').evaluate((e) => getComputedStyle(e).backgroundColor);
  await mount(page, 'mini-tile-card', { entity: 'sensor.phone_battery' });
  expect(await background()).toBe('rgb(24, 28, 34)');
  await mount(page, 'mini-tile-card', { entity: 'sensor.phone_battery', theme: 'auto' });
  expect(await background()).toBe('rgb(28, 28, 28)');
  await page.evaluate(() => document.body.style.setProperty('--shrum-card', 'rgb(1, 2, 3)'));
  expect(await background()).toBe('rgb(1, 2, 3)');
  await mount(page, 'mini-tile-card', { entity: 'script.dinner_time', accent: [9, 8, 7], active_when: { state: 'off' } });
  expect(await background()).toBe('rgb(9, 8, 7)');
});
