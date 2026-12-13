import { NAMED_COLORS } from './named-colors.ts';

/** A config colour as CSS: [r, g, b] from the colour picker, or any CSS colour. Anything else is ignored. */
export function cssColor(value: unknown): string | undefined {
  if (Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(Number(n)))) return `rgb(${value.map(Number).join(', ')})`;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  // only colours: a url() here would load something
  return /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d\s.,%/]+\)|var\(--[\w-]+(,\s*(#[0-9a-f]{3,8}|[a-z]+))?\))$/i.test(text) ? text : undefined;
}

/* ---------- colours that come from an entity ---------- */

/** Red, green and blue from 0 to 255, and the opacity from 0 to 1. */
export type Rgba = [number, number, number, number];

const MAX_LENGTH = 64; // the longest real colour is far shorter
const NUMBER = '(\\d{1,3}(?:\\.\\d{1,6})?)';
const SEPARATOR = '(?:\\s*,\\s*|\\s+)';
const ALPHA = '(?:\\s*[,/]\\s*(\\d?\\.\\d{1,6}|\\d{1,3})(%)?)?';
const RGB = new RegExp(`^rgba?\\(\\s*${NUMBER}${SEPARATOR}${NUMBER}${SEPARATOR}${NUMBER}${ALPHA}\\s*\\)$`);
const HSL = new RegExp(`^hsla?\\(\\s*${NUMBER}(?:deg)?${SEPARATOR}${NUMBER}%${SEPARATOR}${NUMBER}%${ALPHA}\\s*\\)$`);

const fromHex = (hex: string): Rgba => {
  const full = hex.length < 6 ? hex.replace(/./g, '$&$&') : hex;
  const [r, g, b, a = 255] = full.match(/../g)!.map((pair) => parseInt(pair, 16));
  return [r, g, b, a / 255];
};

function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [part(0), part(8), part(4)];
}

/**
 * A colour from an entity's attributes. That text is not trusted, so it is never used itself: it is read into
 * numbers here, and only those numbers go into the page. Takes hex, rgb(), rgba() and hsl() with plain numbers, a colour name,
 * or [r, g, b]. Everything else is undefined.
 */
export function parseColor(value: unknown): Rgba | undefined {
  if (Array.isArray(value)) {
    const ok = value.length === 3 && value.every((n) => typeof n === 'number' && n >= 0 && n <= 255);
    return ok ? [Math.round(value[0]), Math.round(value[1]), Math.round(value[2]), 1] : undefined;
  }
  if (typeof value !== 'string' || value.length > MAX_LENGTH) return undefined;
  const text = value.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text)?.[1] ?? NAMED_COLORS.get(text);
  if (hex) return fromHex(hex);
  const hsl = HSL.exec(text);
  const [, a, b, c, opacity, percent] = hsl ?? RGB.exec(text) ?? [];
  if (a === undefined) return undefined;
  const alpha = opacity === undefined ? 1 : Number(opacity) / (percent ? 100 : 1);
  const limit = hsl ? 100 : 255;
  if (alpha > 1 || Number(b) > limit || Number(c) > limit || (!hsl && Number(a) > limit)) return undefined;
  const rgb = hsl ? fromHsl(Number(a) % 360, Number(b) / 100, Number(c) / 100) : [a, b, c].map((n) => Math.round(Number(n)));
  return [rgb[0], rgb[1], rgb[2], alpha];
}

export const toCss = ([r, g, b, a]: Rgba): string => (a < 1 ? `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})` : `rgb(${r}, ${g}, ${b})`);

/** Whether two colours are the same light, however they were written. */
export const sameColor = (a?: Rgba, b?: Rgba): boolean => Boolean(a && b) && [0, 1, 2].every((i) => a![i] === b![i]);
