declare const __CARD_VERSION__: string;
interface Window {
  customCards?: { type: string; name: string; description: string; preview?: boolean; documentationURL?: string;
    getEntitySuggestion?: (hass: import('./lib/types.ts').Hass, entityId: string) => { config: object } | null }[];
  loadCardHelpers?: () => Promise<{ createCardElement(config: object): HTMLElement & Record<string, any> }>;
}
