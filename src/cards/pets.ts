import { css, html, nothing, svg, type PropertyDeclarations, type TemplateResult } from 'lit';
import { avatar, avatarStyles } from '../base/avatar.ts';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { askFirst } from '../lib/actions.ts';
import { formatNumber, formatState, isUnavailable, nameOf } from '../lib/format.ts';
import { fedAt, isOverdue, levelOf } from '../lib/pets.ts';
import { changeOver, lastDays, loadDays, sparkPath } from '../lib/stats.ts';
import { formatSpan } from '../lib/time.ts';
import type { ActionConfig, Hass, PetConfig, PetsConfig } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

const REFRESH_MS = 30 * 60_000;
const DAYS = 30;

export class PetsCard extends ShrumCard<PetsConfig> {
  static override kind = 'pets' as const;
  static override properties: PropertyDeclarations = { weights: { state: true } };

  declare private weights: Map<string, (number | null)[]>;
  protected clock = new Clock(this);
  private loadedAt = -Infinity;
  private loadedFor = '';
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    this.weights = new Map();
  }

  static getStubConfig(hass: Hass) {
    const find = (ok: (id: string) => boolean, domains = ['sensor']) => firstEntities(hass, domains, 1, (id) => ok(id) && !isUnavailable(hass.states[id]))[0];
    const weight = find((id) => /(cat|dog|pet)\w*_weight/.test(id)) ?? find((id) => hass.states[id]?.attributes.device_class === 'weight');
    const fed = find((id) => /last_fed|feed/.test(id), ['sensor', 'input_datetime', 'button', 'input_button']);
    const level = find((id) => /litter/.test(id));
    const any = weight || fed || level ? undefined : firstEntities(hass, ['button', 'input_button', 'sensor'], 1)[0];
    const meal = fed ?? any;
    return {
      pets: [{ name: 'Cat 1', icon_or_picture: 'mdi:cat', ...(weight ? { weight_entity: weight } : {}), ...(meal ? { last_fed_entity: meal } : {}) }],
      ...(level ? { litter: { level_entity: level } } : {}),
    };
  }

  protected override entityIds(): string[] {
    const { pets = [], litter } = this.config ?? {};
    return [...pets.flatMap((p) => [p.weight_entity, p.visits_entity, p.last_fed_entity]), litter?.level_entity, litter?.drawer_entity, litter?.status_entity]
      .filter(Boolean) as string[];
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void this.load();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  override setConfig(config: PetsConfig): void {
    super.setConfig(config);
    void this.load();
  }

  protected override hassChanged(_hass: Hass, old?: Hass): void { if (!old) void this.load(); }

  /** Reads the weights of the last month, at most every 30 minutes. */
  private async load(): Promise<void> {
    const { hass, config } = this;
    if (!hass || !config || !this.isConnected) return;
    const ids = [...new Set((config.pets ?? []).map((p) => p.weight_entity).filter(Boolean) as string[])];
    const now = Date.now();
    const wanted = ids.join();
    clearTimeout(this.timer);
    if (!ids.length) return;
    const due = wanted !== this.loadedFor || now - this.loadedAt >= REFRESH_MS;
    if (due) {
      this.loadedAt = now;
      this.loadedFor = wanted;
    }
    this.timer = setTimeout(() => void this.load(), this.loadedAt + REFRESH_MS - now);
    if (!due) return;
    const keys = lastDays(now, DAYS, hass.config?.time_zone);
    const found = new Map<string, (number | null)[]>();
    await Promise.all(ids.map(async (id) => {
      try {
        const days = await loadDays(hass, id, 'mean', DAYS, now);
        found.set(id, keys.map((key) => days.get(key) ?? null));
      } catch (err) {
        this.log('weights failed', err);
      }
    }));
    if (this.loadedFor === wanted) this.weights = found;
  }

  private renderFeed(hass: Hass, action: ActionConfig | undefined, ask: boolean, question: string, text: string, label: string) {
    if (!action) return nothing;
    return html`<button class="feed" aria-label=${label} ${gestures({ hass, actions: { tap_action: askFirst(action, ask, question) } })}>
      <ha-icon icon="mdi:food-drumstick"></ha-icon><span>${text}</span></button>`;
  }

  private renderWeight(hass: Hass, pet: PetConfig) {
    if (!pet.weight_entity) return nothing;
    const entity = hass.states[pet.weight_entity];
    const days = this.weights.get(pet.weight_entity) ?? [];
    const change = changeOver(days);
    const path = sparkPath(days, 96, 24);
    const rounded = change === undefined ? undefined : Math.round(change * 10) / 10;
    const signed = rounded === undefined ? '' : `${rounded > 0 ? '+' : rounded < 0 ? '−' : ''}${formatNumber(Math.abs(rounded), hass, 1)} ${entity?.attributes.unit_of_measurement ?? ''}`.trim();
    return html`<button class="weight" ${gestures({ entity: pet.weight_entity, hass })}>
      <span class="value">${formatState(entity, hass)}</span>
      ${path ? svg`<svg viewBox="-2 -3 100 30" preserveAspectRatio="none" role="img" aria-label=${t('weight_history')}><path d=${path} vector-effect="non-scaling-stroke"></path></svg>` : nothing}
      ${signed ? html`<span class="change muted">${say('weight_change', { change: signed, days: DAYS })}</span>` : nothing}
    </button>`;
  }

  private renderPet(hass: Hass, config: PetsConfig, pet: PetConfig) {
    const now = Date.now();
    const name = pet.name || t('pet');
    const own = pet.last_fed_entity || pet.weight_entity || pet.visits_entity;
    const entity = pet.last_fed_entity ? hass.states[pet.last_fed_entity] : undefined;
    const fed = fedAt(entity, now);
    const span = fed === undefined ? '' : formatSpan(now - fed);
    // a button that was never pressed is "unknown"
    const meal = fed !== undefined ? (span ? say('fed_ago', { time: span }) : t('fed_now')) : t(entity && entity.state !== 'unavailable' ? 'fed_unknown' : 'unavailable');
    const visits = pet.visits_entity ? hass.states[pet.visits_entity] : undefined;
    return html`<div class="pet">
      <div class="who"><button class="main" ${gestures({ entity: own, hass, actions: { ...pet, tap_action: pet.tap_action ?? { action: own ? 'more-info' : 'none' } } })}>
        ${avatar(hass, name, pet.icon_or_picture || 'mdi:paw')}
        <span class="text"><span class="name ellipsis">${name}</span>
          ${pet.last_fed_entity ? html`<span class="fed ${isOverdue(fed, Number(config.overdue_after ?? 12), now) ? 'late' : 'muted'}">${meal}</span>` : nothing}
          ${pet.visits_entity ? html`<span class="visits muted">${isUnavailable(visits) ? t('unavailable') : say(visits!.state === '1' ? 'visit' : 'visits', { count: visits!.state })}</span>` : nothing}</span></button>
        ${this.renderFeed(hass, pet.feed_action, pet.feed_confirmation !== false, say('feed_question', { name }), t('feed'), `${t('feed')} ${name}`)}
      </div>
      ${this.renderWeight(hass, pet)}
    </div>`;
  }

  private renderLevel(hass: Hass, id: string | undefined, label: string, limit: number, low: boolean) {
    if (!id) return nothing;
    const entity = hass.states[id];
    const { percent, warn } = levelOf(entity, limit, low);
    return html`<button class="level ${warn ? 'warn' : ''}" ${gestures({ entity: id, hass })}>
      <span class="line"><span class="ellipsis">${t(label)}</span><span class="muted">${isUnavailable(entity) ? t('unavailable') : percent === undefined ? formatState(entity, hass) : `${Math.round(percent)}%`}</span></span>
      <span class="rail"><span class="fill" style="transform: scaleX(${(percent ?? 0) / 100})"></span></span></button>`;
  }

  private renderLitter(hass: Hass, litter: NonNullable<PetsConfig['litter']>) {
    if (!litter.level_entity && !litter.drawer_entity && !litter.status_entity) return nothing;
    const status = litter.status_entity ? hass.states[litter.status_entity] : undefined;
    return html`<div class="litter">
      ${litter.status_entity ? html`<button class="status" ${gestures({ entity: litter.status_entity, hass })}><ha-icon icon="mdi:paw"></ha-icon><span class="ellipsis">${nameOf(status, litter.status_entity)}</span>
        <span class="muted ellipsis">${formatState(status, hass)}</span></button>` : nothing}
      <div class="levels">${this.renderLevel(hass, litter.level_entity, 'litter_level', Number(litter.low_below ?? 20), true)}${this.renderLevel(hass, litter.drawer_entity, 'litter_drawer', Number(litter.full_above ?? 80), false)}</div>
    </div>`;
  }

  protected override renderCard(hass: Hass, config: PetsConfig): TemplateResult {
    const { pets = [], litter = {} } = config;
    if (!pets.length && !Object.keys(litter).length) return this.hint('no_pets');
    return html`<ha-card>
      ${config.title || config.feed_all_action ? html`<div class="head"><span class="title ellipsis">${config.title ?? ''}</span>
        ${this.renderFeed(hass, config.feed_all_action, config.feed_all_confirmation !== false, t('feed_all_question'), t('feed_all'), t('feed_all'))}</div>` : nothing}
      <div class="grid">${pets.map((pet) => this.renderPet(hass, config, pet))}</div>
      ${this.renderLitter(hass, litter)}
    </ha-card>`;
  }

  override getCardSize(): number { return 2 + (this.config?.pets?.length ?? 0) * 2; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, avatarStyles, css`
    :host { --_a: var(--_accent, var(--_music)); }
    ha-card { padding: 14px; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 10px; }
    .title { font-weight: 600; font-size: 17px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
    .pet, .text { min-width: 0; }
    .who, .main { display: flex; align-items: center; gap: 12px; }
    .main { flex: 1; min-width: 0; }
    .text { flex: 1; }
    .text span { display: block; }
    .name { font-weight: 600; }
    .fed, .visits { font-size: 13px; }
    .late { color: var(--_warning); }
    .feed { flex: none; display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); --mdc-icon-size: 20px; }
    .weight { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; font-size: 13px; }
    .value { flex: none; font-size: 16px; font-weight: 600; font-variant-numeric: tabular-nums; }
    svg { flex: 1; min-width: 40px; max-width: 160px; height: 28px; }
    path { fill: none; stroke: var(--_a); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
    .change { margin-left: auto; white-space: nowrap; }
    .litter { margin-top: 10px; }
    .status, .line { display: flex; align-items: center; gap: 8px; }
    .status { width: 100%; min-height: 44px; --mdc-icon-size: 20px; }
    .status .muted, .line .muted { margin-left: auto; }
    .levels { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 14px; }
    .level { min-height: 44px; font-size: 13px; }
    .rail { display: block; height: 8px; margin-top: 6px; border-radius: 99px; background: var(--_button); overflow: hidden; }
    .fill { display: block; height: 100%; background: var(--_a); transform-origin: left; }
    .warn, .warn .muted { color: var(--_warning); }
    .warn .fill { background: var(--_warning); }
  `];
}
