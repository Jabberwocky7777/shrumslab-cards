// A stand-in for Home Assistant's `hass` object: a made-up home with generic entities.
// callService records every call and changes the fake states the way Home Assistant would.

const entity = (id, name, state, attributes = {}) => [id, { entity_id: id, state, attributes: { friendly_name: name, ...attributes } }];
const light = (id, name, brightness) => entity(id, name, brightness ? 'on' : 'off', { brightness: brightness ? Math.round(brightness * 2.55) : null, supported_color_modes: ['brightness'] });

const ALL_FEATURES = 1 | 2 | 4 | 8 | 16 | 32 | 128 | 256 | 1024 | 2048 | 4096 | 16384 | 32768 | 65536 | 262144;

export function demoStates(now = Date.now()) {
  const at = (minutes) => new Date(now + minutes * 60_000).toISOString();
  /** An entity that has been like this for some minutes. */
  const since = (minutes, [id, state]) => [id, { ...state, last_changed: at(-minutes) }];
  const player = (id, name, state, more = {}) => entity(id, name, state, {
    supported_features: ALL_FEATURES, volume_level: 0.35, is_volume_muted: false, shuffle: false, repeat: 'off',
    source: 'Streaming', source_list: ['Streaming', 'Line in', 'Television', 'Bluetooth'], sound_mode: 'Music', sound_mode_list: ['Music', 'Movie', 'Night'],
    ...more,
  });
  const track = {
    media_title: 'Paper Lanterns', media_artist: 'The Example Band', media_album_name: 'Placeholder Sessions',
    media_duration: 252, media_position: 96, media_position_updated_at: new Date(now).toISOString(),
    entity_picture: '/tests/harness/album-art.svg?token=demo',
  };
  return Object.fromEntries([
    player('media_player.living_room_speaker', 'Living Room Speaker', 'playing', { ...track, shuffle: true, media_next_title: 'Glass Harbour' }),
    player('media_player.kitchen_speaker', 'Kitchen Speaker', 'paused', { ...track, media_title: 'A Very Long Song Title That Keeps Going And Going Until It Needs More Than Two Lines Of Text', entity_picture: undefined }),
    player('media_player.bedroom_speaker', 'Bedroom Speaker', 'idle'),
    entity('media_player.office_speaker', 'Office Speaker', 'unavailable'),
    entity('media_player.simple_radio', 'Simple Radio', 'playing', { supported_features: 4096 | 16384, media_title: 'Example FM' }),
    player('media_player.music_room', 'Music Room', 'playing', { ...track, media_content_id: 'library://track/1', media_next_title: 'Glass Harbour' }),
    entity('button.music_room_favorite', 'Music Room Favorite current song', 'unknown'),
    entity('switch.music_room_crossfade', 'Music Room Crossfade', 'off'),
    entity('fan.ceiling', 'Ceiling Fan', 'on', { percentage: 66, percentage_step: 33.3, supported_features: 1 }),
    entity('cover.bedroom_blinds', 'Bedroom Blinds', 'open', { device_class: 'blind', current_position: 40 }),
    entity('input_boolean.guest_mode', 'Guest Mode', 'off'),
    light('light.living_room_ceiling', 'Living Room Ceiling', 80),
    light('light.living_room_lamp', 'Living Room Lamp', 35),
    light('light.kitchen', 'Kitchen', 0),
    light('light.kitchen_counter', 'Kitchen Counter', 0),
    light('light.hallway', 'Hallway', 100),
    light('light.bedroom', 'Bedroom', 0),
    light('light.bedroom_reading', 'Reading Light', 0),
    entity('light.porch', 'Porch', 'unavailable'),
    light('light.hidden_helper', 'Hidden Helper', 0),
    entity('switch.fan_socket', 'Fan Socket', 'off'),
    entity('sensor.steps_today', 'Steps', '6482', { unit_of_measurement: 'steps', state_class: 'total' }),
    entity('sensor.steps_week', 'This week', '41250', { unit_of_measurement: 'steps' }),
    entity('sensor.energy_today', 'Energy today', '12.4', { unit_of_measurement: 'kWh', state_class: 'total' }),
    entity('sensor.new_counter', 'New counter', 'unknown', { state_class: 'total' }),
    entity('binary_sensor.washing_machine', 'Washing machine', 'on', { device_class: 'running' }),
    entity('weather.home', 'Home', 'cloudy', { temperature: 55, temperature_unit: '°F' }),
    entity('lock.front_door', 'Front Door', 'locked'),
    entity('cover.garage_door', 'Garage Door', 'closed', { device_class: 'garage' }),
    entity('binary_sensor.back_window', 'Back Window', 'off', { device_class: 'window' }),
    entity('climate.living_room', 'Living Room', 'heat', { current_temperature: 68, current_humidity: 44, temperature: 70, target_temp_step: 1, min_temp: 45, max_temp: 90, hvac_action: 'heating', hvac_modes: ['off', 'heat', 'cool'] }),
    entity('climate.bedroom', 'Bedroom', 'heat_cool', { current_temperature: 66, target_temp_low: 64, target_temp_high: 72, target_temp_step: 1, hvac_action: 'idle', hvac_modes: ['off', 'heat_cool'] }),
    entity('script.dinner_time', 'Dinner Time', 'off'),
    entity('scene.evening', 'Evening', 'unknown'),
    entity('timer.tea', 'Tea', 'idle'),
    entity('sensor.offline_devices', 'Offline devices', 'None'),
    since(4, entity('sensor.phone_battery', 'Phone battery', '64', { unit_of_measurement: '%', device_class: 'battery' })),
    since(40, entity('sensor.washer_status', 'Washer', 'rinse', { icon: 'mdi:washing-machine' })),
    entity('sensor.washer_time_left', 'Washer time left', '20', { unit_of_measurement: 'min', device_class: 'duration' }),
    entity('counter.washer_loads', 'Washer loads to empty', '0'),
    entity('event.washer_error', 'Washer error', at(-600), { event_type: 'door_open' }),
    entity('sensor.dryer_status', 'Dryer', 'off', { icon: 'mdi:tumble-dryer' }),
    entity('sensor.dryer_end', 'Dryer end', 'unknown', { device_class: 'timestamp' }),
    entity('sensor.dryer_progress', 'Dryer progress', '0', { unit_of_measurement: '%' }),
    entity('sensor.cat_1_weight', 'Cat 1 weight', '10.4', { unit_of_measurement: 'lb', device_class: 'weight', state_class: 'measurement' }),
    entity('sensor.cat_1_visits', 'Cat 1 visits', '3'),
    entity('sensor.cat_1_last_fed', 'Cat 1 last fed', at(-185), { device_class: 'timestamp' }),
    entity('sensor.cat_2_weight', 'Cat 2 weight', '8.9', { unit_of_measurement: 'lb', device_class: 'weight', state_class: 'measurement' }),
    entity('sensor.cat_2_visits', 'Cat 2 visits', '1'),
    entity('sensor.cat_2_hours_since_fed', 'Cat 2 hours since fed', '13.5', { unit_of_measurement: 'h' }),
    entity('sensor.litter_level', 'Litter level', '62', { unit_of_measurement: '%' }),
    entity('sensor.litter_drawer', 'Waste drawer', '35', { unit_of_measurement: '%' }),
    entity('sensor.litter_status', 'Litter box', 'ready'),
    entity('script.feed_cat_1', 'Feed Cat 1', 'off'),
    entity('script.feed_cat_2', 'Feed Cat 2', 'off'),
    entity('script.feed_all_pets', 'Feed all pets', 'off'),
    since(300, entity('person.alex', 'Alex', 'home')),
    since(125, entity('person.sam', 'Sam', 'not_home')),
    since(50, entity('person.robin', 'Robin', 'Work')),
    entity('sensor.alex_room', 'Alex room', 'living_room'),
    since(9, entity('sensor.sam_phone_battery', 'Sam phone battery', '14', { unit_of_measurement: '%', device_class: 'battery' })),
    entity('script.ring_phone', 'Ring phone', 'off'),
    entity('sensor.treadmill_status', 'Treadmill', 'idle'),
    entity('sensor.treadmill_speed', 'Treadmill speed', '0', { unit_of_measurement: 'mph' }),
    entity('sensor.treadmill_distance', 'Treadmill distance', '0.84', { unit_of_measurement: 'mi' }),
    entity('sensor.treadmill_steps', 'Treadmill steps', '1920'),
    entity('number.treadmill_target_speed', 'Treadmill target speed', '1.5', { min: 0.5, max: 4, step: 0.1, unit_of_measurement: 'mph' }),
    entity('button.treadmill_start', 'Treadmill start', 'unknown'),
    entity('button.treadmill_pause', 'Treadmill pause', 'unknown'),
    entity('button.treadmill_stop', 'Treadmill stop', 'unknown'),
    entity('button.treadmill_reconnect', 'Treadmill reconnect', 'unknown'),
    since(12, entity('lock.back_door', 'Back Door', 'locked')),
    since(130, entity('sensor.back_door_battery', 'Back Door Battery', '24', { unit_of_measurement: '%', device_class: 'battery' })),
    since(95, entity('binary_sensor.front_window', 'Front Window', 'off', { device_class: 'window' })),
    entity('alarm_control_panel.home', 'Alarm', 'armed_home'),
    since(47, entity('sensor.remote_battery', 'Remote Battery', '7', { unit_of_measurement: '%', device_class: 'battery' })),
    entity('sensor.thermostat_battery', 'Thermostat Battery level', '81', { unit_of_measurement: '%', device_class: 'battery' }),
    entity('binary_sensor.remote_battery_low', 'Remote Battery low', 'on', { device_class: 'battery' }),
    entity('binary_sensor.smoke_battery', 'Smoke Alarm Battery', 'off', { device_class: 'battery' }),
    entity('sensor.old_battery', 'Old Sensor Battery', 'unavailable', { unit_of_measurement: '%', device_class: 'battery' }),
    entity('input_boolean.vacation', 'Vacation', 'on', { icon: 'mdi:palm-tree' }),
    entity('climate.office', 'Office', 'cool', { current_temperature: 74, current_humidity: 51, temperature: 72, target_temp_step: 1, hvac_action: 'cooling', hvac_modes: ['off', 'heat', 'cool', 'heat_cool', 'fan_only'] }),
    entity('camera.driveway', 'Driveway', 'idle', { entity_picture: '/tests/harness/album-art.svg?token=demo' }),
    entity('sensor.driveway_activity', 'Driveway activity', at(-3.5), { device_class: 'timestamp' }),
    entity('binary_sensor.driveway_motion', 'Driveway motion', 'off', { device_class: 'motion' }),
    entity('sensor.house_alerts', 'House alerts', '4', {
      alerts: [
        { id: 'back_window', label: 'Back window is open', css_color: '#ffa000', icon: 'mdi:window-open', priority: 200, entity: 'binary_sensor.back_window', acknowledged: false, area: 'Kitchen' },
        { id: 'laundry', label: 'Laundry is done', css_color: [0, 110, 255], icon: 'mdi:washing-machine', priority: 100, acknowledged: false },
        { id: 'front_door', label: 'Front door is unlocked', css_color: 'red', icon: 'mdi:lock-open-alert', priority: 300, entity: 'lock.front_door', navigation_path: '/lovelace/doors', acknowledged: false },
        { id: 'battery', label: 'Phone battery is low', css_color: 'rgb(170, 0, 255)', icon: 'mdi:battery-alert', priority: 150, entity: 'sensor.phone_battery', acknowledged: true },
      ],
      legend: [
        { color: '#f00', name: 'Red', meaning: 'A door is unlocked', effect: 'pulse' },
        { color: '#ffa000', name: 'Orange', meaning: 'Something is open' },
        { color: [0, 110, 255], name: 'Blue', meaning: 'The laundry is done', effect: 'slow blink' },
        { color: 'rgb(170, 0, 255)', name: 'Purple', meaning: 'A battery is low' },
      ],
    }),
    entity('binary_sensor.room_presence', 'Room presence', 'on', { device_class: 'occupancy' }),
  ]);
}

