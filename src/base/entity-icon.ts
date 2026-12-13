import { html, type TemplateResult } from 'lit';
import { domainOf } from '../lib/actions.ts';
import { coverIcon } from '../lib/tile.ts';
import type { Hass } from '../lib/types.ts';

/** Only for when Home Assistant's own icon element is not there. */
const ICONS: Record<string, string> = {
  light: 'mdi:lightbulb', switch: 'mdi:power-socket-us', fan: 'mdi:fan', lock: 'mdi:lock', cover: 'mdi:window-shutter', climate: 'mdi:thermostat',
  media_player: 'mdi:speaker', scene: 'mdi:palette', script: 'mdi:script-text-play', input_boolean: 'mdi:toggle-switch', binary_sensor: 'mdi:checkbox-blank-circle-outline',
  sensor: 'mdi:eye', button: 'mdi:gesture-tap-button', input_button: 'mdi:gesture-tap-button', automation: 'mdi:robot', vacuum: 'mdi:robot-vacuum', person: 'mdi:account', timer: 'mdi:timer-outline',
};

/**
 * The icon of an entity: the one chosen on the card, the entity's own, or the one Home Assistant
 * shows for its kind and state. That last one covers every domain and device class.
 */
export function entityIcon(hass: Hass, id?: string, chosen?: string): TemplateResult {
  const entity = id ? hass.states[id] : undefined;
  const icon = chosen || entity?.attributes.icon;
  if (!icon && entity && customElements.get('ha-state-icon')) return html`<ha-state-icon class="icon" .hass=${hass} .stateObj=${entity}></ha-state-icon>`;
  const usual = entity && domainOf(id) === 'cover' ? coverIcon(entity) : ICONS[domainOf(id)] ?? 'mdi:chevron-right';
  return html`<ha-icon class="icon" icon=${icon || usual}></ha-icon>`;
}
