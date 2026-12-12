// Home Assistant loads its form elements when its own editors need them. Asking the stock
// vertical-stack card for its editor loads all the ones used here: ha-form, the card picker and
// the nested card editor.
let loading: Promise<void> | undefined;

export function loadEditorElements(): Promise<void> {
  loading = loading ?? (async () => {
    if (!customElements.get('ha-form') || !customElements.get('hui-card-element-editor')) {
      const helpers = await window.loadCardHelpers?.();
      helpers?.createCardElement({ type: 'vertical-stack', cards: [] });
      await customElements.whenDefined('hui-vertical-stack-card');
      const stack = customElements.get('hui-vertical-stack-card') as unknown as { getConfigElement?: () => Promise<unknown> };
      await stack.getConfigElement?.();
    }
    await customElements.whenDefined('ha-form');
  })();
  return loading;
}
