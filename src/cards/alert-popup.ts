import { LitElement, css, html, nothing, type PropertyDeclarations } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { alertStyles, renderAlert } from '../base/alert-row.ts';
import { tokens } from '../base/styles.ts';
import { feedAway, readFeed, shownItems } from '../lib/feed.ts';
import type { FeedConfig, Hass } from '../lib/types.ts';
import { t } from '../strings/index.ts';

/**
 * The alerts of a feed over the page: in the middle of a tablet, at the bottom of a phone. Closes
 * with its ✕, Escape, a tap outside or after a while without a touch, by firing `close`.
 *
 * It is a <dialog> element because Panel Layout scales and clips its cards, and only the browser's
 * top layer is free of that.
 */
export class AlertPopup extends LitElement {
  static override properties: PropertyDeclarations = {
    hass: { attribute: false }, feed: { attribute: false }, empty: { type: String }, seconds: { type: Number },
  };

  declare hass: Hass;
  declare feed: FeedConfig;
  /** The text when there are no alerts. */
  declare empty?: string;
  declare seconds: number;
  private timer?: ReturnType<typeof setTimeout>;

  private get dialog() { return this.renderRoot.querySelector('dialog'); }

  private close = () => {
    if (this.dialog?.open) this.dialog.close?.(); // gives the focus back to the chip
    this.dispatchEvent(new CustomEvent('close'));
  };

  private restart = () => {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.close, this.seconds * 1000);
  };

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('pointerdown', this.restart);
    this.addEventListener('keydown', this.restart);
    this.restart();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.timer);
  }

  protected override firstUpdated(): void {
    const { dialog } = this;
    if (dialog?.showModal) dialog.showModal();
    else dialog?.setAttribute('open', ''); // very old browsers: it still covers the page
  }

  private outside = (e: Event) => { if (e.target === e.currentTarget) this.close(); };
  private cancel = (e: Event) => { e.preventDefault(); this.close(); };

  protected override render() {
    const { hass, feed } = this;
    const items = shownItems(readFeed(hass, feed), feed);
    return html`<dialog aria-label=${t('alerts')} @click=${this.outside} @cancel=${this.cancel}><div class="sheet">
      <div class="head"><span class="title">${t('alerts')}</span>
        <button class="close" aria-label=${t('close')} title=${t('close')} @click=${this.close}><ha-icon icon="mdi:close"></ha-icon></button></div>
      <div class="rows" role=${items.length ? 'list' : nothing}>${items.length ? repeat(items, (item) => item.key, (item) => renderAlert(hass, feed, item, this.close))
        : html`<div class="none">${feedAway(hass, feed) ? t('unavailable') : this.empty || t('all_good')}</div>`}</div>
    </div></dialog>`;
  }

  static override styles = [tokens, alertStyles, css`
    :host { position: absolute; }
    dialog { position: fixed; top: 0; right: 0; bottom: 0; left: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 16px; border: none; background: rgba(0, 0, 0, 0.6); color: inherit; }
    dialog[open] { display: flex; align-items: center; justify-content: center; }
    dialog::backdrop { background: none; }
    .sheet { display: flex; flex-direction: column; width: 100%; max-width: 560px; max-height: 100%; border-radius: var(--_radius); background: var(--_card); color: var(--_text); overflow: hidden; }
    .head { flex: none; display: flex; align-items: center; gap: 8px; padding: 10px 10px 6px 18px; }
    .title { flex: 1; font-size: 17px; font-weight: 600; }
    .close { flex: none; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: var(--_button-radius); background: var(--_button); }
    .rows { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 10px 12px; -webkit-overflow-scrolling: touch; }
    .alert-row + .alert-row { margin-top: 8px; }
    .none { padding: 12px 8px; color: var(--_muted); }
    @media (max-width: 600px) {
      dialog { padding: 0; }
      dialog[open] { align-items: flex-end; }
      .sheet { max-width: none; max-height: 85%; border-radius: var(--_radius) var(--_radius) 0 0; }
      .rows { padding-bottom: calc(12px + env(safe-area-inset-bottom, 0px)); }
    }
  `];
}

if (!customElements.get('shrumslab-alert-popup')) customElements.define('shrumslab-alert-popup', AlertPopup);
