// Plain stand-ins for the Home Assistant elements the cards and editors use. They have the same
// names, properties and events as the real ones, and only as much looks as a screenshot needs.
import * as mdi from '/node_modules/@mdi/js/mdi.js';

const define = (name, element) => { if (!customElements.get(name)) customElements.define(name, element); };
const fire = (node, type, detail) => node.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail }));
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

define('ha-card', class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>:host{display:block;background:var(--ha-card-background,var(--card-background-color,#fff));
      border:1px solid #444;border-radius:12px;transition:all .3s}</style><slot></slot>`;
  }
});

define('ha-icon', class extends HTMLElement {
  static observedAttributes = ['icon'];
  connectedCallback() { this.draw(); }
  attributeChangedCallback() { this.draw(); }
  draw() {
    const name = (this.getAttribute('icon') ?? '').replace(/^mdi:/, 'mdi-').replace(/-(\w)/g, (_m, c) => c.toUpperCase());
    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>:host{display:inline-flex;align-items:center;justify-content:center;vertical-align:middle}
      svg{width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);fill:currentcolor;display:block}</style>
      <svg viewBox="0 0 24 24"><path d="${mdi[name] ?? mdi.mdiHelpCircleOutline}"></path></svg>`;
  }
});

/* ---------- ha-form: one plain control per selector ---------- */

const FORM_CSS = `:host{display:block;color:var(--primary-text-color)}label{display:block;margin:0 0 14px}label>b{display:block;font-size:13px;font-weight:500;margin-bottom:4px}
  small{display:block;margin-top:4px;font-size:12px;color:var(--secondary-text-color)}input:not([type=checkbox]):not([type=color]),select,textarea{width:100%;box-sizing:border-box;height:44px;
  padding:0 12px;border:0;border-bottom:1px solid var(--secondary-text-color);border-radius:6px 6px 0 0;background:var(--secondary-background-color);color:inherit;font:inherit}
  select[multiple],textarea{height:84px;padding:8px 12px}label.bool{display:grid;grid-template-columns:1fr auto;align-items:center}label.bool small{grid-column:1}
  input[type=checkbox]{width:36px;height:20px;accent-color:var(--primary-color)}`;

class HaForm extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }
  set hass(v) { this._hass = v; this.queue(); }
  set data(v) { this._data = v; this.queue(); }
  get data() { return this._data; }
  set schema(v) { this._schema = v; this.queue(); }
  get schema() { return this._schema; }
  queue() {
    if (this.queued) return;
    this.queued = true;
    queueMicrotask(() => { this.queued = false; this.draw(); });
  }
  change(name, value) {
    this._data = { ...this._data, [name]: value };
    fire(this, 'value-changed', { value: this._data });
  }
  draw() {
    if (!this._schema) return;
    // keep the controls (and the focus) when only the values changed
    if (this.drawn !== this._schema) {
      this.drawn = this._schema;
      this.controls = this._schema.map((field) => ({ field, ...this.control(field) }));
      this.shadowRoot.replaceChildren(el('style', { textContent: FORM_CSS }), ...this.controls.map(({ field, input }) => {
        const label = el('label', { className: 'boolean' in field.selector ? 'bool' : '' },
          el('b', { textContent: this.computeLabel(field) }), input, el('small', { textContent: this.computeHelper(field) }));
        label.dataset.field = field.name;
        return label;
      }));
    }
    for (const { field, write } of this.controls) write(this._data?.[field.name]);
  }
  control({ name, selector }) {
    const [kind] = Object.keys(selector);
    const options = selector[kind] ?? {};
    const change = (value) => this.change(name, value);
    const idle = (input, write) => (v) => { if (this.shadowRoot.activeElement !== input) write(v); };
    if (kind === 'boolean') {
      const input = el('input', { type: 'checkbox', onchange: () => change(input.checked) });
      return { input, write: (v) => { input.checked = Boolean(v); } };
    }
    const registry = { entity: 'states', area: 'areas', floor: 'floors' }[kind];
    if (kind === 'select' || registry) {
      const items = this._hass?.[registry] ?? {};
      const list = kind === 'select' ? options.options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o))
        : Object.keys(items).filter((id) => !options.filter?.domain || options.filter.domain.includes(id.split('.')[0]))
          .map((id) => ({ value: id, label: items[id].name ?? items[id].attributes?.friendly_name ?? id }));
      const input = el('select', { multiple: Boolean(options.multiple) }, ...(options.multiple ? [] : [el('option', { value: '' })]),
        ...list.map((o) => el('option', { value: o.value, textContent: o.label })));
      input.onchange = () => change(options.multiple ? [...input.selectedOptions].map((o) => o.value) : input.value || undefined);
      return { input, write: (v) => { for (const o of input.options) o.selected = options.multiple ? [v ?? []].flat().includes(o.value) : o.value === String(v ?? ''); } };
    }
    if (kind === 'ui_action') {
      const input = el('select', {}, ...['', 'more-info', 'toggle', 'navigate', 'url', 'perform-action', 'assist', 'none'].map((v) => el('option', { value: v, textContent: v || 'Default' })));
      input.onchange = () => change(input.value ? { action: input.value } : undefined);
      return { input, write: (v) => { input.value = v?.action ?? ''; } };
    }
    if (kind === 'color_rgb') {
      const hex = (v) => `#${v.map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`;
      const input = el('input', { type: 'color', onchange: () => change([1, 3, 5].map((i) => parseInt(input.value.slice(i, i + 2), 16))) });
      return { input, write: (v) => { if (Array.isArray(v)) input.value = hex(v); } };
    }
    if (kind === 'object') {
      const input = el('textarea', { onchange: () => change(JSON.parse(input.value)) });
      return { input, write: idle(input, (v) => { input.value = JSON.stringify(v ?? {}, null, 1); }) };
    }
    const input = el('input', { type: kind === 'number' ? 'number' : 'text', step: 'any' });
    input.oninput = () => {
      if (kind === 'number') change(input.value === '' ? undefined : Number(input.value));
      else change(options.multiple ? input.value.split(',').map((s) => s.trim()).filter(Boolean) : input.value);
    };
    return { input, write: idle(input, (v) => { input.value = v ?? ''; }) };
  }
}

