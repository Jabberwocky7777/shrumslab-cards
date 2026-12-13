import assert from 'node:assert/strict';
import test from 'node:test';
import { configEntryOf, crossfadeSwitch, favoriteButton, isFavorite, loadQueue, musicTools, queueItemCall, searchMusic, trackKey } from '../../src/lib/music-assistant.ts';

const PLAYER = 'media_player.music_room';
type Over = Record<string, any>;
const item = (n: number, favorite = false) => ({ queue_item_id: `q${n}`, name: `Artist - Song ${n}`, media_item: { name: `Song ${n}`, favorite, artists: [{ name: 'Artist' }], album: { name: 'Album' } } });

function home({ services = {}, answer = () => ({}), ...more }: Over = {}): any {
  const calls: unknown[][] = [];
  return {
    calls,
    states: Object.fromEntries([PLAYER, 'button.favorite', 'switch.crossfade', 'switch.other'].map((id) => [id, { entity_id: id, state: 'on', attributes: {} }])),
    devices: { d1: { id: 'd1', primary_config_entry: 'from_device' } },
    entities: Object.fromEntries([
      { entity_id: PLAYER, platform: 'music_assistant', device_id: 'd1' },
      { entity_id: 'button.favorite', platform: 'music_assistant', device_id: 'd1', translation_key: 'favorite_now_playing' },
      { entity_id: 'switch.crossfade', platform: 'music_assistant', device_id: 'd1', translation_key: 'queue_crossfade' },
      { entity_id: 'switch.other', platform: 'music_assistant', device_id: 'd1', translation_key: 'queue_autoplay' },
      { entity_id: 'media_player.other', platform: 'cast', device_id: 'd2' },
    ].map((e) => [e.entity_id, e])),
    services,
    callService: async (...args: unknown[]) => { calls.push(args); return { response: answer(args[1] as string, args[2] as Over) }; },
    callWS: async () => ({ config_entry_id: 'from_registry' }),
    ...more,
  };
}

test('only what the integration offers is offered', () => {
  const all = { get_queue: {}, search: {}, play_media: {}, play_queue_item: {} };
  assert.deepEqual(musicTools(home(), PLAYER), { queue: false, playItem: undefined, removeItem: undefined, search: false });
  assert.deepEqual(musicTools(home({ services: { music_assistant: all } }), PLAYER), { queue: true, playItem: 'music_assistant', removeItem: undefined, search: true });
  assert.deepEqual(musicTools(home({ services: { music_assistant: { get_queue: {} }, mass_queue: { play_queue_item: {}, remove_queue_item: {} } } }), PLAYER),
    { queue: true, playItem: 'mass_queue', removeItem: 'mass_queue', search: false });
  assert.deepEqual(musicTools(home({ services: { music_assistant: all } }), 'media_player.other'), { queue: false, search: false });
});

test('the favourite button and crossfade switch come from the same device', () => {
  const hass = home();
  assert.equal(favoriteButton(hass, PLAYER), 'button.favorite');
  assert.equal(crossfadeSwitch(hass, PLAYER), 'switch.crossfade');
  assert.equal(crossfadeSwitch(hass, 'media_player.other'), undefined);
  assert.equal(crossfadeSwitch(hass, 'media_player.other', 'switch.other'), 'switch.other');
  assert.equal(crossfadeSwitch(hass, PLAYER, 'switch.gone'), undefined);
  hass.states['button.favorite'].state = 'unavailable';
  assert.equal(favoriteButton(hass, PLAYER), undefined);
});

test('the queue: full list, companion list, or only the next song', async () => {
  const now = { current_index: 4, current_item: item(4, true), next_item: item(5) };
  const answer = (service: string, data: Over) => (service === 'get_queue_items' ? { [PLAYER]: [{ queue_item_id: 'q5', media_title: 'Song 5', media_artist: 'Artist', media_album_name: '' }] }
    : { [PLAYER]: { ...now, ...(data.limit ? { queue_items: [item(5), item(6)] } : {}) } });
  const core = home({ answer, services: { music_assistant: { get_queue: { fields: { limit: {} } } } } });
  const full = await loadQueue(core, PLAYER);
  assert.deepEqual(full.items.map((i) => [i.id, i.title, i.sub]), [['q5', 'Song 5', 'Artist · Album'], ['q6', 'Song 6', 'Artist · Album']]);
  assert.equal(full.favorite, true);
  assert.deepEqual(core.calls[1].slice(2), [{ limit: 50, offset: 5 }, { entity_id: PLAYER }, false, true]);
  const companion = home({ answer, services: { music_assistant: { get_queue: { fields: {} } }, mass_queue: { get_queue_items: {} } } });
  assert.deepEqual(await loadQueue(companion, PLAYER), { items: [{ id: 'q5', title: 'Song 5', sub: 'Artist' }], complete: true, favorite: true });
  const old = await loadQueue(home({ answer, services: { music_assistant: { get_queue: {} } } }), PLAYER);
  assert.deepEqual([old.items.length, old.complete], [1, false]);
  assert.equal(await isFavorite(core, PLAYER), true);
  const empty = await loadQueue(home({ services: { music_assistant: { get_queue: {} } } }), PLAYER);
  assert.deepEqual(empty, { items: [], complete: false, favorite: false });
});

test('each integration names the player in its own way', () => {
  assert.deepEqual(queueItemCall('music_assistant', PLAYER, 'q1'), [{ queue_item_id: 'q1' }, { entity_id: PLAYER }]);
  assert.deepEqual(queueItemCall('mass_queue', PLAYER, 'q1'), [{ queue_item_id: 'q1', entity: PLAYER }, undefined]);
});

test('search: results without an address or a name are left out', async () => {
  const found = await searchMusic(home({ answer: () => ({ artists: [{ uri: 'library://artist/1', name: 'Artist', media_type: 'artist' }, { name: 'No address' }], tracks: null }) }), 'entry', 'x');
  assert.deepEqual(found, { artists: [{ uri: 'library://artist/1', type: 'artist', title: 'Artist', sub: '' }], albums: [], tracks: [], playlists: [] });
  assert.equal(await configEntryOf(home(), PLAYER), 'from_registry');
  assert.equal(await configEntryOf(home({ callWS: async () => { throw new Error('no'); } }), PLAYER), 'from_device');
});

test('a song is known by its address and title', () => {
  const hass = home();
  assert.equal(trackKey(hass, PLAYER), undefined);
  hass.states[PLAYER].attributes = { media_title: 'A' };
  assert.equal(trackKey(hass, PLAYER), ' A');
});
