import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { activeItems } from '../lib/attention.ts';
import { conditionEntities } from '../lib/conditions.ts';
import { fillTemplate, nameOf } from '../lib/format.ts';
import type { AttentionConfig, Hass } from '../lib/types.ts';
import { t } from '../strings/index.ts';

const ICONS = { alert: 'mdi:alert-circle', warn: 'mdi:alert', info: 'mdi:information' };

export class AttentionCard extends ShrumCard<AttentionConfig> {
  static override kind = 'attention' as const;

  /** Home Assistant takes a hidden card out of the page unless it says this: it could never come back. */
  readonly connectedWhileHidden = true;

  static getStubConfig(hass: Hass) {
    const items = firstEntities(hass, ['binary_sensor', 'lock'], 2).map((entity) => ({
      entity, when: { state: entity.startsWith('lock.') ? 'unlocked' : 'on' }, text: '{name}: {state}', severity: 'warn',
    }));
    return { items, show_when_empty: true };
  }

  protected override entityIds(): string[] {
    return (this.config?.items ?? []).flatMap((item) => [...(item.entity ? [item.entity] : []), ...conditionEntities(item.when)]);
  }

  /** Nothing to show: no height, and no gap in the dashboard either. */
  private setHidden(hidden: boolean) {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.dispatchEvent(new CustomEvent('card-visibility-changed', { bubbles: true, composed: true, detail: { value: !hidden } }));
  }

  protected override renderCard(hass: Hass, config: AttentionConfig): TemplateResult | typeof nothing {
    const items = activeItems(config.items ?? [], hass);
    const empty = !items.length;
    this.setHidden(empty && !config.show_when_empty && !this.preview);
    if (empty) {
      if (!config.show_when_empty && !this.preview) return nothing;
      return html`<ha-card><div class="empty muted"><ha-icon icon="mdi:check-circle-outline"></ha-icon><span>${config.show_when_empty ? config.empty_text || t('all_good') : t('attention_hidden')}</span></div></ha-card>`;
    }
    return html`<ha-card>${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}
      ${items.map((item) => {
        const entity = item.entity ? hass.states[item.entity] : undefined;
        const severity = item.severity ?? 'warn';
        return html`<button class="item ${severity}" ${gestures({ entity: item.entity, hass, actions: { ...item, tap_action: item.tap_action ?? { action: item.entity ? 'more-info' : 'none' } } })}>
          <ha-icon icon=${item.icon || ICONS[severity]}></ha-icon>
          <span class="text">${fillTemplate(item.text || '{name}: {state}', entity, hass, entity ? undefined : nameOf(entity, item.entity))}</span></button>`;
      })}</ha-card>`;
  }

  override getCardSize(): number { return this.hidden ? 0 : 2; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    ha-card { padding: 8px; }
    .title { padding: 8px 10px; font-weight: 600; }
    .empty { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 10px; --mdc-icon-size: 22px; }
    .item { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 8px 12px; border-radius: var(--_button-radius); --mdc-icon-size: 22px; }
    .item + .item { margin-top: 6px; }
    .item ha-icon { flex: none; }
    .text { min-width: 0; overflow-wrap: anywhere; }
    .info { background: var(--_button); }
    .info ha-icon { color: var(--_accent, var(--_stat)); }
    .warn { background: var(--_button); }
    .warn ha-icon { color: var(--_light); }
    .alert { background: var(--_warning-bg); color: var(--_warning); }
  `];
}
