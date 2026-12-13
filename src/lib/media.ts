// What the now-playing card needs to know about a media_player, without any rendering.
import type { HassEntity } from './types.ts';

export const FEATURE = {
  PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS: 16, NEXT: 32, TURN_ON: 128, TURN_OFF: 256,
  VOLUME_STEP: 1024, SELECT_SOURCE: 2048, STOP: 4096, PLAY: 16384, SHUFFLE: 32768, SOUND_MODE: 65536, REPEAT: 262144,
} as const;

export const supports = (entity: HassEntity | undefined, feature: number): boolean =>
  (Number(entity?.attributes?.supported_features ?? 0) & feature) !== 0;

export interface Progress { position: number; duration: number; ratio: number }

/** Where the track is now: the last reported position plus the time since, while it plays. */
export function progressAt(entity: HassEntity | undefined, now: number): Progress | undefined {
  const duration = Number(entity?.attributes?.media_duration);
  const reported = entity?.attributes?.media_position;
  if (!entity || !(duration > 0) || reported === undefined || reported === null) return undefined;
  let position = Number(reported);
  if (!Number.isFinite(position)) return undefined;
  const updated = Date.parse(entity.attributes.media_position_updated_at ?? '');
  // a tablet's clock may run behind the server's: never count backwards
  if (entity.state === 'playing' && Number.isFinite(updated)) position += Math.max(0, now - updated) / 1000;
  position = clamp(position, 0, duration);
  return { position, duration, ratio: position / duration };
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const nextRepeat = (current?: string): 'all' | 'one' | 'off' =>
  (current === 'all' ? 'one' : current === 'one' ? 'off' : 'all');

/** The service the play/pause button calls, or undefined when the player cannot do either. */
export function playPauseService(entity: HassEntity | undefined): string | undefined {
  if (!entity) return undefined;
  if (entity.state === 'playing' || entity.state === 'buffering') {
    if (supports(entity, FEATURE.PAUSE)) return 'media_pause';
    return supports(entity, FEATURE.STOP) ? 'media_stop' : undefined;
  }
  if (entity.state === 'off' && supports(entity, FEATURE.TURN_ON)) return 'turn_on';
  return supports(entity, FEATURE.PLAY) ? 'media_play' : undefined;
}

/**
 * The album art, only as a path on Home Assistant itself: a raw third-party URL is never loaded.
 * Parsed rather than pattern-matched, because browsers read "/\host" and "/<tab>/host" as another host.
 */
export function artPath(entity: HassEntity | undefined): string | undefined {
  const { entity_picture: picture, entity_picture_local: local } = entity?.attributes ?? {};
  return ownPath(local) ?? ownPath(picture);
}

/** A picture's path when it is on Home Assistant itself, such as /local/cat.jpg. */
export function ownPath(path: unknown): string | undefined {
  if (typeof path !== 'string' || !path.startsWith('/')) return undefined;
  try {
    const url = new URL(path, 'http://ha.invalid');
    // "/.//host" parses to the path "//host", which would be another host when used again
    if (url.origin === 'http://ha.invalid' && !url.pathname.startsWith('//')) return url.pathname + url.search;
  } catch { /* not a path */ }
  return undefined;
}

/** The next track, when the integration puts it in the player's attributes. */
export function upNext(entity: HassEntity | undefined): string | undefined {
  const a = entity?.attributes ?? {};
  const next = a.next_item ?? a.next_track ?? a.up_next ?? a.media_next_title ?? a.next_title;
  if (typeof next === 'string') return [next, a.media_next_artist ?? a.next_artist].filter(Boolean).join(' · ') || undefined;
  if (next && typeof next === 'object') {
    const title = next.media_title ?? next.title ?? next.name;
    const artist = next.media_artist ?? next.artist;
    return title ? [title, artist].filter((x) => typeof x === 'string').join(' · ') : undefined;
  }
  return undefined;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
