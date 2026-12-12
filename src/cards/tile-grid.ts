import { css, html, nothing, type TemplateResult } from 'lit';
import { ShrumCard, firstEntities } from '../base/card-base.ts';
import { gestures } from '../base/gestures.ts';
import { tokens } from '../base/styles.ts';
import { domainOf } from '../lib/actions.ts';
import { formatState, isUnavailable } from '../lib/format.ts';
import { allOffCalls, areaName, isOn, resolveTiles, type ResolvedTile } from '../lib/registry.ts';
import type { Hass, TileGridConfig } from '../lib/types.ts';
import { t } from '../strings/index.ts';

const ICONS: Record<string, string> = {
  light: 'mdi:lightbulb', switch: 'mdi:power-socket-us', fan: 'mdi:fan', lock: 'mdi:lock', cover: 'mdi:window-shutter', climate: 'mdi:thermostat',
  media_player: 'mdi:speaker', scene: 'mdi:palette', script: 'mdi:script-text-play', input_boolean: 'mdi:toggle-switch', binary_sensor: 'mdi:checkbox-blank-circle-outline',
  sensor: 'mdi:eye', button: 'mdi:gesture-tap-button', input_button: 'mdi:gesture-tap-button', automation: 'mdi:robot', vacuum: 'mdi:robot-vacuum', person: 'mdi:account', timer: 'mdi:timer-outline',
};
export const iconFor = (hass: Hass, id?: string): string =>
  (id && (hass.states[id]?.attributes.icon ?? ICONS[domainOf(id)])) || 'mdi:chevron-right';

export class TileGridCard extends ShrumCard<TileGridConfig> {
  static override kind = 'tile-grid' as const;
  private tiles: ResolvedTile[] = [];

  static getStubConfig(hass: Hass) {
    const lights = firstEntities(hass, ['light', 'switch'], 4, (id) => !isUnavailable(hass.states[id]));
    return { title: 'Lights', columns: 2, tiles: lights.map((entity) => ({ entity })) };
  }

  override setConfig(config: TileGridConfig): void {
    super.setConfig(config);
    this.resolve();
  }

  private resolve() { this.tiles = this.hass && this.config ? resolveTiles(this.hass, this.config) : []; }

  protected override entityIds(): string[] { return this.tiles.map((tile) => tile.entity).filter(Boolean) as string[]; }

  protected override watched(hass: Hass): unknown[] {
    const base = [hass.entities, hass.devices, hass.areas, hass.floors];
    // an entity that appears after a restart has to show up in an automatic grid
    return this.config?.include ? [...base, Object.keys(hass.states).length] : base;
  }

  protected override hassChanged(): void { this.resolve(); }

  private allOff(hass: Hass) {
    for (const { domain, entity_id } of allOffCalls(hass, this.entityIds())) void hass.callService(domain, 'turn_off', { entity_id });
  }

  private renderTile(hass: Hass, config: TileGridConfig, tile: ResolvedTile) {
    const entity = tile.entity ? hass.states[tile.entity] : undefined;
    const away = Boolean(tile.entity) && (!entity || entity.state === 'unavailable');
    const on = isOn(entity);
    const domain = domainOf(tile.entity);
    const brightness = entity?.attributes.brightness;
    let sub = '';
    if (away) sub = t('unavailable');
    else if (tile.entity && domain === 'light') sub = on && config.show_brightness !== false && brightness ? `${Math.max(1, Math.round((brightness / 255) * 100))}%` : '';
    else if (tile.entity && !['switch', 'input_boolean', 'script', 'scene', 'button', 'input_button'].includes(domain)) sub = formatState(entity, hass);
    return html`<button class="tile ${on ? 'on' : ''} ${away ? 'away' : ''} ${tile.style === 'outline' ? 'outline' : ''}"
      aria-pressed=${tile.entity ? String(on) : nothing} ${gestures({ entity: tile.entity, hass, actions: tile })}>
      ${tile.entity || tile.icon ? html`<ha-icon icon=${tile.icon || iconFor(hass, tile.entity)}></ha-icon>` : nothing}
      <span class="text"><span class="name">${tile.label}</span>${sub ? html`<span class="sub ellipsis">${sub}</span>` : nothing}</span>
    </button>`;
  }

  protected override renderCard(hass: Hass, config: TileGridConfig): TemplateResult {
    if (!this.tiles.length) return this.hint('no_tiles');
    const columns = config.columns === 'auto' ? 'repeat(auto-fill, minmax(140px, 1fr))' : `repeat(${Math.round(Number(config.columns)) || 2}, minmax(0, 1fr))`;
    const groups: { name?: string; tiles: ResolvedTile[] }[] = [];
    if (config.group_by === 'area') {
      const byArea = new Map<string | undefined, ResolvedTile[]>();
      for (const tile of this.tiles) byArea.set(tile.area, [...(byArea.get(tile.area) ?? []), tile]);
      for (const [area, tiles] of byArea) if (area) groups.push({ name: areaName(hass, area), tiles });
      if (config.sort !== 'manual') groups.sort((a, b) => a.name!.localeCompare(b.name!));
      const rest = byArea.get(undefined);
      if (rest) groups.push({ name: groups.length ? t('other') : undefined, tiles: rest });
    } else groups.push({ tiles: this.tiles });
    const off = config.show_all_off !== false && allOffCalls(hass, this.entityIds()).length > 0;
    return html`<ha-card>
      ${config.title || off ? html`<div class="head"><span class="title ellipsis">${config.title ?? ''}</span>
        ${off ? html`<button class="all-off" @click=${() => this.allOff(hass)}>${t('all_off')}</button>` : nothing}</div>` : nothing}
      ${groups.map((g) => html`${g.name ? html`<div class="group muted">${g.name}</div>` : nothing}
        <div class="grid" style="grid-template-columns: ${columns}">${g.tiles.map((tile) => this.renderTile(hass, config, tile))}</div>`)}
    </ha-card>`;
  }

  override getCardSize(): number {
    const columns = Number(this.config?.columns) || 2;
    return 1 + Math.ceil(this.tiles.length / columns) * 1.3;
  }

  getGridOptions() { return { columns: 12, rows: 'auto', min_columns: 6 }; }

  static override styles = [tokens, css`
    ha-card { padding: 14px; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 44px; margin: -6px 0 6px 4px; }
    .title { font-weight: 600; font-size: 17px; }
    .all-off { flex: none; min-height: 44px; padding: 0 14px; border-radius: var(--_button-radius); background: var(--_button); font-size: 14px; }
    .group { margin: 12px 4px 8px; font-size: 13px; }
    .grid { display: grid; gap: 10px; }
    .tile { display: flex; align-items: center; gap: 10px; min-width: 0; height: 56px; padding: 0 12px; border-radius: var(--_button-radius); background: var(--_button); --mdc-icon-size: 22px; }
    .tile ha-icon { flex: none; color: var(--_muted); }
    .on { background: var(--_accent, var(--_light)); color: var(--_light-text); }
    .on ha-icon { color: inherit; }
    .outline { background: none; border: 1px solid var(--_button); }
    .outline.on { background: none; color: var(--_accent, var(--_light)); border-color: currentColor; }
    .away { opacity: 0.5; }
    .text { min-width: 0; flex: 1; }
    .name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 14px; font-weight: 500; line-height: 1.15; overflow-wrap: anywhere; }
    .sub { display: block; font-size: 12px; opacity: 0.75; }
  `];
}
