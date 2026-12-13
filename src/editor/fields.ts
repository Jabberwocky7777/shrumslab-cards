import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { addItem, applyForm, fromRows, isNested, moveItem, readField, removeItem, replaceItem, setKey, toRows, type FormField } from '../lib/editing.ts';
import { nameOf } from '../lib/format.ts';
import type { Hass } from '../lib/types.ts';
import { en, fieldText } from '../strings/en.ts';
import { CONDITION_FIELDS, fieldsFor, type Field } from './specs.ts';
import { editorStyles } from './styles.ts';

type Obj = Record<string, any>;
const words = en.editor as Record<string, string>;

export const tool = (icon: string, label: string, click: () => void, disabled = false, classes = ''): TemplateResult =>
  html`<button type="button" class="tool ${classes}" title=${words[label]} aria-label=${words[label]} ?disabled=${disabled} @click=${click}><ha-icon icon=${icon}></ha-icon></button>`;

/** What a row is called: its name, its entity's name, its text or its number. */
function rowTitle(item: Obj, hass: Hass | undefined, index: number): string {
  const id = item.entity || item.status_entity || item.feed?.entity;
  const own = item.name || (id && nameOf(hass?.states[id], id)) || item.text || item.meaning || item.domain;
  return own ? String(own) : `${words.unnamed} ${index + 1}`;
}

/** "Is unlocked", "Above 70, Below 80" */
function conditionTitle(row: Obj): string {
  const tests = ['state', 'state_not', 'above', 'below'].filter((k) => row[k] !== undefined);
  return tests.map((k) => `${fieldText('condition', k)[0]} ${String(row[k])}`).join(', ') || words.condition;
}

interface RowHandlers { toggle: () => void; move: (by: number) => void; remove: () => void }

/**
 * A part of an editor: forms, lists, conditions and groups, nested as deep as needed. Takes `data`
 * and fires `fields-changed` with the new data; it never changes the object it was given.
 */
export class ShrumFields extends LitElement {
  static override properties = {
    hass: { attribute: false }, data: { attribute: false }, fields: { attribute: false }, lovelace: { attribute: false },
    scope: { type: String }, open: { state: true },
  };

  declare hass?: Hass;
  declare data: Obj;
  declare fields: Field[];
  declare lovelace?: unknown;
  declare scope: string;
  declare private open: Record<string, number | undefined>; // the open row of each list
  private schemas = new Map<string, Obj[]>();

  constructor() {
    super();
    this.data = {};
    this.fields = [];
    this.scope = '';
    this.open = {};
  }

  static override styles = editorStyles;

  private emit(data: Obj) {
    this.data = data;
    this.dispatchEvent(new CustomEvent('fields-changed', { detail: { value: data } }));
  }

  private label = (schema: Obj) => fieldText(this.scope, schema.label ?? schema.name)[0];
  private helper = (schema: Obj) => fieldText(this.scope, schema.label ?? schema.name)[1];

  private form(fields: FormField[], data: Obj, changed: (value: Obj) => void) {
    const schema = fields.map(({ name, selector, default: fallback, label, context }) =>
      ({ name, selector, ...(context ? { context } : {}), ...(label ? { label } : {}), ...(fallback === undefined ? {} : { default: fallback }) }));
    // the same array for the same fields: the pickers keep their state while the user types
    const key = JSON.stringify(schema);
    if (!this.schemas.has(key)) this.schemas.set(key, schema);
    return html`<ha-form .hass=${this.hass} .data=${data} .schema=${this.schemas.get(key)} .computeLabel=${this.label} .computeHelper=${this.helper}
      @value-changed=${(e: CustomEvent) => { e.stopPropagation(); changed(e.detail.value); }}></ha-form>`;
  }

  private renderForm(fields: FormField[]) {
    const data = Object.fromEntries(fields.map((f) => [f.name, readField(f, this.data)]).filter(([, v]) => v !== undefined));
    return this.form(fields, data, (value) => this.emit(applyForm(fields, this.data, value)));
  }

  /** The same kind of form one level down. */
  private nested(data: Obj, fields: Field[], scope: string, changed: (value: Obj) => void) {
    return html`<shrumslab-fields .hass=${this.hass} .data=${data} .fields=${fields} .scope=${scope}
      @fields-changed=${(e: CustomEvent) => { e.stopPropagation(); changed(e.detail.value); }}></shrumslab-fields>`;
  }

  private renderRow(title: string, open: boolean, i: number, count: number, on: RowHandlers) {
    return html`<div class="row"><button type="button" class="label" aria-expanded=${open} @click=${on.toggle}>${title}</button>
      ${count > 1 ? html`${tool('mdi:arrow-up', 'up', () => on.move(-1), i === 0)}${tool('mdi:arrow-down', 'down', () => on.move(1), i === count - 1)}` : nothing}
      ${tool('mdi:delete', 'remove', on.remove)}${tool(open ? 'mdi:chevron-up' : 'mdi:pencil', 'edit', on.toggle)}</div>`;
  }

