import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEATURE, artPath, formatTime, nextRepeat, playPauseService, progressAt, upNext } from '../../src/lib/media.ts';
import type { HassEntity } from '../../src/lib/types.ts';

const NOW = Date.parse('2026-01-01T12:00:00Z');
const player = (state: string, attributes: object): HassEntity => ({ entity_id: 'media_player.living_room_speaker', state, attributes });
const at = (seconds: number) => new Date(NOW - seconds * 1000).toISOString();

test('progress runs while playing and stands still when paused', () => {
  const track = { media_duration: 200, media_position: 50, media_position_updated_at: at(30) };
  assert.deepEqual(progressAt(player('playing', track), NOW), { position: 80, duration: 200, ratio: 0.4 });
  assert.equal(progressAt(player('paused', track), NOW)!.position, 50);
});

test('progress never leaves the track, whatever the clocks say', () => {
  const track = { media_duration: 200, media_position: 190 };
  assert.equal(progressAt(player('playing', { ...track, media_position_updated_at: at(60) }), NOW)!.position, 200);
  assert.equal(progressAt(player('playing', { ...track, media_position_updated_at: at(-60) }), NOW)!.position, 190);
  assert.equal(progressAt(player('playing', track), NOW)!.position, 190);
  for (const bad of [{}, { media_duration: 0, media_position: 0 }, { media_duration: 100 }, { media_duration: 100, media_position: 'x' }]) {
    assert.equal(progressAt(player('playing', bad), NOW), undefined);
  }
});

test('times and the repeat cycle', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(245.9), '4:05');
  assert.equal(formatTime(3723), '1:02:03');
  assert.deepEqual(['off', 'all', 'one', undefined].map(nextRepeat), ['all', 'one', 'off', 'all']);
});

test('the play button only offers what the player supports', () => {
  const F = FEATURE;
  assert.equal(playPauseService(player('playing', { supported_features: F.PAUSE | F.STOP })), 'media_pause');
  assert.equal(playPauseService(player('playing', { supported_features: F.STOP })), 'media_stop');
  assert.equal(playPauseService(player('paused', { supported_features: F.PLAY })), 'media_play');
  assert.equal(playPauseService(player('off', { supported_features: F.TURN_ON | F.PLAY })), 'turn_on');
  assert.equal(playPauseService(player('playing', { supported_features: 0 })), undefined);
});

test('album art only comes from Home Assistant itself', () => {
  const art = (entity_picture: unknown, entity_picture_local?: unknown) => artPath(player('playing', { entity_picture, entity_picture_local }));
  assert.equal(art('/api/media_player_proxy/media_player.x?token=a&cache=b'), '/api/media_player_proxy/media_player.x?token=a&cache=b');
  assert.equal(art('https://images.example.com/art.jpg'), undefined);
  assert.equal(art('https://images.example.com/art.jpg', '/api/local'), '/api/local');
  for (const trick of ['//example.com/a', '/\\example.com/a', '/\t/example.com/a', '/.//example.com/a', 'data:image/png,x', 'javascript:1', 7, null]) assert.equal(art(trick), undefined, String(trick));
});

test('up next from the attributes integrations use', () => {
  assert.equal(upNext(player('playing', { media_next_title: 'Song', media_next_artist: 'Band' })), 'Song · Band');
  assert.equal(upNext(player('playing', { next_item: { name: 'Song' } })), 'Song');
  assert.equal(upNext(player('playing', {})), undefined);
});
