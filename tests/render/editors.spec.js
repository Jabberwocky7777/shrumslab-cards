// The visual editors: open each one, change things the way a person does, check the config they report.
import { expect, test } from '@playwright/test';
import { open } from './helpers.js';

let clean;
test.beforeEach(async ({ page }) => { clean = await open(page); });
test.afterEach(() => clean());

async function edit(page, type, config = {}) {
  await page.evaluate((c) => window.mountEditor(c), { type: `custom:shrumslab-${type}`, ...config });
  await expect(page.locator('ha-form').first()).toBeVisible();
}
const last = (page) => page.evaluate(() => window.__test.configs.at(-1));
const field = (scope, name) => scope.locator(`label[data-field="${name}"] :is(input, select, textarea)`).first();

const SIMPLE = {
  'now-playing-card': [{ entity: 'media_player.living_room_speaker' }, 'speaker_name', 'Den'],
  'stat-bars-card': [{ entity: 'sensor.steps_today' }, 'name', 'Walks'],
  'tile-grid-card': [{ tiles: [{ entity: 'light.kitchen' }] }, 'title', 'Lights'],
  'status-bar-card': [{ chips: [] }, 'weather_text', 'outdoors'],
  'mini-tile-card': [{ entity: 'climate.living_room' }, 'name', 'Heating'],
  'attention-card': [{ items: [] }, 'title', 'Heads up'],
  'legend-card': [{ entries: [{ color: [255, 0, 0], name: 'Red' }], feed: { entity: 'sensor.house_alerts' }, layout: 'grid', columns: 3 }, 'title', 'Colours'],
  'appliance-card': [{ appliances: [{ status_entity: 'sensor.washer_status' }] }, 'title', 'Laundry'],
  'pets-card': [{ pets: [{ name: 'Cat 1' }] }, 'title', 'Cats'],
  'people-card': [{ people: [{ entity: 'person.alex' }] }, 'title', 'Family'],
  'workout-card': [{ status_entity: 'sensor.treadmill_status', speed_presets: [1, 1.5] }, 'name', 'Walk'],
  screensaver: [{ chips: [] }, 'idle_seconds', 300, 120],
  'security-card': [{ locks: [{ entity: 'lock.front_door' }], allow_unlock: true }, 'title', 'Doors'],
  'battery-card': [{ overrides: [{ domain: 'lock', warn_below: 30 }], exclude: ['sensor.phone_battery'] }, 'title', 'Cells'],
  'modes-card': [{ modes: [{ entity: 'scene.evening' }], layout: 'grid', columns: 3 }, 'title', 'Modes'],
  'climate-card': [{ thermostats: [{ entity: 'climate.office' }] }, 'title', 'Warmth'],
  'camera-snapshot-card': [{ entity: 'camera.driveway' }, 'name', 'Drive'],
  'panel-layout': [{ columns: [{ cards: [] }] }, 'padding', '4px'],
};

for (const [type, [config, name, value, usual = '']] of Object.entries(SIMPLE)) {
  test(`${type}: a change is reported and everything else is kept`, async ({ page }, info) => {
    const full = { ...config, my_own_key: { keep: ['me'] }, grid_options: { columns: 6 } };
    await edit(page, type, full);
    await field(page, name).fill(String(value));
    expect(await last(page)).toEqual({ type: `custom:shrumslab-${type}`, ...full, [name]: value });
    await page.screenshot({ path: info.outputPath(`${type}.png`), fullPage: true });
    await field(page, name).fill(String(usual));
    expect(await last(page)).toEqual({ type: `custom:shrumslab-${type}`, ...full });
  });
}

test('pickers only offer what fits', async ({ page }) => {
  await edit(page, 'now-playing-card', { entity: 'media_player.living_room_speaker' });
  const ids = await field(page, 'entity').locator('option').evaluateAll((all) => all.map((o) => o.value).filter(Boolean));
  expect(ids.length).toBeGreaterThan(3);
  expect(ids.every((id) => id.startsWith('media_player.'))).toBe(true);
});

