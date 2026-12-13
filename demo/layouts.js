// The demo dashboards: all seven cards, with the generic entities of the test harness only.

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
};

export const phone = {
  type: 'custom:shrumslab-panel-layout',
  header: { ...tablet.header, show_date: false },
  columns: [{
    cards: [
      tablet.columns[1].cards[0],
      { type: 'custom:shrumslab-now-playing-card', entity: 'media_player.living_room_speaker', layout: 'compact' },
      { type: 'custom:shrumslab-tile-grid-card', title: 'Ground floor', columns: 2, include: { floor: 'ground', domain: 'light' }, group_by: 'area' },
      tablet.columns[1].cards[2],
    ],
  }],
};
