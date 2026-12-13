// The alert feed in the cards that show it.
import { expect, test } from '@playwright/test';
import { calls, events, mount, open, set } from './helpers.js';

let clean;
test.beforeEach(async ({ page }) => { clean = await open(page); });
test.afterEach(() => clean());

const SENSOR = 'sensor.house_alerts';
const acknowledge_action = { action: 'perform-action', perform_action: 'script.alert_acknowledge', data: { id: '{id}' } };
const feed = { entity: SENSOR, acknowledge_action };
const shot = (page, info, name) => page.screenshot({ path: info.outputPath(`${name}.png`) });
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const color = (locator, property = 'backgroundColor', pseudo) => locator.evaluate((e, [p, s]) => getComputedStyle(e, s)[p], [property, pseudo]);
const demo = (page) => page.evaluate((id) => window.__test.hass.states[id].attributes.alerts, SENSOR);
const alerts = (page, list) => set(page, SENSOR, undefined, { alerts: list });

test.describe('attention', () => {
  test('rows with their own colour, what they lead to, and acknowledging', async ({ page }, info) => {
    await mount(page, 'attention-card', { title: 'Now', feed });
    const rows = page.locator('.alert-row');
    await expect(rows.locator('.what')).toHaveText(['Front door is unlocked', 'Back window is open', 'Laundry is done', 'Phone battery is low']);
    expect(await color(rows.nth(0), 'backgroundColor', '::before')).toBe('rgb(255, 0, 0)');
    expect(await color(rows.nth(1).locator('ha-icon'), 'color')).toBe('rgb(255, 160, 0)');
    expect(await color(rows.nth(2), 'backgroundColor', '::before')).toBe('rgb(0, 110, 255)');
    await expect(rows.nth(1).locator('.where')).toHaveText('Kitchen');
    await expect(rows.nth(2).getByRole('button')).toHaveText(['Acknowledge']);
    await expect(rows.nth(3)).toHaveClass(/dim/);
    await expect(rows.nth(3).getByRole('button')).toHaveText(['Go to']);
    for (const box of await page.locator('.does button').evaluateAll((all) => all.map((b) => b.offsetHeight))) expect(box).toBeGreaterThanOrEqual(44);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'attention-feed');

    await rows.nth(0).getByRole('button', { name: 'Go to' }).click();
    await rows.nth(1).getByRole('button', { name: 'Go to' }).click();
    expect(await events(page)).toEqual([{ type: 'navigate', path: '/lovelace/doors' }, { type: 'more-info', entity: 'binary_sensor.back_window' }]);
    await rows.nth(0).getByRole('button', { name: 'Acknowledge' }).click();
    expect(await calls(page)).toEqual([{ service: 'script.alert_acknowledge', id: 'front_door' }]);
    await expect(rows.locator('.what')).toHaveText(['Back window is open', 'Laundry is done', 'Front door is unlocked', 'Phone battery is low']);
    await expect(page.locator('.dim')).toHaveCount(2);
  });

  test('with items of its own; hidden, shown and no alerts at all', async ({ page }) => {
    await set(page, 'binary_sensor.back_window', 'on');
    const items = [{ entity: 'binary_sensor.back_window', text: 'Own warning', severity: 'alert' }, { entity: 'binary_sensor.back_window', text: 'Own note', severity: 'info' }];
    await mount(page, 'attention-card', { items, feed: { ...feed, show_acknowledged: 'hide' } });
    await expect(page.locator('.what, .item .text')).toHaveText(['Front door is unlocked', 'Own warning', 'Back window is open', 'Laundry is done', 'Own note']);
    await mount(page, 'attention-card', { feed: { ...feed, show_acknowledged: 'show' } });
    await expect(page.locator('.alert-row')).toHaveCount(4);
    await expect(page.locator('.dim')).toHaveCount(0);
    for (const list of [[], 'broken', null]) {
      await alerts(page, list);
      await expect.poll(() => page.evaluate(() => window.__test.card.offsetHeight)).toBe(0);
    }
    await mount(page, 'attention-card', { feed, show_when_empty: true });
    await expect(page.locator('.empty')).toHaveText('All good');
    await set(page, SENSOR, 'unavailable');
    await expect(page.locator('.empty')).toHaveText('Unavailable');
  });

  test('hostile values: text stays text, and colours cannot load or restyle anything', async ({ page }) => {
    await alerts(page, [
      { id: 'a', label: '<img src=x onerror="window.__hacked = 1">', css_color: 'red; background: url(https://example.com/x)', priority: 3, icon: '"><script>' },
      { id: 'b', label: 'b', css_color: 'url(https://example.com/y)', priority: 2 },
      { id: 'c', label: 'c', css_color: 'javascript:alert(1)', priority: 1, navigation_path: 'https://example.com' },
    ]);
    await mount(page, 'attention-card', { feed });
    const rows = page.locator('.alert-row');
    await expect(rows.locator('.what').first()).toHaveText('<img src=x onerror="window.__hacked = 1">');
    for (const i of [0, 1, 2]) {
      expect(await rows.nth(i).getAttribute('style')).toBeNull();
      expect(await color(rows.nth(i), 'backgroundColor', '::before')).toBe('rgb(255, 138, 133)');
    }
    await expect(page.locator('.alert-row img')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Go to' })).toHaveCount(0);
    expect(await page.evaluate(() => window.__hacked)).toBeUndefined();
  });
});

