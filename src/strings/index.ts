import { en } from './en.ts';

/** The text for a key. English only for now: a translation is another file like en.ts. */
export const t = (key: string): string => (en.ui as Record<string, string>)[key] ?? key;
export { en };
