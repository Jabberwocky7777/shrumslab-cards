// The simple state conditions of the status bar, mini tile and attention cards.
// One condition may hold several tests (`above` and `below`...): all of them must match.
// { any: [...] } and { all: [...] } combine conditions; a plain list means all.
import type { Condition, Hass } from './types.ts';

type When = Condition | Condition[] | undefined | null;

const asList = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).map(String);
const TESTS = ['state', 'state_not', 'above', 'below'] as const;
const present = (v: unknown) => v !== undefined && v !== null && v !== '';

/** True when there is nothing to test yet, such as a row that was just added in the editor. */
export function isEmptyCondition(when: When): boolean {
  if (!when) return true;
  if (Array.isArray(when)) return when.every(isEmptyCondition);
  if (when.any || when.all) return [...(when.any ?? []), ...(when.all ?? [])].every(isEmptyCondition);
  return !TESTS.some((k) => present(when[k]));
}

/** Whether the states match. A missing entity counts as `unavailable`; an empty condition never matches. */
export function matches(when: When, hass: Pick<Hass, 'states'> | undefined, entityId?: string): boolean {
  if (isEmptyCondition(when)) return false;
  if (Array.isArray(when)) return when.filter((c) => !isEmptyCondition(c)).every((c) => matches(c, hass, entityId));
  const c = when as Condition;
  if (c.any || c.all) {
    const any = (c.any ?? []).filter((x) => !isEmptyCondition(x));
    const all = (c.all ?? []).filter((x) => !isEmptyCondition(x));
    const inherit = c.entity ?? entityId;
    return (!any.length || any.some((x) => matches(x, hass, inherit))) && all.every((x) => matches(x, hass, inherit));
  }
  const entity = hass?.states?.[c.entity ?? entityId ?? ''];
  const value = c.attribute ? entity?.attributes?.[c.attribute] : entity?.state ?? 'unavailable';
  const text = String(value);
  if (present(c.state) && !asList(c.state).includes(text)) return false;
  if (present(c.state_not) && asList(c.state_not).includes(text)) return false;
  const number = value === null || value === undefined || value === '' ? NaN : Number(value);
  if (present(c.above) && !(number > Number(c.above))) return false;
  if (present(c.below) && !(number < Number(c.below))) return false;
  return true;
}

/** Every entity a condition reads, so a card knows when to render again. */
export function conditionEntities(when: When): string[] {
  if (!when) return [];
  if (Array.isArray(when)) return when.flatMap(conditionEntities);
  return [...(when.entity ? [when.entity] : []), ...conditionEntities(when.any), ...conditionEntities(when.all)];
}