const by = (key, list) => Object.fromEntries(list.map((x) => [x[key], x]));

export function demoRegistry() {
  const inArea = (area_id, ids, more = {}) => ids.map((entity_id) => ({ entity_id, area_id, labels: [], ...more }));
  return {
    floors: by('floor_id', [{ floor_id: 'ground', name: 'Ground floor', level: 0 }, { floor_id: 'upstairs', name: 'Upstairs', level: 1 }]),
    areas: by('area_id', [
      { area_id: 'living_room', name: 'Living Room', floor_id: 'ground' }, { area_id: 'kitchen', name: 'Kitchen', floor_id: 'ground' },
      { area_id: 'bedroom', name: 'Bedroom', floor_id: 'upstairs' }, { area_id: 'outside', name: 'Outside', floor_id: null }, { area_id: 'garage', name: 'Garage', floor_id: null },
    ]),
    devices: by('id', [{ id: 'lamp_device', area_id: 'living_room', labels: ['main_light'] }, { id: 'music_room_player', area_id: 'living_room', primary_config_entry: 'ma_entry' },
      { id: 'back_door_lock', area_id: 'garage' }, { id: 'remote_device', area_id: 'garage' }]),
    entities: by('entity_id', [
      ...inArea('living_room', ['light.living_room_ceiling', 'climate.living_room'], { labels: ['main_light'] }),
      { entity_id: 'light.living_room_lamp', device_id: 'lamp_device', labels: [] },
      { entity_id: 'media_player.music_room', device_id: 'music_room_player', platform: 'music_assistant', labels: [] },
      { entity_id: 'button.music_room_favorite', device_id: 'music_room_player', platform: 'music_assistant', translation_key: 'favorite_now_playing', labels: [] },
      { entity_id: 'switch.music_room_crossfade', device_id: 'music_room_player', platform: 'music_assistant', translation_key: 'queue_crossfade', labels: [] },
      { entity_id: 'lock.back_door', device_id: 'back_door_lock', platform: 'zwave_js', labels: [] },
      { entity_id: 'sensor.back_door_battery', device_id: 'back_door_lock', platform: 'zwave_js', entity_category: 'diagnostic', labels: [] },
      { entity_id: 'sensor.remote_battery', device_id: 'remote_device', platform: 'zha', entity_category: 'diagnostic', labels: [] },
      { entity_id: 'binary_sensor.remote_battery_low', device_id: 'remote_device', platform: 'zha', entity_category: 'diagnostic', labels: [] },
      ...inArea('kitchen', ['light.kitchen', 'light.kitchen_counter']),
      ...inArea('bedroom', ['light.bedroom', 'light.bedroom_reading']),
      ...inArea('outside', ['light.porch']),
      ...inArea('kitchen', ['light.hidden_helper'], { hidden: true }),
      ...inArea(undefined, ['light.hallway', 'switch.fan_socket', 'sensor.steps_today', 'media_player.living_room_speaker', 'lock.front_door']),
    ]),
  };
}