test.describe('status bar', () => {
  const chip = { type: 'feed', feed };
  const bar = { chips: [{ entity: 'lock.front_door' }, { ...chip, empty: { text: 'All clear', icon: 'mdi:check' } }] };

  test('the chip: empty, one alert, three alerts', async ({ page }, info) => {
    const all = await demo(page);
    await alerts(page, []);
    await mount(page, 'status-bar-card', bar);
    await expect(page.locator('.chip')).toHaveText(['Locked', 'All clear']);
    await shot(page, info, 'chip-empty');
    await alerts(page, [all[1]]);
    await expect(page.locator('.chip.active')).toHaveText('Laundry is done');
    expect(await color(page.locator('.chip.active'), 'backgroundColor', '::before')).toBe('rgb(0, 110, 255)');
    await shot(page, info, 'chip-one');
    await alerts(page, all);
    await expect(page.locator('.chip.active')).toHaveText('Front door is unlocked+2');
    expect(await color(page.locator('.chip.active'), 'color')).toBe('rgb(255, 0, 0)');
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'chip-three');
    await set(page, SENSOR, 'unavailable', { alerts: null });
    await expect(page.locator('.chip').nth(1)).toHaveText('Alerts: Unavailable');
    await mount(page, 'status-bar-card', { chips: [chip] });
    await expect(page.locator('.chip')).toHaveCount(0);
  });

  test('the pop-up: opens, acknowledges, and closes in every way', async ({ page }, info) => {
    await mount(page, 'status-bar-card', bar);
    const popup = page.locator('dialog');
    const openIt = async () => { await page.locator('.chip').nth(1).click(); await expect(popup).toBeVisible(); };
    await openIt();
    await expect(popup.locator('.what')).toHaveText(['Front door is unlocked', 'Back window is open', 'Laundry is done', 'Phone battery is low']);
    const { width, height } = page.viewportSize();
    const box = await popup.locator('.sheet').boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    if (width < 600) expect([box.x, box.width, box.y + box.height]).toEqual([0, width, height]); // a sheet at the bottom
    else expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(1);
    await shot(page, info, 'popup');
    await popup.getByRole('button', { name: 'Acknowledge: Front door' }).click();
    await expect(popup.locator('.what').first()).toHaveText('Back window is open'); // and it stays open
    await expect(page.locator('.chip.active')).toHaveText('Back window is open+1');
    await popup.getByRole('button', { name: 'Close' }).click();
    await expect(popup).toHaveCount(0);
    await openIt();
    await page.keyboard.press('Escape');
    await expect(popup).toHaveCount(0);
    await openIt();
    await page.mouse.click(5, 5);
    await expect(popup).toHaveCount(0);
    await openIt();
    await popup.getByRole('button', { name: 'Go to: Back window' }).click();
    await expect(popup).toHaveCount(0); // out of the way of the details
    expect(await events(page)).toEqual([{ type: 'more-info', entity: 'binary_sensor.back_window' }]);
  });

  test('an acknowledge action that asks first gets the screen for its question', async ({ page }) => {
    await mount(page, 'status-bar-card', { chips: [{ type: 'feed', feed: { ...feed, acknowledge_action: { ...acknowledge_action, confirmation: true } } }] });
    await page.locator('.chip').click();
    await page.getByRole('button', { name: 'Acknowledge: Front door' }).click();
    await expect(page.locator('dialog')).toHaveCount(0);
    expect((await events(page))[0].type).toBe('confirm');
  });

  test('closes after 30 seconds without a touch, or the time that was set', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T10:24:00Z') });
    await mount(page, 'status-bar-card', bar);
    await page.locator('.chip').nth(1).click();
    await page.clock.runFor(25_000);
    await page.locator('dialog .title').click(); // a touch starts the time again
    await page.clock.runFor(25_000);
    await expect(page.locator('dialog')).toBeVisible();
    await page.clock.runFor(6000);
    await expect(page.locator('dialog')).toHaveCount(0);
    await mount(page, 'status-bar-card', { chips: [{ ...chip, auto_close_seconds: 5 }] });
    await page.locator('.chip').click();
    await page.clock.runFor(5500);
    await expect(page.locator('dialog')).toHaveCount(0);
  });

  test('a long list scrolls, also from a layout that is scaled down; an own tap action replaces it', async ({ page }, info) => {
    await alerts(page, Array.from({ length: 30 }, (_x, i) => ({ id: `n${i}`, label: `Alert number ${i}`, css_color: [i * 8, 200, 100], priority: -i })));
    const tall = { type: 'markdown', content: 'x', height: 1400 };
    await mount(page, 'panel-layout', { header: { type: 'custom:shrumslab-status-bar-card', ...bar }, columns: [{ cards: [tall] }] });
    await page.waitForTimeout(200);
    await page.locator('.chip.active').click();
    const box = await page.locator('.sheet').boundingBox();
    const { width, height } = page.viewportSize();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(box.width).toBe(Math.min(width, 560));
    await page.getByRole('button', { name: 'Acknowledge: Alert number 29' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Acknowledge: Alert number 29' })).toBeInViewport();
    await shot(page, info, 'popup-in-layout');
    await mount(page, 'status-bar-card', { chips: [{ ...chip, tap_action: { action: 'navigate', navigation_path: '#alerts' } }] });
    await page.locator('.chip').click();
    await expect(page.locator('dialog')).toHaveCount(0);
    expect(await events(page)).toEqual([{ type: 'navigate', path: '#alerts' }]);
  });
});

