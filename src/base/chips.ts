import { css, html, nothing, type TemplateResult } from 'lit';
import { conditionEntities, isEmptyCondition, matches } from '../lib/conditions.ts';
import { fillTemplate, nameOf } from '../lib/format.ts';
import type { ChipConfig, Hass } from '../lib/types.ts';
import { t } from '../strings/index.ts';
import { gestures } from './gestures.ts';

export const chipEntities = (chips: ChipConfig[] = []): string[] => chips.flatMap((chip) =>
  [...(chip.entity ? [chip.entity] : []), ...conditionEntities(chip.show_when), ...conditionEntities(chip.warn_when), ...conditionEntities(chip.highlight_when)]);

/** One chip of the status bar or the screensaver. @param fixed only to look at */
export function renderChip(hass: Hass, chip: ChipConfig, fixed = false): TemplateResult | typeof nothing {
  if (!isEmptyCondition(chip.show_when) && !matches(chip.show_when, hass, chip.entity)) return nothing;
  const entity = chip.entity ? hass.states[chip.entity] : undefined;
  const warn = matches(chip.warn_when, hass, chip.entity);
  const highlight = !warn && matches(chip.highlight_when, hass, chip.entity);
  const name = chip.name || nameOf(entity, chip.entity);
  const text = chip.entity && !entity ? `${name}: ${t('unavailable')}`
    : fillTemplate(chip.text ?? (chip.entity ? (chip.name ? '{name}: {state}' : '{state}') : chip.name ?? ''), entity, hass, name);
  const look = `chip ${warn ? 'warn' : highlight ? 'highlight' : ''}`;
  const inside = html`${chip.icon ? html`<ha-icon icon=${chip.icon}></ha-icon>` : nothing}${text ? html`<span class="ellipsis">${text}</span>` : nothing}`;
  if (fixed) return html`<span class=${look}>${inside}</span>`;
  // an icon on its own still needs a name for screen readers
  return html`<button class=${look} aria-label=${text || name}
    ${gestures({ entity: chip.entity, hass, actions: { ...chip, tap_action: chip.tap_action ?? { action: chip.entity ? 'more-info' : 'none' } } })}>${inside}</button>`;
}

export const chipStyles = css`
  .chip { position: relative; display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 34px; padding: 0 12px; border-radius: 99px; background: var(--_button); color: var(--_muted); font-size: 14px; --mdc-icon-size: 18px; }
  /* the chip is slim, its touch target is not */
  .chip::after { content: ''; position: absolute; top: -5px; right: 0; bottom: -5px; left: 0; }
  .warn { background: var(--_warning-bg); color: var(--_warning); }
  .highlight { background: var(--_accent, var(--_music)); color: var(--_on-accent); }
`;
