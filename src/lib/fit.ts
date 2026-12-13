// The scale that makes a layout fit a fixed-size screen. Shrinking also makes the layout wider
// (it still fills the screen), which can make it shorter, so the height is measured again.
export const MIN_SCALE = 0.4;

/** @param measure the natural height of the layout when it is laid out for `scale`, before scaling */
export function fitScale(available: number, measure: (scale: number) => number, min = MIN_SCALE): number {
  if (!(available > 0)) return 1;
  const fits = (s: number) => measure(s) * s <= available + 0.5;
  if (fits(1)) return 1;
  if (!fits(min)) return min;
  let low = min;
  let high = 1;
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return low;
}

export const cssLength = (v: number | string | undefined, fallback: string): string =>
  (typeof v === 'number' ? `${v}px` : typeof v === 'string' && /^[\d.]+$/.test(v.trim()) ? `${v.trim()}px` : v || fallback);
