import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { chipEntities, chipStyles, renderChip } from '../base/chips.ts';
import { itemColor } from '../base/item-color.ts';
import { tokens } from '../base/styles.ts';
import { resolveAction, runAction } from '../lib/actions.ts';
import { conditionEntities, matches } from '../lib/conditions.ts';
import { isActive, readFeed } from '../lib/feed.ts';
import { clockParts, clockZone, formatDate, uses12Hour } from '../lib/format.ts';
import { artPath, clamp } from '../lib/media.ts';
import { Sleep, shiftAt } from '../lib/sleep.ts';
import type { ActionConfig, Hass, ScreensaverConfig } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel'];
const PASSIVE = { capture: true, passive: true };
const ACTIVE = { capture: true, passive: false };
/** The rest of the touch that woke the tablet: none of it may reach what is underneath. */
const SWALLOW = ['wheel', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'contextmenu'];
const AFTER_MS = 400;

export class ScreensaverCard extends ShrumCard<ScreensaverConfig> {
  static override kind = 'screensaver' as const;
  static override properties: PropertyDeclarations = { asleep: { state: true }, leaving: { state: true } };

  readonly connectedWhileHidden = true;
  declare private asleep: boolean;
  /** Awake again, but still in the way of the touch that did it. */
  declare private leaving: boolean;
  private sleep = new Sleep(Date.now());
  private idleTimer?: ReturnType<typeof setTimeout>;
  private clockTimer?: ReturnType<typeof setTimeout>;
  private leaveTimer?: ReturnType<typeof setTimeout>;
  private held = false;

  constructor() {
    super();
    this.asleep = false;
    this.leaving = false;
  }

  static getStubConfig(hass: Hass) {
    const [player] = firstEntities(hass, ['media_player'], 1);
    return { idle_seconds: 120, ...(player ? { media_player: player } : {}) };
  }

