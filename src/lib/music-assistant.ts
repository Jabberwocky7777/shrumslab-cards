// What Music Assistant offers for a player, found in what Home Assistant reports and never assumed:
// its actions differ per version, and removing from the queue needs a companion integration
// ("Music Assistant Queue Actions", domain mass_queue). Nothing here talks to the Music Assistant server.
import { UNAVAILABLE } from './format.ts';
import { siblings } from './registry.ts';
import type { Hass } from './types.ts';

const MA = 'music_assistant';
const COMPANION = 'mass_queue';
const LIMIT = 50;

export const hasService = (hass: Hass, domain: string, service: string): boolean => Boolean(hass.services?.[domain]?.[service]);

export const isMusicAssistant = (hass: Hass, entityId = ''): boolean => hass.entities?.[entityId]?.platform === MA;

const usable = (hass: Hass, id?: string) => (id && hass.states[id] && hass.states[id]!.state !== 'unavailable' ? id : undefined);

/** The button Music Assistant adds to every player: "Favorite current song". There is no action for it. */
export const favoriteButton = (hass: Hass, entityId = ''): string | undefined => (isMusicAssistant(hass, entityId)
  ? usable(hass, siblings(hass, entityId, 'button').find((id) => hass.entities![id].translation_key === 'favorite_now_playing')) : undefined);

/** The crossfade switch on the player's own device, or the one the user picked. */
export function crossfadeSwitch(hass: Hass, entityId = '', picked?: string): string | undefined {
  if (picked) return usable(hass, picked);
  return usable(hass, siblings(hass, entityId, 'switch').find((id) => /cross_?fade/.test(`${hass.entities![id].translation_key ?? ''} ${id}`)));
}

export interface MusicTools { queue: boolean; playItem?: string; removeItem?: string; search: boolean }

export function musicTools(hass: Hass, entityId = ''): MusicTools {
  if (!isMusicAssistant(hass, entityId)) return { queue: false, search: false };
  const first = (service: string) => [MA, COMPANION].find((domain) => hasService(hass, domain, service));
  return {
    queue: hasService(hass, MA, 'get_queue'),
    playItem: first('play_queue_item'),
    removeItem: first('remove_queue_item'),
    search: hasService(hass, MA, 'search') && hasService(hass, MA, 'play_media'),
  };
}

/** Both integrations do the same thing, but name the player in their own way. */
export function queueItemCall(domain: string, entityId: string, queueItemId: string): [object, object | undefined] {
  return domain === MA ? [{ queue_item_id: queueItemId }, { entity_id: entityId }] : [{ queue_item_id: queueItemId, entity: entityId }, undefined];
}

export interface QueueItem { id: string; title: string; sub: string }
/** `complete` is false when this version only tells what comes next. */
export interface Queue { items: QueueItem[]; complete: boolean; favorite?: boolean }

type Obj = Record<string, any>;
const names = (list: unknown): string => (Array.isArray(list) ? list.map((a) => a?.name).filter(Boolean).join(', ') : '');

function coreItem(item: Obj | null | undefined): QueueItem[] {
  if (!item) return [];
  const media: Obj = item.media_item ?? {};
  return [{ id: String(item.queue_item_id), title: String(media.name || item.name || ''), sub: [names(media.artists), media.album?.name].filter(Boolean).join(' · ') }];
}

const companionItem = (item: Obj): QueueItem => ({
  id: String(item.queue_item_id), title: String(item.media_title ?? ''), sub: [item.media_artist, item.media_album_name].filter(Boolean).join(' · '),
});

async function ask(hass: Hass, domain: string, service: string, data: object, target?: object): Promise<Obj> {
  const result = await hass.callService(domain, service, data, target, false, true) as { response?: Obj } | undefined;
  return result?.response ?? {};
}

/** The current item only: cheap, Music Assistant answers it from memory. */
async function details(hass: Hass, entityId: string): Promise<Obj> {
  return (await ask(hass, MA, 'get_queue', {}, { entity_id: entityId }))[entityId] ?? {};
}

export async function isFavorite(hass: Hass, entityId: string): Promise<boolean> {
  return Boolean((await details(hass, entityId)).current_item?.media_item?.favorite);
}

/** What plays after the current item, from whatever the installed version can tell. */
export async function loadQueue(hass: Hass, entityId: string): Promise<Queue> {
  const now = await details(hass, entityId);
  const favorite = Boolean(now.current_item?.media_item?.favorite);
  const offset = Number.isInteger(now.current_index) ? now.current_index + 1 : 0;
  if (hass.services?.[MA]?.get_queue?.fields?.limit) {
    const full = (await ask(hass, MA, 'get_queue', { limit: LIMIT, offset }, { entity_id: entityId }))[entityId] ?? {};
    return { items: (full.queue_items ?? []).flatMap(coreItem), complete: true, favorite };
  }
  if (hasService(hass, COMPANION, 'get_queue_items')) {
    const list = (await ask(hass, COMPANION, 'get_queue_items', { entity: entityId, limit: LIMIT, offset }))[entityId];
    return { items: (Array.isArray(list) ? list : []).map(companionItem), complete: true, favorite };
  }
  return { items: coreItem(now.next_item), complete: false, favorite };
}

export interface SearchItem { uri: string; type: string; title: string; sub: string }
export type SearchGroup = 'artists' | 'albums' | 'tracks' | 'playlists';
export const SEARCH_GROUPS: SearchGroup[] = ['artists', 'albums', 'tracks', 'playlists'];

/** Searching needs to know which Music Assistant server the player belongs to. */
export async function configEntryOf(hass: Hass, entityId: string): Promise<string | undefined> {
  try {
    const entry = await hass.callWS<{ config_entry_id?: string }>({ type: 'config/entity_registry/get', entity_id: entityId });
    if (entry?.config_entry_id) return entry.config_entry_id;
  } catch { /* fall back to the device */ }
  return hass.devices?.[hass.entities?.[entityId]?.device_id ?? '']?.primary_config_entry ?? undefined;
}

export async function searchMusic(hass: Hass, entry: string, text: string): Promise<Record<SearchGroup, SearchItem[]>> {
  const found = await ask(hass, MA, 'search', { config_entry_id: entry, name: text, media_type: ['artist', 'album', 'track', 'playlist'], limit: 8 });
  const group = (key: SearchGroup): SearchItem[] => (Array.isArray(found[key]) ? found[key] : []).filter((x: Obj) => x?.uri && x.name)
    .map((x: Obj) => ({ uri: String(x.uri), type: String(x.media_type), title: String(x.name), sub: names(x.artists) }));
  return { artists: group('artists'), albums: group('albums'), tracks: group('tracks'), playlists: group('playlists') };
}

export const playMediaCall = (entityId: string, item: SearchItem): [string, string, object, object] =>
  [MA, 'play_media', { media_id: item.uri, media_type: item.type }, { entity_id: entityId }];

/** Whether the player has something playing that could be a favourite. */
export const trackKey = (hass: Hass, entityId = ''): string | undefined => {
  const entity = hass.states[entityId];
  const a = entity?.attributes ?? {};
  if (!entity || UNAVAILABLE.has(entity.state) || !(a.media_content_id || a.media_title)) return undefined;
  return `${a.media_content_id ?? ''} ${a.media_title ?? ''}`;
};
