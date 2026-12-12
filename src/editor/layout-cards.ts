import { LitElement, html, nothing } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { addItem, deepEqual, moveItem, removeItem, replaceItem, setKey } from '../lib/editing.ts';
import type { CardConfig, Hass, PanelLayoutConfig } from '../lib/types.ts';
import { en } from '../strings/en.ts';
import { tool } from './fields.ts';
import { COLUMN_FIELDS } from './specs.ts';
import { editorStyles } from './styles.ts';

const words = en.editor as Record<string, string>;
type Place = 'header' | 'extra' | number;

/**
 * The cards of the layout card, edited the way Home Assistant's own stack cards do it: a tab per
 * place (header, columns, pop-ups), a tab per card, and Home Assistant's card picker and card
 * editor, which also show a broken card as YAML on its own.
 */
export class LayoutCardsEditor extends LitElement {
  static override properties = {
    hass: { attribute: false }, lovelace: { attribute: false }, data: { attribute: false },
    place: { state: true }, selected: { state: true }, gui: { state: true }, guiAvailable: { state: true }, generation: { state: true },
  };

  declare hass?: Hass;
  declare lovelace?: unknown;
  declare data: PanelLayoutConfig;
  declare private place: Place;
  declare private selected: number;
  declare private gui: boolean;
  declare private guiAvailable: boolean;
  declare private generation: number; // a new card editor after cards were moved or removed

  constructor() {
    super();
    this.place = 0;
    this.selected = 0;
    this.gui = true;
    this.guiAvailable = true;
    this.generation = 0;
  }

  static override styles = editorStyles;

  private get columns() { return this.data.columns ?? []; }

  private get cards(): CardConfig[] {
    if (this.place === 'header') return this.data.header ? [this.data.header] : [];
    if (this.place === 'extra') return this.data.extra_cards ?? [];
    return this.columns[this.place]?.cards ?? [];
  }

  private emit(data: object) {
    this.data = data as PanelLayoutConfig;
    this.dispatchEvent(new CustomEvent('fields-changed', { detail: { value: data } }));
  }

  private setCards(cards: CardConfig[]) {
    if (this.place === 'header') this.emit(setKey(this.data, 'header', cards[0]));
    else if (this.place === 'extra') this.emit(setKey(this.data, 'extra_cards', cards));
    else this.emit({ ...this.data, columns: replaceItem(this.columns, this.place, { ...this.columns[this.place], cards }) });
  }

  private go(place: Place) {
    this.place = place;
    this.select(0);
  }

  private select(index: number) {
    this.selected = Math.max(0, index);
    this.gui = true;
    this.guiAvailable = true;
    this.generation++;
  }

  private addColumn() {
    this.emit({ ...this.data, columns: addItem(this.columns, { weight: 1, cards: [] }) });
    this.go(this.columns.length - 1);
  }

  private cardChanged(e: CustomEvent) {
    e.stopPropagation();
    const { config, error, guiModeAvailable } = e.detail;
    this.guiAvailable = guiModeAvailable !== false;
    // the editor also reports the config it was given, and a broken one is not worth keeping
    if (error || !config || deepEqual(config, this.cards[this.selected])) return;
    this.setCards(replaceItem(this.cards, this.selected, config));
  }

  private renderCard() {
    const { cards, selected } = this;
    const card = cards[selected];
    if (!card) {
      return html`<hui-card-picker .hass=${this.hass} .lovelace=${this.lovelace} @config-changed=${(e: CustomEvent) => {
        e.stopPropagation();
        this.setCards(addItem(cards, e.detail.config));
        this.select(cards.length);
      }}></hui-card-picker>`;
    }
    const toggle = () => this.renderRoot.querySelector<HTMLElement & { toggleMode?: () => void }>('hui-card-element-editor')?.toggleMode?.();
    const move = (by: number) => { this.setCards(moveItem(cards, selected, by)); this.select(selected + by); };
    return html`<div class="tools card-tools">
        ${tool(this.gui ? 'mdi:code-braces' : 'mdi:format-list-bulleted', this.gui ? 'yaml' : 'visual', toggle, !this.guiAvailable, 'first')}
        ${this.place === 'header' ? nothing : html`${tool('mdi:arrow-left', 'move_before', () => move(-1), selected === 0)}
          ${tool('mdi:arrow-right', 'move_after', () => move(1), selected === cards.length - 1)}`}
        ${tool('mdi:delete', 'remove', () => { this.setCards(removeItem(cards, selected)); this.select(selected - 1); })}
      </div>
      ${keyed(`${this.place}/${selected}/${this.generation}`, html`<hui-card-element-editor .hass=${this.hass} .lovelace=${this.lovelace} .value=${card}
        @config-changed=${this.cardChanged}
        @GUImode-changed=${(e: CustomEvent) => {
          e.stopPropagation();
          this.gui = e.detail.guiMode;
          this.guiAvailable = e.detail.guiModeAvailable;
        }}></hui-card-element-editor>`)}`;
  }

  private renderColumnTools(index: number) {
    const move = (by: number) => { this.emit({ ...this.data, columns: moveItem(this.columns, index, by) }); this.go(index + by); };
    return html`<shrumslab-fields .hass=${this.hass} .data=${this.columns[index] ?? {}} .fields=${COLUMN_FIELDS}
        @fields-changed=${(e: CustomEvent) => { e.stopPropagation(); this.emit({ ...this.data, columns: replaceItem(this.columns, index, e.detail.value) }); }}></shrumslab-fields>
      <div class="tools column-tools">
        ${tool('mdi:arrow-left', 'move_before', () => move(-1), index === 0)}${tool('mdi:arrow-right', 'move_after', () => move(1), index === this.columns.length - 1)}
        ${tool('mdi:delete', 'remove', () => { this.emit({ ...this.data, columns: removeItem(this.columns, index) }); this.go(Math.max(0, index - 1)); })}</div>`;
  }

  protected override render() {
    const { place, columns, cards } = this;
    const tab = (to: Place, label: string) => html`<button type="button" role="tab" aria-selected=${place === to} @click=${() => this.go(to)}>${label}</button>`;
    const exists = typeof place !== 'number' || place < columns.length;
    return html`<div class="tabs places" role="tablist">${tab('header', words.header)}${columns.map((_c, i) => tab(i, `${words.column} ${i + 1}`))}
        <button type="button" class="add-column" title=${words.add_column} aria-label=${words.add_column} @click=${this.addColumn}>+</button>${tab('extra', words.extra)}</div>
      ${!exists ? nothing : html`<div class="box"><div class="content">
        ${typeof place === 'number' ? this.renderColumnTools(place) : html`<p class="help">${words[`${place}_help`]}</p>`}
        ${place === 'header' ? nothing : html`<div class="tabs cards" role="tablist" aria-label=${words.cards}>
          ${cards.map((_c, i) => html`<button type="button" role="tab" aria-selected=${i === this.selected} @click=${() => this.select(i)}>${i + 1}</button>`)}
          <button type="button" role="tab" class="add-card" title=${words.add} aria-label=${words.add} aria-selected=${this.selected >= cards.length} @click=${() => this.select(cards.length)}>+</button></div>`}
        ${this.renderCard()}
      </div></div>`}`;
  }
}

if (!customElements.get('shrumslab-layout-cards')) customElements.define('shrumslab-layout-cards', LayoutCardsEditor);
