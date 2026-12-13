// The demo dashboards: every card, with the generic entities of the test harness only.

export const tablet = {
  type: 'custom:shrumslab-panel-layout',
  header: {
    type: 'custom:shrumslab-status-bar-card',
    weather: 'weather.home',
    chips: [
      { entity: 'lock.front_door', icon: 'mdi:lock', text: '{name} {state}', warn_when: { state: 'unlocked' } },
      { entity: 'cover.garage_door', icon: 'mdi:garage', text: '{name} {state}', warn_when: { state_not: 'closed' } },
      { entity: 'sensor.phone_battery', icon: 'mdi:battery-alert', text: 'Phone {state}', show_when: { below: 20 }, warn_when: { below: 10 } },
    ],
  },
  columns: [
    {
      weight: 1.25,
      cards: [{
        type: 'custom:shrumslab-now-playing-card', entity: 'media_player.music_room', speaker_name: 'Living Room', show_up_next: true,
        show_favorite: true, show_queue: true, show_search: true, show_crossfade: true,
        buttons: [
          { name: 'Playlists', icon: 'mdi:playlist-music', tap_action: { action: 'navigate', navigation_path: '#playlists' } },
          { name: 'Stop', icon: 'mdi:stop', tap_action: { action: 'perform-action', perform_action: 'media_player.media_stop', target: { entity_id: 'media_player.music_room' } } },
        ],
      }],
    },
    {
      weight: 1,
      cards: [
        { type: 'custom:shrumslab-attention-card', items: [
          { entity: 'binary_sensor.back_window', when: { state: 'on' }, text: '{name} is open', severity: 'warn' },
          { entity: 'sensor.offline_devices', when: { state_not: ['None', 'unknown', 'unavailable'] }, text: '{state}', severity: 'info' },
          { entity: 'lock.front_door', when: { state: 'unlocked' }, text: 'The front door is unlocked', severity: 'alert' },
        ] },
        { type: 'custom:shrumslab-tile-grid-card', title: 'Living Room', columns: 2, tiles: [
          { entity: 'light.living_room_ceiling', name: 'Ceiling' }, { entity: 'light.living_room_lamp', name: 'Lamp' },
          { entity: 'fan.ceiling', name: 'Fan' }, { name: 'All lights ›', style: 'outline', tap_action: { action: 'navigate', navigation_path: '#all-lights' } },
        ] },
        { type: 'custom:shrumslab-stat-bars-card', entity: 'sensor.steps_today', name: 'Steps', goal: 8000, secondary_entity: 'sensor.steps_week' },
      ],
    },
    {
      weight: 0.8,
      cards: [
        { type: 'custom:shrumslab-mini-tile-card', entity: 'climate.living_room', show_buttons: true },
        { type: 'custom:shrumslab-mini-tile-card', entity: 'climate.bedroom' },
        { type: 'custom:shrumslab-mini-tile-card', entity: 'script.dinner_time', icon: 'mdi:silverware', confirmation: true },
        { type: 'custom:shrumslab-mini-tile-card', name: 'Tea 5 min', active_name: 'Tea is brewing', icon: 'mdi:tea', active_when: { entity: 'timer.tea', state: 'active' },
          tap_action: { action: 'perform-action', perform_action: 'timer.start', target: { entity_id: 'timer.tea' }, data: { duration: '00:05:00' } } },
      ],
    },
  ],
  // covers the dashboard after two minutes without a touch
  extra_cards: [{ type: 'custom:shrumslab-screensaver', idle_seconds: 120, media_player: 'media_player.music_room', chips: [
    { entity: 'lock.front_door', icon: 'mdi:lock', text: '{name} {state}', warn_when: { state: 'unlocked' } },
  ] }],
};

const run = (perform_action, entity_id) => ({ action: 'perform-action', perform_action, target: { entity_id } });

