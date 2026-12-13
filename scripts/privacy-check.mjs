#!/usr/bin/env node
// Fails when the repository contains anything that looks like data from a real home. Runs in the
// pre-commit hook and in CI. Ported from shrumslab-HA3D; here entity ids must be on a list of
// generic ones, so a new id is a decision and not an accident.
//
// Words that must never appear (names, streets...) can go in private/denylist.txt, one per line.
// That file stays on your computer: private/ is in .gitignore.
//
//   node scripts/privacy-check.mjs            checks every file git knows about (tracked + new)
//   node scripts/privacy-check.mjs --staged   checks the files staged for commit
//   node scripts/privacy-check.mjs a.js b.md  checks just these files
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const DOMAINS = 'light|switch|lock|cover|climate|fan|media_player|alarm_control_panel|binary_sensor|sensor|camera|remote|script|scene|input_boolean|input_button|button|vacuum|valve|siren|weather|timer|group|person|device_tracker|humidifier|automation|calendar|number|input_number|counter';
// Not when glued to "-" or "." (CSS classes like .p-light.cans, paths like a.light.x).
const ENTITY = new RegExp(`(?<![-.\\w])(${DOMAINS})\\.([a-z0-9_]+)\\b`, 'g');

// Service names (light.turn_on) are fine.
const SERVICES = new Set(['turn_on', 'turn_off', 'toggle', 'set_temperature', 'open_cover', 'lock', 'unlock', 'start', 'media_play',
  'media_pause', 'media_stop', 'media_seek', 'media_play_pause', 'volume_set', 'select_source', 'press', 'apply', 'close_cover', 'reset', 'set_value', 'set_hvac_mode', 'ts']); // ts: the file climate.ts

// The only object ids examples, tests and docs may use. None of them says anything about a real home.
const GENERIC = new Set(`living_room_speaker kitchen_speaker bedroom_speaker office_speaker simple_radio
  living_room_ceiling living_room_lamp living_room kitchen kitchen_counter hallway bedroom bedroom_reading porch hidden_helper
  fan_socket tea steps_today steps_week energy_today new_counter washing_machine home front_door garage_door back_window dinner_time evening
  music_room music_room_favorite music_room_crossfade favorite crossfade ceiling bedroom_blinds guest_mode a other
  offline_devices phone_battery washer_status washer_time_left washer_loads washer_error dryer_status dryer_end dryer_progress
  cat_1_weight cat_1_visits cat_1_last_fed cat_2_weight cat_2_visits cat_2_hours_since_fed litter_level litter_drawer litter_status
  feed_cat_1 feed_cat_2 feed_all_pets alex sam robin alex_room sam_phone_battery ring_phone room_presence
  treadmill_status treadmill_speed treadmill_distance treadmill_steps treadmill_target_speed treadmill_start treadmill_pause treadmill_stop treadmill_reconnect
  back_door back_door_battery front_window remote_battery remote_battery_low thermostat_battery smoke_battery old_battery vacation office
  driveway driveway_activity driveway_motion house_alerts alert_acknowledge
  outside_temperature example x gone lights outer inner`.split(/\s+/));

const IMAGE = /\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|avif|ico)$/i;
const IMAGE_DIRS = /^docs\/images\//;
const BINARY = /\.(png|jpe?g|gif|webp|heic|heif|bmp|tiff?|avif|ico|glb|gltf|blend|zip|gz|woff2?|ttf|otf|pdf)$/i;
const CODE = new Set(['.js', '.mjs', '.cjs', '.ts', '.css']);

// Files that are generated or describe the rules themselves.
const SKIP = new Set(['package-lock.json', 'scripts/privacy-check.mjs']);

const ipv4 = /\b(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}\b/g;
const allowedIp = (ip) => ['127.0.0.1', '0.0.0.0'].includes(ip)
  || ip.startsWith('192.0.2.') || ip.startsWith('198.51.100.') || ip.startsWith('203.0.113.');

