declare const __CARD_VERSION__: string;
interface Window {
  customCards?: { type: string; name: string; description: string; preview?: boolean; documentationURL?: string }[];
  loadCardHelpers?: () => Promise<{ createCardElement(config: object): HTMLElement & Record<string, any> }>;
}
