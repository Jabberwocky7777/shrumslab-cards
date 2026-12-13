// The README against the code: every option is documented, every example is valid.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { SPECS, type Field } from '../../src/editor/specs.ts';
import { validate, type CardKind } from '../../src/lib/validate.ts';

const readme = readFileSync('README.md', 'utf8').replace(/\r/g, '');
const anchor = (title: string) => title.toLowerCase().replace(/ /g, '-');
const sections = new Map(readme.split(/\n### /).slice(1).map((s) => [anchor(s.split('\n')[0]), s]));

function names(fields: Field[]): string[] {
  return fields.flatMap((f): string[] => {
    if ('list' in f) return [f.list, ...names(f.item)];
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
