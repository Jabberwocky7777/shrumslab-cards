// Which of the cards suit an entity, for "by entity" in Home Assistant's card picker. Only a close
// match: a card suggested for everything makes the picker noisy.
import { domainOf } from './actions.ts';
import type { Hass, HassEntity } from './types.ts';
import type { CardKind } from './validate.ts';

type Suggest = (entity: HassEntity, domain: string) => Record<string, unknown> | undefined | false;

const OPENINGS = ['door', 'window', 'opening', 'garage_door', 'lock'];
const isNumber = (e: HassEntity) => e.state.trim() !== '' && Number.isFinite(Number(e.state));

const SUGGEST: Partial<Record<CardKind, Suggest>> = {
  'now-playing': ({ entity_id }, domain) => domain === 'media_player' && { entity: entity_id },
  'stat-bars': (e, domain) => (domain === 'counter' || (domain === 'sensor' && isNumber(e) && ['total', 'total_increasing'].includes(e.attributes.state_class)))
    && { entity: e.entity_id, ...(e.attributes.state_class === 'total_increasing' ? { stat_type: 'change' } : {}) },
  'tile-grid': ({ entity_id }, domain) => ['light', 'switch', 'fan'].includes(domain) && { tiles: [{ entity: entity_id }] },
  'mini-tile': ({ entity_id }, domain) => ['climate', 'scene', 'script', 'button', 'input_button'].includes(domain) && { entity: entity_id },
  modes: ({ entity_id }, domain) => ['input_boolean', 'scene', 'script'].includes(domain) && { modes: [{ entity: entity_id }] },
  people: ({ entity_id }, domain) => domain === 'person' && { people: [{ entity: entity_id }] },
  climate: ({ entity_id }, domain) => ['climate', 'water_heater'].includes(domain) && { thermostats: [{ entity: entity_id }] },
  'camera-snapshot': ({ entity_id }, domain) => ['camera', 'image'].includes(domain) && { entity: entity_id },
  attention: (e) => Array.isArray(e.attributes.alerts) && { feed: { entity: e.entity_id } },
  legend: (e) => Array.isArray(e.attributes.legend) && { feed: { entity: e.entity_id } },
  battery: (e, domain) => ['sensor', 'binary_sensor'].includes(domain) && e.attributes.device_class === 'battery' && { entities: [e.entity_id] },
  security: (e, domain) => {
    const rows = [{ entity: e.entity_id }];
    if (domain === 'lock') return { locks: rows };
    if (domain === 'alarm_control_panel') return { alarm_entity: e.entity_id };
    if (domain === 'cover') return ['garage', 'gate', 'door'].includes(e.attributes.device_class) && { covers: rows };
    return domain === 'binary_sensor' && OPENINGS.includes(e.attributes.device_class) && { contacts: rows };
  },
};

export function suggestion(type: string, kind: CardKind, hass: Hass, entityId: string): { config: Record<string, unknown> } | null {
  const entity = hass.states[entityId];
  const config = entity && SUGGEST[kind]?.(entity, domainOf(entityId));
  return config ? { config: { type: `custom:${type}`, ...config } } : null;
}