const RULES = [
  { name: 'Nabu Casa remote URL', re: /ui\.nabu\.casa/gi },
  { name: 'DuckDNS hostname', re: /duckdns\.org/gi },
  { name: 'Home Assistant host', re: /\b[\w.-]+:8123\b/g, ok: (m) => m === 'homeassistant.local:8123' },
  { name: 'JWT-like token', re: /eyJ[A-Za-z0-9_-]{10,}/g },
  { name: 'long hex secret', re: /\b[0-9a-f]{32,}\b/gi },
  { name: 'Bearer token', re: /Bearer\s+[A-Za-z0-9._~+/-]{8,}/g },
  { name: 'MAC address', re: /\b[0-9a-f]{2}([:-])[0-9a-f]{2}(\1[0-9a-f]{2}){4}\b/gi },
  { name: 'email address', re: /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, ok: (m) => /@(anthropic\.com|users\.noreply\.github\.com|example\.(com|org))$/.test(m) },
];

function files() {
  const args = process.argv.slice(2);
  if (args.length && args[0] !== '--staged') return args;
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).split('\n').filter(Boolean);
  if (args[0] === '--staged') return git('diff', '--cached', '--name-only', '--diff-filter=ACMR');
  return [...new Set([...git('ls-files'), ...git('ls-files', '--others', '--exclude-standard')])];
}

// In code, only text a person wrote as data counts: strings and comments, not `light.position`.
function textOf(path, source) {
  if (!CODE.has(extname(path))) return source;
  const parts = [];
  const re = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
  let m;
  while ((m = re.exec(source))) {
    const line = source.slice(0, m.index).split('\n').length;
    // ${...} inside a template literal is code again
    parts.push({ line, text: m[0].startsWith('`') ? m[0].replace(/\$\{[^}]*\}/g, '') : m[0] });
  }
  return parts;
}

const problems = [];
const report = (path, line, what, match) => problems.push(`${path}${line ? `:${line}` : ''}  ${what}: ${match}`);

// The two hashes a workflow needs: an action pinned to a commit, and the checksum of a download.
const PIN = /^\s*(- )?(uses: [\w./-]+@[0-9a-f]{40} # \S+|SHA256: [0-9a-f]{64})\s*$/;

function scan(path, chunks) {
  for (const { line, text } of chunks) {
    if (path.startsWith('.github/workflows/') && PIN.test(text)) continue;
    for (const m of text.matchAll(ENTITY)) {
      const [whole, , object] = m;
      if (SERVICES.has(object) || GENERIC.has(object) || object.length === 1) continue;
      if (path === 'src/strings/en.ts' && /^(button\.(name|icon)|person\.(entity|name))$/.test(whole)) continue; // keys of the editor's texts
      report(path, line, 'entity id that is not on the generic list', whole);
    }
    for (const m of text.matchAll(ipv4)) if (!allowedIp(m[0])) report(path, line, 'IP address', m[0]);
    for (const rule of RULES) {
      for (const m of text.matchAll(rule.re)) if (!rule.ok?.(m[0])) report(path, line, rule.name, m[0]);
    }
  }
}

/** A file's text, or undefined when it is not there. */
function read(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') return undefined;
    throw e;
  }
}

const DENYLIST = 'private/denylist.txt';
const denied = (read(DENYLIST) ?? '').split('\n').map((w) => w.trim().toLowerCase()).filter((w) => w && !w.startsWith('#'));

for (const path of files()) {
  if (SKIP.has(path)) continue;
  if (IMAGE.test(path) && !IMAGE_DIRS.test(path)) report(path, 0, 'image outside docs/images/', path);
  if (/\.(glb|blend|heic|zip)$/i.test(path)) report(path, 0, 'model, photo or archive file', path);
  if (BINARY.test(path)) continue;
  const source = read(path);
  if (source === undefined) continue; // deleted, but still in the index
  const chunks = textOf(path, source);
  if (Array.isArray(chunks)) scan(path, chunks);
  else scan(path, source.split('\n').map((text, i) => ({ line: i + 1, text })));
  const lower = source.toLowerCase();
  for (const word of denied) if (lower.includes(word)) report(path, 0, 'word on your denylist', word);
}

if (problems.length) {
  console.error(`privacy check: ${problems.length} problem(s)\n  ${problems.join('\n  ')}`);
  console.error('\nThis repository must not contain anything from a real home (see README, "Privacy").');
  process.exit(1);
}
console.log('privacy check: ok');
