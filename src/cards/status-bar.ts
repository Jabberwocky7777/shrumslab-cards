import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { conditionEntities, isEmptyCondition, matches } from '../lib/conditions.ts';
import { clockParts, clockZone, fillTemplate, formatDate, isUnavailable, msToNextMinute, nameOf, uses12Hour } from '../lib/format.ts';
import type { ChipConfig, Hass, StatusBarConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';

export class StatusBarCard extends ShrumCard<StatusBarConfig> {
  static override kind = 'status-bar' as const;
  private timer?: ReturnType<typeof setTimeout>;

  static getStubConfig(hass: Hass) {
    const [weather] = firstEntities(hass, ['weather'], 1);
    const chips = firstEntities(hass, ['lock', 'binary_sensor', 'person'], 2, (id) => !isUnavailable(hass.states[id]))
      .map((entity) => ({ entity, text: '{name}: {state}' }));
    return { ...(weather ? { weather } : {}), chips };
  }

  protected override entityIds(): string[] {
    const c = this.config;
    return [c?.weather, ...(c?.chips ?? []).flatMap((chip) => [chip.entity, ...conditionEntities(chip.show_when), ...conditionEntities(chip.warn_when), ...conditionEntities(chip.highlight_when)])]
      .filter(Boolean) as string[];
  }

  private awake = () => { if (!document.hidden) { this.requestUpdate(); this.tick(); } };

  /** One timer, at the start of the next minute. */
  private tick() {
    clearTimeout(this.timer);
    if (this.isConnected) this.timer = setTimeout(() => { this.requestUpdate(); this.tick(); }, msToNextMinute(Date.now()) + 20);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this.awake); // timers stop while a tablet sleeps
    this.tick();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this.awake);
    clearTimeout(this.timer);
  }

  private renderWeather(hass: Hass, config: StatusBarConfig) {
    if (!config.weather) return nothing;
    const entity = hass.states[config.weather];
    const temperature = entity?.attributes.temperature ?? (Number.isFinite(Number(entity?.state)) ? entity?.state : undefined);
    if (isUnavailable(entity) || temperature === undefined || temperature === '') return nothing;
    return html`<span class="weather muted ellipsis">${Math.round(Number(temperature))}° ${config.weather_text ?? t('outside')}</span>`;
  }

  private renderChip(hass: Hass, chip: ChipConfig) {
    if (!isEmptyCondition(chip.show_when) && !matches(chip.show_when, hass, chip.entity)) return nothing;
    const entity = chip.entity ? hass.states[chip.entity] : undefined;
    const warn = matches(chip.warn_when, hass, chip.entity);
    const highlight = !warn && matches(chip.highlight_when, hass, chip.entity);
    const name = chip.name || nameOf(entity, chip.entity);
    const text = chip.entity && !entity ? `${name}: ${t('unavailable')}`
      : fillTemplate(chip.text ?? (chip.entity ? (chip.name ? '{name}: {state}' : '{state}') : chip.name ?? ''), entity, hass, name);
    // an icon on its own still needs a name for screen readers
    return html`<button class="chip ${warn ? 'warn' : highlight ? 'highlight' : ''}" aria-label=${text || name}
      ${gestures({ entity: chip.entity, hass, actions: { ...chip, tap_action: chip.tap_action ?? { action: chip.entity ? 'more-info' : 'none' } } })}>
      ${chip.icon ? html`<ha-icon icon=${chip.icon}></ha-icon>` : nothing}${text ? html`<span class="ellipsis">${text}</span>` : nothing}</button>`;
  }

  protected override renderCard(hass: Hass, config: StatusBarConfig): TemplateResult {
    const now = new Date();
    const zone = clockZone(hass);
    const { time, ampm } = clockParts(now, uses12Hour(config.time_format, hass), zone);
    return html`<div class="bar">
      <div class="left">
        ${config.show_clock !== false ? html`<span class="clock">${time}${ampm && config.show_ampm !== false ? html`<small>${ampm}</small>` : nothing}</span>` : nothing}
        ${config.show_date !== false ? html`<span class="date ellipsis">${formatDate(now, hass, zone)}</span>` : nothing}
        ${this.renderWeather(hass, config)}
      </div>
      <div class="chips">${(config.chips ?? []).map((chip) => this.renderChip(hass, chip))}</div>
    </div>`;
  }

  override getCardSize(): number { return 1; }
  getGridOptions() { return { columns: 'full', rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 16px; min-height: 40px; padding: 0 4px; }
    .left { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
    .clock { font-size: 24px; font-weight: 700; line-height: 40px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .clock small { margin-left: 4px; font-size: 13px; font-weight: 600; color: var(--_muted); }
    .date, .weather { font-size: 15px; }
    .chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 0; margin-left: auto; }
    .chip { position: relative; display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 34px; padding: 0 12px; border-radius: 99px; background: var(--_button); color: var(--_muted); font-size: 14px; --mdc-icon-size: 18px; }
    /* the chip is slim, its touch target is not */
    .chip::after { content: ''; position: absolute; top: -5px; right: 0; bottom: -5px; left: 0; }
    .warn { background: var(--_warning-bg); color: var(--_warning); }
    .highlight { background: var(--_accent, var(--_music)); color: var(--_on-accent); }
  `];
}
