import { css, html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { alertStyles, renderAlert } from '../base/alert-row.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { attentionRows, type AttentionRow } from '../lib/attention.ts';
import { conditionEntities } from '../lib/conditions.ts';
import { feedAway } from '../lib/feed.ts';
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
    const { items = [], feed } = this.config ?? {};
    return [...(feed?.entity ? [feed.entity] : []), ...items.flatMap((item) => [...(item.entity ? [item.entity] : []), ...conditionEntities(item.when)])];
  }

  private emptyText(hass: Hass, config: AttentionConfig): string {
    if (!config.show_when_empty) return t('attention_hidden');
    return feedAway(hass, config.feed) ? t('unavailable') : config.empty_text || t('all_good');
  }

  private renderRow(hass: Hass, config: AttentionConfig, { item, alert, text }: AttentionRow) {
    if (alert) return renderAlert(hass, config.feed!, alert);
    const { entity, icon, severity = 'warn' } = item!;
    return html`<button class="item ${severity}" ${gestures({ entity, hass, actions: { ...item, tap_action: item!.tap_action ?? { action: entity ? 'more-info' : 'none' } } })}>
      <ha-icon icon=${icon || ICONS[severity]}></ha-icon>
      <span class="text">${text}</span></button>`;
  }

  protected override renderCard(hass: Hass, config: AttentionConfig): TemplateResult | typeof nothing {
    const rows = attentionRows(config, hass, (...args) => this.log(...args));
    const empty = !rows.length;
    this.setHidden(empty && !config.show_when_empty && !this.preview);
    if (empty) {
      if (!config.show_when_empty && !this.preview) return nothing;
      return html`<ha-card><div class="empty muted"><ha-icon icon="mdi:check-circle-outline"></ha-icon><span>${this.emptyText(hass, config)}</span></div></ha-card>`;
    }
    return html`<ha-card>${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}
      ${repeat(rows, ({ alert }, i) => (alert ? `alert ${alert.key}` : i), (row) => this.renderRow(hass, config, row))}</ha-card>`;
  }

  override getCardSize(): number { return this.hidden ? 0 : 2; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, alertStyles, css`
    ha-card { padding: 8px; }
    .title { padding: 8px 10px; font-weight: 600; }
    .empty { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 10px; --mdc-icon-size: 22px; }
    .item { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 8px 12px; border-radius: var(--_button-radius); --mdc-icon-size: 22px; }
    .item + .item, .item + .alert-row, .alert-row + .item, .alert-row + .alert-row { margin-top: 6px; }
    .item ha-icon { flex: none; }
    .text { min-width: 0; overflow-wrap: anywhere; }
    .info { background: var(--_button); }
    .info ha-icon { color: var(--_accent, var(--_stat)); }
    .warn { background: var(--_button); }
    .warn ha-icon { color: var(--_light); }
    .alert { background: var(--_warning-bg); color: var(--_warning); }
  `];
}
