// Entry point of the bundle that HACS installs: registers every card and its editor.
import './editor/card-editor.ts';
import { ApplianceCard } from './cards/appliance.ts';
import { AttentionCard } from './cards/attention.ts';
import { BatteryCard } from './cards/battery.ts';
import { CameraSnapshotCard } from './cards/camera-snapshot.ts';
import { ClimateCard } from './cards/climate.ts';
import { LegendCard } from './cards/legend.ts';
import { MiniTileCard } from './cards/mini-tile.ts';
import { ModesCard } from './cards/modes.ts';
import { NowPlayingCard } from './cards/now-playing.ts';
import { PanelLayoutCard } from './cards/panel-layout.ts';
import { PeopleCard } from './cards/people.ts';
import { PetsCard } from './cards/pets.ts';
import { ScreensaverCard } from './cards/screensaver.ts';
import { SecurityCard } from './cards/security.ts';
import { StatBarsCard } from './cards/stat-bars.ts';
import { StatusBarCard } from './cards/status-bar.ts';
import { TileGridCard } from './cards/tile-grid.ts';
import { WorkoutCard } from './cards/workout.ts';
import { suggestion } from './lib/suggest.ts';
import type { CardKind } from './lib/validate.ts';
import { en } from './strings/index.ts';

const REPO = 'https://github.com/Jabberwocky7777/shrumslab-cards';

const CARDS: [string, CardKind, CustomElementConstructor][] = [
  ['shrumslab-now-playing-card', 'now-playing', NowPlayingCard],
  ['shrumslab-stat-bars-card', 'stat-bars', StatBarsCard],
  ['shrumslab-tile-grid-card', 'tile-grid', TileGridCard],
  ['shrumslab-status-bar-card', 'status-bar', StatusBarCard],
  ['shrumslab-mini-tile-card', 'mini-tile', MiniTileCard],
  ['shrumslab-attention-card', 'attention', AttentionCard],
  ['shrumslab-legend-card', 'legend', LegendCard],
  ['shrumslab-panel-layout', 'panel-layout', PanelLayoutCard],
  ['shrumslab-appliance-card', 'appliance', ApplianceCard],
  ['shrumslab-pets-card', 'pets', PetsCard],
  ['shrumslab-people-card', 'people', PeopleCard],
  ['shrumslab-workout-card', 'workout', WorkoutCard],
  ['shrumslab-screensaver', 'screensaver', ScreensaverCard],
  ['shrumslab-security-card', 'security', SecurityCard],
  ['shrumslab-battery-card', 'battery', BatteryCard],
  ['shrumslab-modes-card', 'modes', ModesCard],
  ['shrumslab-climate-card', 'climate', ClimateCard],
  ['shrumslab-camera-snapshot-card', 'camera-snapshot', CameraSnapshotCard],
];

window.customCards = window.customCards ?? [];
let added = false;
for (const [type, kind, element] of CARDS) {
  if (customElements.get(type)) continue; // the resource is listed twice
  added = true;
  Object.assign(element, {
    getConfigElement: () => Object.assign(document.createElement('shrumslab-card-editor'), { kind }),
  });
  customElements.define(type, element);
  const { name, description } = en.cards[kind];
  window.customCards.push({ type, name, description, preview: true, documentationURL: `${REPO}#${kind}`,
    getEntitySuggestion: (hass, entityId) => suggestion(type, kind, hass, entityId) });
}
if (added) console.info(`SHRUMSLAB-CARDS ${__CARD_VERSION__}`);