test.describe('legend', () => {
  test('the meanings of the entity, lit and not', async ({ page }, info) => {
    await mount(page, 'legend-card', { title: 'Colours', feed });
    await expect(page.locator('.entry')).toHaveCount(4);
    await expect(page.locator('.lit .name')).toHaveText(['Red', 'Orange', 'Blue']); // "red" and "#f00" are one colour
    await expect(page.locator('.lit .now').first()).toHaveText('On now: Front door is unlocked');
    await expect(page.locator('.quiet')).toContainText('A battery is low'); // acknowledged
    expect(await color(page.locator('.light').nth(1))).toBe('rgb(255, 160, 0)');
    await shot(page, info, 'legend-some');
    await alerts(page, []);
    await expect(page.locator('.quiet')).toHaveCount(4);
    await shot(page, info, 'legend-none');
  });

  test('its own entries, as a grid and small', async ({ page }, info) => {
    const entries = [{ color: [255, 0, 0], name: 'Red', meaning: 'Something is wrong', effect: 'pulse' }, { color: '#00ff00', name: 'Green', meaning: 'All is well' }, { color: 'nope', meaning: 'Other' }];
    await mount(page, 'legend-card', { entries });
    await expect(page.locator('.lit, .quiet')).toHaveCount(0); // nothing to compare with
    await mount(page, 'legend-card', { entries, feed: { entity: SENSOR }, legend_attribute: 'none', layout: 'grid', columns: 3, compact: true });
    await expect(page.locator('.entry')).toHaveCount(3);
    expect(await page.locator('.entry').evaluateAll((all) => new Set(all.map((e) => e.offsetLeft)).size)).toBe(3);
    await expect(page.locator('.lit')).toHaveCount(1);
    expect(await fits(page)).toBe(true);
    await shot(page, info, 'legend-grid');
    await mount(page, 'legend-card', {});
    await expect(page.locator('.hint')).toBeVisible();
  });
});

test('screensaver: an edge and a line in the colour of the top alert', async ({ page }, info) => {
  await page.clock.install({ time: new Date('2026-01-01T10:24:00Z') });
  const all = await demo(page);
  const sleep = async (more) => { await mount(page, 'screensaver', { idle_seconds: 60, feed: { entity: SENSOR }, ...more }); await page.clock.runFor(62_000); };
  await sleep();
  await expect(page.locator('.now')).toHaveText('Front door is unlocked+2');
  const edge = page.locator('.edge');
  expect(await edge.boundingBox()).toEqual({ x: 0, y: 0, width: page.viewportSize().width, height: 4 });
  expect(await color(edge, 'borderTopColor')).toBe('rgb(255, 0, 0)');
  await page.waitForTimeout(250); // the fade
  await shot(page, info, 'asleep-alert');
  await alerts(page, [all[1]]);
  await page.clock.runFor(1100);
  await expect(page.locator('.now')).toHaveText('Laundry is done');
  expect(await color(edge, 'borderTopColor')).toBe('rgb(0, 110, 255)');
  await alerts(page, [all[3]]); // acknowledged
  await page.clock.runFor(1100);
  await expect(page.locator('.now, .edge')).toHaveCount(0);
  await expect(page.locator('.cover')).toBeVisible();
  await alerts(page, all);
  await sleep({ edge: 'all' });
  const { width, height } = page.viewportSize();
  expect(await edge.boundingBox()).toEqual({ x: 0, y: 0, width, height });
  await page.waitForTimeout(250);
  await shot(page, info, 'asleep-alert-all');
  await page.mouse.click(50, 50);
  await page.clock.runFor(1000);
  await expect(page.locator('.cover')).toHaveCount(0);
  await sleep({ edge: 'none' });
  await expect(page.locator('.now')).toBeVisible();
  await expect(edge).toHaveCount(0);
});

