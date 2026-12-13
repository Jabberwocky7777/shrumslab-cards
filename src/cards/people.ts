import { css, html, nothing, type TemplateResult } from 'lit';
import { avatar, avatarStyles } from '../base/avatar.ts';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { Clock } from '../base/clock.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { askFirst } from '../lib/actions.ts';
import { nameOf } from '../lib/format.ts';
import { placeOf } from '../lib/people.ts';
import { changedAt, formatSpan } from '../lib/time.ts';
import type { Hass, PeopleConfig, PersonConfig } from '../lib/types.ts';
import { say, t } from '../strings/index.ts';

export class PeopleCard extends ShrumCard<PeopleConfig> {
  static override kind = 'people' as const;
  /** "for 2 h" only counts while someone is out. */
  protected clock = new Clock(this, () => Boolean(this.hass && this.config?.people?.some((p) => !placeOf(this.hass!, p).home)));

  static getStubConfig(hass: Hass) {
    return { people: firstEntities(hass, ['person'], 4).map((entity) => ({ entity })) };
  }

  protected override entityIds(): string[] {
    return (this.config?.people ?? []).flatMap((p) => [p.entity, p.room_entity, p.battery_entity]).filter(Boolean) as string[];
  }

  protected override watched(hass: Hass): unknown[] { return [hass.areas]; }

  private renderBattery(hass: Hass, config: PeopleConfig, id: string | undefined) {
    const state = id ? hass.states[id]?.state : undefined;
    const battery = state ? Number(state) : NaN;
    const low = battery < Number(config.battery_warn_below ?? 20);
    if (!Number.isFinite(battery) || (config.layout === 'chips' && !low)) return nothing;
    const percent = `${Math.round(battery)}%`;
    return html`<span class="battery ${low ? 'low' : 'muted'}" title=${t('phone_battery')}><ha-icon icon=${low ? 'mdi:battery-alert-variant-outline' : 'mdi:battery'}></ha-icon>${percent}</span>`;
  }

  private renderPerson(hass: Hass, config: PeopleConfig, person: PersonConfig) {
    const chips = config.layout === 'chips';
    const entity = person.entity ? hass.states[person.entity] : undefined;
    const name = person.name || nameOf(entity, person.entity);
    const place = placeOf(hass, person);
    const since = changedAt(entity);
    const span = place.known && !place.home && since !== undefined ? formatSpan(Date.now() - since) : '';
    const where = !place.known ? t('unavailable') : place.text ?? t(place.home ? 'home' : 'away');
    const actions = { ...person, tap_action: person.tap_action ?? { action: person.entity ? 'more-info' : 'none' } };
    const find = say('find_phone', { name });
    const ring = chips ? undefined : askFirst(person.find_action, person.find_confirmation !== false, say('find_question', { name }));
    return html`<div class="person ${place.home ? 'home' : 'out'}">
      <button class="main" ${gestures({ entity: person.entity, hass, actions })}>
        ${avatar(hass, name, person.picture || entity?.attributes.entity_picture)}
        <span class="text"><span class="name ellipsis">${name}</span><span class="place muted ellipsis">${where}</span>
          ${span && !chips ? html`<span class="since muted ellipsis">${say('for', { time: span })}</span>` : nothing}</span>
        ${this.renderBattery(hass, config, person.battery_entity)}
      </button>
      ${ring ? html`<button class="find" aria-label=${find} title=${find}
        ${gestures({ hass, actions: { tap_action: ring } })}><ha-icon icon="mdi:cellphone-sound"></ha-icon></button>` : nothing}
    </div>`;
  }

  protected override renderCard(hass: Hass, config: PeopleConfig): TemplateResult {
    const { people = [], layout = 'row' } = config;
    if (!people.length) return this.hint('no_people');
    const list = html`<div class="people ${layout}">${people.map((p) => this.renderPerson(hass, config, p))}</div>`;
    if (layout === 'chips') return list;
    return html`<ha-card>${config.title ? html`<div class="title ellipsis">${config.title}</div>` : nothing}${list}</ha-card>`;
  }

  override getCardSize(): number {
    const { layout, people = [] } = this.config ?? {};
    return layout === 'list' ? 1 + people.length : layout === 'chips' ? 1 : 3;
  }

  getGridOptions() { return { columns: this.config?.layout === 'list' ? 6 : 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, avatarStyles, css`
    ha-card { padding: 14px; }
    .title { margin-bottom: 10px; font-weight: 600; font-size: 17px; }
    .main { position: relative; min-width: 0; }
    .text, .name, .place, .since { display: block; min-width: 0; }
    .name { font-weight: 600; }
    .place, .since { font-size: 13px; }
    .out .avatar { opacity: 0.45; }
    .out .name { color: var(--_muted); }
    .home .avatar { box-shadow: 0 0 0 2px var(--_card), 0 0 0 4px var(--_accent, var(--_music)); }
    .battery { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; white-space: nowrap; --mdc-icon-size: 14px; }
    .low { color: var(--_warning); }
    .find { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: var(--_button-radius); background: var(--_button); --mdc-icon-size: 22px; }
    .row { display: grid; grid-template-columns: repeat(auto-fit, minmax(92px, 1fr)); gap: 12px; --avatar: 60px; }
    .row .person { display: flex; flex-direction: column; align-items: center; gap: 8px; min-width: 0; }
    .row .main { display: flex; flex-direction: column; align-items: center; gap: 6px; width: 100%; padding-top: 4px; text-align: center; }
    .row .text { width: 100%; }
    .list .person, .list .main { display: flex; align-items: center; gap: 12px; }
    .list .person + .person { margin-top: 8px; }
    .list .main { flex: 1; min-height: 60px; padding-left: 4px; }
    .list .text { flex: 1; }
    .chips { display: flex; flex-wrap: wrap; gap: 8px; --avatar: 26px; }
    .chips .person { min-width: 0; }
    .chips .main { display: inline-flex; align-items: center; gap: 8px; height: 34px; max-width: 100%; padding: 0 12px 0 4px; border-radius: 99px; background: var(--_button); font-size: 14px; }
    /* the chip is slim, its touch target is not */
    .chips .main::after { content: ''; position: absolute; top: -5px; right: 0; bottom: -5px; left: 0; }
    .chips .avatar { font-size: 11px; box-shadow: none; }
    .chips .text { display: flex; align-items: baseline; gap: 6px; }
  `];
}
