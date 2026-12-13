import { css } from 'lit';

// Every colour is a --shrum-* variable a theme can set; `theme: auto` falls back to Home
// Assistant's own variables instead of the dark defaults. No blur, shadows, web fonts or endless
// animations: the cards must stay smooth on a Fire 7.
export const tokens = css`
  :host {
    --_page: var(--shrum-page, #0f1216);
    --_card: var(--shrum-card, #181c22);
    --_button: var(--shrum-button, rgba(255, 255, 255, 0.07));
    --_text: var(--shrum-text, #edeff2);
    --_muted: var(--shrum-muted, #9aa3ae);
    --_music: var(--shrum-music, #6fd6cb);
    --_on-accent: var(--shrum-on-accent, #0f1216);
    --_light: var(--shrum-light-on, #f2c46d);
    --_light-text: var(--shrum-light-on-text, #3a2a08);
    --_stat: var(--shrum-stat, #8fb3ff);
    --_warning: var(--shrum-warning, #ff8a85);
    --_warning-bg: var(--shrum-warning-bg, rgba(242, 95, 92, 0.2));
    --_radius: var(--shrum-radius, 20px);
    --_button-radius: var(--shrum-button-radius, 13px);
    display: block;
    color: var(--_text);
    font-family: var(--shrum-font, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
    font-size: 15px;
    line-height: 1.3;
    -webkit-tap-highlight-color: transparent;
  }
  :host([theme='auto']) {
    --_page: var(--shrum-page, var(--primary-background-color, #0f1216));
    --_card: var(--shrum-card, var(--ha-card-background, var(--card-background-color, #181c22)));
    --_button: var(--shrum-button, var(--secondary-background-color, rgba(127, 127, 127, 0.15)));
    --_text: var(--shrum-text, var(--primary-text-color, #edeff2));
    --_muted: var(--shrum-muted, var(--secondary-text-color, #9aa3ae));
    --_music: var(--shrum-music, var(--primary-color, #6fd6cb));
    --_on-accent: var(--shrum-on-accent, var(--text-primary-color, #0f1216));
    --_stat: var(--shrum-stat, var(--primary-color, #8fb3ff));
    --_warning: var(--shrum-warning, var(--error-color, #ff8a85));
    --_radius: var(--shrum-radius, var(--ha-card-border-radius, 12px));
  }
  :host([hidden]) {
    display: none;
  }
  * {
    box-sizing: border-box;
  }
  ha-card {
    display: block;
    background: var(--_card);
    color: var(--_text);
    border: none;
    border-radius: var(--_radius);
    box-shadow: none;
    transition: none;
    overflow: hidden;
  }
  button {
    margin: 0;
    padding: 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: inherit;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    transition: opacity 120ms, transform 120ms;
  }
  button:active {
    opacity: 0.75;
    transform: scale(0.98);
  }
  button[disabled] {
    cursor: default;
    opacity: 0.4;
  }
  button:focus-visible,
  [role='slider']:focus-visible {
    outline: 2px solid var(--_text);
    outline-offset: 2px;
  }
  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .muted {
    color: var(--_muted);
  }
  .hint {
    padding: 18px;
    color: var(--_muted);
  }
  @media (prefers-reduced-motion: reduce) {
    button {
      transition: none;
    }
  }
`;
