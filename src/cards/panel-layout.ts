import { LitElement, css, html, nothing, type PropertyDeclarations } from 'lit';
import { cssLength, fitScale } from '../lib/fit.ts';
import type { CardConfig, Hass, PanelLayoutConfig } from '../lib/types.ts';
import { validate } from '../lib/validate.ts';
import { tokens } from '../base/styles.ts';
import { t } from '../strings/index.ts';
import { ExtraCard } from './extra-card.ts';
import { nestedCard, type CardElement } from './nested-card.ts';

type Path = (string | number)[];

/**
 * Columns of other cards for a fixed-size screen. Not a ShrumCard: its children need every `hass`,
 * and decide for themselves when to render.
 */
export class PanelLayoutCard extends LitElement {
  static override properties: PropertyDeclarations = {
    config: { state: true },
    header: { state: true },
    columns: { state: true },
    extra: { state: true },
    stacked: { state: true },
    preview: { type: Boolean },
    hass: { attribute: false, noAccessor: true },
  };

  declare private config?: PanelLayoutConfig;
  declare private header?: CardElement;
  declare private columns: CardElement[][];
  declare private extra: CardElement[];
  declare private stacked: boolean;
  declare preview: boolean;
  private _hass?: Hass;
  private helpers?: Awaited<ReturnType<NonNullable<typeof window.loadCardHelpers>>>;
  private observer?: ResizeObserver;
  private frame = 0;
  private build = 0;

  constructor() {
    super();
    this.columns = [];
    this.extra = [];
    this.stacked = false;
    this.preview = false;
  }

  static getStubConfig(hass: Hass) {
    const first = (domain: string) => Object.keys(hass?.states ?? {}).find((id) => id.startsWith(`${domain}.`)) ?? '';
    return {
      header: { type: 'custom:shrumslab-status-bar-card', chips: [] },
      columns: [
        { weight: 1, cards: [{ type: 'custom:shrumslab-now-playing-card', entity: first('media_player') }] },
        { weight: 1, cards: [{ type: 'custom:shrumslab-tile-grid-card', title: 'Lights', tiles: first('light') ? [{ entity: first('light') }] : [] }] },
      ],
    };
  }

  setConfig(config: PanelLayoutConfig): void {
    validate('panel-layout', config);
    const old = this.config;
    this.config = config;
    this.toggleAttribute('theme', false);
    if (config.theme === 'auto') this.setAttribute('theme', 'auto');
    void this.createCards(old);
  }

  get hass(): Hass | undefined { return this._hass; }
  set hass(hass: Hass | undefined) {
    this._hass = hass;
    for (const card of this.cards()) card.hass = hass;
  }

  private cards(): CardElement[] {
    return [...(this.header ? [this.header] : []), ...this.columns.flat(), ...this.extra];
  }

  /** Makes the child cards. A card whose config did not change keeps its element, so editing one does not reset the rest. */
  private async createCards(old?: PanelLayoutConfig): Promise<void> {
    const build = ++this.build;
    this.helpers = this.helpers ?? await window.loadCardHelpers?.();
    if (build !== this.build || !this.config || !this.helpers) return;
    const kept = new Map<string, CardElement[]>();
    const keptExtra = new Map<string, CardElement[]>();
    if (old) {
      for (const card of this.cards()) {
        const pool = card instanceof ExtraCard ? keptExtra : kept;
        const key = JSON.stringify(card.__shrumConfig);
        pool.set(key, [...(pool.get(key) ?? []), card]);
      }
    }
    const make = (config: CardConfig) => kept.get(JSON.stringify(config))?.shift() ?? this.createCard(config);
    const { header, columns = [], extra_cards: extra = [] } = this.config;
    this.header = header ? make(header) : undefined;
    this.columns = columns.map((column) => (column.cards ?? []).map(make));
    // a pop-up with the same config as a card in a column is still another element
    this.extra = extra.map((config) => keptExtra.get(JSON.stringify(config))?.shift() ?? this.createExtra(config));
    this.hass = this._hass;
  }

