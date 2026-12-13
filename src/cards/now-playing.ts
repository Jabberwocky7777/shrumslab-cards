import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { live } from 'lit/directives/live.js';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import type { ShrumSlider } from '../base/slider.ts';
import '../base/slider.ts';
import { tokens } from '../base/styles.ts';
import { isUnavailable, nameOf } from '../lib/format.ts';
import { FEATURE, artPath, clamp, formatTime, nextRepeat, playPauseService, progressAt, supports, upNext } from '../lib/media.ts';
import { crossfadeSwitch, favoriteButton, hasService, isFavorite, isMusicAssistant, musicTools, trackKey } from '../lib/music-assistant.ts';
import { throttle } from '../lib/throttle.ts';
import type { Hass, HassEntity, NowPlayingConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';
import './music-panel.ts';

const VOLUME_MS = 200;
const OPTIMISTIC_MS = 3000;
const STEP = 0.05;

const STATE: Record<string, string> = { playing: 'playing', buffering: 'playing', paused: 'paused', off: 'off' };

export class NowPlayingCard extends ShrumCard<NowPlayingConfig> {
  static override kind = 'now-playing' as const;
  static override properties: PropertyDeclarations = {
    badArt: { state: true },
    list: { state: true },
    volume: { state: true },
    seeking: { state: true },
    panel: { state: true },
    favorite: { state: true },
  };

  declare private badArt?: string; // a picture that failed to load
  declare private list?: 'source' | 'sound_mode';
  declare private volume?: number; // what the user just set, until the player reports it
  declare private seeking?: number;
  declare private panel?: 'queue' | 'search';
  declare private favorite?: { track: string; on: boolean };
  private ticker?: ReturnType<typeof setInterval>;
  private volumeTimer?: ReturnType<typeof setTimeout>;
  private seekTimer?: ReturnType<typeof setTimeout>;

  private sendVolume = throttle(
    (level: number) => this.call('volume_set', { volume_level: Math.round(level * 100) / 100 }, this.volumeId), VOLUME_MS,
  );

  static getStubConfig(hass: Hass) {
    const [entity] = firstEntities(hass, ['media_player'], 1, (id) => !isUnavailable(hass.states[id]));
    return { entity: entity ?? firstEntities(hass, ['media_player'], 1)[0] ?? '' };
  }

  protected override entityIds(): string[] {
    const { hass, config } = this;
    const crossfade = hass && config?.show_crossfade ? crossfadeSwitch(hass, config.entity, config.crossfade_entity) ?? config.crossfade_entity : undefined;
    return [config?.entity, config?.volume_entity, crossfade].filter(Boolean) as string[];
  }

  protected override watched(hass: Hass): unknown[] { return [hass.entities, hass.services]; }

  /** Asks once per song whether it is a favourite already, if this Music Assistant can tell. */
  private async checkFavorite(hass: Hass, entity: string): Promise<void> {
    const track = trackKey(hass, entity);
    if (!track || this.favorite?.track === track || !isMusicAssistant(hass, entity)) return;
    this.favorite = { track, on: false };
    if (!hasService(hass, 'music_assistant', 'get_queue')) return;
    try {
      const on = await isFavorite(hass, entity);
      if (on && this.favorite?.track === track) this.favorite = { track, on };
    } catch { /* nothing in the queue */ }
  }

  private addFavorite(hass: Hass, button: string) {
    const track = trackKey(hass, this.config?.entity);
    if (!track) return;
    this.favorite = { track, on: true };
    Promise.resolve(hass.callService('button', 'press', { entity_id: button })).catch(() => { this.favorite = { track, on: false }; });
  }

  private get player(): HassEntity | undefined { return this.hass?.states[this.config?.entity ?? '']; }
  private get volumeId(): string { return this.config?.volume_entity || this.config?.entity || ''; }

  private call(service: string, data: object = {}, entity = this.config?.entity) {
    this.log(service, data);
    Promise.resolve(this.hass?.callService('media_player', service, { entity_id: entity, ...data })).catch(() => this.settle());
  }

  /** Forgets the optimistic values: what the player says counts again. */
  private settle() {
    this.volume = undefined;
    this.seeking = undefined;
  }

  protected override hassChanged(hass: Hass, old?: Hass): void {
    const level = hass.states[this.volumeId]?.attributes.volume_level;
    if (this.volume !== undefined && Math.abs(Number(level) - this.volume) < 0.011) this.volume = undefined;
    const id = this.config?.entity ?? '';
    const position = (h?: Hass) => h?.states[id]?.attributes.media_position_updated_at;
    if (this.seeking !== undefined && position(old) !== position(hass)) this.seeking = undefined;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.stopTicker();
    this.sendVolume.flush();
    clearTimeout(this.volumeTimer);
    clearTimeout(this.seekTimer);
    this.panel = undefined;
    this.settle();
  }

  protected override updated(changed: Map<string, unknown>): void {
    super.updated(changed);
    const running = this.isConnected && this.player?.state === 'playing' && Boolean(progressAt(this.player, Date.now()));
    if (running && !this.ticker) this.ticker = setInterval(() => this.tick(), 1000);
    if (!running) this.stopTicker();
    if (this.hass && this.config?.show_favorite && this.config.entity) void this.checkFavorite(this.hass, this.config.entity);
  }

  private stopTicker() {
    clearInterval(this.ticker);
    this.ticker = undefined;
  }

  /** Once a second: only the progress bar draws again, not the card. */
  private tick() {
    if (document.hidden || this.seeking !== undefined) return;
    const progress = progressAt(this.player, Date.now());
    const bar = this.renderRoot.querySelector<ShrumSlider>('.progress');
    if (bar && progress) bar.value = progress.ratio;
  }

  private setVolume(value: number, final: boolean) {
    this.sendVolume(value);
    if (!final) return;
    this.sendVolume.flush();
    this.volume = value;
    clearTimeout(this.volumeTimer);
    this.volumeTimer = setTimeout(() => { this.volume = undefined; }, OPTIMISTIC_MS);
  }

  private stepVolume(entity: HassEntity, by: number) {
    if (supports(entity, FEATURE.VOLUME_SET)) this.setVolume(clamp((this.volume ?? Number(entity.attributes.volume_level ?? 0)) + by, 0, 1), true);
    else this.call(by > 0 ? 'volume_up' : 'volume_down', {}, this.volumeId);
  }

  private seek(ratio: number) {
    const duration = Number(this.player?.attributes.media_duration);
    if (!(duration > 0)) return;
    this.seeking = ratio;
    this.call('media_seek', { seek_position: Math.round(ratio * duration) });
    clearTimeout(this.seekTimer);
    this.seekTimer = setTimeout(() => { this.seeking = undefined; }, OPTIMISTIC_MS);
  }

  protected override renderCard(hass: Hass, config: NowPlayingConfig): TemplateResult {
    if (!config.entity) return this.hint('pick_player');
    const player = this.player;
    const away = isUnavailable(player);
    const compact = config.layout === 'compact';
    return html`<ha-card class="${compact ? 'compact' : 'full'} ${this.panel ? 'open-panel' : ''}">
      ${compact ? this.renderCompact(hass, config, player, away) : this.renderFull(hass, config, player, away)}
    </ha-card>`;
  }

  private titles(player: HassEntity | undefined, away: boolean) {
    const a = player?.attributes ?? {};
    const active = !away && player!.state !== 'off';
    const title = (active && (a.media_title || a.media_channel || a.app_name)) || t(away ? 'unavailable' : 'nothing_playing');
    const sub = active ? [a.media_artist || a.media_album_artist || a.media_series_title, a.media_album_name].filter(Boolean).join(' · ') : '';
    return { title, sub };
  }

  private renderArt(hass: Hass, player: HassEntity | undefined, away: boolean) {
    const path = away ? undefined : artPath(player);
    return html`<span class="art">${path && path !== this.badArt
      ? html`<img src=${hass.hassUrl?.(path) ?? path} alt="" decoding="async" @error=${() => { this.badArt = path; }} />`
      : html`<ha-icon icon="mdi:music-note"></ha-icon>`}</span>`;
  }

  private iconButton(icon: string, label: string, click: () => void, classes = '', pressed?: boolean) {
    return html`<button class="icon ${classes} ${pressed ? 'on' : ''}" aria-label=${t(label)} title=${t(label)}
      aria-pressed=${pressed === undefined ? nothing : String(pressed)} @click=${click}><ha-icon icon=${icon}></ha-icon></button>`;
  }

  private renderPlay(player: HassEntity | undefined) {
    const service = playPauseService(player);
    if (!service) return nothing;
    const [icon, label] = service === 'media_pause' ? ['mdi:pause', 'pause'] : service === 'media_stop' ? ['mdi:stop', 'stop'] : ['mdi:play', 'play'];
    return this.iconButton(icon, label, () => this.call(service), 'play');
  }

  private openActions(config: NowPlayingConfig) {
    // tapping the art opens the player's details: a toggle there would stop the music by accident
    return { ...config, tap_action: config.tap_action ?? { action: 'more-info' } };
  }

  private renderCompact(hass: Hass, config: NowPlayingConfig, player: HassEntity | undefined, away: boolean) {
    const { title, sub } = this.titles(player, away);
    return html`<button class="open" ${gestures({ entity: config.entity, hass, actions: this.openActions(config) })}>
        ${this.renderArt(hass, player, away)}
        <span class="text"><span class="title ellipsis">${title}</span>
          <span class="sub ellipsis">${sub || config.speaker_name || nameOf(player, config.entity)}</span></span>
      </button>
      ${away ? nothing : html`${this.renderPlay(player)}
        ${supports(player, FEATURE.NEXT) ? this.iconButton('mdi:skip-next', 'next', () => this.call('media_next_track')) : nothing}`}`;
  }

  private renderFull(hass: Hass, config: NowPlayingConfig, player: HassEntity | undefined, away: boolean) {
    const { title, sub } = this.titles(player, away);
    const state = away ? 'unavailable' : STATE[player!.state] ?? 'idle';
    const next = config.show_up_next && !away ? upNext(player) : undefined;
    return html`
      <div class="top" style="--art: ${Number(config.art_size) || 176}px">
        <button class="open art-button" aria-label=${t('details')} ${gestures({ entity: config.entity, hass, actions: this.openActions(config) })}>
          ${this.renderArt(hass, player, away)}
        </button>
        <div class="info">
          <div class="pill ${state}"><span class="dot"></span><span class="ellipsis">${config.speaker_name || nameOf(player, config.entity)}</span><span class="muted">${t(state)}</span></div>
          <div class="title">${title}</div>
          ${sub ? html`<div class="sub ellipsis">${sub}</div>` : nothing}
          ${next ? html`<div class="next ellipsis">${t('up_next')}: ${next}</div>` : nothing}
          ${config.show_source && !away ? this.renderSources(player!) : nothing}
          ${away ? nothing : this.renderTools(hass, config)}
        </div>
      </div>
      ${this.list && config.show_source && !away ? this.renderList(player!) : nothing}
      ${away ? nothing : html`${this.renderProgress(player!)}${this.renderTransport(player!)}`}
      ${this.renderVolume(hass)}
      ${this.renderButtons(hass, config)}
      ${this.panel && !away ? html`<shrumslab-music-panel .hass=${hass} .entity=${config.entity!} .mode=${this.panel} .track=${trackKey(hass, config.entity)}
        @close=${() => { this.panel = undefined; }}></shrumslab-music-panel>` : nothing}`;
  }

  /** Heart, crossfade, queue and search: each only when this player has it. */
  private renderTools(hass: Hass, config: NowPlayingConfig) {
    const { entity } = config;
    const button = config.show_favorite ? favoriteButton(hass, entity) : undefined;
    const crossfade = config.show_crossfade ? crossfadeSwitch(hass, entity, config.crossfade_entity) : undefined;
    const tools = config.show_queue || config.show_search ? musicTools(hass, entity) : undefined;
    const queue = config.show_queue && tools?.queue;
    const search = config.show_search && tools?.search;
    if (!button && !crossfade && !queue && !search) return nothing;
    const track = trackKey(hass, entity);
    const liked = Boolean(this.favorite?.on && this.favorite.track === track);
    const fading = crossfade ? hass.states[crossfade]?.state === 'on' : false;
    return html`<div class="tools">
      ${button ? html`<button class="icon small tool ${liked ? 'on' : ''}" ?disabled=${!track} aria-pressed=${liked} aria-label=${t(liked ? 'is_favorite' : 'favorite')} title=${t(liked ? 'is_favorite' : 'favorite')}
        @click=${() => { if (!liked) this.addFavorite(hass, button); }}><ha-icon icon=${liked ? 'mdi:heart' : 'mdi:heart-outline'}></ha-icon></button>` : nothing}
      ${crossfade ? html`<button class="icon small tool ${fading ? 'on' : ''}" aria-pressed=${fading} aria-label=${t('crossfade')} title=${t('crossfade')}
        ${gestures({ entity: crossfade, hass })}><ha-icon icon="mdi:transition"></ha-icon></button>` : nothing}
      ${queue ? this.iconButton('mdi:playlist-music', 'queue', () => { this.panel = 'queue'; }, 'small tool') : nothing}
      ${search ? this.iconButton('mdi:magnify', 'search', () => { this.panel = 'search'; }, 'small tool') : nothing}
    </div>`;
  }

  private renderProgress(player: HassEntity) {
    const progress = progressAt(player, Date.now());
    if (!progress || player.state === 'off') return nothing;
    const { duration } = progress;
    return html`<shrumslab-slider class="progress" show="below" .value=${live(this.seeking ?? progress.ratio)} .step=${clamp(10 / duration, 0.001, 1)}
      .format=${(v: number) => formatTime(v * duration)} .end=${formatTime(duration)} .label=${t('position')} ?disabled=${!supports(player, FEATURE.SEEK)}
      @slide-end=${(e: CustomEvent) => this.seek(e.detail.value)}></shrumslab-slider>`;
  }

  private renderTransport(player: HassEntity) {
    const { shuffle, repeat = 'off' } = player.attributes;
    return html`<div class="transport">
      ${supports(player, FEATURE.SHUFFLE) ? this.iconButton('mdi:shuffle-variant', 'shuffle', () => this.call('shuffle_set', { shuffle: !shuffle }), 'mode', Boolean(shuffle)) : nothing}
      ${supports(player, FEATURE.PREVIOUS) ? this.iconButton('mdi:skip-previous', 'previous', () => this.call('media_previous_track'), 'skip') : nothing}
      ${this.renderPlay(player)}
      ${supports(player, FEATURE.NEXT) ? this.iconButton('mdi:skip-next', 'next', () => this.call('media_next_track'), 'skip') : nothing}
      ${supports(player, FEATURE.REPEAT) ? this.iconButton(repeat === 'one' ? 'mdi:repeat-once' : 'mdi:repeat', `repeat_${repeat}`, () => this.call('repeat_set', { repeat: nextRepeat(repeat) }), 'mode', repeat !== 'off') : nothing}
    </div>`;
  }

  private renderVolume(hass: Hass) {
    const entity = hass.states[this.volumeId];
    if (isUnavailable(entity)) return nothing;
    const set = supports(entity, FEATURE.VOLUME_SET);
    const mute = supports(entity, FEATURE.VOLUME_MUTE);
    const steps = set || supports(entity, FEATURE.VOLUME_STEP);
    if (!steps && !mute) return nothing;
    const muted = Boolean(entity!.attributes.is_volume_muted);
    const level = this.volume ?? Number(entity!.attributes.volume_level ?? 0);
    return html`<div class="volume ${muted ? 'muted-volume' : ''}">
      ${mute ? this.iconButton(muted ? 'mdi:volume-off' : 'mdi:volume-high', muted ? 'unmute' : 'mute', () => this.call('volume_mute', { is_volume_muted: !muted }, this.volumeId), 'small', muted) : nothing}
      ${steps ? this.iconButton('mdi:minus', 'volume_down', () => this.stepVolume(entity!, -STEP), 'small') : nothing}
      ${set ? html`<shrumslab-slider class="level" show="beside" .value=${live(level)} .label=${t('volume')}
        @slide=${(e: CustomEvent) => this.setVolume(e.detail.value, false)}
        @slide-end=${(e: CustomEvent) => this.setVolume(e.detail.value, true)}></shrumslab-slider>` : html`<span class="level"></span>`}
      ${steps ? this.iconButton('mdi:plus', 'volume_up', () => this.stepVolume(entity!, STEP), 'small') : nothing}
    </div>`;
  }

  private renderSources(player: HassEntity) {
    const a = player.attributes;
    const pill = (kind: 'source' | 'sound_mode', feature: number, icon: string) => {
      const options: unknown = a[`${kind}_list`];
      if (!supports(player, feature) || !Array.isArray(options) || !options.length) return nothing;
      const open = this.list === kind;
      return html`<button class="source ${open ? 'on' : ''}" aria-expanded=${open} @click=${() => { this.list = open ? undefined : kind; }}>
        <ha-icon icon=${icon}></ha-icon><span class="ellipsis">${a[kind] ?? t(kind)}</span></button>`;
    };
    return html`<div class="sources">${pill('source', FEATURE.SELECT_SOURCE, 'mdi:import')}${pill('sound_mode', FEATURE.SOUND_MODE, 'mdi:equalizer')}</div>`;
  }

  private renderList(player: HassEntity) {
    const kind = this.list!;
    const options: unknown = player.attributes[`${kind}_list`];
    if (!Array.isArray(options)) return nothing;
    const current = player.attributes[kind];
    return html`<div class="options" role="listbox" aria-label=${t(kind)}>${options.map((option) => html`
      <button role="option" class=${option === current ? 'on' : ''} aria-selected=${option === current}
        @click=${() => { this.list = undefined; this.call(`select_${kind}`, { [kind]: option }); }}>${option}</button>`)}</div>`;
  }

  private renderButtons(hass: Hass, config: NowPlayingConfig) {
    if (!config.buttons?.length) return nothing;
    return html`<div class="buttons">${config.buttons.slice(0, 4).map((b) => html`
      <button aria-label=${b.name || nothing} ${gestures({ hass, actions: b })}>${b.icon ? html`<ha-icon icon=${b.icon}></ha-icon>` : nothing}${b.name ? html`<span class="ellipsis">${b.name}</span>` : nothing}</button>`)}</div>`;
  }

  override getCardSize(): number { return this.config?.layout === 'compact' ? 2 : 8; }

  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: this.config?.layout === 'compact' ? 6 : 9 }; }

  static override styles = [tokens, css`
    :host { --_a: var(--_accent, var(--_music)); }
    .full { padding: 16px; }
    .top { display: flex; gap: 16px; }
    .open { display: block; flex: none; }
    .art-button { width: 42%; max-width: var(--art); }
    .art { display: block; position: relative; width: 100%; border-radius: 14px; background: var(--_button); overflow: hidden; color: var(--_muted); }
    .art::before { content: ''; display: block; padding-top: 100%; }
    .art img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; }
    .art ha-icon { position: absolute; top: 0; right: 0; bottom: 0; left: 0; display: flex; align-items: center; justify-content: center; --mdc-icon-size: 56px; }
    .info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 6px; }
    .pill { display: inline-flex; align-self: flex-start; align-items: center; gap: 8px; max-width: 100%; padding: 6px 12px; border-radius: 99px; background: var(--_button); font-size: 13px; white-space: nowrap; }
    .dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--_muted); }
    .playing .dot { background: var(--_a); }
    .full .title { font-size: 22px; font-weight: 600; line-height: 1.2; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
    .sub, .next { color: var(--_muted); }
    .next { font-size: 13px; }
    .progress { margin-top: 6px; --slider-height: 6px; --slider-fill: var(--_a); --slider-rail: var(--_button); --slider-text: var(--_muted); }
    .transport { display: flex; align-items: center; justify-content: center; gap: 12px; margin-top: 8px; }
    .icon { flex: none; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; border-radius: 50%; background: var(--_button); }
    .mode { background: none; color: var(--_muted); }
    .mode.on, .small.on { color: var(--_a); }
    .full .skip { width: 64px; height: 64px; --mdc-icon-size: 32px; }
    .play { background: var(--_a); color: var(--_on-accent); }
    .full .play { width: 84px; height: 84px; --mdc-icon-size: 44px; }
    .volume { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
    .small { width: 44px; height: 44px; border-radius: var(--_button-radius); }
    .level { flex: 1; min-width: 0; --slider-height: 12px; --slider-fill: var(--_text); --slider-rail: var(--_button); --slider-text: var(--_muted); }
    .muted-volume .level { opacity: 0.45; }
    .sources { display: flex; flex-wrap: wrap; gap: 8px; }
    .source { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); font-size: 13px; --mdc-icon-size: 18px; }
    .source.on { color: var(--_a); }
    .tools { display: flex; flex-wrap: wrap; gap: 5px; }
    /* room for the queue and the search, over a card that shows little */
    .open-panel { position: relative; min-height: 340px; }
    .options { display: flex; flex-wrap: wrap; gap: 8px; max-height: 156px; overflow-y: auto; margin-top: 12px; }
    .options button { min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); }
    .options .on { background: var(--_a); color: var(--_on-accent); }
    .buttons { display: flex; gap: 8px; margin-top: 12px; }
    .buttons button { flex: 1 1 0; min-width: 0; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; padding: 0 8px; border-radius: var(--_button-radius); background: var(--_button); --mdc-icon-size: 20px; }
    .compact { display: flex; align-items: center; gap: 10px; padding: 10px 12px 10px 10px; }
    .compact .open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; text-align: left; }
    .compact .art { flex: none; width: 52px; border-radius: 12px; }
    .compact .art ha-icon { --mdc-icon-size: 24px; }
    .text { min-width: 0; display: block; }
    .compact .title, .compact .sub { display: block; }
    .compact .title { font-weight: 600; }
    .compact .sub { font-size: 13px; }
  `];
}
