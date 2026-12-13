import { expect, test } from '@playwright/test';
import { calls, events, mount, open, set } from './helpers.js';

const LIVING = 'media_player.living_room_speaker';
const card = 'now-playing-card';
let clean;
test.beforeEach(async ({ page }) => { clean = await open(page); });
test.afterEach(() => clean());

test('playing: the progress moves, the buttons call the right services', async ({ page }) => {
  await mount(page, card, { entity: LIVING, show_source: true });
  await expect(page.locator('.title')).toHaveText('Paper Lanterns');
  await expect(page.locator('.pill')).toContainText('Playing');
  await expect(page.locator('.art img')).toBeVisible();
  const elapsed = page.locator('.progress .start');
  const before = await elapsed.textContent();
  await expect(elapsed).not.toHaveText(before, { timeout: 3000 });
  for (const name of ['Previous', 'Next', 'Shuffle', 'Repeat: off', 'Mute', 'Pause']) await page.getByRole('button', { name, exact: true }).click();
  const made = await calls(page);
  expect(made.map((c) => c.service.split('.')[1])).toEqual(['media_previous_track', 'media_next_track', 'shuffle_set', 'repeat_set', 'volume_mute', 'media_pause']);
  expect(made[3]).toMatchObject({ repeat: 'all', entity_id: LIVING });
  await expect(page.locator('.pill')).toContainText('Paused');
  await page.locator('.source', { hasText: 'Streaming' }).click();
  await page.getByRole('option', { name: 'Line in' }).click();
  expect((await calls(page)).at(-1)).toMatchObject({ service: 'media_player.select_source', source: 'Line in' });
  await expect(page.locator('.options')).toHaveCount(0);
});

test('touch targets and sizes', async ({ page }) => {
  await mount(page, card, { entity: LIVING, show_source: true, buttons: [{ name: 'A', tap_action: { action: 'navigate', navigation_path: '#a' } }] });
  const sizes = await page.locator('button').evaluateAll((all) => all.map((b) => [b.className, b.offsetWidth, b.offsetHeight]));
  for (const [name, w, h] of sizes) expect(Math.min(w, h), name).toBeGreaterThanOrEqual(44);
  expect((await page.locator('.play').boundingBox()).width).toBe(84);
  expect((await page.locator('.skip').first().boundingBox()).width).toBe(64);
  await page.locator('.buttons button').click();
  expect(await events(page)).toEqual([{ type: 'navigate', path: '#a' }]);
});

test('dragging the volume is throttled and ends on the last value; seeking works', async ({ page }) => {
  await mount(page, card, { entity: LIVING });
  const box = await page.locator('.level .track').boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 5, y);
  await page.mouse.down();
  for (let i = 0; i <= 40; i++) await page.mouse.move(box.x + 5 + ((box.width * 0.75 - 5) * i) / 40, y);
  await page.mouse.up();
  const sent = (await calls(page)).filter((c) => c.service === 'media_player.volume_set');
  expect(sent.length).toBeLessThan(15);
  expect(sent.at(-1).volume_level).toBeCloseTo(0.75, 1);
  await expect(page.locator('.level .value')).toHaveText('75%');
  const bar = await page.locator('.progress .track').boundingBox();
  await page.mouse.click(bar.x + bar.width / 2, bar.y + bar.height / 2);
  const seek = (await calls(page)).at(-1);
  expect(seek.service).toBe('media_player.media_seek');
  expect(Math.abs(seek.seek_position - 126)).toBeLessThanOrEqual(2);
  await expect(page.locator('.progress .start')).toHaveText(/2:0\d/);
});

test('a volume the player refuses goes back', async ({ page }) => {
  await mount(page, card, { entity: LIVING });
  await page.evaluate(() => {
    window.__test.hass.callService = async () => {};
    window.__test.hass.set('light.hallway', 'off');
  });
  await page.getByRole('button', { name: 'Volume up' }).click();
  await expect(page.locator('.level .value')).toHaveText('40%');
  await expect(page.locator('.level .value')).toHaveText('35%', { timeout: 5000 });
});

test('paused, idle, unavailable, no art, and a player that can do little', async ({ page }, info) => {
  await mount(page, card, { entity: 'media_player.kitchen_speaker' });
  await expect(page.locator('.pill')).toContainText('Paused');
  await expect(page.locator('.art img')).toHaveCount(0);
  expect(await page.locator('.title').evaluate((e) => e.offsetHeight)).toBeLessThanOrEqual(54);
  await page.screenshot({ path: info.outputPath('paused.png') });
  await mount(page, card, { entity: 'media_player.bedroom_speaker' });
  await expect(page.locator('.pill')).toContainText('Idle');
  await expect(page.locator('.title')).toHaveText('Nothing playing');
  await expect(page.locator('.progress')).toHaveCount(0);
  await mount(page, card, { entity: 'media_player.office_speaker' });
  await expect(page.locator('.pill')).toContainText('Unavailable');
  await expect(page.locator('.transport')).toHaveCount(0);
  await mount(page, card, { entity: 'media_player.simple_radio' });
  await expect(page.locator('.icon')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
});

test('art that fails to load, or lives elsewhere, becomes a music note', async ({ page }) => {
  await mount(page, card, { entity: LIVING });
  await set(page, LIVING, undefined, { entity_picture: '/tests/harness/missing.png' });
  await expect(page.locator('.art ha-icon')).toBeVisible();
  await set(page, LIVING, undefined, { entity_picture: 'https://example.com/art.jpg' });
  await page.waitForTimeout(1200);
  await expect(page.locator('.art img')).toHaveCount(0);
});

test('a title with markup stays text', async ({ page }) => {
  await mount(page, card, { entity: LIVING });
  const title = '<img src=x onerror="window.hacked=1">';
  await set(page, LIVING, undefined, { media_title: title });
  await expect(page.locator('.title')).toHaveText(title);
  expect(await page.evaluate(() => window.hacked)).toBeUndefined();
});

test('compact is one row', async ({ page }) => {
  await mount(page, card, { entity: LIVING, layout: 'compact' }, { width: 360 });
  expect((await page.locator('ha-card').boundingBox()).height).toBeLessThan(80);
  await expect(page.locator('.icon')).toHaveCount(2);
});

test('nothing renders more than once a second, and timers stop with the card', async ({ page }) => {
  await mount(page, card, { entity: LIVING });
  const renders = await page.evaluate(async () => {
    const { card: c, hass } = window.__test;
    const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
    await wait(1100);
    let n = 0;
    const render = c.renderCard;
    c.renderCard = function (...args) { n++; return render.apply(this, args); };
    for (let i = 0; i < 40; i++) {
      hass.set('media_player.living_room_speaker', undefined, { volume_level: i / 100 });
      await wait(25);
    }
    const during = n;
    await wait(1200);
    const settled = n;
    for (let i = 0; i < 10; i++) hass.set('light.hallway', 'on', { brightness: i });
    await wait(1200);
    const unrelated = n - settled;
    c.remove();
    return { during, unrelated, stopped: c.ticker === undefined && c.renderTimer === undefined };
  });
  expect(renders.during).toBeLessThanOrEqual(2);
  expect(renders).toMatchObject({ unrelated: 0, stopped: true });
});
