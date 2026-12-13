import { expect } from '@playwright/test';

const ORIGIN = 'http://127.0.0.1:4179';

/** Opens a page. The returned check fails for page errors and for any request that left the page's origin. */
export async function open(page, path = '/tests/harness/') {
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && new URL(r.url()).origin !== ORIGIN) problems.push(`left the origin: ${r.url()}`); });
  await page.goto(path);
  await page.waitForFunction(() => window.__test);
  return () => expect(problems).toEqual([]);
}

export const mount = (page, type, config = {}, options = {}) =>
  page.evaluate(([c, o]) => window.mount(c, o), [{ type: `custom:shrumslab-${type}`, ...config }, options]);

export const set = (page, id, state, attributes) => page.evaluate((args) => window.__test.hass.set(...args), [id, state, attributes]);
export const calls = (page) => page.evaluate(() => window.__test.hass.calls.map(({ domain, service, data }) => ({ service: `${domain}.${service}`, ...data })));
export const events = (page) => page.evaluate(() => window.__test.events);
export const forget = (page) => page.evaluate(() => { window.__test.hass.calls.length = 0; window.__test.events.length = 0; });
