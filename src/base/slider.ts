import { LitElement, css, html, nothing } from 'lit';
import { clamp } from '../lib/media.ts';

/**
 * A touch slider from 0 to 1. While a finger is on it, it draws itself (only a transform changes)
 * and reports `slide` events; the card around it does not render. `slide-end` has the final value.
 */
export class ShrumSlider extends LitElement {
  static override properties = {
    value: { type: Number },
    label: { type: String },
    disabled: { type: Boolean, reflect: true },
    step: { type: Number },
    format: { attribute: false },
    show: { type: String },
    end: { attribute: false },
  };

  declare value: number;
  declare label: string;
  declare disabled: boolean;
  declare step: number;
  /** The value as text, for the label beside (or under) the track and for screen readers. */
  declare format: (value: number) => string;
  /** Where that text goes: 'beside', 'below' (with `end` at the right), or nowhere. */
  declare show: string;
  declare end?: string;
  private dragging = false;
  private local = 0;

  constructor() {
    super();
    this.value = 0;
    this.label = '';
    this.disabled = false;
    this.step = 0.05;
    this.show = '';
    this.format = (v) => `${Math.round(v * 100)}%`;
  }

  static override styles = css`
    :host { display: block; min-width: 0; }
    .wrap { display: flex; align-items: center; gap: 10px; }
    .wrap.below { display: block; }
    .labels { display: flex; justify-content: space-between; margin-top: -10px; font-size: 13px; }
    .value { flex: none; width: 44px; text-align: right; font-size: 14px; }
    .labels, .value { color: var(--slider-text, currentColor); font-variant-numeric: tabular-nums; }
    .track { position: relative; flex: 1; min-width: 0; height: 44px; cursor: pointer; touch-action: none; }
    :host([disabled]) .track { cursor: default; touch-action: auto; }
    .rail { position: absolute; left: 0; right: 0; top: 50%; height: var(--slider-height, 10px); margin-top: calc(var(--slider-height, 10px) / -2); border-radius: 99px; background: var(--slider-rail, rgba(255, 255, 255, 0.12)); overflow: hidden; }
    .fill { height: 100%; background: var(--slider-fill, currentColor); transform-origin: left; }
    .track:focus-visible { outline: 2px solid currentColor; border-radius: 8px; }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.dragging = false;
  }

  override willUpdate(): void { if (!this.dragging) this.local = clamp(Number(this.value) || 0, 0, 1); }

  protected override render() {
    const shown = this.local;
    const text = this.format(shown);
    const below = this.show === 'below';
    return html`<div class="wrap ${below ? 'below' : ''}">
      <div class="track" role="slider" tabindex=${this.disabled ? -1 : 0} aria-label=${this.label}
        aria-disabled=${this.disabled} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(shown * 100)} aria-valuetext=${text}
        @pointerdown=${this.down} @pointermove=${this.move} @pointerup=${this.up} @pointercancel=${this.cancel} @keydown=${this.key}>
        <div class="rail"><div class="fill" style="transform: scaleX(${shown})"></div></div>
      </div>
      ${below ? html`<div class="labels"><span class="start">${text}</span><span>${this.end ?? ''}</span></div>` : nothing}
      ${this.show === 'beside' ? html`<span class="value">${text}</span>` : nothing}
    </div>`;
  }

  private read(e: PointerEvent): number {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return box.width ? clamp((e.clientX - box.left) / box.width, 0, 1) : 0;
  }

  private report(value: number, event: 'slide' | 'slide-end') {
    this.value = value;
    this.local = value;
    this.requestUpdate();
    this.dispatchEvent(new CustomEvent(event, { detail: { value } }));
  }

  private down(e: PointerEvent) {
    if (this.disabled || e.button !== 0) return;
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    this.dragging = true;
    this.report(this.read(e), 'slide');
  }

  private move(e: PointerEvent) { if (this.dragging) this.report(this.read(e), 'slide'); }

  private up(e: PointerEvent) {
    if (!this.dragging) return;
    this.dragging = false;
    this.report(this.read(e), 'slide-end');
  }

  private cancel() {
    if (!this.dragging) return;
    this.dragging = false;
    this.report(this.local, 'slide-end');
  }

  private key(e: KeyboardEvent) {
    const by: Record<string, number> = { ArrowRight: this.step, ArrowUp: this.step, ArrowLeft: -this.step, ArrowDown: -this.step };
    if (this.disabled || !(e.key in by)) return;
    e.preventDefault();
    this.report(clamp(this.local + by[e.key], 0, 1), 'slide-end');
  }
}

if (!customElements.get('shrumslab-slider')) customElements.define('shrumslab-slider', ShrumSlider);