/* ---------- the nested card editor and picker, loaded by the stack card's editor as in Home Assistant ---------- */

class HuiCardPicker extends HTMLElement {
  connectedCallback() {
    const cards = [{ type: 'custom:shrumslab-mini-tile-card', name: 'New tile' }, { type: 'markdown', content: 'Hello' }];
    this.replaceChildren(...cards.map((config) => el('button', { type: 'button', textContent: `Add ${config.type}`, onclick: () => fire(this, 'config-changed', { config }) })));
  }
}

class HuiCardElementEditor extends HTMLElement {
  set hass(v) {
    this._hass = v;
    if (this.editor) this.editor.hass = v;
  }
  set value(v) {
    if (JSON.stringify(v) === JSON.stringify(this._value)) return;
    this._value = v;
    this.draw();
    queueMicrotask(() => fire(this, 'config-changed', { config: this._value, guiModeAvailable: true }));
  }
  get value() { return this._value; }
  toggleMode() {
    this.yaml = !this.yaml;
    this.editor = undefined;
    this.draw();
    fire(this, 'GUImode-changed', { guiMode: !this.yaml, guiModeAvailable: true });
  }
  draw() {
    const card = customElements.get(this._value.type.replace(/^custom:/, ''));
    try {
      if (this.yaml || !card?.getConfigElement) throw new Error('yaml');
      if (!this.editor) {
        this.editor = card.getConfigElement();
        this.editor.addEventListener('config-changed', (e) => { e.stopPropagation(); this.value = e.detail.config; });
        this.editor.hass = this._hass;
        this.replaceChildren(this.editor);
      }
      this.editor.setConfig(this._value);
    } catch {
      this.editor = undefined;
      const area = el('textarea', { className: 'yaml', value: JSON.stringify(this._value, null, 1), onchange: () => { this.value = JSON.parse(area.value); } });
      this.replaceChildren(area);
    }
  }
}

class HuiStack extends HTMLElement {
  static async getConfigElement() {
    define('ha-form', HaForm);
    define('hui-card-picker', HuiCardPicker);
    define('hui-card-element-editor', HuiCardElementEditor);
  }
  setConfig(config) {
    const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
    root.replaceChildren(...(config.cards ?? []).map((card) => {
      const row = Object.assign(document.createElement('hui-card'), { config: card });
      row.load();
      return row;
    }));
  }
  set hass(v) { for (const row of this.shadowRoot?.children ?? []) row.hass = v; }
}

class Markdown extends HTMLElement {
  setConfig(config) {
    this.textContent = config.content;
    this.style.cssText = `display:block;padding:12px;color:#edeff2;${config.height ? `height:${config.height}px;background:#181c22` : ''}`;
  }
}

/** Home Assistant's own wrapper around every card of a view or a stack: light DOM, makes the card in load(). */
define('hui-card', class extends HTMLElement {
  set hass(v) {
    this._hass = v;
    if (this.element) this.element.hass = v;
  }
  get hass() { return this._hass; }
  load() {
    this.element = createCardElement(this.config);
    this.element.hass = this._hass;
    this.element.preview = this.preview;
    this.element.addEventListener('ll-rebuild', (e) => { e.stopPropagation(); this.load(); }, { once: true });
    this.replaceChildren(this.element);
  }
});

/** What a panel or masonry view puts around a card in edit mode: the card, with a bar below it. */
define('hui-card-options', class extends HTMLElement {
  wrap(row) {
    const slot = el('div', { className: 'card' });
    slot.append(document.createElement('slot'));
    this.attachShadow({ mode: 'open' }).append(slot, el('div', { className: 'bar', textContent: 'Edit', style: 'height: 59px' }));
    this.append(row);
    return this;
  }
});

const parentOrHost = (node) => node.parentElement ?? node.getRootNode().host;

/**
 * Hides itself the way a closed Bubble Card pop-up does: it walks up, through shadow roots, to the
 * nearest hui-card and sets that to display: none. Opening shows that element again.
 */
define('bubble-stand-in', class extends HTMLElement {
  setConfig(config) { this.textContent = config.name; }
  set hass(_v) {}
  connectedCallback() {
    queueMicrotask(() => {
      const nearest = (node) => (!node || node.localName === 'hui-card' ? node : nearest(parentOrHost(node)));
      this.row = nearest(parentOrHost(this));
      this.open(false);
    });
  }
  open(on) { if (this.row) this.row.style.display = on ? '' : 'none'; }
});

function createCardElement(config) {
  if (config.type === 'vertical-stack') define('hui-vertical-stack-card', HuiStack);
  if (config.type === 'markdown') define('hui-markdown-card', Markdown);
  const tag = config.type.startsWith('custom:') ? config.type.slice(7) : `hui-${config.type}-card`;
  try {
    if (!customElements.get(tag)) throw new Error(`Unknown type: ${config.type}`);
    const card = document.createElement(tag);
    card.setConfig(structuredClone(config));
    return card;
  } catch (err) {
    return el('div', { className: 'error-card', textContent: err.message });
  }
}

window.loadCardHelpers = async () => ({ createCardElement });
