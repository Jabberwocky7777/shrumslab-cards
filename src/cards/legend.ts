import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard } from '../base/card-base.ts';
import { itemColor } from '../base/item-color.ts';
import { tokens } from '../base/styles.ts';
import { sameColor } from '../lib/color.ts';
import { isActive, readFeed, readLegend, type FeedItem, type LegendItem } from '../lib/feed.ts';
import type { Hass, LegendConfig } from '../lib/types.ts';
import { say } from '../strings/index.ts';

export class LegendCard extends ShrumCard<LegendConfig> {
  static override kind = 'legend' as const;

  static getStubConfig(hass: Hass) {
    const source = Object.values(hass.states).find((e) => Array.isArray(e?.attributes.legend));
    if (source) return { feed: { entity: source.entity_id } };
    return { entries: [
      { color: [255, 0, 0], name: 'Red', meaning: 'Something is wrong', effect: 'pulse' },
      { color: [255, 160, 0], name: 'Orange', meaning: 'Something is open' },
      { color: [0, 110, 255], name: 'Blue', meaning: 'The laundry is done' },
    ] };
  }

  protected override entityIds(): string[] { return this.config?.feed?.entity ? [this.config.feed.entity] : []; }

  private renderEntry(entry: LegendItem, alerts: FeedItem[], live: boolean) {
    const now = alerts.filter((alert) => sameColor(alert.color, entry.color));
    const more = now.length > 1 ? ` +${now.length - 1}` : '';
    return html`<div class="entry ${now.length ? 'lit' : live ? 'quiet' : ''}" role="listitem" ${itemColor(entry.color)}>
      <span class="light"></span>
      <div class="text"><div class="line"><span class="name">${entry.name ?? entry.meaning}</span>${entry.effect ? html`<span class="effect">${entry.effect}</span>` : nothing}</div>
        ${entry.name && entry.meaning ? html`<div class="meaning">${entry.meaning}</div>` : nothing}
        ${now.length ? html`<div class="now">${say('on_now', { label: now[0].label })}${more}</div>` : nothing}</div></div>`;
  }

  protected override renderCard(hass: Hass, config: LegendConfig): TemplateResult {
    const log = (...args: unknown[]) => this.log(...args);
    const entries = readLegend(hass, config.entries, config.feed, config.legend_attribute || undefined, log);
    if (!entries.length) return this.hint('no_legend');
    const alerts = readFeed(hass, config.feed, log).filter(isActive);
    const grid = config.layout === 'grid';
    return html`<ha-card>${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}
      <div class="entries ${config.compact ? 'compact' : ''}" role="list"
        style=${grid ? `grid-template-columns: repeat(${Math.round(Number(config.columns)) || 2}, minmax(0, 1fr))` : nothing}>
        ${entries.map((entry) => this.renderEntry(entry, alerts, Boolean(config.feed?.entity)))}</div></ha-card>`;
  }

  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 3 }; }

  static override styles = [tokens, css`
    ha-card { padding: 8px; }
    .title { padding: 8px 10px; font-weight: 600; }
    .entries { display: grid; gap: 4px; }
    .entry { position: relative; display: flex; align-items: center; gap: 14px; min-width: 0; min-height: 52px; padding: 8px 12px; border-radius: var(--_button-radius); overflow: hidden; }
    .light { position: relative; flex: none; width: 24px; height: 24px; border-radius: 50%; background: var(--item, var(--_warning)); }
    .text { position: relative; min-width: 0; overflow-wrap: anywhere; }
    .line { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; }
    .name { font-weight: 600; }
    .effect { font-size: 13px; color: var(--_muted); }
    .meaning { color: var(--_muted); font-size: 14px; }
    .now { font-size: 14px; font-weight: 600; }
    .lit::before { content: ''; position: absolute; top: 0; right: 0; bottom: 0; left: 0; background: var(--item, var(--_warning)); opacity: 0.2; }
    .lit .meaning, .lit .effect { color: inherit; }
    .quiet .light { opacity: 0.45; }
    .quiet .name { color: var(--_muted); font-weight: 500; }
    .compact .entry { gap: 10px; min-height: 32px; padding: 4px 8px; }
    .compact .light { width: 14px; height: 14px; }
    .compact .text { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; font-size: 14px; }
    .compact .meaning, .compact .now, .compact .effect { font-size: 13px; }
  `];
}
