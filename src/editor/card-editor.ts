import { LitElement, html, nothing } from 'lit';
import type { BaseConfig, Hass } from '../lib/types.ts';
import { validate, type CardKind } from '../lib/validate.ts';
import { en } from '../strings/en.ts';
import './fields.ts';
import './layout-cards.ts';
import { loadEditorElements } from './load.ts';
import { SPECS } from './specs.ts';
import { editorStyles } from './styles.ts';

/** The visual editor of every card: the fields of its kind, and `config-changed` for Home Assistant. */
export class CardEditor extends LitElement {
  static override properties = {
    hass: { attribute: false }, lovelace: { attribute: false }, kind: { type: String }, config: { state: true }, ready: { state: true },
  };

  declare hass?: Hass;
  declare lovelace?: unknown;
  declare kind: CardKind;
  declare private config?: BaseConfig;
  declare private ready: boolean;

  constructor() {
    super();
    this.ready = false;
    this.lovelace = undefined; // Home Assistant only sets it when the editor has the property
  }

  static override styles = editorStyles;

  /** Throws for a config the form cannot show; Home Assistant then offers its YAML editor. */
  setConfig(config: BaseConfig): void {
    validate(this.kind, config);
    this.config = config;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    void loadEditorElements().then(() => { this.ready = true; });
  }

  private changed(e: CustomEvent) {
    e.stopPropagation();
    this.config = e.detail.value;
    this.dispatchEvent(new CustomEvent('config-changed', { bubbles: true, composed: true, detail: { config: e.detail.value } }));
  }

  protected override render() {
    if (!this.config || !this.hass) return nothing;
    if (!this.ready) return html`<p class="help">${en.editor.loading}</p>`;
    return html`<shrumslab-fields .hass=${this.hass} .lovelace=${this.lovelace} .data=${this.config} .fields=${SPECS[this.kind]} .scope=${this.kind}
      @fields-changed=${this.changed}></shrumslab-fields>`;
  }
}

if (!customElements.get('shrumslab-card-editor')) customElements.define('shrumslab-card-editor', CardEditor);
