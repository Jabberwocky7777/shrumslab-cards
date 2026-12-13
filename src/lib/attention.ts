import { isEmptyCondition, matches } from './conditions.ts';
import { readFeed, shownItems, type FeedItem } from './feed.ts';
import { fillTemplate, nameOf } from './format.ts';
import type { AttentionConfig, AttentionItem, Hass } from './types.ts';

type Priorities = AttentionConfig['severity_priority'];
/** What a severity is worth next to the priorities of a feed. */
const PRIORITY = { alert: 300, warn: 200, info: 100 };

const hasTest = (item: AttentionItem) => !isEmptyCondition(item.when);
const priorityOf = ({ severity = 'warn' }: AttentionItem, own?: Priorities): number => Number(own?.[severity] ?? PRIORITY[severity]);

/** The items that need attention now, worst first. An item without `when` means "while it is on". */
export function activeItems(items: AttentionItem[], hass: Pick<Hass, 'states'>, own?: Priorities): AttentionItem[] {
  return items
    .filter((item) => (item.entity || hasTest(item)) && matches(hasTest(item) ? item.when : { state: 'on' }, hass, item.entity))
    .map((item, i) => ({ item, i }))
    .sort((a, b) => priorityOf(b.item, own) - priorityOf(a.item, own) || a.i - b.i)
    .map(({ item }) => item);
}

/** One line of the card: an item of its config, or an alert of the feed. */
export interface AttentionRow { text: string; item?: AttentionItem; alert?: FeedItem }

/** The card's own items and those of the feed in one list, by priority. Acknowledged alerts stay last. */
export function attentionRows(config: AttentionConfig, hass: Hass, log?: (...args: unknown[]) => void): AttentionRow[] {
  const own = activeItems(config.items ?? [], hass, config.severity_priority).map((item) => {
    const entity = item.entity ? hass.states[item.entity] : undefined;
    const text = fillTemplate(item.text || '{name}: {state}', entity, hass, entity ? undefined : nameOf(entity, item.entity));
    return { item, text, priority: priorityOf(item, config.severity_priority) };
  });
  if (!config.feed) return own;
  const alerts = shownItems(readFeed(hass, config.feed, log), config.feed).map((alert) => ({ alert, text: alert.label, priority: alert.priority }));
  const done = (row: AttentionRow) => Number(Boolean(row.alert?.acknowledged));
  return [...own, ...alerts].sort((a, b) => done(a) - done(b) || b.priority - a.priority || a.text.localeCompare(b.text));
}
