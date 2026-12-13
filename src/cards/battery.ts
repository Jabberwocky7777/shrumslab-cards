import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { ShrumCard } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { batteryRows, findBatteries, lastSeen, type Battery, type BatteryRow } from '../lib/battery.ts';
import { formatState, nameOf } from '../lib/format.ts';
import { formatSpan } from '../lib/time.ts';
import type { BatteryConfig, Hass } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

/** "Show all" adds this many rows at a time, so a large home does not stall a slow tablet. */
const PAGE = 60;
const NOTHING_OFFLINE = new Set(['', '0', 'none', 'off', 'ok', 'unknown', 'unavailable']);

export class BatteryCard extends ShrumCard<BatteryConfig> {
  static override kind = 'battery' as const;
  static override properties: PropertyDeclarations = { extra: { state: true } };

  /** How many rows past the limit are open. */
  declare private extra: number;
  private batteries: Battery[] = [];
  private seen: unknown[] = [];
  protected clock = new Clock(this, () => this.config?.show_last_seen !== false);

  constructor() {
    super();
    this.extra = 0;
  }

  /** Finds the batteries by itself. */
  static getStubConfig() { return { limit: 6 }; }

  override setConfig(config: BatteryConfig): void {
    super.setConfig(config);
    this.seen = [];
    this.find();
  }

  protected override entityIds(): string[] {
    return [...this.batteries.map((b) => b.id), ...(this.config?.offline_entity ? [this.config.offline_entity] : [])];
  }

  protected override watched(hass: Hass): unknown[] {
    return [hass.entities, hass.devices, hass.areas, Object.keys(hass.states).length];
  }

  protected override hassChanged(): void { this.find(); }

  /** Looks for batteries only when an entity, device or area was added or changed. */
  private find() {
    const { hass, config } = this;
    if (!hass || !config) return;
    const now = this.watched(hass);
    if (now.length === this.seen.length && now.every((v, i) => v === this.seen[i])) return;
    this.seen = now;
    this.batteries = findBatteries(hass, config);
  }

  private renderRow(hass: Hass, config: BatteryConfig, row: BatteryRow) {
    const at = config.show_last_seen === false ? undefined : lastSeen(row.entity);
    const span = at === undefined ? '' : formatSpan(Date.now() - at);
    const value = row.away ? t('unavailable') : row.binary ? t(row.binary === 'low' ? 'battery_low' : 'battery_ok') : `${Math.round(row.level!)}%`;
    const under = [row.area, at === undefined ? '' : span ? say('seen_ago', { time: span }) : t('seen_now')].filter(Boolean).join(' · ');
    const part = row.away ? 0 : row.binary ? (row.binary === 'low' ? 0.05 : 1) : Math.min(1, Math.max(0, row.level! / 100));
    return html`<button class="row ${row.tone} ${row.away ? 'away' : ''}" ${gestures({ entity: row.id, hass, actions: { tap_action: { action: 'more-info' }, ...pick(config) } })}>
      <span class="line"><span class="name ellipsis">${row.name}</span><span class="value">${value}</span></span>
      <span class="rail"><span class="fill" style="transform: scaleX(${part})"></span></span>
      ${under ? html`<span class="under muted ellipsis">${under}</span>` : nothing}
    </button>`;
  }

  private renderOffline(hass: Hass, id: string | undefined) {
    const entity = id ? hass.states[id] : undefined;
    if (!entity || NOTHING_OFFLINE.has(entity.state.trim().toLowerCase())) return nothing;
    return html`<button class="offline" ${gestures({ entity: id, hass })}><ha-icon icon="mdi:lan-disconnect"></ha-icon><span>${nameOf(entity, id)}: ${formatState(entity, hass)}</span></button>`;
  }

  protected override renderCard(hass: Hass, config: BatteryConfig): TemplateResult {
    const all = batteryRows(hass, this.batteries);
    const low = all.filter((r) => r.tone !== 'calm');
    const rows = config.show === 'low' ? low : all;
    const limit = Math.max(1, Number(config.limit) || 8);
    const shown = rows.slice(0, limit + this.extra);
    const left = rows.length - shown.length;
    return html`<ha-card>
      <div class="head"><span class="title ellipsis">${config.title ?? t('batteries')}</span>${low.length ? html`<span class="count">${say('low_count', { count: low.length })}</span>` : nothing}</div>
      ${this.renderOffline(hass, config.offline_entity)}
      ${rows.length ? html`<div class="rows">${shown.map((row) => this.renderRow(hass, config, row))}</div>`
        : html`<div class="none muted">${t(all.length ? 'batteries_fine' : 'no_batteries')}</div>`}
      ${left > 0 ? html`<button class="more" @click=${() => { this.extra += PAGE; }}>${left > PAGE ? say('show_more', { count: PAGE }) : say('show_all', { count: rows.length })}</button>`
        : this.extra ? html`<button class="more" @click=${() => { this.extra = 0; }}>${t('show_less')}</button>` : nothing}
    </ha-card>`;
  }

  override getCardSize(): number { return 1 + Math.min(this.batteries.length, Number(this.config?.limit) || 8); }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    :host { --_a: var(--_accent, var(--_music)); }
    ha-card { padding: 14px; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
    .title { font-weight: 600; font-size: 17px; }
    .count { flex: none; padding: 4px 12px; border-radius: 99px; background: var(--_warning-bg); color: var(--_warning); font-size: 13px; }
    .offline { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; margin-bottom: 8px; padding: 6px 12px; border-radius: var(--_button-radius); background: var(--_button); font-size: 14px; --mdc-icon-size: 20px; }
    .offline ha-icon { flex: none; color: var(--_light); }
    .offline span { min-width: 0; overflow-wrap: anywhere; }
    .rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 4px 18px; }
    .row { display: flex; flex-direction: column; align-items: stretch; min-width: 0; min-height: 52px; padding: 6px 0; }
    .line { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; font-size: 14px; }
    .name { font-weight: 500; }
    .value { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
    .rail { display: block; height: 6px; margin: 5px 0 4px; border-radius: 99px; background: var(--_button); overflow: hidden; }
    .fill { display: block; height: 100%; background: var(--_a); transform-origin: left; }
    .under { display: block; font-size: 12px; }
    .warn .value { color: var(--_light); }
    .warn .fill { background: var(--_light); }
    .alert .value { color: var(--_warning); }
    .alert .fill { background: var(--_warning); }
    .away { opacity: 0.55; }
    .none { min-height: 32px; }
    .more { width: 100%; min-height: 44px; margin-top: 8px; border-radius: var(--_button-radius); background: var(--_button); text-align: center; font-size: 14px; }
  `];
}

/** The card's own gestures go for every row. */
const pick = ({ tap_action, hold_action, double_tap_action }: BatteryConfig) =>
  ({ ...(tap_action ? { tap_action } : {}), hold_action, double_tap_action });
