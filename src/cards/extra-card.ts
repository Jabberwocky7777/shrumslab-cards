import type { CardConfig, Hass } from '../lib/types.ts';
import { nestedCard, type CardElement } from './nested-card.ts';

/**
 * One card of `extra_cards`, in a shadow root and a `hui-card` of its own, as in a stack.
 * Bubble Card hides a closed pop-up by hiding the nearest `hui-card` around it (or the element
 * around its root). Without this that is the one that holds the whole layout.
 */
export class ExtraCard extends HTMLElement {
  private card?: CardElement;
  private _hass?: Hass;
  private _preview = false;

  /** @param make makes a bare card, for pages without Home Assistant's `hui-card` */
  load(config: CardConfig, make: (config: CardConfig) => CardElement): this {
    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    this.card = nestedCard(config, this._hass, this._preview, make);
    root.appendChild(this.card);
    return this;
  }

  set hass(hass: Hass | undefined) {
    this._hass = hass;
    if (this.card) this.card.hass = hass;
  }

  set preview(preview: boolean) {
    this._preview = preview;
    if (this.card) this.card.preview = preview;
  }
}

if (!customElements.get('shrumslab-extra-card')) customElements.define('shrumslab-extra-card', ExtraCard);
