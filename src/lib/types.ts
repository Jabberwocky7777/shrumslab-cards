// The parts of Home Assistant's frontend types these cards use.

export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
  last_changed?: string;
  last_updated?: string;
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

export interface ChipConfig extends Actions {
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
  show_when_empty?: boolean;
  empty_text?: string;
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
