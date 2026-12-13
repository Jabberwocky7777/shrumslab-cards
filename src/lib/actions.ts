// The one place where a tap, hold or double tap becomes a Home Assistant action, and the one place
// that enforces the safety rule of SECURITY.md: locks, covers (garage doors), alarm panels, sirens
// and valves open their more-info dialog. They only change from a tap when the user set an action
// for it *and* turned on `confirmation`.
import type { ActionConfig, Actions, Hass } from './types.ts';

export type Gesture = 'tap' | 'hold' | 'double_tap';

export const ACTIONS = ['more-info', 'toggle', 'navigate', 'url', 'perform-action', 'assist', 'none'];

/** Never changed by a single unconfirmed tap. */
export const SENSITIVE_DOMAINS = new Set(['lock', 'cover', 'alarm_control_panel', 'siren', 'valve']);

/** Domains whose tiles toggle (or run) on a tap when nothing else is set. */
const TAP_TOGGLES = new Set(['light', 'switch', 'fan', 'input_boolean', 'media_player', 'humidifier', 'automation',
  'script', 'scene', 'button', 'input_button', 'remote']);

/** Domains an "all off" button may reach. */
export const BULK_DOMAINS = new Set(['light', 'switch', 'fan', 'input_boolean', 'media_player', 'humidifier']);

/** Services that act on whatever their target holds, whatever its domain. */
const CROSS_DOMAIN = new Set(['homeassistant', 'group']);
const INDIRECT_TARGETS = ['area_id', 'device_id', 'floor_id', 'label_id'];

export const domainOf = (entityId?: string): string => String(entityId ?? '').split('.')[0].trim().toLowerCase();

export const isSensitive = (entityId?: string, hass?: Hass, depth = 0): boolean => {
  if (!entityId) return false;
  if (SENSITIVE_DOMAINS.has(domainOf(entityId))) return true;
  // A group passes a toggle on to its members.
  const members = hass?.states?.[entityId]?.attributes?.entity_id;
  return depth < 4 && Array.isArray(members) && members.some((m) => isSensitive(String(m), hass, depth + 1));
};

const list = (v: unknown): string[] => {
  if (v == null) return [];
  return (Array.isArray(v) ? v : String(v).split(',')).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
};

/** Every entity id a perform-action names, in `target` or in its data. */
export function actionTargets(action: ActionConfig): string[] {
  const data = action.data ?? action.service_data;
  const scene = data?.entities; // scene.apply: { "lock.x": "unlocked" }
  return [
    ...list(action.target?.entity_id),
    ...list(data?.entity_id),
    ...(scene && typeof scene === 'object' ? (Array.isArray(scene) ? list(scene) : Object.keys(scene).map((k) => k.toLowerCase())) : []),
  ];
}

/** Whether running this action could move a lock, cover, alarm, siren or valve. */
export function reachesSensitive(entityId: string | undefined, action: ActionConfig, hass?: Hass): boolean {
  if (action.action === 'toggle') return isSensitive(entityId, hass);
  if (action.action !== 'perform-action' && action.action !== 'call-service') return false;
  const domain = domainOf(action.perform_action || action.service);
  if (SENSITIVE_DOMAINS.has(domain)) return true;
  const targets = actionTargets(action);
  if (targets.some((id) => isSensitive(id, hass))) return true;
  if (!CROSS_DOMAIN.has(domain)) return false;
  const data = action.data ?? action.service_data;
  return targets.includes('all') || INDIRECT_TARGETS.some((k) => action.target?.[k] != null || data?.[k] != null);
}

export const defaultTap = (entityId?: string): ActionConfig => {
  if (!entityId) return { action: 'none' };
  return { action: TAP_TOGGLES.has(domainOf(entityId)) ? 'toggle' : 'more-info' };
};

export function defaultAction(gesture: Gesture, entityId?: string): ActionConfig {
  if (gesture === 'tap') return defaultTap(entityId);
  return { action: gesture === 'hold' && entityId ? 'more-info' : 'none' };
}

/** The action a gesture really performs: the configured one, or its default, made safe. */
export function resolveAction(gesture: Gesture, entityId: string | undefined, actions: Actions = {}, hass?: Hass): ActionConfig {
  const configured = actions[`${gesture}_action`];
  const action = configured?.action ? configured : defaultAction(gesture, entityId);
  if (!ACTIONS.includes(action.action) && action.action !== 'call-service') {
    return { action: entityId ? 'more-info' : 'none' };
  }
  const normal: ActionConfig = action.action === 'call-service' ? { ...action, action: 'perform-action' } : action;
  if (!reachesSensitive(entityId, normal, hass)) return normal;
  if (configured?.action && configured.confirmation) {
    // Everyone is asked: `exemptions` would make it a one-tap action again for some users.
    const c = configured.confirmation;
    if (typeof c !== 'object') return { ...normal, confirmation: c };
    const { exemptions, ...rest } = c;
    return { ...normal, confirmation: rest };
  }
  const entity = isSensitive(entityId, hass) ? entityId : actionTargets(normal).find((id) => isSensitive(id, hass)) ?? entityId;
  return entity ? { action: 'more-info', entity } : { action: 'none' };
}

/** An action that asks first unless the user turned that off: feeding, finding a phone, locking up. */
export function askFirst(action: ActionConfig | undefined, wanted = true, text?: string): ActionConfig | undefined {
  if (!wanted || !action?.action || action.confirmation || !['toggle', 'perform-action', 'call-service'].includes(action.action)) return action;
  return { ...action, confirmation: text ? { text } : true };
}

/**
 * Hands the action to Home Assistant (the standard `hass-action` event), which opens the dialog,
 * asks for confirmation, navigates or calls the service.
 */
export function runAction(node: EventTarget, gesture: Gesture, entityId: string | undefined, actions: Actions = {}, hass?: Hass): ActionConfig {
  const action = resolveAction(gesture, entityId, actions, hass);
  if (action.action === 'none') return action;
  // Older versions of Home Assistant ignore `entity` inside a more-info action.
  const entity = action.action === 'more-info' ? action.entity ?? entityId : entityId;
  node.dispatchEvent(new CustomEvent('hass-action', {
    bubbles: true,
    composed: true,
    detail: { config: { entity, [`${gesture}_action`]: action }, action: gesture },
  }));
  return action;
}

/** Whether the gesture does anything, so its listener (and the double-tap delay) can be skipped. */
export const hasAction = (gesture: Gesture, entityId: string | undefined, actions: Actions = {}): boolean =>
  resolveAction(gesture, entityId, actions).action !== 'none';
