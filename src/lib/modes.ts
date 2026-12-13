// The pills of the modes card: what a tap does, and when one is lit.
import { domainOf } from './actions.ts';
import { matches } from './conditions.ts';
import { miniTileActions } from './mini-tile.ts';
import { isOn } from './registry.ts';
import type { Actions, Hass, ModeConfig } from './types.ts';

export const isActive = (hass: Hass, mode: ModeConfig): boolean =>
  isOn(mode.entity ? hass.states[mode.entity] : undefined) || matches(mode.active_when, hass, mode.entity);

/** A script runs on a tap, also while it runs already: a toggle would stop it. */
export function modeActions(mode: ModeConfig): Actions {
  const run = domainOf(mode.entity) === 'script' && !mode.tap_action
    ? { tap_action: { action: 'perform-action', perform_action: 'script.turn_on', target: { entity_id: mode.entity } } } : {};
  return miniTileActions({ type: '', ...mode, ...run });
}
