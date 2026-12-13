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

const MUSIC = 'media_player.music_room';
const ALL = { entity: MUSIC, show_favorite: true, show_crossfade: true, show_queue: true, show_search: true };
/** Changes which actions this home has, then mounts. */
const withServices = (page, services, config = ALL) => page.evaluate(async ([s, c]) => {
  window.__test.hass.services = s;
  await window.mount({ type: 'custom:shrumslab-now-playing-card', ...c });
}, [services, config]);
const CORE = { play_media: { fields: {} }, search: { fields: {} }, get_queue: { fields: { limit: {}, offset: {} } }, play_queue_item: { fields: {} } };

test('the Music Assistant buttons hide when the player or the integration does not have them', async ({ page }) => {
  await mount(page, card, { ...ALL, entity: LIVING });
  await expect(page.locator('.tool')).toHaveCount(0); // another integration's player
  await mount(page, card, { entity: MUSIC });
  await expect(page.locator('.tool')).toHaveCount(0); // not asked for
  await withServices(page, {});
  await expect(page.locator('.tool')).toHaveCount(2); // the heart and crossfade are entities, not actions
  await withServices(page, { music_assistant: { play_media: {} } });
  await expect(page.getByRole('button', { name: 'Search' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Queue' })).toHaveCount(0);
  await set(page, 'switch.music_room_crossfade', 'unavailable');
  await set(page, 'button.music_room_favorite', 'unavailable');
  await mount(page, card, ALL);
  await expect(page.locator('.tool')).toHaveCount(0);
  await mount(page, card, { entity: LIVING, show_crossfade: true, crossfade_entity: 'switch.fan_socket' });
  await page.getByRole('button', { name: 'Crossfade' }).click(); // a switch the user picked
  expect(await calls(page)).toMatchObject([{ service: 'switch.toggle', entity_id: 'switch.fan_socket' }]);
});

test('favourite and crossfade', async ({ page }) => {
  await mount(page, card, ALL);
  await page.getByRole('button', { name: 'Add to favourites' }).click();
  await expect(page.getByRole('button', { name: 'In your favourites' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'In your favourites' }).click(); // nothing more to do
  await page.getByRole('button', { name: 'Crossfade' }).click();
  await expect(page.getByRole('button', { name: 'Crossfade' })).toHaveAttribute('aria-pressed', 'true');
  const made = (await calls(page)).filter((c) => c.service !== 'music_assistant.get_queue');
  expect(made).toEqual([{ service: 'button.press', entity_id: 'button.music_room_favorite' }, { service: 'switch.toggle', entity_id: 'switch.music_room_crossfade' }]);
  // the next song is a favourite already, and Music Assistant says so
  await page.evaluate(() => { window.__test.hass.playing = 'q2'; });
  await set(page, MUSIC, undefined, { media_title: 'Something else', media_content_id: 'library://track/9' });
  await expect(page.getByRole('button', { name: 'In your favourites' })).toBeVisible();
});

test('the queue: what comes next, play and remove, close', async ({ page }, info) => {
  await withServices(page, { music_assistant: CORE, mass_queue: { remove_queue_item: {} } });
  await page.getByRole('button', { name: 'Queue' }).click();
  const panel = page.locator('shrumslab-music-panel');
  await expect(panel.locator('.name')).toHaveText(['Glass Harbour', 'Slow Signals', 'Northern Window']);
  await expect(panel.locator('.sub').first()).toHaveText('The Example Band · Placeholder Sessions');
  await page.screenshot({ path: info.outputPath('queue.png') });
  const box = await panel.boundingBox();
  expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize().height);
  await panel.getByRole('button', { name: 'Remove from the queue: Glass Harbour' }).click();
  await expect(panel.locator('.name')).toHaveText(['Slow Signals', 'Northern Window']);
  await panel.getByRole('button', { name: 'Play Slow Signals' }).click();
  await expect(panel.locator('.name')).toHaveText(['Northern Window']);
  const made = await page.evaluate(() => window.__test.hass.calls.filter((c) => c.service !== 'get_queue'));
  expect(made).toEqual([
    { domain: 'mass_queue', service: 'remove_queue_item', data: { queue_item_id: 'q2', entity: MUSIC }, target: {} },
    { domain: 'music_assistant', service: 'play_queue_item', data: { queue_item_id: 'q3' }, target: { entity_id: MUSIC } },
  ]);
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Queue' }).click();
  await page.mouse.click(page.viewportSize().width - 2, page.viewportSize().height - 2);
  await expect(panel).toHaveCount(0);
});

test('an older Music Assistant tells only the next song, and nothing can be tapped', async ({ page }) => {
  await withServices(page, { music_assistant: { ...CORE, get_queue: { fields: {} }, play_queue_item: undefined } });
  await page.getByRole('button', { name: 'Queue' }).click();
  const panel = page.locator('shrumslab-music-panel');
  await expect(panel.locator('.name')).toHaveText(['Glass Harbour']);
  await expect(panel).toContainText('only tells what comes next');
  await expect(panel.locator('.row button')).toHaveCount(0);
});

test('search: results by kind, a tap plays on this player', async ({ page }, info) => {
  await mount(page, card, ALL);
  await page.getByRole('button', { name: 'Search' }).click();
  const panel = page.locator('shrumslab-music-panel');
  await expect(panel.locator('input')).toBeFocused();
  await panel.locator('input').fill('example');
  await panel.locator('input').press('Enter');
  await expect(panel.locator('h3')).toHaveText(['Artists', 'Albums', 'Songs', 'Playlists']);
  await page.screenshot({ path: info.outputPath('search.png') });
  const asked = await page.evaluate(() => window.__test.hass.calls.filter((c) => c.service === 'search'));
  expect(asked).toHaveLength(1);
  expect(asked[0].data).toMatchObject({ config_entry_id: 'ma_entry', name: 'example' });
  await panel.locator('input').fill('none');
  await expect(panel).toContainText('Nothing found.'); // without pressing enter
  await panel.locator('input').fill('example');
  await panel.getByRole('button', { name: 'Play Quiet Morning' }).click();
  await expect(panel).toHaveCount(0);
  expect(await page.evaluate(() => window.__test.hass.calls.at(-1))).toEqual({
    domain: 'music_assistant', service: 'play_media', data: { media_id: 'library://playlist/quiet_morning', media_type: 'playlist' }, target: { entity_id: MUSIC },
  });
  await page.getByRole('button', { name: 'Search' }).click();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
});

test('a queue or search that fails says so', async ({ page }) => {
  await mount(page, card, { ...ALL, show_favorite: false });
  await page.evaluate(() => { window.__test.hass.callService = async () => { throw new Error('no'); }; window.__test.hass.set('media_player.music_room', undefined, { shuffle: true }); });
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Queue' }).click();
  await expect(page.locator('shrumslab-music-panel')).toContainText('could not be loaded');
});
