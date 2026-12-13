import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { nameOf } from '../lib/format.ts';
import { Refresher, ratioPercent, snapshotPath } from '../lib/snapshot.ts';
import { formatSpan, momentOf } from '../lib/time.ts';
import type { CameraConfig, Hass } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

export class CameraSnapshotCard extends ShrumCard<CameraConfig> {
  static override kind = 'camera-snapshot' as const;
  static override properties: PropertyDeclarations = { src: { state: true }, loaded: { state: true } };

  /** The picture's address. It holds a short-lived token: never logged, never stored. */
  declare private src?: string;
  declare private loaded: boolean;
  protected clock = new Clock(this, () => Boolean(this.config?.activity_entity));
  private refresher = new Refresher(() => this.refresh(), 10_000);
  private observer?: IntersectionObserver;
  private onScreen = false;

  constructor() {
    super();
    this.loaded = false;
  }

  static getStubConfig(hass: Hass) {
    const [entity] = firstEntities(hass, ['camera', 'image'], 1);
    return { entity: entity ?? '' };
  }

  protected override entityIds(): string[] {
    const c = this.config;
    return [c?.entity, c?.activity_entity, c?.motion_entity].filter(Boolean) as string[];
  }

  override setConfig(config: CameraConfig): void {
    const before = this.config?.entity;
    super.setConfig(config);
    this.refresher.every = Math.max(5, Number(config.refresh_seconds) || 10) * 1000;
    if (before === config.entity) return;
    this.src = undefined;
    this.loaded = false;
    this.refresher.restart();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('visibilitychange', this.check);
    this.observer = new IntersectionObserver((entries) => {
      this.onScreen = entries[entries.length - 1].isIntersecting;
      this.check();
    });
    this.observer.observe(this);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('visibilitychange', this.check);
    this.observer?.disconnect();
    this.onScreen = false;
    this.refresher.setActive(false);
  }

  private check = () => { this.refresher.setActive(this.onScreen && !document.hidden); };

  /** Back after it was away: show it now, not at the next turn. */
  protected override hassChanged(hass: Hass, old?: Hass): void {
    const id = this.config?.entity ?? '';
    const away = (h?: Hass) => !snapshotPath(h?.states[id], 0);
    if (away(old) && !away(hass)) this.refresher.restart();
  }

  private refresh(): boolean {
    const path = snapshotPath(this.hass?.states[this.config?.entity ?? ''], Date.now());
    if (!path) return false;
    this.src = this.hass?.hassUrl?.(path) ?? path;
    return true;
  }

  private shown(ok: boolean) {
    this.refresher.done();
    this.loaded = ok;
  }

  protected override renderCard(hass: Hass, config: CameraConfig): TemplateResult {
    if (!config.entity) return this.hint('pick_camera');
    const entity = hass.states[config.entity];
    const away = !entity || entity.state === 'unavailable';
    const motion = config.motion_entity ? hass.states[config.motion_entity]?.state === 'on' : false;
    const at = config.activity_entity ? momentOf(hass.states[config.activity_entity]) : undefined;
    const span = at === undefined ? '' : formatSpan(Date.now() - at);
    const activity = at === undefined ? '' : span ? say('activity_ago', { time: span }) : t('activity_now');
    const name = config.name || nameOf(entity, config.entity);
    const ok = this.loaded && !away;
    return html`<ha-card class=${motion ? 'motion' : ''}>
      <button class="box" style="padding-top: ${ratioPercent(config.aspect_ratio) ?? 56.25}%" aria-label=${[name, motion ? t('motion') : '', activity].filter(Boolean).join(', ')}
        ${gestures({ entity: config.entity, hass, actions: { ...config, tap_action: config.tap_action ?? { action: 'more-info' } } })}>
        ${this.src && !away ? html`<img class="${config.fit === 'contain' ? 'contain' : ''} ${ok ? '' : 'out'}" src=${this.src} alt="" decoding="async" @load=${() => this.shown(true)} @error=${() => this.shown(false)} />` : nothing}
        ${ok ? nothing : html`<span class="empty"><ha-icon icon=${away ? 'mdi:video-off' : 'mdi:video'}></ha-icon>${away ? html`<span>${t('unavailable')}</span>` : nothing}</span>`}
        ${config.show_name !== false || activity || motion ? html`<span class="bar">${config.show_name !== false ? html`<span class="name ellipsis">${name}</span>` : nothing}
          ${motion ? html`<span class="now"><ha-icon icon="mdi:motion-sensor"></ha-icon>${t('motion')}</span>` : activity ? html`<span class="activity">${activity}</span>` : nothing}</span>` : nothing}
      </button></ha-card>`;
  }

  override getCardSize(): number { return 4; }
  getGridOptions() { return { columns: 6, rows: 'auto', min_columns: 3 }; }

  static override styles = [tokens, css`
    ha-card { position: relative; }
    .box { position: relative; display: block; width: 100%; background: var(--_button); }
    .box:active { transform: none; }
    img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; }
    .contain { object-fit: contain; background: #000; }
    .out { opacity: 0; }
    .empty { position: absolute; top: 0; right: 0; bottom: 0; left: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: var(--_muted); font-size: 13px; --mdc-icon-size: 32px; }
    .bar { position: absolute; right: 0; bottom: 0; left: 0; display: flex; align-items: flex-end; gap: 10px; padding: 22px 14px 10px; background: linear-gradient(rgba(0, 0, 0, 0), rgba(0, 0, 0, 0.7)); color: #fff; font-size: 14px; }
    .name { flex: 1; font-weight: 600; }
    .activity, .now { flex: none; margin-left: auto; font-size: 13px; }
    .now { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 99px; background: #b3261e; --mdc-icon-size: 14px; }
    .motion::after { content: ''; position: absolute; top: 0; right: 0; bottom: 0; left: 0; border: 3px solid var(--_warning); border-radius: inherit; pointer-events: none; }
  `];
}