const DAY = 86_400_000;
const STATS = {
  'sensor.steps_today': [9120, 4300, 10840, 7010, 5200, 8800, 6482],
  'sensor.cat_1_weight': [10.2, 10.2, 10.3, 10.2, 10.1, 10.2, 10.3, 10.3, 10.2, 10.3, 10.4, 10.3, 10.3, 10.4, 10.3, 10.4, 10.4, 10.3, 10.4, 10.5, 10.4, 10.4, 10.3, 10.4, 10.5, 10.4, 10.4, 10.5, 10.4, 10.4],
  'sensor.cat_2_weight': [9.3, 9.3, 9.2, 9.3, 9.2, 9.2, 9.1, 9.2, 9.1, 9.1, 9.1, 9, 9.1, 9, 9, 9, 9.1, 9, 9, 8.9, 9, 8.9, 9, 8.9, 8.9, 9, 8.9, 8.9, 8.9, 8.9],
  'sensor.energy_today': [14.2, 18.1, 11.9, 9.8, 16.4, 13.3, 12.4],
};

const song = (n, title, artist) => ({ queue_item_id: `q${n}`, name: `${artist} - ${title}`, duration: 200, media_item: { media_type: 'track', uri: `library://track/${n}`, name: title, favorite: n === 2, artists: [{ name: artist }], album: { name: 'Placeholder Sessions' } } });
const found = (type, name, artist) => ({ media_type: type, uri: `library://${type}/${name.toLowerCase().replace(/ /g, '_')}`, name, version: '', image: 'http://192.0.2.1/art.jpg', ...(artist ? { artists: [{ name: artist }] } : {}) });

