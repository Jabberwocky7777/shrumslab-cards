import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { Pending, nudged } from '../base/pending.ts';
import { tokens } from '../base/styles.ts';
import { conditionEntities } from '../lib/conditions.ts';
import { formatNumber, formatState, isUnavailable, nameOf } from '../lib/format.ts';
import { formatTime } from '../lib/media.ts';
import { secondsOf } from '../lib/time.ts';
import type { ActionConfig, Hass, WorkoutConfig } from '../lib/types.ts';
import { SessionTimer, sessionOf, showsWorkout, type Session } from '../lib/workout.ts';
import { t } from '../strings/index.ts';

const numeric = (state: string | undefined) => (state ? Number(state) : NaN);

export class WorkoutCard extends ShrumCard<WorkoutConfig> {
  static override kind = 'workout' as const;
  readonly connectedWhileHidden = true;
  private timer = new SessionTimer();
  private target = new Pending(this);
  /** Every second, and only while it has to count the time itself. */
  protected clock = new Clock(this, () => Boolean(this.hass && this.config && !this.config.time_entity && !this.hidden && sessionOf(this.hass, this.config) === 'running'), 1000);

  static getStubConfig(hass: Hass) {
    const named = /treadmill|walking_?pad|bike|rower/;
    const find = (re: RegExp, domains: string[]) => firstEntities(hass, domains, 1, (id) => named.test(id) && re.test(id))[0];
    const status = find(/status|state|running|mode/, ['sensor', 'binary_sensor']) ?? firstEntities(hass, ['binary_sensor', 'sensor', 'switch'], 1)[0];
    const speed = find(/speed/, ['sensor']);
    const target = find(/speed/, ['number']);
    return { ...(status ? { status_entity: status } : {}), ...(speed ? { speed_entity: speed } : {}), ...(target ? { target_speed_entity: target } : {}) };
  }

  protected override entityIds(): string[] {
    const c = this.config;
    return [c?.status_entity, c?.speed_entity, c?.distance_entity, c?.steps_entity, c?.time_entity, c?.target_speed_entity,
      ...conditionEntities(c?.show_when), ...conditionEntities(c?.running_when), ...conditionEntities(c?.paused_when)].filter(Boolean) as string[];
  }

  override setConfig(config: WorkoutConfig): void {
    const before = this.config?.status_entity;
    super.setConfig(config);
    if (config.status_entity !== before) this.timer = new SessionTimer();
    this.follow();
  }

  /** Every change counts for the session time, also while the card is hidden. */
  protected override hassChanged(hass: Hass): void {
    this.follow();
    this.target.report(hass.states[this.config?.target_speed_entity ?? '']?.state);
  }

  private follow() {
    const { hass, config } = this;
    if (hass && config) this.timer.update(sessionOf(hass, config), hass.states[config.status_entity ?? ''], Date.now());
  }

  private setSpeed(value: number) {
    const id = this.config?.target_speed_entity ?? '';
    this.target.set(value, (speed) => void this.hass?.callService(id.startsWith('input_number.') ? 'input_number' : 'number', 'set_value', { entity_id: id, value: speed }));
  }

  private renderFact(hass: Hass, label: string, id?: string) {
    if (!id) return nothing;
    const entity = hass.states[id];
    return html`<button class="fact" ${gestures({ entity: id, hass })}><span class="muted">${t(label)}</span><b class="ellipsis">${isUnavailable(entity) ? '–' : formatState(entity, hass)}</b></button>`;
  }

  private renderTime(hass: Hass, config: WorkoutConfig) {
    const now = Date.now();
    const seconds = config.time_entity ? secondsOf(hass.states[config.time_entity], now) : this.timer.seconds(now);
    return html`<div class="fact time"><span class="muted">${t('session_time')}</span><b>${seconds === undefined ? '–' : formatTime(Math.abs(seconds))}</b></div>`;
  }

  private renderSpeeds(hass: Hass, config: WorkoutConfig) {
    const entity = config.target_speed_entity ? hass.states[config.target_speed_entity] : undefined;
    if (isUnavailable(entity)) return nothing;
    const a = entity!.attributes;
    const target = this.target.value ?? numeric(entity!.state);
    const min = Number(a.min ?? 0);
    const max = Number(a.max ?? Infinity);
    const step = Number(config.speed_step) || Number(a.step) || 0.1;
    const move = (by: number) => this.setSpeed(nudged(Number.isFinite(target) ? target : min, by, step, min, max));
    const presets = (config.speed_presets ?? []).map(Number).filter((n) => n >= min && n <= max);
    return html`<div class="speeds" role="group" aria-label=${t('target_speed')}>
      <button class="pill" aria-label=${t('slower')} ?disabled=${target <= min} @click=${() => move(-1)}><ha-icon icon="mdi:minus"></ha-icon></button>
      ${presets.map((n) => html`<button class="pill ${n === target ? 'on' : ''}" aria-pressed=${n === target} @click=${() => this.setSpeed(n)}>${formatNumber(n, hass, 1)}</button>`)}
      ${presets.includes(target) ? nothing : html`<span class="pill target">${Number.isFinite(target) ? formatNumber(target, hass, 1) : '–'}</span>`}
      <button class="pill" aria-label=${t('faster')} ?disabled=${target >= max} @click=${() => move(1)}><ha-icon icon="mdi:plus"></ha-icon></button>
    </div>`;
  }

