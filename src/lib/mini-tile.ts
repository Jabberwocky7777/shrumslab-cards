import { defaultTap, domainOf } from './actions.ts';
import type { Actions, MiniTileConfig } from './types.ts';

const ACTION_DOMAINS = new Set(['script', 'scene', 'button', 'input_button']);

export function miniTileMode(config: MiniTileConfig): 'climate' | 'action' | 'generic' {
  if (config.mode && config.mode !== 'auto') return config.mode;
  const domain = domainOf(config.entity);
  if (domain === 'climate') return 'climate';
  return ACTION_DOMAINS.has(domain) || !config.entity ? 'action' : 'generic';
}

/** The card's `confirmation` goes with whatever a tap does, the default action included. */
export function miniTileActions(config: MiniTileConfig): Actions {
  const tap = config.tap_action ?? defaultTap(config.entity);
  // opening a dialog or nothing at all needs no question
  const ask = config.confirmation && !tap.confirmation && tap.action !== 'more-info' && tap.action !== 'none';
  return { ...config, tap_action: ask ? { ...tap, confirmation: config.confirmation } : tap };
}
