// The README's pictures, taken from the made-up home of the test harness: npm run screenshots
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const PORT = 4180;
const BASE = `http://127.0.0.1:${PORT}`;
const OUT = 'docs/images';

const FEED = { entity: 'sensor.house_alerts', acknowledge_action: { action: 'perform-action', perform_action: 'script.alert_acknowledge', data: { id: '{id}' } } };
const ALERTS = {
  type: 'custom:shrumslab-panel-layout',
  header: { type: 'custom:shrumslab-status-bar-card', weather: 'weather.home', chips: [{ type: 'feed', feed: FEED }] },
  columns: [{ weight: 1.4, cards: [{ type: 'custom:shrumslab-attention-card', feed: FEED }] }, { cards: [{ type: 'custom:shrumslab-legend-card', feed: FEED }] }],
};

const EDITORS = {
  'now-playing-card': { entity: 'media_player.music_room', speaker_name: 'Living Room', show_up_next: true, show_queue: true, show_search: true },
  'stat-bars-card': { entity: 'sensor.steps_today', name: 'Steps', goal: 8000, secondary_entity: 'sensor.steps_week' },
  'tile-grid-card': { title: 'Lights', tiles: [{ entity: 'light.living_room_lamp', name: 'Lamp' }, { entity: 'light.kitchen' }] },
  'status-bar-card': { weather: 'weather.home', chips: [{ entity: 'lock.front_door', icon: 'mdi:lock', text: '{name} {state}', warn_when: { state: 'unlocked' } }] },
  'mini-tile-card': { entity: 'climate.living_room', show_buttons: true },
  'attention-card': { items: [{ entity: 'binary_sensor.back_window', when: { state: 'on' }, text: '{name} is open', severity: 'warn' }], feed: FEED },
  'legend-card': { entries: [{ color: [255, 0, 0], name: 'Red', meaning: 'A door is unlocked', effect: 'pulse' }, { color: [0, 110, 255], name: 'Blue', meaning: 'The laundry is done' }], layout: 'grid' },
  'appliance-card': { title: 'Laundry', appliances: [{ name: 'Washer', status_entity: 'sensor.washer_status', remaining_entity: 'sensor.washer_time_left' }, { name: 'Dryer', status_entity: 'sensor.dryer_status' }] },
  'pets-card': { pets: [{ name: 'Cat 1', icon_or_picture: 'mdi:cat', last_fed_entity: 'sensor.cat_1_last_fed', weight_entity: 'sensor.cat_1_weight' }], litter: { level_entity: 'sensor.litter_level' } },
  'people-card': { layout: 'list', people: [{ entity: 'person.alex', room_entity: 'sensor.alex_room' }, { entity: 'person.sam' }] },
  'workout-card': { status_entity: 'sensor.treadmill_status', speed_entity: 'sensor.treadmill_speed', target_speed_entity: 'number.treadmill_target_speed', speed_presets: [1, 1.5, 2] },
  screensaver: { media_player: 'media_player.music_room', feed: { entity: 'sensor.house_alerts' }, sleep_when: { entity: 'binary_sensor.room_presence', state: 'off' } },
  'security-card': { locks: [{ entity: 'lock.front_door' }, { entity: 'lock.back_door' }], covers: [{ entity: 'cover.garage_door' }], contacts: [], show_lock_all: true },
  'battery-card': { limit: 6, overrides: [{ domain: 'lock', warn_below: 30 }] },
  'modes-card': { modes: [{ entity: 'input_boolean.guest_mode' }, { entity: 'scene.evening' }] },
  'climate-card': { thermostats: [{ entity: 'climate.living_room' }, { entity: 'climate.bedroom' }], show_modes: true },
  'camera-snapshot-card': { entity: 'camera.driveway', motion_entity: 'binary_sensor.driveway_motion' },
  'panel-layout': {
    header: { type: 'custom:shrumslab-status-bar-card' },
    columns: [{ weight: 1.25, cards: [{ type: 'custom:shrumslab-mini-tile-card', entity: 'climate.living_room' }] }, { weight: 1, cards: [] }],
  },
};

const server = spawn(process.execPath, ['tests/harness/server.mjs'], { env: { ...process.env, PORT: String(PORT) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((resolve) => { server.stdout.once('data', resolve); });
const browser = await chromium.launch();
try {
  await mkdir(OUT, { recursive: true });
  const open = async (path, width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5, locale: 'en-US', timezoneId: 'UTC' });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date('2026-01-01T10:24:00Z'));
    await page.goto(`${BASE}${path}`);
    await page.waitForFunction(() => window.__test);
    return page;
  };
  for (const [name, path, width, height] of [['tablet', '/demo/tablet.html', 1024, 600], ['tablet-family', '/demo/tablet.html?layout=family', 1024, 600], ['tablet-house', '/demo/tablet.html?layout=house', 1024, 600], ['phone', '/demo/phone.html', 390, 844]]) {
    const page = await open(path, width, height);
    await page.locator('shrumslab-status-bar-card .chip, shrumslab-modes-card .pill').first().waitFor();
    if (name === 'tablet') await page.evaluate(() => window.__test.hass.set('binary_sensor.back_window', 'on'));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${name}.png` });
  }
  const alerts = await open('/tests/harness/', 1024, 400);
  await alerts.evaluate((c) => window.mount(c), ALERTS);
  await alerts.locator('.chip').waitFor();
  await alerts.waitForTimeout(500);
  await alerts.screenshot({ path: `${OUT}/alerts.png` });
  for (const [card, config] of Object.entries(EDITORS)) {
    const page = await open('/tests/harness/', 520, 900);
    await page.evaluate((c) => window.mountEditor(c), { type: `custom:shrumslab-${card}`, ...config });
    await page.locator('ha-form').first().waitFor();
    const row = page.locator('[data-list] .row .label').first();
    if (await row.count()) await row.click();
    await page.waitForTimeout(300);
    await page.locator('#view').screenshot({ path: `${OUT}/editor-${card.replace('-card', '')}.png` });
  }
} finally {
  await browser.close();
  server.kill();
}
