import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cssColor } from '../../src/lib/color.ts';
import { cssLength, fitScale } from '../../src/lib/fit.ts';
import { ConfigError, validate, type CardKind } from '../../src/lib/validate.ts';

const KINDS: CardKind[] = ['now-playing', 'stat-bars', 'tile-grid', 'status-bar', 'mini-tile', 'attention', 'panel-layout', 'appliance', 'pets', 'people', 'workout', 'screensaver', 'security', 'battery', 'modes', 'climate', 'camera-snapshot'];
const bad = (kind: CardKind, config: unknown, message: RegExp) => assert.throws(() => validate(kind, config), (e: Error) => e instanceof ConfigError && message.test(e.message), JSON.stringify(config));

test('every card accepts an empty config and unknown keys, and refuses a missing one', () => {
  for (const kind of KINDS) {
    validate(kind, { type: 'x' });
    validate(kind, { type: 'x', grid_options: { columns: 12 }, something_else: 1 });
    bad(kind, undefined, /no configuration/);
    bad(kind, { theme: 'pink' }, /theme must be one of/);
    bad(kind, { tap_action: 'toggle' }, /tap_action needs an "action"/);
  }
});

test('mistakes are named', () => {
  bad('now-playing', { entity: 'Living room' }, /not an entity id/);
  bad('now-playing', { buttons: [{}, {}, {}, {}, {}] }, /4 at most/);
  bad('stat-bars', { days: 90 }, /days must be a number from 1 to 31/);
  bad('stat-bars', { stat_type: 'min' }, /stat_type must be one of/);
  bad('tile-grid', { columns: 'wide' }, /columns must be a number/);
  bad('tile-grid', { tiles: ['light.kitchen'] }, /tiles #1 must be an object/);
  bad('tile-grid', { tiles: [{ tap_action: {} }] }, /tiles #1 tap_action needs/);
  bad('status-bar', { chips: [{ warn_when: 'on' }] }, /chips #1 warn_when must be a condition/);
  bad('mini-tile', { active_when: { above: 'high' } }, /"above" must be a number/);
  bad('attention', { items: [{ severity: 'bad' }] }, /severity must be one of/);
  bad('attention', { items: [{ when: { any: {} } }] }, /"any" must be a list/);
  bad('panel-layout', { columns: [{ cards: [{}] }] }, /columns #1 cards #1 must be a card/);
  bad('panel-layout', { header: {} }, /header must be a card/);
  bad('appliance', { appliances: [{ status_entity: 'washer' }] }, /appliances #1 status_entity: "washer" is not an entity id/);
  bad('appliance', { appliances: [{ clear_action: 'reset' }] }, /clear_action needs an "action"/);
  bad('pets', { pets: [{ feed_action: {} }] }, /pets #1 feed_action needs/);
  bad('pets', { litter: { low_below: 200 } }, /litter low_below must be a number from 0 to 100/);
  bad('people', { layout: 'grid' }, /layout must be one of: row, list, chips/);
  bad('workout', { speed_presets: 2 }, /speed_presets must be a list/);
  bad('workout', { speed_presets: ['fast'] }, /speed_presets must be a number/);
  bad('screensaver', { dim: 4 }, /dim must be a number from 0 to 1/);
  bad('screensaver', { sleep_when: 'on' }, /sleep_when must be a condition/);
  bad('security', { locks: ['lock.front_door'] }, /locks #1 must be an object/);
  bad('battery', { entities: ['battery'] }, /entities: "battery" is not an entity id/);
  bad('battery', { overrides: [{ warn_below: 300 }] }, /overrides #1 warn_below must be/);
  bad('modes', { layout: 'list' }, /layout must be one of: row, wrap, grid/);
  bad('climate', { thermostats: [{ fan_action: 'on' }] }, /fan_action needs/);
  bad('camera-snapshot', { refresh_seconds: 1 }, /refresh_seconds must be a number from 5/);
  bad('camera-snapshot', { aspect_ratio: 'wide' }, /aspect_ratio must be a shape/);
  validate('tile-grid', { columns: 'auto' });
});

test('colours are colours, never something that loads', () => {
  assert.equal(cssColor([1, 2, 3]), 'rgb(1, 2, 3)');
  for (const ok of ['#6fd6cb', 'teal', 'var(--primary-color)', 'rgba(1, 2, 3, 0.5)']) assert.equal(cssColor(ok), ok);
  for (const no of ['url(https://example.com/x)', 'red; background: url(x)', '', undefined, [1, 2], {}]) assert.equal(cssColor(no), undefined);
});

test('fit: shrinks until the height fits, and no further than it must', () => {
  assert.equal(fitScale(600, () => 500), 1);
  assert.equal(fitScale(0, () => 500), 1);
  const scale = fitScale(600, () => 800);
  assert.ok(scale <= 0.7501 && scale > 0.73, String(scale));
  const reflow = fitScale(600, (s) => 800 * (0.5 + s / 2)); // gets shorter as it gets wider
  assert.ok(reflow > 0.8 && 800 * (0.5 + reflow / 2) * reflow <= 601);
  assert.equal(fitScale(100, () => 5000), 0.4);
  assert.deepEqual([cssLength(14, 'x'), cssLength('8', 'x'), cssLength('8px 12px', 'x'), cssLength(undefined, 'x')], ['14px', '8px', '8px 12px', 'x']);
});
