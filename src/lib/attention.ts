import { isEmptyCondition, matches } from './conditions.ts';
import type { AttentionItem, Hass } from './types.ts';

const RANK = { alert: 0, warn: 1, info: 2 };

const hasTest = (item: AttentionItem) => !isEmptyCondition(item.when);

/** The items that need attention now, worst first. An item without `when` means "while it is on". */
export function activeItems(items: AttentionItem[], hass: Pick<Hass, 'states'>): AttentionItem[] {
  return items
    .filter((item) => (item.entity || hasTest(item)) && matches(hasTest(item) ? item.when : { state: 'on' }, hass, item.entity))
    .map((item, i) => ({ item, i }))
    .sort((a, b) => RANK[a.item.severity ?? 'warn'] - RANK[b.item.severity ?? 'warn'] || a.i - b.i)
    .map(({ item }) => item);
}
