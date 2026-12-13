import { en } from './en.ts';

/** The text for a key. English only for now: a translation is another file like en.ts. */
export const t = (key: string): string => (en.ui as Record<string, string>)[key] ?? key;
/** A text with values in it: say('ago', { time: '3 h' }). */
export const say = (key: string, values: Record<string, string | number>): string =>
  t(key).replace(/\{(\w+)\}/g, (_all, name: string) => String(values[name] ?? ''));
export { en };