test('tiles: add, edit, reorder and remove rows', async ({ page }) => {
  await edit(page, 'tile-grid-card', { tiles: [{ entity: 'light.hallway', my_key: 1 }] });
  const list = page.locator('[data-list=tiles]');
  await list.getByRole('button', { name: 'Add', exact: true }).click();
  await field(list, 'entity').selectOption('light.kitchen');
  await field(list, 'name').fill('Cooking');
  expect((await last(page)).tiles).toEqual([{ entity: 'light.hallway', my_key: 1 }, { entity: 'light.kitchen', name: 'Cooking' }]);
  await list.getByRole('button', { name: 'Move up' }).nth(1).click();
  expect((await last(page)).tiles.map((t) => t.entity)).toEqual(['light.kitchen', 'light.hallway']);
  await expect(list.locator('.row .label')).toHaveText(['Cooking', 'Hallway']);
  await expect(field(list, 'name')).toHaveValue('Cooking'); // the open row moved along
  await list.getByRole('button', { name: 'Remove' }).first().click();
  expect((await last(page)).tiles).toEqual([{ entity: 'light.hallway', my_key: 1 }]);
});

test('actions: a garage door can only be moved after "Ask first"', async ({ page }) => {
  await edit(page, 'tile-grid-card', { tiles: [{ entity: 'cover.garage_door' }] });
  const list = page.locator('[data-list=tiles]');
  await list.locator('.row .label').click();
  await list.locator('[data-group=actions] summary').click();
  await expect(field(list, 'tap_action__confirm')).toHaveCount(0);
  await field(list, 'tap_action').selectOption('toggle');
  await field(list, 'tap_action__confirm').check();
  await field(list, 'tap_action__text').fill('Open the garage?');
  expect((await last(page)).tiles).toEqual([{ entity: 'cover.garage_door', tap_action: { action: 'toggle', confirmation: { text: 'Open the garage?' } } }]);
});

test('pets: rows, a question that can be turned off, and the litter box in its own group', async ({ page }) => {
  await edit(page, 'pets-card', {});
  const list = page.locator('[data-list=pets]');
  await list.getByRole('button', { name: 'Add', exact: true }).click();
  await field(list, 'name').fill('Cat 1');
  await field(list, 'last_fed_entity').selectOption('sensor.cat_1_last_fed');
  await field(list, 'feed_action').selectOption('toggle');
  await expect(field(list, 'feed_confirmation')).toBeChecked();
  await field(list, 'feed_confirmation').uncheck();
  expect((await last(page)).pets).toEqual([{ name: 'Cat 1', last_fed_entity: 'sensor.cat_1_last_fed', feed_action: { action: 'toggle' }, feed_confirmation: false }]);
  const litter = page.locator('[data-group=litter]');
  await litter.locator('summary').click();
  await field(litter, 'level_entity').selectOption('sensor.litter_level');
  await field(litter, 'low_below').fill('30');
  expect((await last(page)).litter).toEqual({ level_entity: 'sensor.litter_level', low_below: 30 });
});

test('security: rows for each kind, and unlocking has to be switched on', async ({ page }) => {
  await edit(page, 'security-card', {});
  const locks = page.locator('[data-list=locks]');
  await locks.getByRole('button', { name: 'Add', exact: true }).click();
  const offered = await field(locks, 'entity').locator('option').evaluateAll((all) => all.map((o) => o.value).filter(Boolean));
  expect(offered.every((id) => id.startsWith('lock.'))).toBe(true);
  await field(locks, 'entity').selectOption('lock.back_door');
  await expect(field(page, 'allow_unlock')).not.toBeChecked();
  await field(page, 'show_lock_all').check();
  expect(await last(page)).toEqual({ type: 'custom:shrumslab-security-card', locks: [{ entity: 'lock.back_door' }], show_lock_all: true });
});

test('automatic tiles: filters live in include and disappear when empty', async ({ page }) => {
  await edit(page, 'tile-grid-card', {});
  const group = page.locator('[data-group=include]');
  await group.locator('summary').click();
  await field(group, 'domain').selectOption(['light']);
  await field(group, 'area').selectOption(['kitchen', 'bedroom']);
  await field(group, 'label').fill('main_light');
  expect((await last(page)).include).toEqual({ domain: ['light'], area: ['kitchen', 'bedroom'], label: ['main_light'] });
  await field(group, 'label').fill('');
  await field(group, 'area').selectOption([]);
  await field(group, 'domain').selectOption([]);
  expect(await last(page)).toEqual({ type: 'custom:shrumslab-tile-grid-card' });
});

