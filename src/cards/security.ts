import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { nameOf } from '../lib/format.ts';
import { batteryOf, batterySensor, moveAction, moveOf, rowActions, secureAll, securityItems, securityState, type SecurityItem } from '../lib/security.ts';
import { coverIcon } from '../lib/tile.ts';
import { changedAt, formatSpan } from '../lib/time.ts';
import type { ActionConfig, Hass, SecurityConfig } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

function iconOf({ kind, entity }: SecurityItem): string {
  const state = entity?.state ?? 'unavailable';
  const on = state === 'on';
  switch (kind) {
    case 'lock': return state === 'locked' ? 'mdi:lock' : state === 'jammed' ? 'mdi:lock-alert' : 'mdi:lock-open-variant';
    case 'alarm': return state === 'triggered' ? 'mdi:shield-alert' : state === 'disarmed' ? 'mdi:shield-off-outline' : 'mdi:shield-check';
    case 'cover': return entity ? coverIcon(entity) : 'mdi:garage-alert';
    default: return entity?.attributes.device_class === 'window' ? (on ? 'mdi:window-open' : 'mdi:window-closed') : on ? 'mdi:door-open' : 'mdi:door-closed';
  }
}

export class SecurityCard extends ShrumCard<SecurityConfig> {
  static override kind = 'security' as const;
  protected clock = new Clock(this);

  static getStubConfig(hass: Hass) {
    const of = (domains: string[], count: number, classes?: string[]) =>
      firstEntities(hass, domains, count, (id) => !classes || classes.includes(hass.states[id]?.attributes.device_class)).map((entity) => ({ entity }));
    const locks = of(['lock'], 2);
    const covers = of(['cover'], 1, ['garage', 'gate']);
    const contacts = of(['binary_sensor'], 2, ['door', 'window', 'opening', 'garage_door']);
    return { locks, covers, contacts: locks.length || covers.length || contacts.length ? contacts : of(['binary_sensor'], 1) };
  }

  protected override entityIds(): string[] {
    const { hass, config: c } = this;
    const rows = [...(c?.locks ?? []), ...(c?.covers ?? []), ...(c?.contacts ?? [])];
    return [c?.alarm_entity, ...rows.flatMap((r) => [r.entity, r.battery_entity ?? (hass && batterySensor(hass, r.entity))])].filter(Boolean) as string[];
  }

  protected override watched(hass: Hass): unknown[] { return [hass.entities]; }

  private renderRow(hass: Hass, config: SecurityConfig, item: SecurityItem) {
    const { row, entity, tone } = item;
    const name = row.name || nameOf(entity, row.entity);
    const state = securityState(item, hass, { open: t('open'), closed: t('closed'), unavailable: t('unavailable') });
    const since = changedAt(entity);
    const span = since === undefined ? '' : formatSpan(Date.now() - since);
    const battery = batteryOf(hass, row);
    const low = battery !== undefined && battery < Number(config.battery_warn_below ?? 20);
    const move = moveOf(item, config);
    return html`<div class="row ${tone}">
      <button class="main" ${gestures({ entity: row.entity, hass, actions: rowActions(hass, row, config) })}>
        <span class="icon"><ha-icon icon=${iconOf(item)}></ha-icon></span>
        <span class="text"><span class="name ellipsis">${name}</span>
          <span class="state ellipsis"><b>${state}</b>${span ? html` <span class="muted">${say('for', { time: span })}</span>` : nothing}</span></span>
        ${battery === undefined ? nothing : html`<span class="battery ${low ? 'low' : 'muted'}" title=${t('battery')}><ha-icon icon=${low ? 'mdi:battery-alert-variant-outline' : 'mdi:battery'}></ha-icon>${Math.round(battery)}%</span>`}
      </button>
      ${move ? html`<button class="move" aria-label="${t(`move_${move}`)} ${name}" ${gestures({ hass, actions: { tap_action: moveAction(move, row.entity!, say('move_question', { move: t(`move_${move}`), name })) } })}>${t(`move_${move}`)}</button>` : nothing}
    </div>`;
  }

  private renderAll(hass: Hass, action: ActionConfig | undefined, icon: string, label: string) {
    if (!action) return nothing;
    return html`<button class="all" ${gestures({ hass, actions: { tap_action: action } })}><ha-icon icon=${icon}></ha-icon><span>${t(label)}</span></button>`;
  }

  protected override renderCard(hass: Hass, config: SecurityConfig): TemplateResult {
    const items = securityItems(hass, config);
    if (!items.length) return this.hint('no_security');
    const open = items.filter((i) => i.tone !== 'calm').length;
    const alert = items.some((i) => i.tone === 'alert');
    const summary = open ? say(open === 1 ? 'needs_attention' : 'need_attention', { count: open }) : t('all_secure');
    const lockAll = config.show_lock_all ? secureAll(items, 'lock', t('lock_all_question')) : undefined;
    const closeAll = config.show_close_all ? secureAll(items, 'cover', t('close_all_question')) : undefined;
    return html`<ha-card>
      ${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}
      <div class="summary ${alert ? 'alert' : open ? 'warn' : 'calm'}"><ha-icon icon=${open ? 'mdi:shield-alert-outline' : 'mdi:shield-check'}></ha-icon><span>${summary}</span></div>
      <div class="rows">${items.map((item) => this.renderRow(hass, config, item))}</div>
      ${lockAll || closeAll ? html`<div class="foot">${this.renderAll(hass, lockAll, 'mdi:lock', 'lock_all')}${this.renderAll(hass, closeAll, 'mdi:garage', 'close_all')}</div>` : nothing}
    </ha-card>`;
  }

  override getCardSize(): number {
    const { locks = [], covers = [], contacts = [] } = this.config ?? {};
    return 2 + locks.length + covers.length + contacts.length;
  }

  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    :host { --_a: var(--_accent, var(--_music)); }
    ha-card { padding: 14px; }
    .title { margin-bottom: 8px; font-weight: 600; font-size: 17px; }
    .summary { display: flex; align-items: center; gap: 10px; min-height: 32px; margin-bottom: 6px; font-weight: 600; --mdc-icon-size: 24px; }
    .summary.calm ha-icon { color: var(--_a); }
    .summary.warn ha-icon { color: var(--_light); }
    .summary.alert { color: var(--_warning); }
    .rows { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 4px 16px; }
    .row { display: flex; align-items: center; gap: 8px; min-width: 0; }
    .main { flex: 1; display: flex; align-items: center; gap: 12px; min-width: 0; min-height: 52px; }
    .icon { flex: none; display: flex; align-items: center; justify-content: center; width: 40px; height: 40px; border-radius: 50%; background: var(--_button); color: var(--_muted); --mdc-icon-size: 22px; }
    .text { flex: 1; min-width: 0; }
    .name, .state { display: block; }
    .name { font-weight: 500; }
    .state { font-size: 13px; }
    .state b { font-weight: 500; color: var(--_muted); }
    .warn .icon, .warn .state b { color: var(--_light); }
    .alert .icon { background: var(--_warning-bg); }
    .alert .icon, .alert .state b { color: var(--_warning); }
    .battery { flex: none; display: inline-flex; align-items: center; gap: 2px; font-size: 12px; --mdc-icon-size: 14px; }
    .low { color: var(--_warning); }
    .move, .all { flex: none; min-width: 44px; min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); font-size: 14px; }
    .foot { display: flex; gap: 8px; margin-top: 10px; }
    .all { flex: 1 1 0; display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 48px; font-weight: 600; --mdc-icon-size: 20px; }
  `];
}
