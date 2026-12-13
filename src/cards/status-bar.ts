import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { chipEntities, chipStyles, renderChip } from '../base/chips.ts';
import { Clock } from '../base/clock.ts';
import { tokens } from '../base/styles.ts';
import { clockParts, clockZone, formatDate, isUnavailable, uses12Hour } from '../lib/format.ts';
import type { Hass, StatusBarConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';

export class StatusBarCard extends ShrumCard<StatusBarConfig> {
  static override kind = 'status-bar' as const;
  protected clock = new Clock(this);

  static getStubConfig(hass: Hass) {
    const [weather] = firstEntities(hass, ['weather'], 1);
    const chips = firstEntities(hass, ['lock', 'binary_sensor', 'person'], 2, (id) => !isUnavailable(hass.states[id]))
      .map((entity) => ({ entity, text: '{name}: {state}' }));
    return { ...(weather ? { weather } : {}), chips };
  }

  protected override entityIds(): string[] {
    const c = this.config;
    return [...(c?.weather ? [c.weather] : []), ...chipEntities(c?.chips)];
  }

  private renderWeather(hass: Hass, config: StatusBarConfig) {
    if (!config.weather) return nothing;
    const entity = hass.states[config.weather];
    const temperature = entity?.attributes.temperature ?? (Number.isFinite(Number(entity?.state)) ? entity?.state : undefined);
    if (isUnavailable(entity) || temperature === undefined || temperature === '') return nothing;
    return html`<span class="weather muted ellipsis">${Math.round(Number(temperature))}° ${config.weather_text ?? t('outside')}</span>`;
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
      <div class="chips">${(config.chips ?? []).map((chip) => renderChip(hass, chip))}</div>
    </div>`;
  }

  override getCardSize(): number { return 1; }
  getGridOptions() { return { columns: 'full', rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, chipStyles, css`
    .bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 16px; min-height: 40px; padding: 0 4px; }
    .left { display: flex; align-items: baseline; gap: 12px; min-width: 0; }
    .clock { font-size: 24px; font-weight: 700; line-height: 40px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .clock small { margin-left: 4px; font-size: 13px; font-weight: 600; color: var(--_muted); }
    .date, .weather { font-size: 15px; }
    .chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; min-width: 0; margin-left: auto; }
  `];
}
