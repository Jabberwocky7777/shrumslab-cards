// The parts of Home Assistant's frontend types these cards use.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed?: string;
  last_updated?: string;
  last_reported?: string;
}

export interface EntityEntry {
  entity_id: string;
  name?: string;
  device_id?: string;
  area_id?: string;
  labels?: string[];
  hidden?: boolean;
  entity_category?: string;
  platform?: string;
  translation_key?: string;
}

export interface DeviceEntry { id: string; area_id?: string | null; labels?: string[]; disabled_by?: string | null; primary_config_entry?: string | null }
export interface AreaEntry { area_id: string; name: string; floor_id?: string | null }
export interface FloorEntry { floor_id: string; name: string; level?: number | null }

export interface Hass {
  states: Record<string, HassEntity | undefined>;
  entities?: Record<string, EntityEntry>;
  devices?: Record<string, DeviceEntry>;
  areas?: Record<string, AreaEntry>;
  floors?: Record<string, FloorEntry>;
  language?: string;
  locale?: { language: string; number_format?: string; time_format?: string; time_zone?: string };
  config?: { time_zone?: string; unit_system?: Record<string, string> };
  services?: Record<string, Record<string, { fields?: Record<string, any> }>>;
  callService(domain: string, service: string, data?: object, target?: object, notifyOnError?: boolean, returnResponse?: boolean): Promise<unknown>;
  callWS<T>(message: object): Promise<T>;
  hassUrl?(path: string): string;
  formatEntityState?(entity: HassEntity, state?: string): string;
}

export interface ActionConfig {
  action: string;
  entity?: string;
  navigation_path?: string;
  navigation_replace?: boolean;
  url_path?: string;
  perform_action?: string;
  service?: string;
  data?: Record<string, any>;
  service_data?: Record<string, any>;
  target?: Record<string, any>;
  pipeline_id?: string;
  start_listening?: boolean;
  confirmation?: boolean | { text?: string; title?: string; confirm_text?: string; dismiss_text?: string; exemptions?: unknown[] };
}

export interface Condition {
  entity?: string;
  attribute?: string;
  state?: string | number | boolean | (string | number | boolean)[];
  state_not?: string | number | boolean | (string | number | boolean)[];
  above?: number | string;
  below?: number | string;
  any?: Condition[];
  all?: Condition[];
}

export interface Actions {
  tap_action?: ActionConfig;
  hold_action?: ActionConfig;
  double_tap_action?: ActionConfig;
}

export interface BaseConfig extends Actions {
  type: string;
  theme?: 'shrumslab' | 'auto';
  accent?: string | number[];
  debug?: boolean;
  [key: string]: unknown;
}

export interface NowPlayingConfig extends BaseConfig {
  entity?: string;
  volume_entity?: string;
  speaker_name?: string;
  layout?: 'full' | 'compact';
  art_size?: number;
  show_source?: boolean;
  show_up_next?: boolean;
  show_favorite?: boolean;
  show_crossfade?: boolean;
  crossfade_entity?: string;
  show_queue?: boolean;
  show_search?: boolean;
  buttons?: ({ name?: string; icon?: string } & Actions)[];
}

export type StatType = 'max' | 'sum' | 'mean' | 'change';

export interface StatBarsConfig extends BaseConfig {
  entity?: string;
  name?: string;
  status_entity?: string;
  goal?: number;
  secondary_entity?: string;
  secondary_name?: string;
  days?: number;
  stat_type?: StatType;
  highlight_goal?: boolean;
  goal_color?: string | number[];
}

export interface TileConfig extends Actions {
  entity?: string;
  name?: string;
  icon?: string;
  style?: 'default' | 'outline';
}

export interface IncludeConfig {
  area?: string | string[];
  floor?: string | string[];
  label?: string | string[];
  domain?: string | string[];
  integration?: string | string[];
}

export interface TileGridConfig extends BaseConfig {
  title?: string;
  columns?: number | 'auto';
  tiles?: TileConfig[];
  include?: IncludeConfig;
  exclude?: string[];
  sort?: 'name' | 'area' | 'manual';
  group_by?: 'none' | 'area';
  show_all_off?: boolean;
  show_brightness?: boolean;
}

/** A list of alerts in an attribute of one entity. */
export interface FeedConfig {
  entity?: string;
  attribute?: string;
  fields?: Partial<Record<'id' | 'label' | 'color' | 'icon' | 'priority' | 'entity' | 'acknowledged' | 'area' | 'navigation_path', string>>;
  acknowledge_action?: ActionConfig;
  show_acknowledged?: 'dim' | 'hide' | 'show';
}

export interface ChipConfig extends Actions {
  /** `feed` shows the most important alert of a feed; only in the status bar. */
  type?: 'entity' | 'feed';
  feed?: FeedConfig;
  empty?: { text?: string; icon?: string };
  auto_close_seconds?: number;
  entity?: string;
  name?: string;
  icon?: string;
  text?: string;
  show_when?: Condition | Condition[];
  warn_when?: Condition | Condition[];
  highlight_when?: Condition | Condition[];
}

export interface StatusBarConfig extends BaseConfig {
  show_clock?: boolean;
  show_date?: boolean;
  time_format?: '12' | '24' | 12 | 24;
  show_ampm?: boolean;
  weather?: string;
  weather_text?: string;
  chips?: ChipConfig[];
}

export interface MiniTileConfig extends BaseConfig {
  entity?: string;
  mode?: 'auto' | 'climate' | 'action' | 'generic';
  name?: string;
  icon?: string;
  show_buttons?: boolean;
  active_when?: Condition | Condition[];
  active_name?: string;
  confirmation?: ActionConfig['confirmation'];
}