test.describe('editors', () => {
  const field = (scope, name) => scope.locator(`label[data-field="${name}"] :is(input, select, textarea)`).first();
  const last = (page) => page.evaluate(() => window.__test.configs.at(-1));
  const edit = async (page, type, config = {}) => {
    await page.evaluate((c) => window.mountEditor(c), { type: `custom:shrumslab-${type}`, ...config });
    await expect(page.locator('ha-form').first()).toBeVisible();
  };
  const group = (scope, name) => scope.locator(`[data-group=${name}]`);

  test('attention: the feed, its fields and the importance of own items', async ({ page }, info) => {
    await edit(page, 'attention-card');
    await expect(group(page, 'severity_priority')).toHaveCount(0);
    const box = group(page, 'feed');
    await box.locator('summary').first().click();
    await field(box, 'entity').selectOption(SENSOR);
    await field(box, 'acknowledge_action').selectOption('perform-action');
    await field(box, 'show_acknowledged').selectOption('hide');
    await group(box, 'fields').locator('summary').click();
    await expect(field(group(box, 'fields'), 'color')).toHaveValue('css_color');
    await field(group(box, 'fields'), 'label').fill('title');
    await group(page, 'severity_priority').locator('summary').click();
    await field(group(page, 'severity_priority'), 'info').fill('250');
    expect(await last(page)).toEqual({ type: 'custom:shrumslab-attention-card', feed: { entity: SENSOR, acknowledge_action: { action: 'perform-action' }, show_acknowledged: 'hide', fields: { label: 'title' } }, severity_priority: { info: 250 } });
    await page.screenshot({ path: info.outputPath('editor-attention-feed.png'), fullPage: true });
  });

  test('status bar: a chip becomes a feed chip', async ({ page }, info) => {
    await edit(page, 'status-bar-card', { chips: [{}] });
    const list = page.locator('[data-list=chips]');
    await list.locator('.row .label').first().click();
    await field(list, 'type').selectOption('feed');
    await expect(list.locator('[data-condition=show_when]')).toHaveCount(0);
    await group(list, 'feed').locator('summary').first().click();
    await field(group(list, 'feed'), 'entity').selectOption(SENSOR);
    await group(list, 'empty').locator('summary').click();
    await field(group(list, 'empty'), 'text').fill('All clear');
    await field(list, 'auto_close_seconds').fill('60');
    expect((await last(page)).chips).toEqual([{ type: 'feed', feed: { entity: SENSOR }, empty: { text: 'All clear' }, auto_close_seconds: 60 }]);
    await expect(list.locator('.row .label').first()).toHaveText('House alerts');
    await page.screenshot({ path: info.outputPath('editor-chip-feed.png'), fullPage: true });
  });

  test('legend: add, colour, reorder and remove', async ({ page }) => {
    await edit(page, 'legend-card', { entries: [{ color: 'teal', name: 'Teal' }] });
    const list = page.locator('[data-list=entries]');
    await list.getByRole('button', { name: 'Add', exact: true }).click();
    await field(list, 'color').fill('#0000ff');
    await field(list, 'color').dispatchEvent('change');
    await field(list, 'name').fill('Blue');
    await field(list, 'meaning').fill('Laundry');
    await field(list, 'effect').fill('pulse');
    await list.getByRole('button', { name: 'Move up' }).nth(1).click();
    expect((await last(page)).entries).toEqual([{ color: [0, 0, 255], name: 'Blue', meaning: 'Laundry', effect: 'pulse' }, { color: 'teal', name: 'Teal' }]);
    await list.getByRole('button', { name: 'Remove' }).first().click();
    await field(page, 'layout').selectOption('grid');
    await field(page, 'columns').fill('3');
    await field(page, 'compact').check();
    expect(await last(page)).toEqual({ type: 'custom:shrumslab-legend-card', entries: [{ color: 'teal', name: 'Teal' }], layout: 'grid', columns: 3, compact: true });
  });

  test('screensaver: a feed and its edge', async ({ page }) => {
    await edit(page, 'screensaver');
    const box = group(page, 'feed');
    await box.locator('summary').first().click();
    await field(box, 'entity').selectOption(SENSOR);
    await field(page, 'edge').selectOption('all');
    expect(await last(page)).toEqual({ type: 'custom:shrumslab-screensaver', feed: { entity: SENSOR }, edge: 'all' });
  });
});
