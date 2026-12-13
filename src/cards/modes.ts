import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { conditionEntities } from '../lib/conditions.ts';
import { nameOf } from '../lib/format.ts';
import { isActive, modeActions } from '../lib/modes.ts';
import type { Hass, ModeConfig, ModesConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';
import { iconFor } from './tile-grid.ts';

export class ModesCard extends ShrumCard<ModesConfig> {
  static override kind = 'modes' as const;

  static getStubConfig(hass: Hass) {
    return { modes: firstEntities(hass, ['input_boolean', 'script', 'scene', 'switch'], 4).map((entity) => ({ entity })) };
  }

  protected override entityIds(): string[] {
    return (this.config?.modes ?? []).flatMap((m) => [...(m.entity ? [m.entity] : []), ...conditionEntities(m.active_when)]);
  }

  private renderMode(hass: Hass, mode: ModeConfig) {
    const entity = mode.entity ? hass.states[mode.entity] : undefined;
    const away = Boolean(mode.entity) && (!entity || entity.state === 'unavailable');
    const on = !away && isActive(hass, mode);
    const name = mode.name || (mode.entity ? nameOf(entity, mode.entity) : '');
    const icon = mode.icon || (mode.entity ? iconFor(hass, mode.entity) : undefined);
    return html`<button class="pill ${on ? 'on' : ''} ${away ? 'away' : ''}" aria-pressed=${on} title=${away ? `${name}: ${t('unavailable')}` : name}
      ${gestures({ entity: mode.entity, hass, actions: modeActions(mode) })}>${icon ? html`<ha-icon icon=${icon}></ha-icon>` : nothing}${name ? html`<span class="ellipsis">${name}</span>` : nothing}</button>`;
  }

  protected override renderCard(hass: Hass, config: ModesConfig): TemplateResult {
    const { modes = [], layout = 'row' } = config;
    if (!modes.length) return this.hint('no_modes');
    const columns = layout === 'grid' ? `grid-template-columns: repeat(${Math.round(Number(config.columns)) || 2}, minmax(0, 1fr))` : nothing;
    const pills = html`<div class="pills ${layout} ${config.compact ? 'compact' : ''}" role="group" style=${columns}>${modes.map((m) => this.renderMode(hass, m))}</div>`;
    if (!config.title) return pills;
    return html`<div class="title ellipsis">${config.title}</div>${pills}`;
  }

  override getCardSize(): number {
    const { layout, columns, modes = [] } = this.config ?? {};
    return layout === 'grid' ? Math.ceil(modes.length / (Number(columns) || 2)) : 1;
  }

  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 3 }; }

  static override styles = [tokens, css`
    .title { margin: 0 4px 8px; font-weight: 600; font-size: 17px; }
    .pills { display: flex; gap: 8px; }
    .row { overflow-x: auto; scrollbar-width: none; }
    .row::-webkit-scrollbar { display: none; }
    .wrap { flex-wrap: wrap; }
    .grid { display: grid; }
    .pill { position: relative; display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 44px; max-width: 100%; height: 48px; padding: 0 16px; border-radius: 99px; background: var(--_card); font-size: 14px; font-weight: 500; --mdc-icon-size: 20px; }
    .row .pill { flex: 1 0 auto; }
    .pill ha-icon { flex: none; color: var(--_muted); }
    .on { background: var(--_accent, var(--_music)); color: var(--_on-accent); }
    .on ha-icon { color: inherit; }
    .away { opacity: 0.5; }
    .compact .pill { height: 34px; padding: 0 12px; gap: 6px; background: var(--_button); color: var(--_muted); --mdc-icon-size: 18px; }
    .compact .on { background: var(--_accent, var(--_music)); color: var(--_on-accent); }
    /* the pill is slim, its touch target is not */
    .compact { padding: 5px 0; margin: -5px 0; }
    .compact.row .pill { flex: 0 0 auto; }
    .compact .pill::after { content: ''; position: absolute; top: -5px; right: 0; bottom: -5px; left: 0; }
  `];
}