export interface AttentionItem extends Actions {
  entity?: string;
  when?: Condition | Condition[];
  text?: string;
  icon?: string;
  severity?: 'info' | 'warn' | 'alert';
}

export interface AttentionConfig extends BaseConfig {
  title?: string;
  items?: AttentionItem[];
  feed?: FeedConfig;
  severity_priority?: Partial<Record<'alert' | 'warn' | 'info', number>>;
  show_when_empty?: boolean;
  empty_text?: string;
}

type When = Condition | Condition[];

export interface ApplianceConfig extends Actions {
  name?: string;
  icon?: string;
  status_entity?: string;
  remaining_entity?: string;
  end_time_entity?: string;
  progress_entity?: string;
  running_when?: When;
  done_when?: When;
  needs_attention_entity?: string;
  attention_text?: string;
  clear_action?: ActionConfig;
  error_entity?: string;
}

export interface ApplianceCardConfig extends BaseConfig {
  title?: string;
  appliances?: ApplianceConfig[];
  progress?: 'ring' | 'bar';
  hide_when_idle?: boolean;
}

export interface PetConfig extends Actions {
  name?: string;
  icon_or_picture?: string;
  weight_entity?: string;
  visits_entity?: string;
  last_fed_entity?: string;
  feed_action?: ActionConfig;
  feed_confirmation?: boolean;
}

export interface PetsConfig extends BaseConfig {
  title?: string;
  pets?: PetConfig[];
  overdue_after?: number;
  litter?: { level_entity?: string; drawer_entity?: string; status_entity?: string; low_below?: number; full_above?: number };
  feed_all_action?: ActionConfig;
  feed_all_confirmation?: boolean;
}

export interface PersonConfig extends Actions {
  entity?: string;
  name?: string;
  picture?: string;
  room_entity?: string;
  battery_entity?: string;
  find_action?: ActionConfig;
  find_confirmation?: boolean;
}

export interface PeopleConfig extends BaseConfig {
  title?: string;
  people?: PersonConfig[];
  layout?: 'row' | 'list' | 'chips';
  battery_warn_below?: number;
}

export interface WorkoutConfig extends BaseConfig {
  name?: string;
  status_entity?: string;
  running_when?: When;
  paused_when?: When;
  speed_entity?: string;
  distance_entity?: string;
  steps_entity?: string;
  time_entity?: string;
  target_speed_entity?: string;
  speed_presets?: number[];
  speed_step?: number;
  start_action?: ActionConfig;
  pause_action?: ActionConfig;
  stop_action?: ActionConfig;
  reconnect_action?: ActionConfig;
  hide_when_idle?: boolean;
  show_when?: When;
}

export interface ScreensaverConfig extends BaseConfig {
  idle_seconds?: number;
  dim?: number;
  shift_seconds?: number;
  time_format?: '12' | '24' | 12 | 24;
  show_date?: boolean;
  media_player?: string;
  chips?: ChipConfig[];
  sleep_when?: When;
  wake_when?: When;
  pause_when?: When;
  pause_on_popup?: boolean;
  feed?: FeedConfig;
  edge?: 'top' | 'all' | 'none';
  on_sleep_action?: ActionConfig;
  on_wake_action?: ActionConfig;
}

export interface SecurityRow extends Actions {
  entity?: string;
  name?: string;
  battery_entity?: string;
}

export interface SecurityConfig extends BaseConfig {
  title?: string;
  locks?: SecurityRow[];
  covers?: SecurityRow[];
  contacts?: SecurityRow[];
  alarm_entity?: string;
  show_lock_all?: boolean;
  show_close_all?: boolean;
  allow_unlock?: boolean;
  battery_warn_below?: number;
}

export interface BatteryConfig extends BaseConfig {
  title?: string;
  include?: IncludeConfig;
  entities?: string[];
  exclude?: string[];
  show?: 'low' | 'all';
  limit?: number;
  warn_below?: number;
  alert_below?: number;
  overrides?: { domain?: string; warn_below?: number; alert_below?: number }[];
  show_last_seen?: boolean;
  offline_entity?: string;
}

export interface ModeConfig extends Actions {
  entity?: string;
  name?: string;
  icon?: string;
  active_when?: When;
  confirmation?: ActionConfig['confirmation'];
}

export interface ModesConfig extends BaseConfig {
  title?: string;
  modes?: ModeConfig[];
  layout?: 'row' | 'wrap' | 'grid';
  columns?: number;
  compact?: boolean;
}

export interface ThermostatConfig extends Actions {
  entity?: string;
  name?: string;
  fan_action?: ActionConfig;
  fan_active_when?: When;
}

export interface ClimateConfig extends BaseConfig {
  title?: string;
  thermostats?: ThermostatConfig[];
  show_modes?: boolean;
}

export interface LegendEntry { color?: string | number[]; name?: string; meaning?: string; effect?: string }

export interface LegendConfig extends BaseConfig {
  title?: string;
  entries?: LegendEntry[];
  feed?: FeedConfig;
  legend_attribute?: string;
  layout?: 'list' | 'grid';
  columns?: number;
  compact?: boolean;
}

export interface CameraConfig extends BaseConfig {
  entity?: string;
  name?: string;
  show_name?: boolean;
  refresh_seconds?: number;
  activity_entity?: string;
  motion_entity?: string;
  aspect_ratio?: string | number;
  fit?: 'cover' | 'contain';
}

export interface CardConfig { type: string; [key: string]: unknown }

export interface PanelLayoutConfig extends BaseConfig {
  header?: CardConfig;
  columns?: { weight?: number; cards?: CardConfig[] }[];
  extra_cards?: CardConfig[];
  gap?: number | string;
  padding?: number | string;
  fit?: boolean;
  max_height?: number | string;
  stack_below?: number;
}
