// Puts a card (or its editor) on the page with the mock hass, the way a Lovelace view does.
import './mock-elements.js';
import '/dist/shrumslab-cards.js';
import { createMockHass, handleHassAction } from './mock-hass.js';

const hass = createMockHass();
window.__test = { hass, events: [], configs: [], confirm: false };
window.addEventListener('hass-action', (e) => handleHassAction(hass, e.detail, (ev) => window.__test.events.push(ev), window.__test.confirm));

const follow = (element) => {
  const push = () => { element.hass = { ...hass }; };
  hass.listeners.add(push);
  push();
};

export async function mount(config, { width } = {}) {
  const view = document.getElementById('view');
  view.style.width = width ? `${width}px` : '';
  const { createCardElement } = await window.loadCardHelpers();
  const card = createCardElement(config);
  follow(card);
  view.replaceChildren(card);
  window.__test.card = card;
  await card.updateComplete;
}

/** The editor of a card, wired the way Home Assistant's dialog does it. */
export async function mountEditor(config, { width = 480 } = {}) {
  const view = document.getElementById('view');
  view.style.width = `min(100%, ${width}px)`;
  const editor = await customElements.get(config.type.slice(7)).getConfigElement();
  editor.setConfig(structuredClone(config));
  follow(editor);
  editor.addEventListener('config-changed', (e) => {
    window.__test.configs.push(structuredClone(e.detail.config));
    editor.setConfig(e.detail.config);
  });
  window.__test.editor = editor;
  view.replaceChildren(editor);
}

window.mount = mount;
window.mountEditor = mountEditor;