  private createExtra(config: CardConfig): CardElement {
    const extra = document.createElement('shrumslab-extra-card') as ExtraCard & CardElement;
    extra.__shrumConfig = config;
    extra.hass = this._hass;
    extra.preview = this.preview;
    return extra.load(config, (c) => this.helpers!.createCardElement(c));
  }

  private createCard(config: CardConfig): CardElement {
    const card = nestedCard(config, this._hass, this.preview, (c) => this.helpers!.createCardElement(c));
    card.__shrumConfig = config;
    card.hass = this._hass;
    if (this.preview) card.preview = true;
    if (card.localName === 'hui-card') return card;
    // Home Assistant asks for a new element when a custom card's code arrives late
    card.addEventListener('ll-rebuild', (e) => {
      e.stopPropagation();
      const fresh = this.createCard(config);
      const swap = (c: CardElement) => (c === card ? fresh : c);
      if (this.header === card) this.header = fresh;
      this.columns = this.columns.map((column) => column.map(swap));
    }, { once: true });
    return card;
  }

  private resized = () => {
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(() => this.fit());
  };

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener('resize', this.resized);
    this.observer = new ResizeObserver(this.resized);
    this.observer.observe(this);
    if (this.hasUpdated) {
      this.observeContent();
      this.requestUpdate(); // edit mode puts the card in another place
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener('resize', this.resized);
    this.observer?.disconnect();
    cancelAnimationFrame(this.frame);
  }

  private observeContent() {
    const inner = this.renderRoot.querySelector('.inner');
    if (inner) this.observer?.observe(inner);
  }

  protected override firstUpdated(): void { this.observeContent(); }

  protected override updated(changed: Map<string, unknown>): void {
    if (changed.has('preview')) for (const card of this.cards()) card.preview = this.preview;
    this.resized();
  }

  /** Stacks the columns on a narrow screen, or scales everything down until it fits the height. */
  private fit() {
    const inner = this.renderRoot.querySelector<HTMLElement>('.inner');
    const outer = this.renderRoot.querySelector<HTMLElement>('.outer');
    if (!inner || !outer || !this.config || !this.isConnected) return;
    const width = this.clientWidth;
    if (!width) return; // not on screen yet
    const stacked = width < Number(this.config.stack_below ?? 700);
    if (stacked !== this.stacked) {
      this.stacked = stacked; // renders, and comes back here
      return;
    }
    const draw = (scale: number) => {
      inner.style.width = scale < 1 ? `${100 / scale}%` : '';
      inner.style.transform = scale < 1 ? `scale(${scale})` : '';
      return inner.offsetHeight;
    };
    const scale = this.config.fit === false || stacked ? 1 : fitScale(this.available(outer), draw);
    const height = draw(scale);
    outer.style.height = scale < 1 ? `${Math.ceil(height * scale)}px` : '';
    this.style.setProperty('--shrum-scale', String(Math.round(scale * 1000) / 1000));
  }

  /** The height there is: `max_height`, or the screen below the top of this card. */
  private available(outer: HTMLElement): number {
    const max = this.config?.max_height;
    if (max !== undefined && max !== '') {
      const text = String(max).trim();
      const [, number, unit] = /^([\d.]+)(px|d?vh|)$/.exec(text) ?? [];
      if (number) return unit.endsWith('vh') ? (Number(number) / 100) * window.innerHeight : Number(number);
    }
    return window.innerHeight - Math.max(0, outer.getBoundingClientRect().top + window.scrollY);
  }

  /**
   * Where this card is in the dashboard, while it can be edited there. In a panel, masonry or
   * sidebar view Home Assistant puts `hui-card-options` around a card; it knows the path.
   */
  private get place(): Path | undefined {
    const path = this.preview ? this.closest<CardElement>('hui-card-options')?.path : undefined;
    return Array.isArray(path) ? path : undefined;
  }

