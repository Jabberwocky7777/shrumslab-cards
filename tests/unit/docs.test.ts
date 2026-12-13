// The README against the code: every option is documented, every example is valid.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { SPECS, type Field } from '../../src/editor/specs.ts';
import { FEED_FIELDS, readFeed } from '../../src/lib/feed.ts';
import { validate, type CardKind } from '../../src/lib/validate.ts';

const readme = readFileSync('README.md', 'utf8').replace(/\r/g, '');
const anchor = (title: string) => title.toLowerCase().replace(/ /g, '-');
const sections = new Map(readme.split(/\n### /).slice(1).map((s) => [anchor(s.split('\n')[0]), s]));

function names(fields: Field[]): string[] {
  return fields.flatMap((f): string[] => {
    if ('only' in f) return names(f.content);
    if ('list' in f) return [f.list, ...names(f.item)];
    // the options of a feed are the same everywhere, and in a section of their own
    if ('group' in f && f.group === 'feed') return ['feed'];
    if ('condition' in f) return [f.condition];
    if ('group' in f) return [...(f.nest ? [f.nest] : []), ...names(f.content)];
    if ('cards' in f) return ['header', 'columns', 'cards', 'weight', 'extra_cards'];
    return (('fields' in f) ? f.fields({}) : [f]).map((x) => x.name.split('__')[0]).map((n) => (n === 'confirm' ? 'confirmation' : n));
  });
}

test('every option of every card is in its README section', () => {
  for (const [kind, fields] of Object.entries(SPECS)) {
    const section = sections.get(kind);
    assert.ok(section, kind);
    for (const name of names(fields)) assert.ok(section.includes(`\`${name}\``), `${kind}: ${name} is not documented`);
    assert.ok(section.includes(`docs/images/editor-${kind}.png`), kind);
  }
});

test('every option of the feed is in its own section', () => {
  const feeds = SPECS.attention.filter((f) => 'group' in f && f.group === 'feed').flatMap((f) => ('group' in f ? f.content : []));
  assert.ok(feeds.length);
  for (const name of names(feeds)) assert.ok(sections.get('alert-feed')?.includes(`\`${name}\``), name);
});

test('every YAML example is a valid config', () => {
  let seen = 0;
  const check = (card: any) => {
    const kind = /^custom:shrumslab-(.+?)(-card)?$/.exec(card.type)?.[1];
    validate(kind as CardKind, card);
    seen++;
    for (const child of [card.header, ...(card.columns?.flatMap?.((c: any) => c.cards) ?? [])]) if (child) check(child);
  };
  for (const [, source] of readme.matchAll(/```yaml\n([\s\S]*?)```/g)) check(parse(source));
  assert.ok(seen > 20);
});

test('the example sensor and script are valid YAML with the fields the cards read', () => {
  const [sensor, script] = [...readme.matchAll(/```yml\n([\s\S]*?)```/g)].map(([, source]) => parse(source));
  const rules = sensor.template[0].actions[0].variables.rules;
  for (const rule of rules) for (const key of Object.keys(rule)) assert.ok(key === 'active' || Object.values(FEED_FIELDS).includes(key), key);
  const hass: any = { states: { 'sensor.house_alerts': { attributes: { alerts: rules } } } };
  const items = readFeed(hass, { entity: 'sensor.house_alerts' });
  assert.equal(items.length, rules.length);
  assert.ok(items.every((item) => item.color && item.icon && item.id));
  assert.equal(script.script.alert_acknowledge.sequence[0].event, sensor.template[0].triggers[1].event_type[0]);
});

test('the colour table has the variables and defaults of the stylesheet', () => {
  const css = readFileSync('src/base/styles.ts', 'utf8');
  const host = css.slice(0, css.indexOf(":host([theme='auto'])"));
  const variables = [...host.matchAll(/var\((--shrum-[a-z-]+), (.+?)\);/g)];
  assert.equal(variables.length, 15);
  for (const [, name, value] of variables) assert.ok(readme.includes(name === '--shrum-font' ? `| \`${name}\` |` : `| \`${name}\` | \`${value}\` |`), name);
});

test('links inside the README go somewhere', () => {
  const headings = new Set([...readme.matchAll(/^#+ (.+)$/gm)].map((m) => anchor(m[1])));
  for (const [, target] of readme.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(headings.has(target), target);
});