  protected override entityIds(): string[] {
    const c = this.config;
    return [...(c?.feed?.entity ? [c.feed.entity] : []), ...(c?.media_player ? [c.media_player] : []), ...chipEntities(c?.chips), ...[c?.sleep_when, c?.wake_when, c?.pause_when].flatMap(conditionEntities)];
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.sleep = new Sleep(Date.now());
    for (const type of ACTIVITY) window.addEventListener(type, this.activity, type === 'wheel' ? PASSIVE : ACTIVE);
    this.look();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const type of ACTIVITY) window.removeEventListener(type, this.activity, { capture: true });
    this.guard(false);
    clearTimeout(this.idleTimer);
    clearTimeout(this.clockTimer);
    clearTimeout(this.leaveTimer);
    this.clockTimer = undefined;
    this.asleep = false;
    this.leaving = false;
    this.held = false;
  }

  override setConfig(config: ScreensaverConfig): void {
    super.setConfig(config);
    this.look();
  }

  /** The conditions act at once, not when the card happens to draw again. */
  protected override hassChanged(): void { this.look(); }

  protected override willUpdate(changed: Map<string, unknown>): void { if (changed.has('preview')) this.look(); }

  private get idleMs(): number { return Math.max(5, Number(this.config?.idle_seconds) || 120) * 1000; }

  private look() {
    const { hass, config } = this;
    clearTimeout(this.idleTimer);
    if (!hass || !config || !this.isConnected) return;
    const now = Date.now();
    const popup = Boolean(config.pause_on_popup) && location.hash.length > 1;
    this.change(this.sleep.update({
      now, idleMs: this.idleMs, paused: this.onShow || popup || matches(config.pause_when, hass),
      sleepWhen: matches(config.sleep_when, hass), wakeWhen: matches(config.wake_when, hass),
    }));
    if (!this.asleep) this.idleTimer = setTimeout(() => this.look(), this.sleep.wait(now, this.idleMs));
  }

  private change(asleep: boolean) {
    if (asleep === this.asleep) return;
    this.asleep = asleep;
    this.log(asleep ? 'asleep' : 'awake');
    clearTimeout(this.clockTimer);
    this.clockTimer = undefined;
    if (asleep) {
      this.guard(true);
      this.tick();
    }
    this.run(asleep ? this.config?.on_sleep_action : this.config?.on_wake_action);
  }

  private run(action: ActionConfig | undefined) {
    // nobody is there to answer: a lock or garage door without a confirmation would only open a dialog
    if (!action || resolveAction('tap', undefined, { tap_action: action }, this.hass).action === 'more-info') return;
    runAction(this, 'tap', undefined, { tap_action: action }, this.hass);
  }

  /** Listeners that can hold up scrolling, so only while the screen is covered. */
  private guard(on: boolean) {
    for (const type of SWALLOW) {
      if (on) window.addEventListener(type, this.swallow, ACTIVE);
      else window.removeEventListener(type, this.swallow, ACTIVE);
    }
  }

  /** Draws the clock on the minute, and moves it. Only while it shows. */
  private tick() {
    const now = Date.now();
    const shift = this.shiftMs;
    const next = Math.min(60_000 - (now % 60_000), shift ? shift - (now % shift) : Infinity);
    this.clockTimer = setTimeout(() => {
      this.requestUpdate();
      this.tick();
    }, next + 20);
  }

  private get shiftMs(): number {
    const seconds = Number(this.config?.shift_seconds ?? 60);
    return seconds > 0 ? Math.max(5, seconds) * 1000 : 0;
  }

  private stop(e: Event) {
    if (e.cancelable) e.preventDefault();
    e.stopImmediatePropagation();
  }

  private activity = (e: Event) => {
    // browsers report a move without moving when the page under the pointer changes
    if (e.type === 'pointermove' && !(e as PointerEvent).movementX && !(e as PointerEvent).movementY) return;
    const wake = this.asleep;
    if ((wake || this.leaving) && e.type !== 'wheel') this.stop(e);
    this.sleep.activity(Date.now());
    if (!wake) return;
    this.held = e.type === 'pointerdown';
    this.leaving = true;
    this.change(false);
    this.look();
    this.leave();
  };

  private swallow = (e: Event) => {
    if (!this.asleep && !this.leaving) return;
    this.stop(e);
    if (e.type === 'pointerup' || e.type === 'touchend') {
      this.held = false;
      this.leave();
    }
  };

  /** Out of the way a moment after the finger is up: its click comes later. */
  private leave() {
    clearTimeout(this.leaveTimer);
    if (!this.held) this.leaveTimer = setTimeout(() => {
      this.leaving = false;
      if (!this.asleep) this.guard(false);
    }, AFTER_MS);
    else this.leaveTimer = setTimeout(() => { this.held = false; this.leave(); }, 10_000); // the finger went up elsewhere
  }

  private renderMedia(hass: Hass, config: ScreensaverConfig) {
    const player = config.media_player ? hass.states[config.media_player] : undefined;
    if (player?.state !== 'playing') return nothing;
    const { media_title: title, media_artist: artist, media_channel: channel } = player.attributes;
    const path = artPath(player);
    if (!title && !channel && !path) return nothing;
    return html`<div class="media">${path ? html`<img src=${hass.hassUrl?.(path) ?? path} alt="" decoding="async" @error=${(e: Event) => { (e.target as HTMLElement).style.display = 'none'; }} @load=${(e: Event) => { (e.target as HTMLElement).style.display = ''; }} />` : nothing}
      <div class="text"><div class="song ellipsis">${title ?? channel ?? ''}</div>${artist ? html`<div class="artist ellipsis">${artist}</div>` : nothing}</div></div>`;
  }

  protected override renderCard(hass: Hass, config: ScreensaverConfig): TemplateResult | typeof nothing {
    // no gap in the dashboard while it is awake
    this.setHidden(!this.onShow && !this.asleep && !this.leaving);
    if (this.onShow) {
      return html`<ha-card><div class="hint note"><ha-icon icon="mdi:sleep"></ha-icon><span>${say('screensaver_hint', { seconds: this.idleMs / 1000 })}</span></div></ha-card>`;
    }
    if (!this.asleep && !this.leaving) return nothing;
    const now = new Date();
    const zone = clockZone(hass);
    const { time, ampm } = clockParts(now, uses12Hour(config.time_format, hass), zone);
    const [alert, ...others] = readFeed(hass, config.feed, (...args) => this.log(...args)).filter(isActive);
    const edge = config.edge ?? 'top';
    const [x, y] = this.shiftMs ? shiftAt(now.getTime(), this.shiftMs) : [0, 0];
    return html`<div class="cover ${this.asleep ? '' : 'leaving'}" role="dialog" aria-label=${t('screensaver')} ${itemColor(alert?.color)}>
      <div class="back" style="opacity: ${clamp(Number(config.dim ?? 0.94), 0, 1)}"></div>
      ${alert && edge !== 'none' ? html`<div class="edge ${edge}"></div>` : nothing}
      <div class="content" style="transform: translate(${x}px, ${y}px)">
        <div class="time">${time}${ampm ? html`<small>${ampm}</small>` : nothing}</div>
        ${config.show_date !== false ? html`<div class="date">${formatDate(now, hass, zone)}</div>` : nothing}
        ${alert ? html`<div class="now"><span class="dot"></span><span class="ellipsis">${alert.label}</span>${others.length ? html`<span class="more">+${others.length}</span>` : nothing}</div>` : nothing}
        ${this.renderMedia(hass, config)}
        ${config.chips?.length ? html`<div class="chips">${config.chips.map((chip) => renderChip(hass, chip, true))}</div>` : nothing}
      </div></div>`;
  }

  override getCardSize(): number { return 0; }
  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 3 }; }

  static override styles = [tokens, chipStyles, css`
    .note { display: flex; align-items: center; gap: 12px; }
    .note ha-icon { flex: none; }
    .cover { position: fixed; top: 0; right: 0; bottom: 0; left: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; color: #edeff2; touch-action: none; user-select: none; -webkit-user-select: none; cursor: none; animation: appear 150ms ease-out; }
    @keyframes appear { from { opacity: 0; } }
    .leaving { opacity: 0; transition: opacity 150ms; }
    .back { position: absolute; top: 0; right: 0; bottom: 0; left: 0; background: #000; }
    .content { position: relative; max-width: 86%; text-align: center; }
    .time { font-size: 130px; font-size: min(28vw, 150px); font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .time small { margin-left: 12px; font-size: 0.25em; font-weight: 500; opacity: 0.7; }
    .date { margin-top: 10px; font-size: 24px; opacity: 0.8; }
    .edge { position: absolute; top: 0; right: 0; left: 0; border-top: 4px solid var(--item, var(--_warning)); }
    .edge.all { bottom: 0; border: 4px solid var(--item, var(--_warning)); }
    .now { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 20px; font-size: 20px; font-weight: 600; }
    .dot { flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--item, var(--_warning)); }
    .now .more { opacity: 0.7; }
    .media { display: flex; align-items: center; justify-content: center; gap: 16px; margin-top: 30px; text-align: left; }
    .media img { flex: none; width: 84px; height: 84px; border-radius: 12px; object-fit: cover; }
    .text { min-width: 0; }
    .song { font-size: 20px; font-weight: 600; }
    .artist { margin-top: 2px; opacity: 0.7; }
    .chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 30px; }
    @media (prefers-reduced-motion: reduce) { .cover { animation: none; } }
  `];
}
