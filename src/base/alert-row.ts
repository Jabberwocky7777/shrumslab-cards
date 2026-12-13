import { css, html, nothing, type TemplateResult } from 'lit';
import { resolveAction } from '../lib/actions.ts';
import { acknowledgeAction, goToAction, type FeedItem } from '../lib/feed.ts';
import type { ActionConfig, FeedConfig, Hass } from '../lib/types.ts';
import { t } from '../strings/index.ts';
import { gestures } from './gestures.ts';
import { itemColor } from './item-color.ts';

/** Whether an action brings up a dialog or another page, which needs the screen for itself. */
const leaves = (action: ActionConfig, hass: Hass): boolean => {
  const real = resolveAction('tap', undefined, { tap_action: action }, hass);
  return real.action !== 'perform-action' || Boolean(real.confirmation);
};

/**
 * One alert of a feed with its buttons, in the attention card and in the status bar's pop-up.
 * @param leave runs before a button that opens something else
 */
export function renderAlert(hass: Hass, feed: FeedConfig, item: FeedItem, leave?: () => void): TemplateResult {
  const goTo = goToAction(item);
  const acknowledge = acknowledgeAction(feed, item);
  const dim = item.acknowledged && feed.show_acknowledged !== 'show';
  const below = [item.area, item.acknowledged ? t('acknowledged') : ''].filter(Boolean).join(' · ');
  return html`<div class="alert-row ${dim ? 'dim' : ''}" role="listitem" ${itemColor(item.color)}>
    <ha-icon icon=${item.icon ?? 'mdi:alert-circle'}></ha-icon>
    <div class="about"><div class="what">${item.label}</div>${below ? html`<div class="where">${below}</div>` : nothing}</div>
    ${goTo || acknowledge ? html`<div class="does">
      ${goTo ? html`<button aria-label="${t('go_to')}: ${item.label}" ${gestures({ entity: item.entity, hass, actions: { tap_action: goTo, hold_action: { action: 'none' } }, onRun: leave })}>${t('go_to')}</button>` : nothing}
      ${acknowledge ? html`<button aria-label="${t('acknowledge')}: ${item.label}"
        ${gestures({ hass, actions: { tap_action: acknowledge }, onRun: leaves(acknowledge, hass) ? leave : undefined })}>${t('acknowledge')}</button>` : nothing}
    </div>` : nothing}</div>`;
}

export const alertStyles = css`
  .alert-row { position: relative; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; min-height: 56px; padding: 6px 8px 6px 18px; border-radius: var(--_button-radius); background: var(--_button); overflow: hidden; --mdc-icon-size: 22px; }
  .alert-row::before { content: ''; position: absolute; top: 0; bottom: 0; left: 0; width: 6px; background: var(--item, var(--_warning)); }
  .alert-row > ha-icon { flex: none; color: var(--item, var(--_warning)); }
  .about { flex: 1 1 130px; min-width: 0; }
  .what { overflow-wrap: anywhere; }
  .where { font-size: 13px; color: var(--_muted); }
  .does { display: flex; gap: 8px; margin-left: auto; }
  .does button { min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); font-size: 14px; font-weight: 500; white-space: nowrap; }
  .dim > ha-icon, .dim > .about, .dim::before { opacity: 0.5; }
`;
