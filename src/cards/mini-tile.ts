import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { conditionEntities, matches } from '../lib/conditions.ts';
import { formatNumber, formatState, isUnavailable, nameOf } from '../lib/format.ts';
import { clamp } from '../lib/media.ts';
import { miniTileActions, miniTileMode } from '../lib/mini-tile.ts';
import type { Hass, HassEntity, MiniTileConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';
import { iconFor } from './tile-grid.ts';

export class MiniTileCard extends ShrumCard<MiniTileConfig> {
  static override kind = 'mini-tile' as const;
  static override properties: PropertyDeclarations = { target: { state: true } };

  declare private target?: number; // set with the buttons, until the thermostat reports it
  private sendTimer?: ReturnType<typeof setTimeout>;
  private settleTimer?: ReturnType<typeof setTimeout>;

  static getStubConfig(hass: Hass) {
    const [entity] = firstEntities(hass, ['climate', 'scene', 'script', 'sensor'], 1, (id) => hass.states[id]?.state !== 'unavailable');
    return { entity: entity ?? '' };
  }

  protected override entityIds(): string[] {
    return [...(this.config?.entity ? [this.config.entity] : []), ...conditionEntities(this.config?.active_when)];
  }

  protected override hassChanged(hass: Hass): void {
    if (this.target !== undefined && hass.states[this.config?.entity ?? '']?.attributes.temperature === this.target) this.target = undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.sendTimer);
    clearTimeout(this.settleTimer);
    this.target = undefined;
  }

  private nudge(entity: HassEntity, direction: number) {
    const a = entity.attributes;
    const step = Number(a.target_temp_step) || 0.5;
    const next = Number(this.target ?? a.temperature) + direction * step;
    this.target = clamp(Math.round(next * 100) / 100, Number(a.min_temp ?? -Infinity), Number(a.max_temp ?? Infinity));
    clearTimeout(this.sendTimer);
    clearTimeout(this.settleTimer);
    // several quick taps make one call
    this.sendTimer = setTimeout(() => {
      void this.hass?.callService('climate', 'set_temperature', { entity_id: entity.entity_id, temperature: this.target });
      this.settleTimer = setTimeout(() => { this.target = undefined; }, 5000);
    }, 600);
  }

  private renderClimate(hass: Hass, config: MiniTileConfig, entity: HassEntity) {
    const a = entity.attributes;
    const degrees = (v: unknown) => `${formatNumber(Number(v), hass, 1)}°`;
    const current = a.current_temperature;
    const target = this.target ?? a.temperature;
    const range = entity.state === 'off' ? formatState(entity, hass)
      : target !== undefined && target !== null ? degrees(target)
        : a.target_temp_low != null && a.target_temp_high != null ? `${degrees(a.target_temp_low)}–${degrees(a.target_temp_high)}` : formatState(entity, hass);
    const buttons = config.show_buttons && entity.state !== 'off' && target !== undefined && target !== null;
    return html`<button class="main" ${gestures({ entity: config.entity, hass, actions: miniTileActions(config) })}>
        <span class="temperature">${current == null ? '–' : degrees(current)}${a.current_humidity != null ? html`<small>${Math.round(a.current_humidity)}%</small>` : nothing}</span>
        <span class="sub ellipsis">${config.name || nameOf(entity, config.entity)} · ${range}</span>
      </button>
      ${buttons ? html`<button class="nudge" aria-label=${t('cooler')} @click=${() => this.nudge(entity, -1)}><ha-icon icon="mdi:minus"></ha-icon></button>
        <button class="nudge" aria-label=${t('warmer')} @click=${() => this.nudge(entity, 1)}><ha-icon icon="mdi:plus"></ha-icon></button>` : nothing}`;
  }

  protected override renderCard(hass: Hass, config: MiniTileConfig): TemplateResult {
    if (!config.entity && !config.name && !config.icon) return this.hint('pick_entity');
    const mode = miniTileMode(config);
    const entity = config.entity ? hass.states[config.entity] : undefined;
    const away = Boolean(config.entity) && (!entity || entity.state === 'unavailable' || (mode === 'climate' && isUnavailable(entity)));
    if (mode === 'climate' && entity && !away) return html`<ha-card>${this.renderClimate(hass, config, entity)}</ha-card>`;
    const active = matches(config.active_when, hass, config.entity);
    const name = (active && config.active_name) || config.name || nameOf(entity, config.entity);
    const sub = away ? t('unavailable') : mode === 'generic' ? formatState(entity, hass) : '';
    return html`<ha-card class="${active ? 'active' : ''} ${away ? 'away' : ''}">
      <button class="main row" ${gestures({ entity: config.entity, hass, actions: miniTileActions(config) })}>
        <ha-icon icon=${config.icon || (config.entity ? iconFor(hass, config.entity) : 'mdi:gesture-tap')}></ha-icon>
        <span class="text"><span class="name">${name}</span>${sub ? html`<span class="sub ellipsis">${sub}</span>` : nothing}</span>
      </button></ha-card>`;
  }

  override getCardSize(): number { return 1; }
  getGridOptions() { return { columns: 6, rows: 'auto', min_columns: 3 }; }

  static override styles = [tokens, css`
    ha-card { display: flex; align-items: center; height: 64px; border-radius: 16px; }
    .main { flex: 1; min-width: 0; height: 100%; padding: 0 14px; }
    .row { display: flex; align-items: center; gap: 12px; --mdc-icon-size: 24px; }
    .row ha-icon { flex: none; color: var(--_muted); }
    .text { min-width: 0; }
    .name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-weight: 500; line-height: 1.2; }
    .temperature { display: block; font-size: 24px; font-weight: 700; line-height: 1.15; font-variant-numeric: tabular-nums; }
    .temperature small { margin-left: 8px; font-size: 14px; font-weight: 500; color: var(--_muted); }
    .sub { display: block; font-size: 13px; color: var(--_muted); }
    .nudge { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin-right: 8px; border-radius: 12px; background: var(--_button); --mdc-icon-size: 20px; }
    .active { background: var(--_accent, var(--_music)); color: var(--_on-accent); }
    .active ha-icon, .active .sub { color: inherit; }
    .away { opacity: 0.55; }
  `];
}