/** The actions of Music Assistant as Home Assistant 2026.12 has them, and those of its companion. */
export const MUSIC_SERVICES = {
  music_assistant: { play_media: { fields: {} }, search: { fields: {} }, get_queue: { fields: { limit: {}, offset: {} } }, play_queue_item: { fields: {} } },
  mass_queue: { get_queue_items: { fields: {} }, play_queue_item: { fields: {} }, remove_queue_item: { fields: {} } },
};

/** What an action answers when it is asked for a response. */
function musicResponse(hass, domain, service, data, entity) {
  const at = hass.music.findIndex((s) => s.queue_item_id === hass.playing);
  const rest = hass.music.slice(data.offset ?? at + 1);
  if (service === 'search') {
    return /none/.test(data.name) ? { artists: [], albums: [], tracks: [], playlists: [] } : {
      artists: [found('artist', 'The Example Band')], albums: [found('album', 'Placeholder Sessions', 'The Example Band')],
      tracks: [found('track', 'Paper Lanterns', 'The Example Band'), found('track', 'Glass Harbour', 'The Example Band')], playlists: [found('playlist', 'Quiet Morning')], radio: [],
    };
  }
  if (domain === 'mass_queue') {
    return { [data.entity]: rest.map((s) => ({ queue_item_id: s.queue_item_id, media_title: s.media_item.name, media_artist: s.media_item.artists[0].name, media_album_name: s.media_item.album.name })) };
  }
  return { [entity]: { current_index: at, current_item: hass.music[at], next_item: hass.music[at + 1] ?? null, ...(data.limit ? { queue_items: rest.slice(0, data.limit) } : {}) } };
}

