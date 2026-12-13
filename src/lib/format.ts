// Text for states, numbers, times and the {state} templates. Everything returned here is plain
// text: the cards render it through Lit's escaped bindings.
import type { Hass, HassEntity } from './types.ts';

export const UNAVAILABLE = new Set(['unavailable', 'unknown']);

export const isUnavailable = (entity?: HassEntity): boolean => !entity || UNAVAILABLE.has(entity.state);

export const nameOf = (entity: HassEntity | undefined, entityId = ''): string =>
  entity?.attributes?.friendly_name ?? (entityId.split('.')[1] ?? '').replace(/_/g, ' ');

function numberLocale(hass?: Hass): string | undefined {
  switch (hass?.locale?.number_format) {
    case 'comma_decimal': return 'en-US';
    case 'decimal_comma': return 'de';
    case 'space_comma': return 'fr';
    case 'quote_decimal': return 'de-CH';
    case 'system': return undefined;
    default: return hass?.locale?.language ?? hass?.language;
  }
}

export function formatNumber(value: number, hass?: Hass, digits?: number): string {
  const size = Math.abs(value);
  const maximumFractionDigits = digits ?? (size >= 1000 ? 0 : size >= 100 ? 1 : 2);
  if (hass?.locale?.number_format === 'none') return String(Number(value.toFixed(maximumFractionDigits)));
  try {
    return new Intl.NumberFormat(numberLocale(hass), { maximumFractionDigits }).format(value);
  } catch {
    return String(value);
  }
}

const words = (s: string) => (s ? s[0].toUpperCase() + s.slice(1).replace(/_/g, ' ') : s);

export function formatState(entity: HassEntity | undefined, hass?: Hass): string {
  if (!entity) return 'Unavailable';
  const own = hass?.formatEntityState?.(entity);
  if (own) return own;
  const unit = entity.attributes.unit_of_measurement;
  if (entity.state !== '' && Number.isFinite(Number(entity.state))) {
    const number = formatNumber(Number(entity.state), hass);
    return unit ? `${number}${unit === '%' || unit.startsWith('°') ? '' : ' '}${unit}` : number;
  }
  return words(entity.state);
}

/** "{name} is {state}", "{attr:battery_level}%": fills a text with an entity's values. */
export function fillTemplate(text: string, entity: HassEntity | undefined, hass?: Hass, name?: string): string {
  return text.replace(/\{(state|name|attr:([^}]+))\}/g, (_all, key: string, attr?: string) => {
    if (key === 'state') return formatState(entity, hass);
    if (key === 'name') return name ?? nameOf(entity, entity?.entity_id);
    const value = entity?.attributes?.[(attr ?? '').trim()];
    return value === undefined || value === null ? '' : Array.isArray(value) ? value.join(', ') : String(value);
  });
}

/* ---------- clock ---------- */

/** The zone for clocks: the browser's, unless the user's profile says to use the server's. */
export const clockZone = (hass?: Hass): string | undefined =>
  (hass?.locale?.time_zone === 'server' ? hass?.config?.time_zone : undefined);

const dateTime = (locale: string | undefined, options: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat(locale, options);
  } catch {
    return new Intl.DateTimeFormat(undefined, { ...options, timeZone: undefined });
  }
};

export function clockParts(date: Date, hour12: boolean, zone?: string): { time: string; ampm: string } {
  const parts = dateTime('en-US', { hour: 'numeric', minute: '2-digit', hourCycle: hour12 ? 'h12' : 'h23', timeZone: zone }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { time: `${hour12 ? get('hour') : get('hour').padStart(2, '0')}:${get('minute')}`, ampm: hour12 ? get('dayPeriod') : '' };
}

/** 12 or 24 hour clock: the card's option, then the user's profile, then the language. */
export function uses12Hour(option: unknown, hass?: Hass): boolean {
  if (option) return String(option) === '12';
  const format = hass?.locale?.time_format;
  if (format === '12') return true;
  if (format === '24') return false;
  const locale = format === 'system' ? undefined : hass?.locale?.language ?? hass?.language;
  return dateTime(locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
}

export const formatDate = (date: Date, hass?: Hass, zone?: string): string =>
  dateTime(hass?.locale?.language ?? hass?.language, { weekday: 'long', month: 'long', day: 'numeric', timeZone: zone }).format(date);

export const msToNextMinute = (now: number): number => 60_000 - (now % 60_000);
