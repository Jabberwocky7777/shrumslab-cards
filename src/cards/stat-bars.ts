import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { cssColor } from '../lib/color.ts';
import { formatNumber, formatState, isUnavailable, nameOf } from '../lib/format.ts';
import { loadDays, msToMidnight, toBars, type DayBar } from '../lib/stats.ts';
import type { Hass, StatBarsConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';

const REFRESH_MS = 15 * 60_000;

export class StatBarsCard extends ShrumCard<StatBarsConfig> {
  static override kind = 'stat-bars' as const;
  static override properties: PropertyDeclarations = { values: { state: true }, failed: { state: true } };

  declare private values?: Map<string, number>;
  declare private failed: boolean;
  private loadedAt = -Infinity;
  private loadedFor = '';
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    this.failed = false;
  }

  static getStubConfig(hass: Hass) {
    const number = (id: string) => hass.states[id]?.state !== '' && Number.isFinite(Number(hass.states[id]?.state));
    const counts = (id: string) => number(id) && ['total', 'total_increasing'].includes(hass.states[id]?.attributes.state_class);
    const measured = (id: string) => number(id) && Boolean(hass.states[id]?.attributes.state_class);
    const [counter] = firstEntities(hass, ['sensor'], 1, counts);
    const entity = counter ?? firstEntities(hass, ['sensor'], 1, measured)[0] ?? firstEntities(hass, ['sensor'], 1, number)[0] ?? '';
    return { entity, days: 7, stat_type: counter ? 'change' : 'max' };
  }

  protected override entityIds(): string[] {
    const c = this.config;
    return [c?.entity, c?.status_entity, c?.secondary_entity].filter(Boolean) as string[];
  }

  private get days(): number { return Math.round(Number(this.config?.days)) || 7; }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  override setConfig(config: StatBarsConfig): void {
    super.setConfig(config);
    void this.load();
  }

  protected override hassChanged(_hass: Hass, old?: Hass): void { if (!old) void this.load(); }

  /** Reads the history when the entity or the options are new, every 15 minutes, and at midnight. */
  private async load(midnight = false): Promise<void> {
    const { hass, config } = this;
    if (!this.isConnected || !hass || !config?.entity) return;
    const type = config.stat_type ?? 'max';
    const wanted = [config.entity, type, this.days].join();
    const now = Date.now();
    if (wanted !== this.loadedFor) this.values = undefined;
    else if (!midnight && now - this.loadedAt < REFRESH_MS) {
      this.schedule();
      return;
    }
    this.loadedFor = wanted;
    this.loadedAt = now;
    this.schedule();
    try {
      const values = await loadDays(hass, config.entity, type, this.days, now);
      if (this.loadedFor !== wanted) return; // the options changed meanwhile
      this.values = values;
      this.failed = false;
    } catch (err) {
      if (this.loadedFor === wanted) this.failed = true;
      this.log('history failed', err);
    }
  }

  private schedule() {
    clearTimeout(this.timer);
    const now = Date.now();
    const midnight = msToMidnight(now, this.hass?.config?.time_zone) + 2000;
    const refresh = Math.max(1000, this.loadedAt + REFRESH_MS - now);
    this.timer = setTimeout(() => void this.load(midnight <= refresh), Math.min(midnight, refresh));
  }

  private renderBars(hass: Hass, config: StatBarsConfig, current: number | null) {
    if (!this.values && !this.failed) return html`<span class="chart"></span>`;
    const bars = toBars(this.values ?? new Map(), {
      now: Date.now(), days: this.days, zone: hass.config?.time_zone, goal: Number(config.goal) || undefined, type: config.stat_type ?? 'max', current,
    });
    if (!bars.some((b) => b.value !== null)) return html`<span class="chart empty muted">${t('no_history')}</span>`;
    const weekday = new Intl.DateTimeFormat(hass.locale?.language ?? hass.language, { weekday: this.days > 10 ? 'narrow' : 'short', timeZone: 'UTC' });
    const label = (b: DayBar) => weekday.format(new Date(`${b.key}T12:00:00Z`));
    const text = (b: DayBar) => (b.value === null ? t('no_data') : formatNumber(b.value, hass));
    return html`<span class="chart" role="img" aria-label=${bars.map((b) => `${label(b)} ${text(b)}`).join(', ')}>
      ${bars.map((b) => html`<span class="day ${b.today ? 'today' : ''}" title="${label(b)}: ${text(b)}">
        <span class="space"><span class="bar ${b.overGoal && config.highlight_goal !== false ? 'over' : ''}" style="height: ${b.value === null ? 0 : Math.max(3, b.height * 100)}%"></span></span>
        <span class="label">${this.days > 16 && !b.today ? ' ' : label(b)}</span></span>`)}
    </span>`;
  }

  protected override renderCard(hass: Hass, config: StatBarsConfig): TemplateResult {
    if (!config.entity) return this.hint('pick_sensor');
    const entity = hass.states[config.entity];
    const away = isUnavailable(entity);
    const value = away || entity!.state === '' ? NaN : Number(entity!.state);
    const current = Number.isFinite(value) ? value : null;
    const goal = Number(config.goal) || 0;
    const unit = entity?.attributes.unit_of_measurement;
    const second = config.secondary_entity ? hass.states[config.secondary_entity] : undefined;
    const goalColor = cssColor(config.goal_color);
    const over = goal > 0 && current !== null && current >= goal && config.highlight_goal !== false;
    return html`<ha-card style=${goalColor ? `--_goal: ${goalColor}` : ''}><button class="all" ${gestures({ entity: config.entity, hass, actions: config })}>
      <span class="head"><span class="name ellipsis">${config.name || nameOf(entity, config.entity)}</span>
        ${config.status_entity ? html`<span class="status ellipsis muted">${formatState(hass.states[config.status_entity], hass)}</span>` : nothing}</span>
      <span class="number">${away ? html`<span class="muted away">${t('unavailable')}</span>`
        : html`<b>${current === null ? formatState(entity, hass) : formatNumber(current, hass)}</b>${unit && current !== null ? html`<span class="unit muted">${unit}</span>` : nothing}`}
        ${goal ? html`<span class="goal muted">${t('goal')} ${formatNumber(goal, hass)}</span>` : nothing}</span>
      ${goal ? html`<span class="rail"><span class="fill ${over ? 'over' : ''}" style="transform: scaleX(${Math.min(1, Math.max(0, (current ?? 0) / goal))})"></span></span>` : nothing}
      ${config.secondary_entity ? html`<span class="second muted ellipsis">${config.secondary_name || nameOf(second, config.secondary_entity)} <span>${formatState(second, hass)}</span></span>` : nothing}
      ${this.renderBars(hass, config, current)}
    </button></ha-card>`;
  }

  override getCardSize(): number { return 4; }
  getGridOptions() { return { columns: 6, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    :host { --_a: var(--_accent, var(--_stat)); }
    .all { display: block; width: 100%; padding: 16px; }
    .all:active { transform: none; }
    .head, .number { display: flex; align-items: baseline; gap: 8px; }
    .head { justify-content: space-between; }
    .name { font-weight: 600; }
    .status { font-size: 13px; }
    .number { margin-top: 4px; }
    .number b { font-size: 36px; line-height: 1.15; font-weight: 700; font-variant-numeric: tabular-nums; }
    .away { font-size: 20px; line-height: 41px; }
    .goal { margin-left: auto; font-size: 13px; white-space: nowrap; }
    .rail { display: block; height: 8px; margin-top: 8px; border-radius: 99px; background: var(--_button); overflow: hidden; }
    .fill { display: block; height: 100%; background: var(--_a); transform-origin: left; }
    .second { display: block; margin-top: 8px; font-size: 13px; }
    .second span { color: var(--_text); }
    .chart { display: flex; gap: 6px; height: 96px; margin-top: 14px; }
    .empty { align-items: center; justify-content: center; }
    .day { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; text-align: center; font-size: 12px; color: var(--_muted); white-space: nowrap; }
    .space { flex: 1; position: relative; margin-bottom: 6px; }
    .bar { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 6px; background: var(--_muted); opacity: 0.45; }
    .today .bar { background: var(--_a); opacity: 1; }
    .today { color: var(--_text); font-weight: 600; }
    .fill.over, .bar.over { background: var(--_goal, var(--_music)); }
    .bar.over { opacity: 0.65; }
    .today .bar.over { background: var(--_goal, var(--_music)); opacity: 1; }
  `];
}