  /** Opens Home Assistant's editor for this card, or for one of the cards in it. */
  private edit(...inside: Path) {
    const place = this.place;
    if (!place) return;
    // older versions know a card by two numbers, and cannot reach a card inside another
    const path = place.some((part) => typeof part === 'string') ? [...place, ...inside] : place;
    this.dispatchEvent(new CustomEvent('ll-edit-card', { bubbles: true, composed: true, detail: { path } }));
  }

  /** In edit mode a card does nothing but open its editor, as in the sections view. */
  private editable(card: CardElement, editing: boolean, ...inside: Path) {
    if (!editing) return card;
    const type = String(card.__shrumConfig?.type ?? '').replace(/^custom:/, '');
    const name = window.customCards?.find((c) => c.type === type)?.name ?? type;
    return html`<div class="cell"><div inert>${card}</div>
      <button class="edit" aria-label="${t('edit')} ${name}" title="${t('edit')} ${name}" @click=${() => this.edit(...inside)}><ha-icon icon="mdi:pencil"></ha-icon></button></div>`;
  }

  protected override render() {
    if (!this.config) return nothing;
    const editing = Boolean(this.place);
    const columns = this.config.columns ?? [];
    const gap = cssLength(this.config.gap, '14px');
    const padding = cssLength(this.config.padding, '8px 12px');
    const empty = !this.header && !this.columns.some((c) => c.length);
    return html`${editing ? html`<button class="edit-layout" @click=${() => this.edit()}><ha-icon icon="mdi:pencil"></ha-icon>${t('edit_layout')}</button>` : nothing}
      <div class="outer"><div class="inner ${this.stacked ? 'stacked' : ''}" style="padding: ${padding}; --gap: ${gap}">
        ${this.header ? html`<div class="header">${this.editable(this.header, editing, 'header')}</div>` : nothing}
        ${empty && this.preview ? html`<div class="hint">${t('empty_layout')}</div>` : nothing}
        <div class="columns">${this.columns.map((cards, i) => html`<div class="column" style="flex-grow: ${Number(columns[i]?.weight) || 1}">${cards.map((card, j) => this.editable(card, editing, 'columns', i, 'cards', j))}</div>`)}</div>
      </div></div>
      <div class="extra ${this.preview ? 'shown' : ''}">${this.extra.map((card, i) => this.editable(card, editing, 'extra_cards', i))}</div>`;
  }

  getCardSize(): number { return 12; }
  getGridOptions() { return { columns: 'full', rows: 'auto', min_columns: 12 }; }

  static override styles = [tokens, css`
    :host { background: var(--_page); }
    .outer { overflow: hidden; }
    .inner { transform-origin: 0 0; }
    .header { margin-bottom: 10px; }
    .columns { display: flex; align-items: flex-start; gap: var(--gap); }
    .column { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
    .stacked .columns { flex-direction: column; align-items: stretch; gap: 12px; }
    .stacked .column { flex: none; }
    /* pop-ups position themselves; as empty boxes they take no room */
    .extra { height: 0; }
    /* while editing they are drawn in the page, and must not cover what is below */
    .extra.shown { height: auto; }
    .header > :not([hidden]), .column > :not([hidden]), .cell > div > :not([hidden]) { display: block; }
    .cell { position: relative; min-height: 48px; }
    .edit { position: absolute; top: 0; right: 0; bottom: 0; left: 0; width: 100%; border: 1px dashed var(--_muted); border-radius: var(--_radius); }
    .edit ha-icon { position: absolute; top: 4px; right: 4px; padding: 10px; border-radius: 50%; background: var(--_text); color: var(--_page); --mdc-icon-size: 20px; }
    .edit:hover { background: rgba(127, 127, 127, 0.25); }
    .edit-layout { display: flex; align-items: center; gap: 8px; min-height: 44px; margin: 8px 12px 0; padding: 0 16px; border-radius: 99px; background: var(--_text); color: var(--_page); font-weight: 600; --mdc-icon-size: 20px; }
  `];
}