  private renderButtons(hass: Hass, config: WorkoutConfig, session: Session) {
    const button = (action: ActionConfig | undefined, icon: string, label: string, shown: boolean, look = '') => (action && shown
      ? html`<button class="act ${look}" ${gestures({ hass, actions: { tap_action: action } })}><ha-icon icon=${icon}></ha-icon><span>${t(label)}</span></button>` : nothing);
    const running = session === 'running';
    const paused = session === 'paused';
    return html`<div class="acts">
      ${button(config.start_action, 'mdi:play', paused ? 'resume' : 'start', paused || session === 'idle', 'go')}
      ${button(config.pause_action, 'mdi:pause', 'pause', running)}
      ${button(config.stop_action, 'mdi:stop', 'stop', running || paused)}
      ${button(config.reconnect_action, 'mdi:connection', 'reconnect', session === 'disconnected')}
    </div>`;
  }

  protected override renderCard(hass: Hass, config: WorkoutConfig): TemplateResult | typeof nothing {
    const session = sessionOf(hass, config);
    const shown = !config.status_entity || this.onShow || showsWorkout(hass, config, session);
    this.setHidden(!shown);
    if (!shown) return nothing;
    if (!config.status_entity) return this.hint('pick_status');
    const speed = config.speed_entity ? hass.states[config.speed_entity] : undefined;
    const value = isUnavailable(speed) ? NaN : numeric(speed!.state);
    return html`<ha-card class=${session}>
      <button class="head" ${gestures({ entity: config.status_entity, hass, actions: { ...config, tap_action: config.tap_action ?? { action: 'more-info' } } })}>
        <span class="name ellipsis">${config.name || nameOf(hass.states[config.status_entity], config.status_entity)}</span>
        <span class="state">${t(session === 'running' ? 'in_session' : session)}</span></button>
      ${session === 'running' || session === 'paused' ? html`
        ${config.speed_entity ? html`<div class="speed"><b>${Number.isFinite(value) ? formatNumber(value, hass, 1) : '–'}</b><span class="muted">${speed?.attributes.unit_of_measurement ?? ''}</span></div>` : nothing}
        <div class="facts">${this.renderTime(hass, config)}${this.renderFact(hass, 'distance', config.distance_entity)}${this.renderFact(hass, 'steps', config.steps_entity)}</div>
        ${this.renderSpeeds(hass, config)}` : nothing}
      ${this.renderButtons(hass, config, session)}
    </ha-card>`;
  }

  override getCardSize(): number { return this.hidden ? 0 : 4; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    :host { --_a: var(--_accent, var(--_music)); }
    ha-card { padding: 16px; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 32px; }
    .name { font-weight: 600; font-size: 17px; }
    .state { flex: none; padding: 4px 12px; border-radius: 99px; background: var(--_button); color: var(--_muted); font-size: 13px; }
    .running .state { background: var(--_a); color: var(--_on-accent); }
    .disconnected .state { background: var(--_warning-bg); color: var(--_warning); }
    .speed { display: flex; align-items: baseline; gap: 8px; margin-top: 4px; font-size: 18px; }
    .speed b { font-size: 64px; line-height: 1.1; font-weight: 700; font-variant-numeric: tabular-nums; }
    .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 10px; margin-top: 6px; }
    .fact { display: flex; flex-direction: column; min-width: 0; min-height: 44px; font-size: 13px; }
    .fact b { max-width: 100%; }
    .fact b { font-size: 19px; font-variant-numeric: tabular-nums; }
    .speeds { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .pill { flex: 1 1 44px; display: flex; align-items: center; justify-content: center; min-height: 44px; min-width: 44px; padding: 0 8px; border-radius: 99px; background: var(--_button); font-weight: 600; font-variant-numeric: tabular-nums; --mdc-icon-size: 20px; }
    .target { background: none; color: var(--_a); font-size: 19px; }
    .pill.on { background: var(--_a); color: var(--_on-accent); }
    .acts { display: flex; gap: 8px; }
    .act { flex: 1 1 0; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 52px; margin-top: 12px; border-radius: var(--_button-radius); background: var(--_button); font-weight: 600; }
    .go { background: var(--_a); color: var(--_on-accent); }
  `];
}