test('conditions: one is a plain condition, two get all or any', async ({ page }) => {
  await edit(page, 'status-bar-card', { chips: [{ entity: 'lock.front_door' }] });
  await page.locator('[data-list=chips] .row .label').first().click();
  const when = page.locator('[data-condition=warn_when]');
  await when.locator('summary').click();
  await when.getByRole('button', { name: 'Add condition' }).click();
  await field(when, 'state').fill('unlocked');
  expect((await last(page)).chips).toEqual([{ entity: 'lock.front_door', warn_when: { state: 'unlocked' } }]);
  await when.getByRole('button', { name: 'Add condition' }).click();
  await field(when, 'entity').selectOption('sensor.phone_battery');
  await field(when, 'state').fill('');
  await field(when, 'below').fill('20');
  await field(when, 'match').selectOption('any');
  expect((await last(page)).chips[0].warn_when).toEqual({ any: [{ state: 'unlocked' }, { entity: 'sensor.phone_battery', below: 20 }] });
  await when.getByRole('button', { name: 'Remove' }).first().click();
  await when.getByRole('button', { name: 'Remove' }).first().click();
  expect((await last(page)).chips).toEqual([{ entity: 'lock.front_door' }]);
});

test('colours: a switch and a picker; one written by hand stays text', async ({ page }) => {
  await edit(page, 'mini-tile-card', { entity: 'script.dinner_time' });
  const look = page.locator('[data-group=look]');
  await look.locator('summary').click();
  await field(look, 'accent__on').check();
  expect((await last(page)).accent).toEqual([111, 214, 203]);
  await field(look, 'accent').fill('#ff0000');
  await field(look, 'accent').dispatchEvent('change');
  expect((await last(page)).accent).toEqual([255, 0, 0]);
  await field(look, 'accent__on').uncheck();
  expect(await last(page)).not.toHaveProperty('accent');
  await edit(page, 'mini-tile-card', { entity: 'script.dinner_time', accent: 'teal' });
  await look.locator('summary').click();
  await expect(field(look, 'accent')).toHaveValue('teal');
});

test('layout: columns, cards and their own editors', async ({ page }) => {
  const tile = (name) => ({ type: 'custom:shrumslab-mini-tile-card', name });
  await edit(page, 'panel-layout', { header: { type: 'custom:shrumslab-status-bar-card' }, columns: [{ weight: 2, cards: [tile('One'), tile('Two')], note: 'keep' }] });
  const cards = page.locator('shrumslab-layout-cards');
  const editor = cards.locator('hui-card-element-editor');
  await expect(field(editor, 'name')).toHaveValue('One');
  await field(editor, 'name').fill('First');
  expect((await last(page)).columns).toEqual([{ weight: 2, cards: [tile('First'), tile('Two')], note: 'keep' }]);
  await cards.locator('.card-tools').getByRole('button', { name: 'Move after' }).click();
  expect((await last(page)).columns[0].cards).toEqual([tile('Two'), tile('First')]);
  await expect(field(editor, 'name')).toHaveValue('First');
  await cards.locator('.card-tools').getByRole('button', { name: 'Edit as YAML' }).click();
  await expect(editor.locator('textarea.yaml')).toBeVisible();

  await cards.getByRole('button', { name: 'Add column' }).click();
  await cards.getByRole('button', { name: 'Add markdown' }).click();
  expect((await last(page)).columns[1]).toEqual({ weight: 1, cards: [{ type: 'markdown', content: 'Hello' }] });
  await expect(editor.locator('textarea.yaml')).toBeVisible(); // a card without a visual editor: YAML for that card only
  await field(cards, 'weight').fill('1.5');
  expect((await last(page)).columns[1].weight).toBe(1.5);
  await cards.locator('.card-tools').getByRole('button', { name: 'Remove' }).click();
  expect((await last(page)).columns[1].cards).toEqual([]);
  await cards.locator('.column-tools').getByRole('button', { name: 'Remove' }).click();
  expect((await last(page)).columns).toHaveLength(1);

  await cards.getByRole('tab', { name: 'Header' }).click();
  await field(editor, 'weather_text').fill('out');
  expect((await last(page)).header).toEqual({ type: 'custom:shrumslab-status-bar-card', weather_text: 'out' });
  await cards.getByRole('tab', { name: 'Pop-ups' }).click();
  await cards.getByRole('button', { name: 'Add markdown' }).click();
  expect((await last(page)).extra_cards).toEqual([{ type: 'markdown', content: 'Hello' }]);
});

test('a config the form cannot show is refused, so Home Assistant offers YAML', async ({ page }) => {
  const message = await page.evaluate(async () => {
    const editor = customElements.get('shrumslab-tile-grid-card').getConfigElement();
    try { editor.setConfig({ type: 'x', tiles: 'all' }); } catch (e) { return e.message; }
    return '';
  });
  expect(message).toContain('tiles must be a list');
});
