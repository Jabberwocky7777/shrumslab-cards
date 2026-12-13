// The layout card and the demo dashboards built from the cards.
import { expect, test } from '@playwright/test';
import { mount, open, set } from './helpers.js';

const box = (height) => ({ type: 'markdown', content: 'x', height });
const state = (page) => page.evaluate(() => {
  const { card } = window.__test;
  const rect = card.getBoundingClientRect();
  const columns = [...card.shadowRoot.querySelectorAll('.column')].map((c) => c.getBoundingClientRect());
  return {
    bottom: rect.bottom, width: rect.width, scale: Number(card.style.getPropertyValue('--shrum-scale')), scroll: document.documentElement.scrollWidth,
    lefts: columns.map((c) => Math.round(c.left)), widths: columns.map((c) => Math.round(c.width)), bottoms: columns.map((c) => c.bottom),
  };
});

test('the demo dashboard fits the screen, whatever happens on it', async ({ page }, info) => {
  const clean = await open(page, '/demo/tablet.html');
  const height = page.viewportSize().height;
  const tablet = info.project.name === 'tablet';
  await expect(page.locator('shrumslab-stat-bars-card .day')).toHaveCount(7);
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('demo.png'), fullPage: true });
  const calm = await state(page);
  expect(calm.scroll).toBe(page.viewportSize().width);
  expect(new Set(calm.lefts).size).toBe(tablet ? 3 : 1);
  if (tablet) expect(Math.max(...calm.bottoms)).toBeLessThanOrEqual(height);

  // a bad day: three warnings push the middle column past the bottom of the screen
  await set(page, 'binary_sensor.back_window', 'on');
  await set(page, 'sensor.offline_devices', '2 offline: Heater (24h), Plug (3h)');
  await set(page, 'lock.front_door', 'unlocked');
  await expect(page.locator('shrumslab-attention-card .item')).toHaveCount(3);
  await expect(page.locator('.chip.warn')).toHaveText('Front Door Unlocked');
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('demo-busy.png'), fullPage: true });
  const busy = await state(page);
  if (tablet) {
    expect(busy.scale).toBeLessThan(1);
    expect(Math.max(...busy.bottoms)).toBeLessThanOrEqual(height + 1);
    expect(busy.bottom).toBeLessThanOrEqual(height + 1);
    expect(busy.width).toBe(1024);
  } else expect(busy.scale).toBe(1);

  // and back to full size when it is over
  await set(page, 'binary_sensor.back_window', 'off');
  await set(page, 'sensor.offline_devices', 'None');
  await set(page, 'lock.front_door', 'locked');
  await expect.poll(async () => (await state(page)).scale).toBe(1);
  clean();
});

test('the phone dashboard', async ({ page }, info) => {
  const clean = await open(page, '/demo/phone.html');
  await expect(page.locator('shrumslab-tile-grid-card .tile')).toHaveCount(4);
  await page.screenshot({ path: info.outputPath('phone.png'), fullPage: true });
  expect((await state(page)).scroll).toBe(page.viewportSize().width);
  clean();
});

test('the third tablet page', async ({ page }, info) => {
  const clean = await open(page, '/demo/tablet.html?layout=house');
  await expect(page.locator('shrumslab-security-card .row')).toHaveCount(6);
  await expect(page.locator('shrumslab-camera-snapshot-card img:not(.out)')).toHaveCount(1);
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('house.png'), fullPage: true });
  const now = await state(page);
  expect(now.scroll).toBe(page.viewportSize().width);
  if (info.project.name === 'tablet') expect(Math.max(...now.bottoms)).toBeLessThanOrEqual(page.viewportSize().height + 1);
  clean();
});

