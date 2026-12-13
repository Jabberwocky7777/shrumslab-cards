import { css, html, nothing, svg, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { errorOf, needsAttention, nextCycle, phaseOf, progressOf, timeLeft, type Cycle, type Phase } from '../lib/appliance.ts';
import { conditionEntities } from '../lib/conditions.ts';
import { formatState, isUnavailable, nameOf } from '../lib/format.ts';
import { formatLeft } from '../lib/time.ts';
import type { ApplianceCardConfig, ApplianceConfig, Hass } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

const R = 30;
const ROUND = 2 * Math.PI * R;

interface Look { phase: Phase; left?: number; progress?: number; attention: boolean; error?: string; quiet: boolean }

export class ApplianceCard extends ShrumCard<ApplianceCardConfig> {
  static override kind = 'appliance' as const;
  readonly connectedWhileHidden = true;
  private cycles: (Cycle | undefined)[] = [];
  protected clock = new Clock(this, () => this.cycles.some((c) => c && !c.over));

  static getStubConfig(hass: Hass) {
    const named = /wash|dryer|dish|laundry/;
    const [entity] = [
      ...firstEntities(hass, ['sensor', 'binary_sensor'], 1, (id) => named.test(id) && !isUnavailable(hass.states[id])),
      ...firstEntities(hass, ['binary_sensor'], 1, (id) => hass.states[id]?.attributes.device_class === 'running'),
      ...firstEntities(hass, ['binary_sensor', 'switch', 'sensor'], 1),
    ];
    return { appliances: entity ? [{ status_entity: entity }] : [] };
  }

  override setConfig(config: ApplianceCardConfig): void {
    super.setConfig(config);
    this.cycles = [];
    this.follow();
  }

  protected override entityIds(): string[] {
    return (this.config?.appliances ?? []).flatMap((a) => [
      a.status_entity, a.remaining_entity, a.end_time_entity, a.progress_entity, a.needs_attention_entity, a.error_entity,
      ...conditionEntities(a.running_when), ...conditionEntities(a.done_when),
    ]).filter(Boolean) as string[];
  }

  /** Every change counts for the cycle, also the ones that are not drawn. */
  protected override hassChanged(): void { this.follow(); }

  private follow() {
    const { hass, config } = this;
    if (!hass || !config) return;
    const now = Date.now();
    this.cycles = (config.appliances ?? []).map((a, i) =>
      nextCycle(this.cycles[i], phaseOf(hass, a), timeLeft(hass, a, now), hass.states[a.status_entity ?? ''], now));
  }

  private look(hass: Hass, a: ApplianceConfig, i: number): Look {
    const phase = phaseOf(hass, a);
    const busy = phase === 'running' || phase === 'paused';
    const left = busy ? timeLeft(hass, a, Date.now()) : undefined;
    const attention = needsAttention(hass, a);
    const error = errorOf(hass, a, this.cycles[i]);
    return { phase, left, attention, error, progress: busy ? progressOf(hass, a, this.cycles[i], left) : undefined, quiet: !busy && phase !== 'done' && !attention && !error };
  }

  private details(a: ApplianceConfig, hass: Hass) {
    return gestures({ entity: a.status_entity, hass, actions: { ...a, tap_action: a.tap_action ?? { action: a.status_entity ? 'more-info' : 'none' } } });
  }

  private renderDisc(config: ApplianceCardConfig, icon: string, look: Look) {
    const full = config.progress === 'bar' ? undefined : look.phase === 'done' ? 1 : look.progress;
    return html`<span class="disc">${full === undefined ? nothing : svg`<svg viewBox="0 0 68 68" aria-hidden="true">
      <circle class="track" cx="34" cy="34" r=${R}></circle>
      <circle class="value" cx="34" cy="34" r=${R} stroke-dasharray="${full * ROUND} ${ROUND}" transform="rotate(-90 34 34)"></circle></svg>`}<ha-icon icon=${icon}></ha-icon></span>`;
  }

  private renderAppliance(hass: Hass, config: ApplianceCardConfig, a: ApplianceConfig, look: Look) {
    const entity = a.status_entity ? hass.states[a.status_entity] : undefined;
    const name = a.name || nameOf(entity, a.status_entity);
    const icon = a.icon || entity?.attributes.icon || 'mdi:washing-machine';
    // a plain on/off sensor has nothing better to say than "Running"
    const own = entity && !['on', 'off'].includes(entity.state) && look.phase !== 'unavailable' ? formatState(entity, hass) : undefined;
    const status = own ?? t(look.phase);
    if (look.quiet) {
      return html`<button class="quiet" ${this.details(a, hass)}><ha-icon icon=${icon}></ha-icon><span class="ellipsis">${name}</span><span class="muted ellipsis">${status}</span></button>`;
    }
    const percent = look.progress === undefined ? undefined : Math.round(look.progress * 100);
    return html`<div class="appliance ${look.phase} ${look.error ? 'error' : ''}">
      <button class="main" ${this.details(a, hass)}>
        ${this.renderDisc(config, icon, look)}
        <span class="text"><span class="name ellipsis">${name}</span>
          ${look.left !== undefined ? html`<span class="left">${say('time_left', { time: formatLeft(look.left) })}</span>` : nothing}
          <span class="status muted ellipsis">${status}${percent === undefined ? nothing : ` · ${percent}%`}</span></span>
      </button>
      ${config.progress === 'bar' && look.progress !== undefined ? html`<span class="rail"><span class="fill" style="transform: scaleX(${look.progress})"></span></span>` : nothing}
      ${look.error ? html`<div class="badge alert"><ha-icon icon="mdi:alert-circle"></ha-icon><span>${look.error}</span></div>` : nothing}
      ${look.attention ? html`<div class="badge"><ha-icon icon="mdi:tray-arrow-up"></ha-icon><span>${a.attention_text || t('needs_emptying')}</span>
        ${a.clear_action ? html`<button class="clear" aria-label="${t('clear')}: ${name}" ${gestures({ hass, actions: { tap_action: a.clear_action } })}>${t('clear')}</button>` : nothing}</div>` : nothing}
    </div>`;
  }

  protected override renderCard(hass: Hass, config: ApplianceCardConfig): TemplateResult | typeof nothing {
    const all = config.appliances ?? [];
    const shown = all.map((a, i) => ({ a, look: this.look(hass, a, i) })).filter(({ look }) => !(config.hide_when_idle && look.quiet && !this.onShow));
    this.setHidden(all.length > 0 && !shown.length);
    if (!all.length) return this.hint('no_appliances');
    if (!shown.length) return nothing;
    const part = (quiet: boolean, look: string) => {
      const some = shown.filter((s) => s.look.quiet === quiet);
      return some.length ? html`<div class=${look}>${some.map((s) => this.renderAppliance(hass, config, s.a, s.look))}</div>` : nothing;
    };
    return html`<ha-card>${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}${part(false, 'grid')}${part(true, 'rest')}</ha-card>`;
  }

  override getCardSize(): number { return this.hidden ? 0 : 3; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    :host { --_a: var(--_accent, var(--_stat)); }
    ha-card { padding: 14px; }
    .title { margin-bottom: 10px; font-weight: 600; font-size: 17px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }
    .appliance { min-width: 0; }
    .main { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 68px; }
    .disc { position: relative; flex: none; display: flex; align-items: center; justify-content: center; width: 68px; height: 68px; border-radius: 50%; background: var(--_button); --mdc-icon-size: 28px; }
    svg { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
    circle { fill: none; stroke-width: 6; }
    .track { stroke: var(--_button); }
    .value { stroke: var(--_a); }
    .done .value { stroke: var(--_music); }
    .done .disc { color: var(--_music); }
    .error .value { stroke: var(--_warning); }
    .error .disc { color: var(--_warning); }
    .text, .name, .left, .status { display: block; min-width: 0; }
    .name { font-weight: 600; }
    .left { font-size: 20px; font-weight: 700; line-height: 1.25; font-variant-numeric: tabular-nums; }
    .status { font-size: 13px; }
    .rail { display: block; height: 8px; margin-top: 10px; border-radius: 99px; background: var(--_button); overflow: hidden; }
    .fill { display: block; height: 100%; background: var(--_a); transform-origin: left; }
    .error .fill { background: var(--_warning); }
    .badge { display: flex; align-items: center; gap: 8px; min-height: 44px; margin-top: 10px; padding-left: 12px; border-radius: var(--_button-radius); background: var(--_button); color: var(--_light); font-size: 14px; --mdc-icon-size: 20px; }
    .badge ha-icon { flex: none; }
    .badge > span { flex: 1; min-width: 0; padding: 6px 12px 6px 0; overflow-wrap: anywhere; }
    .alert { background: var(--_warning-bg); color: var(--_warning); }
    .clear { flex: none; min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); color: var(--_text); }
    .grid + .rest { margin-top: 8px; }
    .quiet { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 0 4px; --mdc-icon-size: 22px; }
    .quiet ha-icon { flex: none; color: var(--_muted); }
    .quiet .muted { margin-left: auto; font-size: 13px; }
  `];
}
