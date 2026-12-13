import type { CardConfig, Hass } from '../lib/types.ts';

export type CardElement = HTMLElement & Record<string, any>;

/**
 * A card inside a card, in Home Assistant's own `hui-card` as in a stack: it takes care of the
 * card's visibility conditions, its errors and code that arrives late.
 * @param make makes a bare card, for pages without `hui-card`
 */
export function nestedCard(config: CardConfig, hass: Hass | undefined, preview: boolean, make: (config: CardConfig) => CardElement): CardElement {
  if (!customElements.get('hui-card')) return make(config);
  const row = document.createElement('hui-card') as CardElement;
  row.hass = hass;
  row.preview = preview;
  row.config = config;
  row.load?.();
  return row;
}