const appliances = { type: 'custom:shrumslab-appliance-card', title: 'Laundry', appliances: [
  { name: 'Washer', status_entity: 'sensor.washer_status', remaining_entity: 'sensor.washer_time_left', error_entity: 'event.washer_error',
    needs_attention_entity: 'counter.washer_loads', clear_action: run('counter.reset', 'counter.washer_loads') },
  { name: 'Dryer', status_entity: 'sensor.dryer_status', end_time_entity: 'sensor.dryer_end', progress_entity: 'sensor.dryer_progress' },
] };
const pets = { type: 'custom:shrumslab-pets-card', title: 'Cats', feed_all_action: run('script.turn_on', 'script.feed_all_pets'), pets: [
  { name: 'Cat 1', icon_or_picture: 'mdi:cat', last_fed_entity: 'sensor.cat_1_last_fed', visits_entity: 'sensor.cat_1_visits', weight_entity: 'sensor.cat_1_weight', feed_action: run('script.turn_on', 'script.feed_cat_1') },
  { name: 'Cat 2', icon_or_picture: 'mdi:cat', last_fed_entity: 'sensor.cat_2_hours_since_fed', visits_entity: 'sensor.cat_2_visits', weight_entity: 'sensor.cat_2_weight', feed_action: run('script.turn_on', 'script.feed_cat_2') },
], litter: { level_entity: 'sensor.litter_level', drawer_entity: 'sensor.litter_drawer', status_entity: 'sensor.litter_status' } };
const people = { type: 'custom:shrumslab-people-card', people: [
  { entity: 'person.alex', room_entity: 'sensor.alex_room' },
  { entity: 'person.sam', battery_entity: 'sensor.sam_phone_battery', find_action: run('script.turn_on', 'script.ring_phone') },
  { entity: 'person.robin' },
] };
const workout = { type: 'custom:shrumslab-workout-card', status_entity: 'sensor.treadmill_status', speed_entity: 'sensor.treadmill_speed',
  distance_entity: 'sensor.treadmill_distance', steps_entity: 'sensor.treadmill_steps', target_speed_entity: 'number.treadmill_target_speed', speed_presets: [1, 1.5, 2],
  start_action: run('button.press', 'button.treadmill_start'), pause_action: run('button.press', 'button.treadmill_pause'), stop_action: run('button.press', 'button.treadmill_stop') };

/** A second tablet page, for the people, pets and machines of the home. */
export const family = {
  type: 'custom:shrumslab-panel-layout',
  header: tablet.header,
  columns: [{ cards: [people, appliances] }, { cards: [workout, pets] }],
  extra_cards: tablet.extra_cards,
};

const security = { type: 'custom:shrumslab-security-card', locks: [{ entity: 'lock.front_door' }, { entity: 'lock.back_door' }], covers: [{ entity: 'cover.garage_door' }],
  contacts: [{ entity: 'binary_sensor.back_window' }, { entity: 'binary_sensor.front_window' }], alarm_entity: 'alarm_control_panel.home', show_lock_all: true, show_close_all: true };
const modes = { type: 'custom:shrumslab-modes-card', modes: [
  { entity: 'input_boolean.guest_mode', icon: 'mdi:account-group' }, { entity: 'input_boolean.vacation' },
  { entity: 'scene.evening', active_when: { entity: 'light.living_room_lamp', state: 'on' } }, { entity: 'script.dinner_time', icon: 'mdi:silverware', confirmation: true },
] };
const camera = { type: 'custom:shrumslab-camera-snapshot-card', entity: 'camera.driveway', activity_entity: 'sensor.driveway_activity', motion_entity: 'binary_sensor.driveway_motion', aspect_ratio: '21:9' };
const climate = { type: 'custom:shrumslab-climate-card', thermostats: [
  { entity: 'climate.living_room', fan_action: run('switch.toggle', 'switch.fan_socket'), fan_active_when: { entity: 'switch.fan_socket', state: 'on' } }, { entity: 'climate.bedroom' }, { entity: 'climate.office' },
] };
const batteries = { type: 'custom:shrumslab-battery-card', limit: 4, overrides: [{ domain: 'lock', warn_below: 30 }], offline_entity: 'sensor.offline_devices' };

/** A third tablet page, for the house itself. */
export const house = {
  type: 'custom:shrumslab-panel-layout',
  header: modes,
  columns: [{ cards: [security, camera] }, { cards: [climate, batteries] }],
  extra_cards: tablet.extra_cards,
};

export const phone = {
  type: 'custom:shrumslab-panel-layout',
  header: { ...tablet.header, show_date: false },
  columns: [{
    cards: [
      { ...people, layout: 'chips' },
      tablet.columns[1].cards[0],
      { type: 'custom:shrumslab-now-playing-card', entity: 'media_player.living_room_speaker', layout: 'compact' },
      { type: 'custom:shrumslab-tile-grid-card', title: 'Ground floor', columns: 2, include: { floor: 'ground', domain: 'light' }, group_by: 'area' },
      tablet.columns[1].cards[2],
      workout, appliances, pets, { ...people, layout: 'list' },
      { ...modes, layout: 'grid' }, security, climate, camera, batteries,
    ],
  }],
};
