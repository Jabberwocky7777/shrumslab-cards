import { LitElement, css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { tokens } from '../base/styles.ts';
import {
  SEARCH_GROUPS, configEntryOf, loadQueue, musicTools, playMediaCall, queueItemCall, searchMusic,
  type Queue, type QueueItem, type SearchGroup, type SearchItem,
} from '../lib/music-assistant.ts';
import type { Hass } from '../lib/types.ts';
import { t } from '../strings/index.ts';

const TYPING_MS = 700;

/**
 * The queue or the search box of a Music Assistant player, drawn over the now-playing card. Closes
 * with its ✕, Escape or a tap outside, by firing `close`.
 */
export class MusicPanel extends LitElement {
  static override properties: PropertyDeclarations = {
    hass: { attribute: false }, entity: { type: String }, mode: { type: String }, track: { type: String },
    queue: { state: true }, results: { state: true }, status: { state: true },
  };

  declare hass: Hass;
  declare entity: string;
  declare mode: 'queue' | 'search';
  /** What plays now: another song means another queue. */
  declare track?: string;
  declare private queue?: Queue;
  declare private results?: Record<SearchGroup, SearchItem[]>;
  declare private status: '' | 'loading' | 'failed';
  private asked = 0;
  private entry?: string;
  private typing?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    this.status = '';
  }

  private outside = (e: Event) => { if (!e.composedPath().includes(this)) this.close(); };
  private key = (e: KeyboardEvent) => { if (e.key === 'Escape') this.close(); };

  private close() { this.dispatchEvent(new CustomEvent('close')); }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('pointerdown', this.outside, true);
    document.addEventListener('keydown', this.key);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('pointerdown', this.outside, true);
    document.removeEventListener('keydown', this.key);
    clearTimeout(this.typing);
    this.asked++; // an answer that still comes is for nobody
  }

  protected override willUpdate(changed: Map<string, unknown>): void {
    if (this.mode === 'queue' && (changed.has('track') || changed.has('entity') || changed.has('mode'))) void this.load();
  }

  protected override firstUpdated(): void {
    (this.renderRoot.querySelector('input') ?? this.renderRoot.querySelector<HTMLElement>('.close'))?.focus();
  }

  /** Runs a question; only the last one asked may answer. */
  private async run<T>(ask: () => Promise<T>, done: (value: T) => void) {
    const mine = ++this.asked;
    this.status = 'loading';
    try {
      const value = await ask();
      if (mine !== this.asked) return;
      done(value);
      this.status = '';
    } catch {
      if (mine === this.asked) this.status = 'failed';
    }
  }

  private load() { return this.run(() => loadQueue(this.hass, this.entity), (queue) => { this.queue = queue; }); }

  private search(text: string) {
    clearTimeout(this.typing);
    const wanted = text.trim();
    if (wanted.length < 2) {
      this.asked++;
      this.results = undefined;
      this.status = '';
      return;
    }
    void this.run(async () => {
      this.entry = this.entry ?? await configEntryOf(this.hass, this.entity);
      if (!this.entry) throw new Error('no config entry');
      return searchMusic(this.hass, this.entry, wanted);
    }, (results) => { this.results = results; });
  }

  private typed(e: Event) {
    const { value } = e.target as HTMLInputElement;
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.search(value), TYPING_MS);
  }

  private submit(e: Event) {
    e.preventDefault();
    this.search(this.renderRoot.querySelector('input')!.value);
  }

  private async queueItem(domain: string, service: string, item: QueueItem) {
    const [data, target] = queueItemCall(domain, this.entity, item.id);
    try {
      await this.hass.callService(domain, service, data, target);
    } catch { /* Home Assistant shows what went wrong */ }
    void this.load();
  }

  private play(item: SearchItem) {
    const [domain, service, data, target] = playMediaCall(this.entity, item);
    Promise.resolve(this.hass.callService(domain, service, data, target)).catch(() => {});
    this.close();
  }

  private renderText(item: { title: string; sub: string }) {
    return html`<span class="text"><span class="name ellipsis">${item.title}</span>${item.sub ? html`<span class="sub ellipsis">${item.sub}</span>` : nothing}</span>`;
  }

  private renderQueue(): TemplateResult {
    const { queue } = this;
    if (!queue) return html`<div class="note">${t(this.status === 'failed' ? 'queue_failed' : 'loading')}</div>`;
    const tools = musicTools(this.hass, this.entity);
    return html`${queue.items.length ? nothing : html`<div class="note">${t('queue_empty')}</div>`}
      ${queue.items.map((item) => html`<div class="row">
        ${tools.playItem ? html`<button class="item" aria-label="${t('play_item')} ${item.title}" @click=${() => this.queueItem(tools.playItem!, 'play_queue_item', item)}>${this.renderText(item)}</button>`
          : html`<span class="item">${this.renderText(item)}</span>`}
        ${tools.removeItem ? html`<button class="remove" aria-label="${t('remove_item')}: ${item.title}" title=${t('remove_item')} @click=${() => this.queueItem(tools.removeItem!, 'remove_queue_item', item)}><ha-icon icon="mdi:playlist-remove"></ha-icon></button>` : nothing}
      </div>`)}
      ${queue.complete ? nothing : html`<div class="note">${t('only_next')}</div>`}`;
  }

  private renderResults() {
    const { results } = this;
    if (this.status) return html`<div class="note">${t(this.status === 'failed' ? 'search_failed' : 'loading')}</div>`;
    if (!results) return nothing;
    const groups = SEARCH_GROUPS.filter((g) => results[g].length);
    if (!groups.length) return html`<div class="note">${t('search_none')}</div>`;
    return groups.map((g) => html`<h3>${t(g)}</h3>${results[g].map((item) => html`
      <div class="row"><button class="item" aria-label="${t('play_item')} ${item.title}" @click=${() => this.play(item)}>${this.renderText(item)}</button></div>`)}`);
  }

  protected override render() {
    const search = this.mode === 'search';
    return html`<div class="head">
        ${search ? html`<form @submit=${this.submit}><input type="search" enterkeyhint="search" autocomplete="off" placeholder=${t('search_hint')} aria-label=${t('search_hint')} @input=${this.typed} /></form>`
          : html`<span class="title">${t('up_next')}</span>`}
        <button class="close" aria-label=${t('close')} title=${t('close')} @click=${this.close}><ha-icon icon="mdi:close"></ha-icon></button>
      </div>
      <div class="list" aria-live="polite">${search ? this.renderResults() : this.renderQueue()}</div>`;
  }

  static override styles = [tokens, css`
    :host { position: absolute; top: 0; right: 0; bottom: 0; left: 0; z-index: 1; display: flex; flex-direction: column; background: var(--_card); border-radius: var(--_radius); overflow: hidden; }
    .head { flex: none; display: flex; align-items: center; gap: 8px; padding: 10px 10px 6px 16px; }
    .title, form { flex: 1; min-width: 0; }
    .title { font-size: 17px; font-weight: 600; }
    /* 16px: smaller makes phones zoom in */
    input { width: 100%; height: 44px; padding: 0 14px; border: none; border-radius: var(--_button-radius); background: var(--_button); color: var(--_text); font: inherit; font-size: 16px; -webkit-appearance: none; appearance: none; }
    input::-webkit-search-cancel-button { display: none; }
    input:focus-visible { outline: 2px solid var(--_accent, var(--_music)); }
    .close, .remove { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: var(--_button-radius); }
    .close { background: var(--_button); }
    .remove { color: var(--_muted); --mdc-icon-size: 22px; }
    .list { flex: 1; min-height: 0; overflow-y: auto; padding: 0 10px 10px; -webkit-overflow-scrolling: touch; }
    h3 { margin: 10px 6px 4px; font-size: 13px; font-weight: 500; color: var(--_muted); }
    .row { display: flex; align-items: center; gap: 4px; }
    .item { flex: 1; min-width: 0; display: flex; align-items: center; min-height: 50px; padding: 4px 8px; border-radius: 10px; }
    .text { min-width: 0; }
    .name, .sub { display: block; }
    .sub { font-size: 13px; color: var(--_muted); }
    .note { padding: 12px 8px; color: var(--_muted); }
  `];
}

if (!customElements.get('shrumslab-music-panel')) customElements.define('shrumslab-music-panel', MusicPanel);