test('the second tablet page, idle and during a workout', async ({ page }, info) => {
  const clean = await open(page, '/demo/tablet.html?layout=family');
  await expect(page.locator('shrumslab-people-card .person')).toHaveCount(3);
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('family.png'), fullPage: true });
  await set(page, 'sensor.treadmill_speed', '1.5');
  await set(page, 'sensor.treadmill_status', 'running');
  await expect(page.locator('shrumslab-workout-card .speed')).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: info.outputPath('family-workout.png'), fullPage: true });
  const now = await state(page);
  expect(now.scroll).toBe(page.viewportSize().width);
  if (info.project.name === 'tablet') expect(Math.max(...now.bottoms)).toBeLessThanOrEqual(page.viewportSize().height + 1);
  clean();
});

test.describe('layout card', () => {
  let clean;
  test.beforeEach(async ({ page }) => { clean = await open(page); });
  test.afterEach(() => clean());

  test('weights, max_height, fit: false and stack_below', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    const columns = [{ weight: 2, cards: [box(400)] }, { weight: 1, cards: [box(200), box(188)] }];
    await mount(page, 'panel-layout', { columns, max_height: 208, padding: 0 });
    await expect.poll(async () => (await state(page)).scale).toBeCloseTo(0.52, 1);
    const { widths } = await state(page);
    expect(widths[0] / widths[1]).toBeCloseTo(2, 1);
    await mount(page, 'panel-layout', { columns, max_height: 208, fit: false });
    await expect.poll(async () => (await state(page)).scale).toBe(1);
    await mount(page, 'panel-layout', { columns, stack_below: 2000 });
    await expect.poll(async () => new Set((await state(page)).lefts).size).toBe(1);
  });

  test('pop-ups are on the page outside the scaled part, and a broken card only breaks itself', async ({ page }) => {
    await mount(page, 'panel-layout', { columns: [{ cards: [{ type: 'custom:not-installed' }, box(50)] }], extra_cards: [{ type: 'markdown', content: 'pop-up' }] });
    await expect(page.locator('.extra hui-markdown-card')).toHaveText('pop-up');
    await expect(page.locator('.inner hui-markdown-card')).toBeVisible();
    await expect(page.locator('.inner .error-card')).toHaveText('Unknown type: custom:not-installed');
    expect(await page.locator('.extra').evaluate((e) => e.offsetHeight)).toBe(0);
  });

  test('a Bubble Card pop-up in extra_cards hides itself, never the layout', async ({ page }) => {
    const popup = (name) => ({ type: 'custom:bubble-stand-in', name });
    await page.evaluate(async (config) => {
      // as in a view: the layout itself sits in a hui-card
      const row = Object.assign(document.createElement('hui-card'), { config, hass: window.__test.hass });
      row.load();
      document.getElementById('view').replaceChildren(row);
      window.__test.card = row.firstElementChild;
      await window.__test.card.updateComplete;
    }, {
      type: 'custom:shrumslab-panel-layout', columns: [{ cards: [box(50)] }],
      extra_cards: [popup('direct'), { type: 'vertical-stack', cards: [popup('stacked'), { type: 'markdown', content: 'inside' }] }, popup('second')],
    });
    const popups = page.locator('bubble-stand-in');
    await expect(popups).toHaveCount(3);
    await page.waitForTimeout(100);
    await expect(page.locator('.inner hui-markdown-card')).toBeVisible();
    for (const i of [0, 1, 2]) await expect(popups.nth(i)).toBeHidden();
    // opening one shows that one only
    await popups.nth(0).evaluate((e) => e.open(true));
    await expect(popups.nth(0)).toBeVisible();
    for (const i of [1, 2]) await expect(popups.nth(i)).toBeHidden();
    expect(await page.locator('.extra').evaluate((e) => e.offsetHeight)).toBe(0);
  });

  test('edit mode: a pencil on every card opens that card, and nothing covers the bar below', async ({ page }, info) => {
    const config = {
      type: 'custom:shrumslab-panel-layout', header: { type: 'custom:shrumslab-status-bar-card' },
      columns: [{ cards: [{ type: 'custom:shrumslab-mini-tile-card', entity: 'script.dinner_time' }, { type: 'custom:shrumslab-attention-card', items: [] }] }, { cards: [box(80)] }],
      extra_cards: [box(150), box(150)],
    };
    await page.evaluate((c) => {
      window.__test.edits = [];
      window.addEventListener('ll-edit-card', (e) => window.__test.edits.push(e.detail.path));
      window.__test.enter = async (path) => {
        const { hass } = window.__test;
        const row = Object.assign(document.createElement('hui-card'), { config: c, hass, preview: Boolean(path) });
        row.load();
        const view = document.getElementById('view');
        if (path) view.replaceChildren(Object.assign(document.createElement('hui-card-options'), { path }).wrap(row));
        else view.replaceChildren(row);
        window.__test.card = row.firstElementChild;
        await window.__test.card.updateComplete;
      };
    }, config);
    const edits = () => page.evaluate(() => window.__test.edits.splice(0));
    const pencils = page.locator('shrumslab-panel-layout .edit');

    await page.evaluate(() => window.__test.enter()); // just looking at the dashboard
    await expect(page.locator('.inner hui-markdown-card')).toBeVisible();
    await expect(pencils).toHaveCount(0);
    await expect(page.locator('.edit-layout')).toHaveCount(0);
    expect(await page.locator('.extra').evaluate((e) => e.offsetHeight)).toBe(0);

    await page.evaluate(() => window.__test.enter(['views', 0, 'cards', 0]));
    await expect(pencils).toHaveCount(6);
    await page.screenshot({ path: info.outputPath('edit.png'), fullPage: true });
    for (let i = 0; i < 6; i++) await pencils.nth(i).click();
    const at = (...inside) => ['views', 0, 'cards', 0, ...inside];
    expect(await edits()).toEqual([at('header'), at('columns', 0, 'cards', 0), at('columns', 0, 'cards', 1), at('columns', 1, 'cards', 0), at('extra_cards', 0), at('extra_cards', 1)]);
    await page.getByRole('button', { name: 'Edit layout' }).click();
    expect(await edits()).toEqual([at()]);
    await expect(page.getByRole('button', { name: 'Edit Shrumslab Mini Tile' })).toHaveCount(1);
    const [cards, bar] = await page.evaluate(() => [
      window.__test.card.shadowRoot.querySelector('.extra').getBoundingClientRect().bottom,
      document.querySelector('hui-card-options').shadowRoot.querySelector('.bar').getBoundingClientRect().top]);
    expect(bar).toBeGreaterThanOrEqual(cards);
    expect(await page.evaluate(() => window.__test.hass.calls.length)).toBe(0); // the cards underneath do not react

    // Home Assistant before 2026.12 counts cards: there the whole layout opens
    await page.evaluate(() => window.__test.enter([0, 0]));
    await pencils.nth(1).click();
    expect(await edits()).toEqual([[0, 0]]);
  });

  test('changing one card keeps the elements of the others', async ({ page }) => {
    const kept = await page.evaluate(async () => {
      const config = (title) => ({ type: 'custom:shrumslab-panel-layout', columns: [{ cards: [{ type: 'custom:shrumslab-mini-tile-card', name: 'A' }, { type: 'custom:shrumslab-mini-tile-card', name: title }] }] });
      await window.mount(config('B'));
      const { card } = window.__test;
      const wait = () => new Promise((r) => { setTimeout(r, 50); });
      await wait();
      const before = [...card.shadowRoot.querySelectorAll('shrumslab-mini-tile-card')];
      card.setConfig(config('C'));
      await wait();
      const after = [...card.shadowRoot.querySelectorAll('shrumslab-mini-tile-card')];
      return [before.length, after.length, before[0] === after[0], before[1] === after[1], after[1].shadowRoot.textContent.includes('C')];
    });
    expect(kept).toEqual([2, 2, true, false, true]);
  });
});
