import { css } from 'lit';

export const editorStyles = css`
  :host { display: block; }
  ha-form { display: block; }
  .stack > * + * { margin-top: 16px; }
  .box { border: 1px solid var(--divider-color, rgba(127, 127, 127, 0.3)); border-radius: 12px; }
  .box > summary, .box > h3, .row { display: flex; align-items: center; min-height: 48px; padding: 0 4px 0 14px; margin: 0; font-size: 15px; font-weight: 500; }
  summary { cursor: pointer; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  summary::after { content: '›'; margin-left: auto; padding: 0 12px; font-size: 20px; transition: transform 120ms; }
  details[open] > summary::after { transform: rotate(90deg); }
  .content { padding: 4px 14px 14px; }
  .help { margin: 0 0 12px; font-size: 13px; color: var(--secondary-text-color, #727272); }
  .item + .item, .item + .add { margin-top: 8px; }
  .row .label { flex: 1; min-width: 0; align-self: stretch; padding: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: left; }
  button { border: none; background: none; color: inherit; font: inherit; cursor: pointer; }
  button:focus-visible, summary:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: -2px; border-radius: 8px; }
  button[disabled] { opacity: 0.3; cursor: default; }
  .tool { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 40px; height: 44px; padding: 0; --mdc-icon-size: 20px; }
  .add { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 16px; border-radius: 22px; background: var(--secondary-background-color, rgba(127, 127, 127, 0.15)); color: var(--primary-color, #03a9f4); font-weight: 500; --mdc-icon-size: 18px; }
  .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .tabs button { min-height: 40px; min-width: 40px; padding: 0 14px; border-radius: 20px; background: var(--secondary-background-color, rgba(127, 127, 127, 0.15)); }
  .tabs button[aria-selected='true'] { background: var(--primary-color, #03a9f4); color: var(--text-primary-color, #fff); }
  .tools { display: flex; align-items: center; justify-content: flex-end; }
  .tools .first { margin-right: auto; }
`;
