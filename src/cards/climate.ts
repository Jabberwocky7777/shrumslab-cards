import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { Pending } from '../base/pending.ts';
import { tokens } from '../base/styles.ts';
import { climateView, modeCall, nudgeEnd, temperatureData, type ClimateView, type End } from '../lib/climate.ts';
import { domainOf } from '../lib/actions.ts';
import { conditionEntities, matches } from '../lib/conditions.ts';
import { formatNumber, nameOf, words } from '../lib/format.ts';
import type { ClimateConfig, Hass, HassEntity, ThermostatConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';

const MODE_ICONS: Record<string, string> = {
  off: 'mdi:power', heat: 'mdi:fire', cool: 'mdi:snowflake', heat_cool: 'mdi:sun-snowflake-variant', auto: 'mdi:thermostat-auto', dry: 'mdi:water-percent', fan_only: 'mdi:fan',
};
/** What the colour says: warm, cool or nothing. */
const CUE: Record<string, string> = { heating: 'heating', preheating: 'heating', cooling: 'cooling', drying: 'cooling', fan: 'cooling' };

export class ClimateCard extends ShrumCard<ClimateConfig> {
  static override kind = 'climate' as const;
  private targets = new Map<string, Pending>();

  static getStubConfig(hass: Hass) {
    return { thermostats: firstEntities(hass, ['climate', 'water_heater'], 3).map((entity) => ({ entity })) };
  }

  protected override entityIds(): string[] {
    return (this.config?.thermostats ?? []).flatMap((c) => [...(c.entity ? [c.entity] : []), ...conditionEntities(c.fan_active_when)]);
  }

  protected override hassChanged(hass: Hass): void {
    for (const [key, target] of this.targets) {
      const [id, end] = key.split('|');
      target.report(hass.states[id]?.attributes[end]);
    }
  }

  private target(id: string, end: End): Pending {
    const key = `${id}|${end}`;
    let target = this.targets.get(key);
    if (!target) {
      target = new Pending(this);
      this.targets.set(key, target);
    }
    return target;
  }

  /** What the user just chose, else what the thermostat says. */
  private now = (entity: HassEntity) => (end: End): number => this.target(entity.entity_id, end).value ?? Number(entity.attributes[end]);

  private nudge(entity: HassEntity, end: End, direction: number) {
    const id = entity.entity_id;
    this.target(id, end).set(nudgeEnd(entity, end, direction, this.now(entity)), () => {
      const latest = this.hass?.states[id] ?? entity;
      void this.hass?.callService(domainOf(id), 'set_temperature', temperatureData(latest, end, this.now(latest)));
    });
  }

  private renderEnd(hass: Hass, entity: HassEntity, name: string, end: End) {
    const label = end === 'temperature' ? '' : t(end === 'target_temp_low' ? 'heat_to' : 'cool_to');
    const button = (icon: string, word: string, by: number) =>
      html`<button class="nudge" aria-label="${name} ${label} ${t(word)}" @click=${() => this.nudge(entity, end, by)}><ha-icon icon=${icon}></ha-icon></button>`;
    return html`<div class="end ${end}">${button('mdi:minus', 'cooler', -1)}
      <span class="target">${label ? html`<small>${label}</small>` : nothing}<b>${formatNumber(this.now(entity)(end), hass, 1)}°</b></span>${button('mdi:plus', 'warmer', 1)}</div>`;
  }

  private renderModes(hass: Hass, entity: HassEntity, name: string, view: ClimateView) {
    if (view.modes.length < 2) return nothing;
    return html`<div class="modes" role="group" aria-label="${name} ${t('mode')}">${view.modes.map((mode) => html`<button class="mode ${mode === entity.state ? 'on' : ''}" aria-pressed=${mode === entity.state}
      @click=${() => { if (mode !== entity.state) void hass.callService(...modeCall(entity, mode)); }}>
      <ha-icon icon=${MODE_ICONS[mode] ?? 'mdi:thermostat'}></ha-icon><span>${hass.formatEntityState?.(entity, mode) ?? words(mode)}</span></button>`)}</div>`;
  }

  private renderThermostat(hass: Hass, config: ClimateConfig, row: ThermostatConfig) {
    const entity = row.entity ? hass.states[row.entity] : undefined;
    const view = climateView(entity);
    const name = row.name || nameOf(entity, row.entity);
    const action = view.action ? words(view.action) : '';
    const mode = entity && !view.away ? hass.formatEntityState?.(entity) ?? words(entity.state) : t('unavailable');
    const fan = matches(row.fan_active_when, hass, row.entity);
    return html`<div class="row ${CUE[view.action ?? ''] ?? 'idle'} ${view.away ? 'away' : ''}">
      <div class="top">
        <button class="main" ${gestures({ entity: row.entity, hass, actions: { ...row, tap_action: row.tap_action ?? { action: row.entity ? 'more-info' : 'none' } } })}>
          <span class="current">${view.current === undefined ? '–' : `${formatNumber(view.current, hass, 1)}°`}</span>
          <span class="text"><span class="name ellipsis">${name}</span>
            <span class="sub ellipsis"><span class="cue">${[mode, action].filter(Boolean).join(' · ')}</span>${view.humidity === undefined ? nothing : html`<span class="muted"> · ${Math.round(view.humidity)}%</span>`}</span></span>
        </button>
        ${row.fan_action ? html`<button class="fan ${fan ? 'on' : ''}" aria-pressed=${fan} aria-label="${name} ${t('fan')}" ${gestures({ hass, actions: { tap_action: row.fan_action } })}><ha-icon icon="mdi:fan"></ha-icon></button>` : nothing}
        ${entity && view.ends.length ? html`<div class="ends">${view.ends.map((end) => this.renderEnd(hass, entity, name, end))}</div>` : nothing}
      </div>
      ${config.show_modes && entity ? this.renderModes(hass, entity, name, view) : nothing}
    </div>`;
  }

  protected override renderCard(hass: Hass, config: ClimateConfig): TemplateResult {
    const { thermostats = [] } = config;
    if (!thermostats.length) return this.hint('no_thermostats');
    return html`<ha-card>${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}
      ${thermostats.map((row) => this.renderThermostat(hass, config, row))}</ha-card>`;
  }

  override getCardSize(): number { return 1 + (this.config?.thermostats?.length ?? 1) * (this.config?.show_modes ? 2 : 1.3); }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    ha-card { padding: 14px; }
    .title { margin-bottom: 8px; font-weight: 600; font-size: 17px; }
    .row + .row { margin-top: 12px; }
    .top { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .main { flex: 1 1 170px; display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 52px; }
    .current { flex: none; min-width: 58px; font-size: 26px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .text { flex: 1; min-width: 0; }
    .name, .sub { display: block; }
    .name { font-weight: 500; }
    .sub { font-size: 13px; }
    .cue { color: var(--_muted); }
    .heating .cue, .heating .current { color: var(--_light); }
    .cooling .cue, .cooling .current { color: var(--_stat); }
    .ends { display: flex; flex-wrap: wrap; gap: 8px; }
    .end { display: flex; align-items: center; border-radius: var(--_button-radius); background: var(--_button); }
    .nudge { display: flex; align-items: center; justify-content: center; width: 44px; height: 48px; --mdc-icon-size: 20px; }
    .target { min-width: 42px; text-align: center; font-variant-numeric: tabular-nums; }
    .target small { display: block; font-size: 11px; line-height: 1.1; color: var(--_muted); }
    .target_temp_low small { color: var(--_light); }
    .target_temp_high small { color: var(--_stat); }
    .fan { flex: none; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; border-radius: var(--_button-radius); background: var(--_button); --mdc-icon-size: 22px; }
    .modes { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .mode { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: 99px; background: var(--_button); color: var(--_muted); font-size: 13px; --mdc-icon-size: 18px; }
    .on { background: var(--_accent, var(--_music)); color: var(--_on-accent); }
    .away { opacity: 0.55; }
  `];
}
