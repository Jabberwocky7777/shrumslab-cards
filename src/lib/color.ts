/** A config colour as CSS: [r, g, b] from the colour picker, or any CSS colour. Anything else is ignored. */
export function cssColor(value: unknown): string | undefined {
  if (Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(Number(n)))) return `rgb(${value.map(Number).join(', ')})`;
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  // only colours: a url() here would load something
  return /^(#[0-9a-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d\s.,%/]+\)|var\(--[\w-]+(,\s*(#[0-9a-f]{3,8}|[a-z]+))?\))$/i.test(text) ? text : undefined;
}
