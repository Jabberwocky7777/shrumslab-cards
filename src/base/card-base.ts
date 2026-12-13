import { LitElement, html, nothing, type PropertyDeclarations, type PropertyValues, type TemplateResult } from 'lit';
import { cssColor } from '../lib/color.ts';
import type { BaseConfig, Hass } from '../lib/types.ts';
import { validate, type CardKind } from '../lib/validate.ts';
import { t } from '../strings/index.ts';

const RENDER_MS = 1000;
const INTERACTION_MS = 2500;

/**
 * What every card shares: config checks, colours, and a `hass` that only leads to a render when an
 * entity the card shows has changed, at most once a second (at once right after a touch, so a
 * light tile answers immediately).
 */
export abstract class ShrumCard<C extends BaseConfig = BaseConfig> extends LitElement {
  static kind: CardKind;

  static override properties: PropertyDeclarations = {
    config: { state: true },
    hass: { attribute: false, noAccessor: true },
    preview: { type: Boolean },
  };

  declare config?: C;
  declare preview: boolean;

  /** On show in the card picker, which does not set `preview`. */
  private inPicker = false;

  private _hass?: Hass;
  private lastRender = 0;
  private lastTouch = -Infinity;
  private renderTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    this.preview = false;
    this.addEventListener('pointerdown', () => { this.lastTouch = Date.now(); }, { passive: true });
    this.addEventListener('click', () => { this.lastTouch = Date.now(); });
  }

  /** The entities this card shows; only their changes cause a render. */
  protected abstract entityIds(): string[];

  /** Extra things of `hass` to compare by identity, such as the registries. */
  protected watched(_hass: Hass): unknown[] { return []; }

  setConfig(config: C): void {
    validate((this.constructor as typeof ShrumCard).kind, config);
    this.config = config;
    this.toggleAttribute('theme', false);
    if (config.theme === 'auto') this.setAttribute('theme', 'auto');
    const accent = cssColor(config.accent);
    if (accent) this.style.setProperty('--_accent', accent);
    else this.style.removeProperty('--_accent');
    this.log('config', config);
  }

  get hass(): Hass | undefined { return this._hass; }

  set hass(hass: Hass | undefined) {
    const old = this._hass;
    this._hass = hass;
    if (!hass || (old && !this.changed(old, hass))) return;
    this.hassChanged(hass, old);
    this.renderSoon();
  }

  /** Runs when something the card shows has changed, before the render. */
  protected hassChanged(_hass: Hass, _old?: Hass): void {}

  private changed(old: Hass, hass: Hass): boolean {
    if (old.locale !== hass.locale || old.language !== hass.language) return true;
    if (this.entityIds().some((id) => old.states[id] !== hass.states[id])) return true;
    const before = this.watched(old);
    return this.watched(hass).some((v, i) => v !== before[i]);
  }

  /** A render when the last one is a second ago, or now right after a touch. */
  renderSoon(): void {
    if (this.renderTimer) return;
    const now = Date.now();
    const wait = RENDER_MS - (now - this.lastRender);
    if (wait <= 0 || !this.hasUpdated || now - this.lastTouch < INTERACTION_MS) { this.requestUpdate(); return; }
    this.renderTimer = setTimeout(() => { this.renderTimer = undefined; this.requestUpdate(); }, wait);
  }

  protected override updated(_changed: PropertyValues): void { this.lastRender = Date.now(); }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.renderTimer);
    this.renderTimer = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.inPicker = insidePicker(this);
    if (this.hasUpdated) this.requestUpdate(); // states may have changed while it was away
  }

  protected override render(): TemplateResult | typeof nothing {
    if (!this.config || !this._hass) return nothing;
    return this.renderCard(this._hass, this.config);
  }

  protected abstract renderCard(hass: Hass, config: C): TemplateResult | typeof nothing;

  /** Nothing to show: no height, and no gap in the dashboard either. Such a card also sets `connectedWhileHidden`. */
  protected setHidden(hidden: boolean): void {
    if (this.hidden === hidden) return;
    this.hidden = hidden;
    this.dispatchEvent(new CustomEvent('card-visibility-changed', { bubbles: true, composed: true, detail: { value: !hidden } }));
  }

  /** Being edited or picked: a card that is often hidden shows itself. */
  protected get onShow(): boolean { return this.preview || this.inPicker; }

  protected hint(key: string): TemplateResult {
    return html`<ha-card><div class="hint">${t(key)}</div></ha-card>`;
  }

  /** Console output only with `debug: true`: states can hold private things. */
  protected log(...args: unknown[]): void {
    if (this.config?.debug) console.debug(`[${this.localName}]`, ...args);
  }

  getCardSize(): number { return 3; }
}

function insidePicker(element: Element): boolean {
  for (let node: Element | null = element; node;) {
    if (node.localName === 'hui-card-picker' || node.hasAttribute('inert')) return true;
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return false;
}

export interface CardClass { getStubConfig(hass: Hass): Record<string, unknown> }

/** The first entities of a domain in the user's own install, for the picker preview. */
export function firstEntities(hass: Hass | undefined, domains: string[], count: number, ok: (id: string) => boolean = () => true): string[] {
  const all = Object.keys(hass?.states ?? {}).filter((id) => !hass?.entities?.[id]?.hidden);
  const found = domains.flatMap((domain) => all.filter((id) => id.startsWith(`${domain}.`) && ok(id)));
  // one that answers makes a better first impression
  const away = (id: string) => hass!.states[id]?.state === 'unavailable';
  return [...found.filter((id) => !away(id)), ...found.filter(away)].slice(0, count);
}
