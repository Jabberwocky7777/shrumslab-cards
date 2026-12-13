import { css, html, nothing, type TemplateResult } from 'lit';
import { ownPath } from '../lib/media.ts';
import { initials } from '../lib/people.ts';
import type { Hass } from '../lib/types.ts';

const show = (on: boolean) => (e: Event) => { (e.target as HTMLElement).style.opacity = on ? '' : '0'; };

/** A round picture (only from Home Assistant itself), an icon such as mdi:cat, or initials. */
export function avatar(hass: Hass, name: string, look?: string): TemplateResult {
  const path = ownPath(look);
  const icon = look && /^[\w-]+:[\w-]+$/.test(look);
  // the initials stay behind the picture, for when it does not load
  return html`<span class="avatar" aria-hidden="true">${icon ? html`<ha-icon icon=${look}></ha-icon>` : html`<span>${initials(name)}</span>`}
    ${path ? html`<img src=${hass.hassUrl?.(path) ?? path} alt="" decoding="async" @error=${show(false)} @load=${show(true)} />` : nothing}</span>`;
}

export const avatarStyles = css`
  .avatar { position: relative; flex: none; display: flex; align-items: center; justify-content: center; width: var(--avatar, 52px); height: var(--avatar, 52px); border-radius: 50%; background: var(--_button); overflow: hidden; font-weight: 600; --mdc-icon-size: 28px; }
  .avatar img { position: absolute; top: 0; left: 0; width: 100%; height: 100%; object-fit: cover; }
`;
