// Doors, locks and the alarm: what is fine, what is not, and what may be done about it.
import { reachesSensitive } from './actions.ts';
import { UNAVAILABLE, formatState } from './format.ts';
import { siblings } from './registry.ts';
import type { ActionConfig, Actions, Hass, HassEntity, SecurityConfig, SecurityRow } from './types.ts';

export type Tone = 'calm' | 'warn' | 'alert';
export type Kind = 'lock' | 'cover' | 'contact' | 'alarm';

const CALM: Record<Kind, RegExp> = { lock: /^locked$/, cover: /^closed$/, contact: /^off$/, alarm: /^(disarmed|armed_.+)$/ };
const ALERT = /^(jammed|triggered|unavailable|unknown)$/;

/** Anything that is not known to be shut needs attention. */
export function toneOf(kind: Kind, entity: HassEntity | undefined): Tone {
  if (!entity || ALERT.test(entity.state)) return 'alert';
  return CALM[kind].test(entity.state) ? 'calm' : 'warn';
}

export interface SecurityItem { kind: Kind; row: SecurityRow; entity?: HassEntity; tone: Tone }

export function securityItems(hass: Hass, config: SecurityConfig): SecurityItem[] {
  const of = (kind: Kind, rows: SecurityRow[] = []) => rows.filter((row) => row.entity).map((row): SecurityItem => {
    const entity = hass.states[row.entity!];
    return { kind, row, entity, tone: toneOf(kind, entity) };
  });
  return [...of('alarm', config.alarm_entity ? [{ entity: config.alarm_entity }] : []), ...of('lock', config.locks), ...of('cover', config.covers), ...of('contact', config.contacts)];
}

const percent = (v: unknown): number | undefined => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? undefined : Number(v));

/** From the row's own entity, an attribute, or the battery sensor of the same device. */
export function batteryOf(hass: Hass, row: SecurityRow): number | undefined {
  if (row.battery_entity) return percent(hass.states[row.battery_entity]?.state);
  const a = row.entity ? hass.states[row.entity]?.attributes : undefined;
  return percent(a?.battery_level) ?? percent(a?.battery) ?? percent(hass.states[batterySensor(hass, row.entity) ?? '']?.state);
}

export const batterySensor = (hass: Hass, id?: string): string | undefined =>
  (id ? siblings(hass, id, 'sensor').find((s) => hass.states[s]?.attributes.device_class === 'battery') : undefined);

const OPENINGS = new Set(['door', 'window', 'opening', 'garage_door', undefined]);

export function securityState({ kind, entity }: SecurityItem, hass: Hass, words: { open: string; closed: string; unavailable: string }): string {
  if (!entity || UNAVAILABLE.has(entity.state)) return words.unavailable;
  if (kind === 'contact' && OPENINGS.has(entity.attributes.device_class)) {
    if (entity.state === 'on') return words.open;
    if (entity.state === 'off') return words.closed;
  }
  return formatState(entity, hass);
}

/** Locks or closes everything that is open now. Always asks. */
export function secureAll(items: SecurityItem[], kind: 'lock' | 'cover', question: string): ActionConfig | undefined {
  const ids = items.filter((i) => i.kind === kind && i.entity && !UNAVAILABLE.has(i.entity.state) && i.tone !== 'calm').map((i) => i.row.entity!);
  return ids.length ? { action: 'perform-action', perform_action: kind === 'lock' ? 'lock.lock' : 'cover.close_cover', target: { entity_id: ids }, confirmation: { text: question } } : undefined;
}

export type Move = 'lock' | 'unlock' | 'open' | 'close';
const SERVICE: Record<Move, string> = { lock: 'lock.lock', unlock: 'lock.unlock', open: 'cover.open_cover', close: 'cover.close_cover' };
const MOVES: Record<string, Move> = { locked: 'unlock', unlocked: 'lock', jammed: 'lock', closed: 'open', open: 'close' };

/** The button of one row: only with `allow_unlock`, and not for a lock that wants a code. */
export function moveOf({ kind, entity }: SecurityItem, config: SecurityConfig): Move | undefined {
  if (config.allow_unlock !== true || !entity || (kind !== 'lock' && kind !== 'cover') || entity.attributes.code_format) return undefined;
  return MOVES[entity.state];
}

export const moveAction = (move: Move, entity_id: string, question: string): ActionConfig =>
  ({ action: 'perform-action', perform_action: SERVICE[move], target: { entity_id }, confirmation: { text: question } });

/** A row opens its details. Own actions that move a lock or door only count with `allow_unlock`. */
export function rowActions(hass: Hass, row: SecurityRow, config: SecurityConfig): Actions {
  const safe = (action: ActionConfig | undefined) =>
    (action && config.allow_unlock !== true && reachesSensitive(row.entity, action, hass) ? undefined : action);
  return {
    tap_action: safe(row.tap_action) ?? { action: 'more-info' },
    hold_action: safe(row.hold_action),
    double_tap_action: safe(row.double_tap_action),
  };
}
