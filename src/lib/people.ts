// Where someone is: the room when they are home and a sensor knows it, else the zone.
import { UNAVAILABLE, formatState, words } from './format.ts';
import { slug } from './registry.ts';
import type { Hass, PersonConfig } from './types.ts';

/** The area a room sensor means, by its id or its name; else its own text. */
export function roomName(hass: Hass, state: string | undefined): string | undefined {
  const text = (state ?? '').trim();
  if (!text || UNAVAILABLE.has(text) || ['not_home', 'away', 'none', 'home'].includes(text.toLowerCase())) return undefined;
  const area = hass.areas?.[text] ?? Object.values(hass.areas ?? {}).find((a) => slug(a.name) === slug(text) || a.area_id === slug(text));
  return area?.name ?? words(text);
}

export interface Place { home: boolean; known: boolean; text?: string }

/** `text` is undefined when someone is just home, or just away. */
export function placeOf(hass: Hass, config: PersonConfig): Place {
  const person = config.entity ? hass.states[config.entity] : undefined;
  if (!person || UNAVAILABLE.has(person.state)) return { home: false, known: false };
  if (person.state === 'home') return { home: true, known: true, text: config.room_entity ? roomName(hass, hass.states[config.room_entity]?.state) : undefined };
  return { home: false, known: true, text: person.state === 'not_home' ? undefined : formatState(person, hass) };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = (word?: string) => (word ? [...word][0].toUpperCase() : '');
  return parts.length > 1 ? first(parts[0]) + first(parts[parts.length - 1]) : first(parts[0]);
}
