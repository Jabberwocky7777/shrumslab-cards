#!/usr/bin/env node
// Checks the built bundle against the promises in SECURITY.md and the README: ES2019 syntax, no
// network access, no code from strings, no tokens. Runs after every `npm run build`.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { parse } from 'acorn';

const FILE = 'dist/shrumslab-cards.js';
const source = readFileSync(FILE, 'utf8');
const problems = [];

try {
  parse(source, { ecmaVersion: 2019, sourceType: 'module' });
} catch (err) {
  problems.push(`not ES2019: ${err.message}`);
}

const FORBIDDEN = [
  ['eval', /\beval\s*\(/], ['new Function', /\bnew Function\b/], ['fetch', /\bfetch\s*\(/],
  ['XMLHttpRequest', /\bXMLHttpRequest\b/], ['WebSocket', /\bWebSocket\b/], ['EventSource', /\bEventSource\b/],
  ['sendBeacon', /\bsendBeacon\b/], ['dynamic import', /\bimport\s*\(/], ['static import', /^\s*import\b/m],
  ['token access', /\baccess_token\b|\.auth\b/], ['storage', /\b(local|session)Storage\b/],
  ['backdrop blur', /(^|[^-])backdrop-filter\s*:|blur\(/], ['web font', /@font-face/], ['CSS import', /@import/],
  ['infinite animation', /\binfinite\b/],
];
for (const [name, re] of FORBIDDEN) if (re.test(source)) problems.push(`found ${name}`);

// Lit sets innerHTML once, on the <template> it makes from the cards' own constant markup.
const inner = source.match(/\b(inner|outer)HTML\b/g) ?? [];
if (inner.length > 1) problems.push(`innerHTML used ${inner.length} times (only Lit's own use is expected)`);

const urls = new Set((source.match(/https?:\/\/[^\s"'`)\\]+/g) ?? [])
  .filter((u) => !u.startsWith('https://github.com/Jabberwocky7777/shrumslab-cards') && !u.startsWith('http://www.w3.org/')));
// The base used to resolve an entity_picture path; .invalid never resolves and nothing is requested.
urls.delete('http://ha.invalid');
if (urls.size) problems.push(`external URLs: ${[...urls].join(', ')}`);

if (problems.length) {
  console.error(`bundle check: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`bundle check: ok (${(source.length / 1024).toFixed(1)} kB, ${(gzipSync(source).length / 1024).toFixed(1)} kB gzipped)`);