  private renderList({ list: key, scope, item: content, blank, max }: Extract<Field, { list: string }>) {
    const items: Obj[] = this.data[key] ?? [];
    const show = (open?: number) => { this.open = { ...this.open, [key]: open }; };
    const update = (next: Obj[], open?: number) => {
      show(open);
      this.emit(setKey(this.data, key, next));
    };
    return html`<div class="box list" data-list=${key}><h3>${words[key]}</h3><div class="content">
      <p class="help">${words[`${key}_help`]}</p>
      ${items.map((item, i) => {
        const open = this.open[key] === i;
        return html`<div class="box item">
          ${this.renderRow(rowTitle(item, this.hass, i), open, i, items.length, {
            toggle: () => show(open ? undefined : i),
            move: (by) => update(moveItem(items, i, by), open ? i + by : undefined),
            remove: () => update(removeItem(items, i)),
          })}
          ${open ? html`<div class="content">${this.nested(item, content, scope, (value) => update(replaceItem(items, i, value), i))}</div>` : nothing}
        </div>`;
      })}
      ${max && items.length >= max ? nothing : html`<button type="button" class="add" @click=${() => update(addItem(items, blank()), items.length)}><ha-icon icon="mdi:plus"></ha-icon>${words.add}</button>`}
    </div></div>`;
  }

  private renderCondition(key: string) {
    const when = toRows(this.data[key]);
    const { rows, mode } = when;
    const show = (open?: number) => { this.open = { ...this.open, [key]: open }; };
    const update = (next: Partial<typeof when>, open?: number) => {
      show(open);
      this.emit(setKey(this.data, key, fromRows({ ...when, ...next })));
    };
    const match: FormField = {
      name: 'match', default: 'all',
      selector: { select: { mode: 'dropdown', options: [{ value: 'all', label: words.match_all }, { value: 'any', label: words.match_any }] } },
    };
    return html`<details class="box condition" data-condition=${key} ?open=${rows.length > 0}><summary>${words[key]}</summary><div class="content">
      ${rows.length ? nothing : html`<p class="help">${words.condition_help}</p>`}
      ${rows.length > 1 ? this.form([match], { match: mode }, (v) => update({ mode: v.match === 'any' ? 'any' : 'all' })) : nothing}
      ${rows.map((row, i) => {
        // a single condition is open at once; -1 means the user closed it
        const open = this.open[key] === i || (rows.length === 1 && this.open[key] === undefined);
        const change = (value: Obj) => update({ rows: replaceItem(rows, i, value) }, i);
        return html`<div class="box item">
          ${this.renderRow(conditionTitle(row), open, i, rows.length, {
            toggle: () => show(open ? -1 : i),
            move: (by) => update({ rows: moveItem(rows, i, by) }, open ? i + by : -1),
            remove: () => update({ rows: removeItem(rows, i) }),
          })}
          ${!open ? nothing : html`<div class="content">${isNested(row)
            ? this.form([{ name: 'nested', selector: { object: {} } }], { nested: row }, (v) => change(v.nested ?? {}))
            : this.nested(row, CONDITION_FIELDS, 'condition', change)}</div>`}
        </div>`;
      })}
      <button type="button" class="add" @click=${() => update({ rows: addItem(rows, { state: 'on' }) }, rows.length)}><ha-icon icon="mdi:plus"></ha-icon>${words.add_condition}</button>
    </div></details>`;
  }

  private renderGroup({ group, nest, content, scope = this.scope }: Extract<Field, { group: string }>) {
    return html`<details class="box group" data-group=${group} ?open=${Boolean(nest && this.data[nest])}><summary>${words[group]}</summary><div class="content">
      ${words[`${group}_help`] ? html`<p class="help">${words[`${group}_help`]}</p>` : nothing}
      ${this.nested(nest ? this.data[nest] ?? {} : this.data, content, scope, (value) => this.emit(nest ? setKey(this.data, nest, value) : value))}
    </div></details>`;
  }

  protected override render() {
    const parts: TemplateResult[] = [];
    let run: FormField[] = [];
    const flush = () => {
      if (run.length) parts.push(this.renderForm(run));
      run = [];
    };
    for (const field of fieldsFor(this.fields, this.data)) {
      if ('selector' in field) run.push(field);
      else if ('fields' in field) run.push(...field.fields(this.data));
      else {
        flush();
        if ('list' in field) parts.push(this.renderList(field));
        else if ('condition' in field) parts.push(this.renderCondition(field.condition));
        else if ('group' in field) parts.push(this.renderGroup(field));
        else {
          parts.push(html`<shrumslab-layout-cards .hass=${this.hass} .lovelace=${this.lovelace} .data=${this.data}
            @fields-changed=${(e: CustomEvent) => { e.stopPropagation(); this.emit(e.detail.value); }}></shrumslab-layout-cards>`);
        }
      }
    }
    flush();
    return html`<div class="stack">${parts}</div>`;
  }
}

if (!customElements.get('shrumslab-fields')) customElements.define('shrumslab-fields', ShrumFields);