export function createMockHass({ states = demoStates(), registry = demoRegistry(), language = 'en', timeFormat = '12' } = {}) {
  const hass = {
    states, ...registry, language,
    locale: { language, number_format: 'language', time_format: timeFormat, time_zone: 'local' },
    config: { time_zone: 'UTC' },
    user: { id: 'demo', is_admin: true },
    services: { music_assistant: MUSIC_SERVICES.music_assistant },
    music: [song(1, 'Paper Lanterns', 'The Example Band'), song(2, 'Glass Harbour', 'The Example Band'), song(3, 'Slow Signals', 'Sample Quartet'), song(4, 'Northern Window', 'Sample Quartet')],
    playing: 'q1',
    calls: [],
    messages: [],
    listeners: new Set(),
    hassUrl: (path) => path,
    localize: () => '',
    async callService(domain, service, data = {}, target = {}, _notify = true, returnResponse = false) {
      hass.calls.push({ domain, service, data, target: target ?? {} });
      if (returnResponse) return { context: {}, response: musicResponse(hass, domain, service, data, target?.entity_id) };
      if (service === 'remove_queue_item') hass.music = hass.music.filter((s) => s.queue_item_id !== data.queue_item_id);
      if (service === 'play_queue_item') hass.playing = data.queue_item_id;
      if (service === 'alert_acknowledge') {
        const { alerts } = hass.states['sensor.house_alerts'].attributes;
        hass.set('sensor.house_alerts', undefined, { alerts: alerts.map((a) => (a.id === data.id ? { ...a, acknowledged: true } : a)) });
      }
      for (const id of [data.entity_id ?? target?.entity_id ?? []].flat()) change(id, service, data);
    },
    async callWS(message) {
      hass.messages.push(message);
      if (message.type === 'recorder/statistics_during_period') {
        const id = message.statistic_ids[0];
        const values = STATS[id];
        if (!values) return {};
        const today = new Date().setUTCHours(0, 0, 0, 0);
        return { [id]: values.map((v, i) => ({ start: today - (values.length - 1 - i) * DAY, end: today - (values.length - 2 - i) * DAY, [message.types[0]]: v })) };
      }
      if (message.type === 'history/history_during_period') return {};
      if (message.type === 'config/entity_registry/get') return { entity_id: message.entity_id, config_entry_id: 'ma_entry' };
      throw new Error(`unknown message ${message.type}`);
    },
    /** Changes a state as if Home Assistant reported it, and tells the cards. */
    set(id, state, attributes = {}) {
      const old = hass.states[id] ?? { entity_id: id, attributes: {} };
      const changed = state !== undefined && state !== old.state ? { last_changed: new Date().toISOString() } : {};
      hass.states = { ...hass.states, [id]: { ...old, ...changed, state: state ?? old.state, attributes: { ...old.attributes, ...attributes } } };
      for (const listener of hass.listeners) listener();
    },
  };

  function change(id, service, data) {
    const old = hass.states[id];
    if (!old) return;
    const on = old.state === 'on' || old.state === 'playing';
    if (service === 'toggle') hass.set(id, on ? 'off' : 'on', id.startsWith('light.') ? { brightness: on ? null : 204 } : {});
    else if (service === 'turn_off') hass.set(id, 'off', { brightness: null });
    else if (service === 'turn_on') hass.set(id, id.startsWith('media_player.') ? 'idle' : 'on');
    else if (service === 'media_pause') hass.set(id, 'paused');
    else if (service === 'media_play') hass.set(id, 'playing');
    else if (service === 'volume_set') hass.set(id, undefined, { volume_level: data.volume_level });
    else if (service === 'volume_mute') hass.set(id, undefined, { is_volume_muted: data.is_volume_muted });
    else if (service === 'shuffle_set') hass.set(id, undefined, { shuffle: data.shuffle });
    else if (service === 'repeat_set') hass.set(id, undefined, { repeat: data.repeat });
    else if (service === 'select_source') hass.set(id, undefined, { source: data.source });
    else if (service === 'media_seek') hass.set(id, undefined, { media_position: data.seek_position, media_position_updated_at: new Date().toISOString() });
    else if (service === 'set_value') hass.set(id, String(data.value));
    else if (service === 'reset') hass.set(id, '0');
    else if (service === 'press') hass.set(id, new Date().toISOString());
    else if (service === 'set_temperature') hass.set(id, undefined, Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'entity_id')));
    else if (service === 'set_hvac_mode') hass.set(id, data.hvac_mode);
    else if (service === 'lock' || service === 'unlock') hass.set(id, `${service}ed`);
    else if (service === 'close_cover') hass.set(id, 'closed');
    else if (service === 'open_cover') hass.set(id, 'open');
  }
  return hass;
}

/** What the frontend does with a card's `hass-action` event (its handle-action.ts), confirmation included. */
export function handleHassAction(hass, { config, action }, log, confirmed) {
  const cfg = config[`${action}_action`] ?? { action: 'more-info' };
  if (cfg.confirmation) {
    log({ type: 'confirm', text: cfg.confirmation.text });
    if (!confirmed) return;
  }
  if (cfg.action === 'more-info') log({ type: 'more-info', entity: config.entity });
  else if (cfg.action === 'toggle') hass.callService(config.entity.split('.')[0], 'toggle', { entity_id: config.entity });
  else if (cfg.action === 'perform-action') hass.callService(...cfg.perform_action.split('.'), cfg.data, cfg.target);
  else log({ type: cfg.action, path: cfg.navigation_path ?? cfg.url_path });
}
