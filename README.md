# Shrumslab Cards

[![HACS Custom][hacs-badge]][hacs-url] [![Release][release-badge]][release-url] [![Home Assistant][ha-badge]][ha-url] [![CI][ci-badge]][ci-url] [![License][license-badge]](https://github.com/Jabberwocky7777/shrumslab-cards/blob/main/LICENSE)

![A tablet dashboard made of these cards](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/tablet.png)

**Eighteen flat, fast dashboard cards for Home Assistant**, made for wall tablets (down to a Fire 7), desk
tablets and phones. Every card has a full visual editor, so you never have to write YAML.

| Card | What it is for |
| --- | --- |
| [Now Playing](#now-playing) | A full music panel for one media player |
| [Stat Bars](#stat-bars) | A daily number with a goal and the last days as bars |
| [Tile Grid](#tile-grid) | Big tiles for lights and more, by hand or by area, floor or label |
| [Status Bar](#status-bar) | A slim top bar: clock, date, weather and status chips |
| [Mini Tile](#mini-tile) | A small tile for a thermostat, an action or any entity |
| [Attention](#attention) | Shows only what needs attention, and nothing when all is well |
| [Legend](#legend) | What each colour means, and which ones are on now |
| [Panel Layout](#panel-layout) | Columns of cards that always fit a fixed-size screen |
| [Appliance](#appliance) | Washer, dryer or dishwasher: time left, progress, needs emptying |
| [Pets](#pets) | Last fed, weight over a month, and the litter box |
| [People](#people) | Who is home, in which room, and who is out for how long |
| [Workout](#workout) | A treadmill's speed, time and controls, only while you use it |
| [Screensaver](#screensaver) | A clock that covers a tablet when nobody touches it |
| [Security](#security) | Locks, garage doors, windows and the alarm, and whether all is shut |
| [Battery](#battery) | Every battery at home, lowest first |
| [Modes](#modes) | Pills for modes, scripts and scenes |
| [Climate](#climate) | Thermostats in rows, with targets and modes |
| [Camera Snapshot](#camera-snapshot) | A still camera picture that refreshes |

- 👆 **Big touch targets** (44 px or more) and Home Assistant's own tap, hold and double-tap actions.
- 🐢 **Light on old tablets**: no blur, shadows, web fonts or endless animations. See [Fire 7 notes](#fire-7-and-other-slow-tablets).
- 🔒 **Safe by design**: locks, garage doors, covers, alarms and sirens never move from a single tap,
  and the cards never contact anything but your Home Assistant. See [SECURITY.md](https://github.com/Jabberwocky7777/shrumslab-cards/blob/main/SECURITY.md).

Every picture here shows a made-up home.

## Install

Needs Home Assistant 2024.11 or newer and [HACS](https://hacs.xyz).

[![Open your Home Assistant instance and open this repository inside HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Jabberwocky7777&repository=shrumslab-cards&category=plugin)

Click the button above, or by hand:

1. HACS → ⋮ → **Custom repositories** → add `https://github.com/Jabberwocky7777/shrumslab-cards`, type **Dashboard**.
2. Find **Shrumslab Cards** in HACS and download it. HACS adds the dashboard resource for you.
   (If your dashboards are in YAML mode, add `/hacsfiles/shrumslab-cards/shrumslab-cards.js` as a *JavaScript module* yourself.)
3. Reload the browser, or restart the app on the tablet.
4. On a dashboard: **✎ Edit → Add card** and search for **Shrumslab**.

The browser console shows the version that is running: `SHRUMSLAB-CARDS x.y.z`.

### Installing safely

A dashboard card runs inside your Home Assistant page and can do whatever you can do there. That is
true for every custom card, so it pays to be careful with all of them:

- Add exactly this repository: `https://github.com/Jabberwocky7777/shrumslab-cards`, type **Dashboard**.
- Before you update, read the [release notes](https://github.com/Jabberwocky7777/shrumslab-cards/releases).
- Compare checksums. Each release has a `SHA256SUMS` file; in the Terminal add-on
  `sha256sum /config/www/community/shrumslab-cards/shrumslab-cards.js` must show the same value.
  With the GitHub CLI you can also check that a downloaded file was built by this repository's workflow:
  `gh attestation verify shrumslab-cards.js --repo Jabberwocky7777/shrumslab-cards`.
- Keep **Show beta versions** (pre-releases) off for this repository in HACS.
- **To stay on a version**, don't install the update: open it in Home Assistant and choose **Skip**.
- **To go back**, open the card in HACS → ⋮ → **Redownload** → **Need a different version?**, pick the
  older release, download it and reload the browser.

## Which card for what

| You want | Use |
| --- | --- |
| A wall tablet that never scrolls | [Panel Layout](#panel-layout), with a [Status Bar](#status-bar) as its header and a [Screensaver](#screensaver) in `extra_cards` |
| Lights of a room or floor | [Tile Grid](#tile-grid) |
| Music in the room you are in | [Now Playing](#now-playing); `layout: compact` on a phone |
| One thermostat in a small space | [Mini Tile](#mini-tile) |
| All thermostats, with modes or two targets | [Climate](#climate) |
| One button for one thing | [Mini Tile](#mini-tile) |
| A row of modes that light up while they are on | [Modes](#modes); `compact: true` next to other chips |
| To see only problems, and nothing when all is well | [Attention](#attention) |
| Alerts that you only add in Home Assistant, in the colours of your LEDs | An [Alert feed](#alert-feed) in [Attention](#attention), the [Status Bar](#status-bar) and the [Screensaver](#screensaver) |
| Guests to know what a coloured light means | [Legend](#legend) |
| To see at bedtime that everything is locked | [Security](#security) |
| To know which batteries to buy | [Battery](#battery) |
| A goal per day: steps, water, energy | [Stat Bars](#stat-bars) |
| Laundry and dishes | [Appliance](#appliance) |
| Who is home | [People](#people); `layout: chips` in a header |
| Pets that were or were not fed | [Pets](#pets) |
| Treadmill controls, only during a walk | [Workout](#workout) |
| The driveway at a glance | [Camera Snapshot](#camera-snapshot) |

## Which entities work

| Card | Entities |
| --- | --- |
| Tile Grid, Mini Tile, Modes, Attention, chips | Any. Lights, switches, fans, helpers, players, scripts, scenes and buttons act on a tap; everything else opens its details |
| Now Playing | `media_player`. Extra buttons for Music Assistant |
| Stat Bars | `sensor`, `counter`, `number` and `input_number` with a number as state |
| Climate | `climate`, `water_heater` |
| Security | `lock`, `cover`, `binary_sensor`, `alarm_control_panel` |
| Battery | Every `sensor` and `binary_sensor` of the class `battery`; others when you pick them |
| Camera Snapshot | `camera`, `image` |
| People | `person`, `device_tracker` |
| Appliance, Pets, Workout | The sensors you pick; each field offers the kinds that fit |
| Alert feed, Legend | Any entity with a list of alerts in an attribute, see [Alert feed](#alert-feed) |
| Panel Layout | Any card, also from others |

## The cards

Everything below can be set in the visual editor. The YAML is there if you prefer it. Options marked
*required* only matter once the card should show something: a new card without them shows a hint.

### Now Playing

A full music panel for one media player: album art, progress you can drag, transport, volume and up to four
buttons of your own. It shows only what the player supports. Without art it shows a music note.

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | The media player to show and control |
| `speaker_name` | the player's name | Name in the pill |
| `layout` | `full` | `full`, or `compact`: one row for phones |
| `art_size` | `176` | Largest width of the album art, in pixels |
| `volume_entity` | `entity` | Another media player for the volume, such as a receiver |
| `show_source` | `false` | Buttons for the source and sound mode, if the player has them |
| `show_up_next` | `false` | The next track. Only for players that report it in their attributes; many don't |
| `show_favorite` | `false` | [Music Assistant](#music-assistant-buttons): a heart that adds the song to your favourites |
| `show_queue` | `false` | [Music Assistant](#music-assistant-buttons): what plays next |
| `show_search` | `false` | [Music Assistant](#music-assistant-buttons): find music and play it on this player |
| `show_crossfade` | `false` | A crossfade button, for players that have a switch for it |
| `crossfade_entity` | found on the player's device | That switch, if the card can't find it |
| `buttons` | none | Up to four buttons, each with `name`, `icon` and [actions](#actions) |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) of the art and title |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

```yaml
type: custom:shrumslab-now-playing-card
entity: media_player.living_room_speaker
speaker_name: Living Room
show_source: true
buttons:
  - name: Playlists
    icon: mdi:playlist-music
    tap_action:
      action: navigate
      navigation_path: "#playlists"
```

#### Music Assistant buttons

These appear in the full layout only, on players of the Music Assistant integration, and only when Home Assistant offers what
they need. What is missing stays hidden:

| Button | Needs |
| --- | --- |
| Heart | The *Favorite current song* button entity of the player. It can add a favourite, not remove one |
| Crossfade | A crossfade switch on the player's device: Music Assistant from Home Assistant 2026.12, and Sonos |
| Queue | Any version shows the next song. The whole list needs Home Assistant 2026.12 or the companion below |
| Tap a song in the queue to play it | The action `music_assistant.play_queue_item`, or the companion |
| Remove a song from the queue | The companion |
| Search | The actions `music_assistant.search` and `music_assistant.play_media` |

The companion is the community integration [Music Assistant Queue Actions](https://github.com/droans/mass_queue). It is optional
and not part of this project. Covers are not shown in the lists, because they come from other servers.

<details><summary>The editor</summary>

![The editor of the Now Playing card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-now-playing.png)

</details>

### Stat Bars

A number that counts up during the day, such as steps or energy, with a progress bar towards a goal and one
bar per day. Days that reached the goal get their own colour. The bars come from Home Assistant's
long-term statistics, or from the history when the sensor has none, and are read again every 15 minutes
and at midnight.

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | The sensor with today's number |
| `name` | the sensor's name | Title |
| `goal` | none | Daily goal; adds the progress bar |
| `stat_type` | `max` | The value of a day: `max` for sensors that start at zero every day, `change` for meters that keep counting, `mean`, or `sum` |
| `days` | `7` | Number of bars, today included (up to 31) |
| `highlight_goal` | `true` | Colours days that reached the goal |
| `goal_color` | `--shrum-music` | That colour |
| `status_entity` | none | Its state is shown at the top right |
| `secondary_entity` | none | One more line under the number, such as the week's total |
| `secondary_name` | the sensor's name | Text of that line |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

```yaml
type: custom:shrumslab-stat-bars-card
entity: sensor.steps_today
name: Steps
goal: 8000
secondary_entity: sensor.steps_week
```

<details><summary>The editor</summary>

![The editor of the Stat Bars card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-stat-bars.png)

</details>

### Tile Grid

Big flat tiles. Choose them one by one, or let the card fill itself with everything in an area, on a floor or
with a label. Lights show their brightness, fans their speed, and covers how far they are open. **All off** appears while something in the grid is on; it never
touches locks or covers.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `columns` | `2` | Number of columns, or `auto` for as many as fit |
| `tiles` | none | Your own tiles, see below |
| `include` | none | Automatic tiles: `domain`, `area`, `floor` and `label`, each one value or a list. An entity must match all that you set |
| `exclude` | none | List of entities to leave out of the automatic tiles |
| `sort` | `manual` | `manual`, `name` or `area` |
| `group_by` | `none` | `area` puts a heading above the tiles of each area |
| `show_all_off` | `true` | The **All off** button |
| `show_brightness` | `true` | Brightness of lights that are on |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a tile | Default | What it does |
| --- | --- | --- |
| `entity` | none | The entity; leave it out for a link or an action |
| `name`, `icon` | the entity's own | Text and icon |
| `style` | `default` | `default` or `outline` |
| `tap_action`, `hold_action`, `double_tap_action` | toggle, more-info, none | [Actions](#actions). Covers and locks open their details on a tap |

```yaml
type: custom:shrumslab-tile-grid-card
title: Lights
tiles:
  - entity: light.living_room_ceiling
    name: Ceiling
  - entity: light.kitchen
  - name: All lights ›
    style: outline
    tap_action:
      action: navigate
      navigation_path: "#all-lights"
```

Every light on the ground floor, with a heading per area:

```yaml
type: custom:shrumslab-tile-grid-card
title: Ground floor
columns: auto
include:
  floor: ground
  domain: light
exclude:
  - light.kitchen_counter
group_by: area
```

<details><summary>The editor</summary>

![The editor of the Tile Grid card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-tile-grid.png)

</details>

### Status Bar

One slim line for the top of a dashboard. Chips can hide, turn red or light up depending on a state.

| Option | Default | What it does |
| --- | --- | --- |
| `show_clock` | `true` | The time |
| `time_format` | your profile | `12` or `24` |
| `show_ampm` | `true` | AM and PM next to a 12-hour clock |
| `show_date` | `true` | Day and date |
| `weather` | none | A weather entity or temperature sensor |
| `weather_text` | `outside` | Text after the temperature |
| `chips` | none | Status chips, see below |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a chip | Default | What it does |
| --- | --- | --- |
| `type` | `entity` | `feed` makes it a chip for alerts, see below |
| `entity` | none | What it shows, and what its conditions test |
| `name` | the entity's name | Used by `{name}` |
| `text` | the state | [Text](#texts) with `{state}`, `{name}` or `{attr:…}` |
| `icon` | none | Icon |
| `show_when` | always | [Condition](#conditions): hidden unless it matches |
| `warn_when` | never | [Condition](#conditions): shown as a warning |
| `highlight_when` | never | [Condition](#conditions): shown in the accent colour |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

```yaml
type: custom:shrumslab-status-bar-card
weather: weather.home
chips:
  - entity: lock.front_door
    icon: mdi:lock
    text: "{name} {state}"
    warn_when:
      state: unlocked
  - entity: sensor.phone_battery
    icon: mdi:battery-alert
    text: Phone {state}
    show_when:
      below: 20
```

A chip of the type `feed` shows the most important alert of an [alert feed](#alert-feed) in its own colour, and "+2" when there are
two more. Acknowledged alerts don't count. A tap opens all of them in a pop-up, with the same buttons as in the [Attention](#attention) card.

| Option of a `feed` chip | Default | What it does |
| --- | --- | --- |
| `feed` | none | Alerts from one entity, see [Alert feed](#alert-feed) |
| `empty` | none | `text` and `icon` for when there are no alerts. Without it the chip is hidden then |
| `tap_action` | opens the pop-up | Another [action](#actions) instead |
| `auto_close_seconds` | `30` | The pop-up closes after this long without a touch |

```yaml
type: custom:shrumslab-status-bar-card
chips:
  - type: feed
    feed:
      entity: sensor.house_alerts
      acknowledge_action:
        action: perform-action
        perform_action: script.alert_acknowledge
        data: { id: "{id}" }
    empty: { text: All clear, icon: "mdi:check" }
```

<details><summary>The editor</summary>

![The editor of the Status Bar card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-status-bar.png)

</details>

### Mini Tile

One small tile that adapts to its entity: the temperature, humidity and target of a thermostat; a button that runs
a script or scene; or the icon, name and state of anything else.

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | none | The entity; leave it out for a tile that only has an action |
| `mode` | `auto` | `auto`, `climate`, `action` or `generic` |
| `name`, `icon` | the entity's own | Text and icon |
| `show_buttons` | `false` | Plus and minus for the target temperature. Several quick taps are sent as one change |
| `active_when` | none | [Condition](#conditions) that lights the tile up |
| `active_name` | `name` | Name while it is lit |
| `confirmation` | `false` | Ask before the tap action runs: `true`, or `text: …` for your own question |
| `tap_action`, `hold_action`, `double_tap_action` | run, toggle or more-info; more-info; none | [Actions](#actions) |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

```yaml
type: custom:shrumslab-mini-tile-card
name: Tea 5 min
active_name: Tea is brewing
icon: mdi:tea
active_when:
  entity: timer.tea
  state: active
tap_action:
  action: perform-action
  perform_action: timer.start
  target:
    entity_id: timer.tea
  data:
    duration: "00:05:00"
```

<details><summary>The editor</summary>

![The editor of the Mini Tile card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-mini-tile.png)

</details>

### Attention

A short list of what needs attention now, worst first. When nothing does, the card takes no room at all.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `items` | none | What to watch, see below |
| `feed` | none | Alerts from one entity, see [Alert feed](#alert-feed). Can be used together with `items` |
| `severity_priority` | `alert: 300`, `warn: 200`, `info: 100` | Where `items` go between the alerts of the feed, which have a `priority` of their own |
| `show_when_empty` | `false` | Show one line when all is well instead of disappearing |
| `empty_text` | `All good` | That line |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of an item | Default | What it does |
| --- | --- | --- |
| `entity` | none | What it watches |
| `when` | `state: on` | [Condition](#conditions) for showing the item |
| `text` | name and state | [Text](#texts) with `{state}`, `{name}` or `{attr:…}` |
| `severity` | `warn` | `alert`, `warn` or `info` |
| `icon` | by severity | Icon |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

```yaml
type: custom:shrumslab-attention-card
items:
  - entity: lock.front_door
    when:
      state: unlocked
    text: The front door is unlocked
    severity: alert
  - entity: sensor.offline_devices
    when:
      state_not: [None, unknown, unavailable]
    text: "{state}"
    severity: info
```

With a `feed`, each alert has its own colour, **Go to** (its page, or the details of its entity) and **Acknowledge**:

```yaml
type: custom:shrumslab-attention-card
feed:
  entity: sensor.house_alerts
  acknowledge_action:
    action: perform-action
    perform_action: script.alert_acknowledge
    data: { id: "{id}" }
```

<details><summary>The editor</summary>

![The editor of the Attention card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-attention.png)

</details>

### Legend

A colour key for coloured lights: what each colour means, for guests and for learning them yourself. With a feed, the colours that
are on now light up and say why; the others are muted.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `entries` | none | The colours, see below |
| `feed` | none | The [alert feed](#alert-feed) that says which colours are on. Its `acknowledge_action` and `show_acknowledged` do nothing here |
| `legend_attribute` | `legend` | A list on the entity of the feed with the same fields as `entries`, so that the key is kept in Home Assistant too. Shown after `entries` |
| `layout` | `list` | `list` or `grid` |
| `columns` | `2` | Columns of the `grid` |
| `compact` | `false` | Slim rows with small dots |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of an entry | Default | What it does |
| --- | --- | --- |
| `color` | the warning colour | A [colour](#alert-feed), written like those in the feed |
| `name` | none | What to call it |
| `meaning` | none | What it says. An entry needs a name or a meaning |
| `effect` | none | Text such as "pulse" or "slow blink" |

An alert belongs to an entry when the colours are exactly the same; `red`, `#f00` and `[255, 0, 0]` are. Acknowledged alerts don't count.

```yaml
type: custom:shrumslab-legend-card
title: What the lights mean
entries:
  - { color: [255, 0, 0], name: Red, meaning: A door is unlocked, effect: pulse }
  - { color: "#ffa000", name: Orange, meaning: Something is open }
feed:
  entity: sensor.house_alerts
```

<details><summary>The editor</summary>

![The editor of the Legend card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-legend.png)

</details>

### Panel Layout

A header and weighted columns of any cards, made for a view of the type **Panel (single card)**. When the cards are
taller than the screen it makes everything a little smaller, so a wall tablet never has to scroll. On a narrow
screen the columns go under each other and the page scrolls as usual.

**To edit it**, open the dashboard's edit mode. Every card has a pencil that opens its own editor, pop-ups included, and *Edit layout* at
the top opens the layout itself, to add, move or remove cards. Before Home Assistant 2026.12 each pencil opens the layout. In a
sections view the layout has one pencil, like any card: its cards are tabs in the editor.

Its editor has Home Assistant's own card picker and card editors inside. A card without a visual editor is edited
as YAML, and only that card.

| Option | Default | What it does |
| --- | --- | --- |
| `header` | none | One card above the columns |
| `columns` | none | List of columns, each with `cards` and `weight` (its width compared to the others, default `1`) |
| `extra_cards` | none | Cards that must be on the page but take no room, such as Bubble Card pop-ups |
| `fit` | `true` | Make everything smaller when it is too tall |
| `max_height` | the screen | Available height, in pixels or `vh` |
| `stack_below` | `700` | Narrower than this many pixels, the columns go under each other |
| `gap` | `14` | Space between columns, in pixels |
| `padding` | built in | Space around, as CSS padding |
| `theme` | `shrumslab` | See [Options of every card](#options-of-every-card) |

```yaml
type: custom:shrumslab-panel-layout
header:
  type: custom:shrumslab-status-bar-card
columns:
  - weight: 1.25
    cards:
      - type: custom:shrumslab-now-playing-card
        entity: media_player.living_room_speaker
  - weight: 1
    cards:
      - type: custom:shrumslab-mini-tile-card
        entity: climate.living_room
```

[Bubble Card](https://github.com/Clooos/Bubble-Card) pop-ups can go straight into `extra_cards`. Each of them gets a place of its own,
so a closed pop-up hides itself and not the layout. A pop-up that is already inside a `vertical-stack` keeps working.

<details><summary>The editor</summary>

![The editor of the Panel Layout card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-panel-layout.png)

</details>

The editor pictures come from this project's tests, which draw simple stand-ins for Home Assistant's form fields. In
Home Assistant you see its own pickers.

### Appliance

A washer, dryer, dishwasher or anything else that runs a cycle: what it is doing, how long it still takes, and whether it
needs emptying. Idle machines are one quiet line.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `appliances` | none | The machines, side by side, see below |
| `progress` | `ring` | `ring` around the icon, or a `bar` under it |
| `hide_when_idle` | `false` | Leave out idle machines. The card takes no room when all of them are idle |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of an appliance | Default | What it does |
| --- | --- | --- |
| `status_entity` | *required* | Says what the machine is doing. An on/off sensor works too |
| `name`, `icon` | of the status entity | Name and icon |
| `remaining_entity` | none | Time left: a number of minutes (or its own unit), `1:05:00`, or a timer |
| `end_time_entity` | none | The moment it will be done. Used when there is no time left |
| `progress_entity` | from the time left | Progress in percent |
| `running_when`, `done_when` | by the state | [Conditions](#conditions), for states the card does not know |
| `needs_attention_entity` | none | A counter above zero, or something that is on, shows a badge |
| `attention_text` | `Needs emptying` | Text of the badge |
| `clear_action` | none | [Action](#actions) of the *Clear* button on the badge |
| `error_entity` | none | Names a problem. An `event` entity counts when it is newer than the start of the cycle |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

It knows the usual words for running (`on`, `run`, `washing`, `rinse`, `spin`, `drying`…), paused and done (`done`, `finished`,
`complete`, `end`). Without a `progress_entity` the length of a cycle is remembered from its start, only while the dashboard
is open: after a reload halfway it counts from the last change of the status.

```yaml
type: custom:shrumslab-appliance-card
title: Laundry
appliances:
  - name: Washer
    status_entity: sensor.washer_status
    remaining_entity: sensor.washer_time_left
    error_entity: event.washer_error
    needs_attention_entity: counter.washer_loads
    clear_action:
      action: perform-action
      perform_action: counter.reset
      target: { entity_id: counter.washer_loads }
  - name: Dryer
    status_entity: sensor.dryer_status
    end_time_entity: sensor.dryer_end
    progress_entity: sensor.dryer_progress
```

<details><summary>The editor</summary>

![The editor of the Appliance card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-appliance.png)

</details>

### Pets

When each pet was last fed, its visits and weight, and the litter box they share.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `pets` | none | The pets, see below |
| `overdue_after` | `12` | Hours after which the last meal becomes a warning; `0` turns it off |
| `feed_all_action` | none | [Action](#actions) of a *Feed all* button |
| `feed_all_confirmation` | `true` | Ask before *Feed all* runs |
| `litter` | none | The litter box: the five options below |
| `level_entity`, `low_below` | none, `20` | How full the box is in percent, and when that is too low |
| `drawer_entity`, `full_above` | none, `80` | How full the waste drawer is in percent, and when that is too much |
| `status_entity` | none | Shown as text |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a pet | Default | What it does |
| --- | --- | --- |
| `name` | `Pet` | Name |
| `icon_or_picture` | `mdi:paw` | An icon, or a picture on Home Assistant such as `/local/cat.jpg` |
| `last_fed_entity` | none | A timestamp sensor, a date helper, a sensor with the hours since, or the button that feeds |
| `visits_entity` | none | Visits today |
| `weight_entity` | none | Weight, with a line and the change over the last 30 days |
| `feed_action` | none | [Action](#actions) of the *Feed* button |
| `feed_confirmation` | `true` | Ask before it runs |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

The line needs long-term statistics: the weight sensor must have a `state_class` of `measurement`. They are read at most every
30 minutes.

```yaml
type: custom:shrumslab-pets-card
pets:
  - name: Cat 1
    icon_or_picture: mdi:cat
    last_fed_entity: sensor.cat_1_last_fed
    visits_entity: sensor.cat_1_visits
    weight_entity: sensor.cat_1_weight
    feed_action:
      action: perform-action
      perform_action: script.turn_on
      target: { entity_id: script.feed_cat_1 }
litter:
  level_entity: sensor.litter_level
  drawer_entity: sensor.litter_drawer
  status_entity: sensor.litter_status
```

<details><summary>The editor</summary>

![The editor of the Pets card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-pets.png)

</details>

### People

Who is home and in which room, and who is out, where and for how long. People who are out are dimmed.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `people` | none | The people, see below |
| `layout` | `row` | `row`, `list`, or small `chips` that fit in the header of a [Panel Layout](#panel-layout) |
| `battery_warn_below` | `20` | Phone battery that becomes a warning, in percent |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a person | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | A `person` |
| `name` | of the person | Name |
| `picture` | of the person | A picture on Home Assistant such as `/local/me.jpg`. Initials when there is none |
| `room_entity` | none | A sensor with the name or id of an area, shown while the person is home |
| `battery_entity` | none | Battery of their phone. Chips only show it when it is low |
| `find_action` | none | [Action](#actions) of a button, such as a script that makes the phone ring |
| `find_confirmation` | `true` | Ask before it runs |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

```yaml
type: custom:shrumslab-people-card
layout: list
people:
  - entity: person.alex
    room_entity: sensor.alex_room
  - entity: person.sam
    battery_entity: sensor.sam_phone_battery
    find_action:
      action: perform-action
      perform_action: script.turn_on
      target: { entity_id: script.ring_phone }
```

<details><summary>The editor</summary>

![The editor of the People card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-people.png)

</details>

### Workout

A treadmill, walking pad or bike, only while you use it: speed, time, distance, steps, buttons and speeds.

| Option | Default | What it does |
| --- | --- | --- |
| `status_entity` | *required* | Says whether the machine runs |
| `name` | of the status entity | Name |
| `speed_entity`, `distance_entity`, `steps_entity` | none | What to show, in their own units |
| `time_entity` | counted | Time of the session. Without it the card counts, without pauses, while the dashboard is open |
| `target_speed_entity` | none | The `number` that sets the speed. Adds plus and minus buttons, inside its limits |
| `speed_presets` | none | A button for each of these speeds |
| `speed_step` | of the number | What plus and minus change |
| `start_action`, `pause_action`, `stop_action` | none | [Actions](#actions) of the buttons. Start also goes on after a pause |
| `reconnect_action` | none | [Action](#actions) of a button while the machine is disconnected |
| `hide_when_idle` | `true` | Take no room while it is idle, off or disconnected |
| `show_when` | none | A [condition](#conditions) that decides instead |
| `running_when`, `paused_when` | by the state | [Conditions](#conditions), for states the card does not know |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions), on the name |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

The card is hidden until the machine runs, so *Start* and *Reconnect* only show with `hide_when_idle: false` or a `show_when`.
The start button runs at one tap: add `confirmation: true` to the action if the belt should never start by accident.

```yaml
type: custom:shrumslab-workout-card
status_entity: sensor.treadmill_status
speed_entity: sensor.treadmill_speed
distance_entity: sensor.treadmill_distance
steps_entity: sensor.treadmill_steps
target_speed_entity: number.treadmill_target_speed
speed_presets: [1, 1.5, 2]
pause_action:
  action: perform-action
  perform_action: button.press
  target: { entity_id: button.treadmill_pause }
stop_action:
  action: perform-action
  perform_action: button.press
  target: { entity_id: button.treadmill_stop }
```

<details><summary>The editor</summary>

![The editor of the Workout card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-workout.png)

</details>

### Screensaver

A clock that covers the whole screen when nobody touches it. The touch that wakes it does nothing else. Put it in the
`extra_cards` of a [Panel Layout](#panel-layout) or anywhere in a view: it takes no room.

| Option | Default | What it does |
| --- | --- | --- |
| `idle_seconds` | `120` | Seconds without a touch, pointer or key before it starts |
| `dim` | `0.94` | How dark the dashboard behind it becomes; `1` is black |
| `shift_seconds` | `60` | Moves the clock a few pixels this often, against burn-in; `0` turns it off |
| `time_format` | of your profile | `12` or `24` |
| `show_date` | `true` | Day and date under the clock |
| `media_player` | none | Shows its art, title and artist, only while it plays |
| `chips` | none | One line of chips, with the options of the [Status Bar](#status-bar). They can't be tapped |
| `feed` | none | Alerts from one entity, see [Alert feed](#alert-feed): a coloured edge, and a line under the clock with the most important one and "+2" for two more. Acknowledged alerts don't count |
| `edge` | `top` | Where that edge is: `top`, `all` around, or `none` |
| `sleep_when` | none | [Condition](#conditions) that starts it at once when it becomes true |
| `wake_when` | none | [Condition](#conditions) that wakes it when it becomes true |
| `pause_when` | none | It never starts while this [condition](#conditions) is true |
| `pause_on_popup` | `false` | Nor while a pop-up is open that puts a `#` in the address, such as Bubble Card |
| `on_sleep_action`, `on_wake_action` | none | [Actions](#actions) to run when it starts and wakes |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

The options of a chip are `entity`, `name`, `text`, `icon`, `show_when`, `warn_when` and `highlight_when`. The `tap_action`,
`hold_action` and `double_tap_action` of a chip are ignored here.

It never shows while you edit the dashboard. It only draws on top and does not touch the screen's backlight; use the two
actions for that if your kiosk app has an entity for it. `sleep_when` and `on_sleep_action` work only while this dashboard is open.

```yaml
type: custom:shrumslab-screensaver
idle_seconds: 120
media_player: media_player.living_room_speaker
chips:
  - entity: lock.front_door
    icon: mdi:lock
    text: "{name} {state}"
    warn_when: { state: unlocked }
sleep_when: { entity: binary_sensor.room_presence, state: "off" }
wake_when: { entity: binary_sensor.room_presence, state: "on" }
```

<details><summary>The editor</summary>

![The editor of the Screensaver](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-screensaver.png)

</details>

### Security

Locks, garage doors, doors, windows and the alarm in one list, with one line on top that says whether all is shut.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `locks`, `covers`, `contacts` | none | Locks, garage doors, and door or window sensors, see below |
| `alarm_entity` | none | The alarm, as the first row. It only opens its details |
| `show_lock_all`, `show_close_all` | `false` | Buttons that lock or close everything that is open. Shown only then, and always ask first |
| `allow_unlock` | `false` | Adds a button to each lock and garage door that moves it, after a question |
| `battery_warn_below` | `20` | Battery that becomes a warning, in percent |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a row | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | A lock, cover or binary sensor |
| `name` | of the entity | Name |
| `battery_entity` | found | Battery. Without it: the `battery_level` of the entity, or the battery sensor of the same device |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

Without `allow_unlock` nothing on this card can unlock or open anything: an action of your own that moves a lock, cover, alarm,
siren or valve opens the details instead. With it, every such action still needs a confirmation. A lock that asks for a code gets no
button; use its details. *Jammed* and *unavailable* count as a problem.

```yaml
type: custom:shrumslab-security-card
locks:
  - entity: lock.front_door
  - entity: lock.back_door
covers:
  - entity: cover.garage_door
contacts:
  - entity: binary_sensor.back_window
alarm_entity: alarm_control_panel.home
show_lock_all: true
show_close_all: true
```

<details><summary>The editor</summary>

![The editor of the Security card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-security.png)

</details>

### Battery

Every battery in your home, lowest first. Without any options it finds them by itself.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | `Batteries` | Title |
| `show` | `all` | `all`, or only the `low` ones |
| `limit` | `8` | Rows before the *Show all* button |
| `include` | every battery | Filters: `area`, `floor`, `label` and `integration` (such as `zha`). A battery must match all that are set |
| `entities` | none | Batteries to show whatever the filters say, also entities with a battery level in their attributes, such as a vacuum. Without `include` only these are shown |
| `exclude` | none | Batteries to leave out |
| `warn_below`, `alert_below` | `20`, `10` | Limits in percent |
| `overrides` | none | Other limits for a kind of device: a list of `domain`, `warn_below` and `alert_below` |
| `show_last_seen` | `true` | When each battery last reported |
| `offline_entity` | none | A text sensor, shown on top while it has something to say |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) of every row |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

It finds sensors and binary sensors with the device class `battery`. A device that has both shows only its level. The `domain` of
an override is matched with every entity of the battery's device, so `lock` finds the battery sensors of locks. *Last seen* depends
on what Home Assistant tells the dashboard: often that is when the value last changed, and it starts again after a restart.

```yaml
type: custom:shrumslab-battery-card
limit: 6
exclude: [sensor.phone_battery]
overrides:
  - domain: lock
    warn_below: 30
    alert_below: 15
offline_entity: sensor.offline_devices
```

<details><summary>The editor</summary>

![The editor of the Battery card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-battery.png)

</details>

### Modes

A strip of pills for the modes of your home. A pill is lit while its mode is on.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `modes` | none | The pills, see below |
| `layout` | `row` | `row` scrolls sideways when it is too long, `wrap` uses several rows, `grid` uses `columns` |
| `columns` | `2` | Columns of the grid |
| `compact` | `false` | Slim pills, the size of the [Status Bar](#status-bar)'s chips |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a mode | Default | What it does |
| --- | --- | --- |
| `entity` | none | A helper, switch, script, scene or button |
| `name`, `icon` | of the entity | Name and icon |
| `active_when` | none | [Condition](#conditions) that lights the pill too, for scenes and actions |
| `confirmation` | `false` | Ask before a tap runs. `true`, or a `text` with the question |
| `tap_action`, `hold_action`, `double_tap_action` | by the entity | [Actions](#actions). Helpers and switches toggle; scripts, scenes and buttons run |

```yaml
type: custom:shrumslab-modes-card
modes:
  - entity: input_boolean.guest_mode
    icon: mdi:account-group
  - entity: scene.evening
    active_when: { entity: light.living_room_lamp, state: "on" }
  - entity: script.dinner_time
    icon: mdi:silverware
    confirmation: true
```

<details><summary>The editor</summary>

![The editor of the Modes card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-modes.png)

</details>

### Climate

Thermostats in rows: temperature, humidity, what they do and where they go. Warm and cool have their own colour.

| Option | Default | What it does |
| --- | --- | --- |
| `title` | none | Title |
| `thermostats` | none | The rows, see below |
| `show_modes` | `false` | A button for each mode the thermostat has |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

| Option of a thermostat | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | A thermostat (`climate`) or `water_heater` |
| `name` | of the entity | Name |
| `fan_action` | none | [Action](#actions) of a fan button |
| `fan_active_when` | none | [Condition](#conditions) that lights the fan button |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |

Plus and minus use the thermostat's own steps and limits, and send once after the last tap. A thermostat with a low and a high
target has a pair of buttons for each.

```yaml
type: custom:shrumslab-climate-card
show_modes: true
thermostats:
  - entity: climate.living_room
    fan_action:
      action: perform-action
      perform_action: switch.toggle
      target: { entity_id: switch.fan_socket }
    fan_active_when: { entity: switch.fan_socket, state: "on" }
  - entity: climate.bedroom
```

<details><summary>The editor</summary>

![The editor of the Climate card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-climate.png)

</details>

### Camera Snapshot

A still picture of a camera that refreshes itself, for tablets that are too slow for live video. A tap opens the camera.

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | A `camera` or `image` |
| `name` | of the camera | Name |
| `show_name` | `true` | Show it in the corner |
| `refresh_seconds` | `10` | Seconds between pictures, 5 or more |
| `activity_entity` | none | A timestamp sensor or event, for "Last activity 3 min ago" |
| `motion_entity` | none | Draws a border while it is on |
| `aspect_ratio` | `16:9` | Shape: `16:9`, `4:3`, `1.5` or `75%` |
| `fit` | `cover` | `cover` fills the card, `contain` shows the whole picture |
| `tap_action`, `hold_action`, `double_tap_action` | more-info | [Actions](#actions) |
| `theme`, `accent`, `debug` | | See [Options of every card](#options-of-every-card) |

It stops while the card is scrolled off the screen or the browser is in the background, and waits for a slow camera instead of
asking twice. The picture comes from Home Assistant with the short-lived key it gives the dashboard, which the card never logs or stores.

```yaml
type: custom:shrumslab-camera-snapshot-card
entity: camera.driveway
refresh_seconds: 10
activity_entity: sensor.driveway_activity
motion_entity: binary_sensor.driveway_motion
```

<details><summary>The editor</summary>

![The editor of the Camera Snapshot card](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/editor-camera-snapshot.png)

</details>

## Shared options

### Options of every card

| Option | Default | What it does |
| --- | --- | --- |
| `theme` | `shrumslab` | `shrumslab` for the dark look, `auto` for the colours of your Home Assistant theme |
| `accent` | per card | Colour of the active parts: a CSS colour, or `[red, green, blue]` |
| `debug` | `false` | Writes the card's activity to the browser console. This can include states |

Panel Layout only has `theme`.

### Actions

`tap_action`, `hold_action` and `double_tap_action` are written as in Home Assistant's own cards, and Home Assistant runs
them: `more-info`, `toggle`, `navigate`, `url`, `perform-action`, `assist` and `none`, each with an optional
`confirmation`.

**Locks, covers (garage doors), alarm panels, sirens and valves** open their details on a tap. They only move from a tap when you choose
the action yourself *and* turn on `confirmation` (**Ask first** in the editor):

```yaml
type: custom:shrumslab-tile-grid-card
tiles:
  - entity: cover.garage_door
    tap_action:
      action: toggle
      confirmation:
        text: Open or close the garage door?
```

A script or scene that moves a lock is outside this rule, because a card can't see what is in it. Turn on **Ask first** for those.

### Conditions

| Key | Matches when |
| --- | --- |
| `state` | the state is this, or one of a list |
| `state_not` | the state is not this, nor any of a list |
| `above`, `below` | the number is higher, or lower |
| `attribute` | tests this attribute instead of the state |
| `entity` | tests another entity than the item's own |
| `any`, `all` | one, or all, of a list of conditions match |

Several keys together must all match. In YAML, put `on` and `off` in quotes. A missing entity counts as `unavailable`.

```yaml
type: custom:shrumslab-status-bar-card
chips:
  - entity: lock.front_door
    warn_when:
      any:
        - state: unlocked
        - entity: sensor.phone_battery
          below: 20
```

### Alert feed

![Alerts in the status bar, the attention card and the legend](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/alerts.png)

A list of alerts that **one entity** keeps in an attribute. Add an alert in Home Assistant, and every dashboard shows it: there is nothing
to edit in the cards. Each alert has its own colour, so it can match a coloured LED elsewhere in your home. The [Attention](#attention) card,
the [Status Bar](#status-bar), the [Legend](#legend) and the [Screensaver](#screensaver) take it, with the same `feed` options:

| Option | Default | What it does |
| --- | --- | --- |
| `entity` | *required* | The entity with the list |
| `attribute` | `alerts` | The attribute with the list |
| `acknowledge_action` | none | [Action](#actions) of the **Acknowledge** button; without one there is no button. `{id}` in the values of its `data` becomes the alert's id |
| `show_acknowledged` | `dim` | Acknowledged alerts are always last: `dim`, `show` (not dimmed) or `hide` |
| `fields` | see below | Other names for the fields of an alert, such as `label: title` |

The attribute is a list of objects. Only the label is needed:

| `fields` | Name in the list | Value |
| --- | --- | --- |
| `id` | `id` | Text or a number, different for each alert. Without one it can't be acknowledged |
| `label` | `label` | The text. An alert without one is left out |
| `color` | `css_color` | `"#ffa000"`, `"rgb(255, 160, 0)"`, `rgba()`, `"hsl(38, 100%, 50%)"`, a colour name, or `[255, 160, 0]`. Anything else shows in the warning colour |
| `icon` | `icon` | An icon such as `mdi:door` |
| `priority` | `priority` | A number, higher is more important; `0` without one. Alerts with the same one are sorted by label |
| `entity` | `entity` | The entity that **Go to** opens |
| `navigation_path` | `navigation_path` | A page of your dashboard that **Go to** opens instead: starts with `/` or `#` |
| `acknowledged` | `acknowledged` | `true` once someone has seen it |
| `area` | `area` | Shown under the label |

A field that is missing or odd is ignored, and the rest of the list still shows. With `debug: true` the card says in the browser console what it left out.

**The sensor.** This goes in `configuration.yaml`. To add an alert, add one block under `rules` and its entity to the trigger. An alert is
acknowledged until it goes away, and starts fresh when it comes back. The sensor remembers this over a restart.

```yml
template:
  - triggers:
      - trigger: state
        entity_id: [lock.front_door, binary_sensor.back_window, sensor.washer_status, sensor.phone_battery]
        to:
      - trigger: event
        event_type: [alert_acknowledged, event_template_reloaded]
      - trigger: homeassistant
        event: start
    actions:
      - variables:
          rules:
            - id: front_door
              active: "{{ is_state('lock.front_door', 'unlocked') }}"
              label: Front door is unlocked
              css_color: "#ff0000"
              icon: mdi:lock-open-alert
              priority: 300
              entity: lock.front_door
            - id: back_window
              active: "{{ is_state('binary_sensor.back_window', 'on') }}"
              label: Back window is open
              css_color: "#ffa000"
              icon: mdi:window-open
              priority: 200
              entity: binary_sensor.back_window
              area: Kitchen
            - id: laundry
              active: "{{ is_state('sensor.washer_status', 'done') }}"
              label: The laundry is done
              css_color: [0, 110, 255]
              icon: mdi:washing-machine
              priority: 100
              navigation_path: /lovelace/laundry
            - id: phone_battery
              active: "{{ states('sensor.phone_battery') | float(100) < 20 }}"
              label: "Phone battery: {{ states('sensor.phone_battery') }}%"
              css_color: purple
              icon: mdi:battery-alert
              priority: 50
              entity: sensor.phone_battery
    sensor:
      - name: House alerts
        unique_id: house_alerts
        icon: mdi:bell
        state: "{{ rules | selectattr('active') | list | count }}"
        attributes:
          alerts: >
            {% set before = (this.attributes if this else {}).get('alerts') or [] %}
            {% set seen = before | selectattr('acknowledged') | map(attribute='id') | list %}
            {% if trigger.platform == 'event' %}
              {% set seen = seen + [trigger.event.data.get('id')] %}
            {% endif %}
            {% set found = namespace(alerts=[]) %}
            {% for rule in rules if rule.active %}
              {% set found.alerts = found.alerts + [dict(rule, acknowledged=rule.id in seen)] %}
            {% endfor %}
            {{ found.alerts }}
          # only for the Legend card
          legend: >
            {{ [
              {'color': '#ff0000', 'name': 'Red', 'meaning': 'A door is unlocked', 'effect': 'pulse'},
              {'color': '#ffa000', 'name': 'Orange', 'meaning': 'Something is open'},
              {'color': [0, 110, 255], 'name': 'Blue', 'meaning': 'The laundry is done'},
              {'color': 'purple', 'name': 'Purple', 'meaning': 'A battery is low'},
            ] }}
```

**The script** that the **Acknowledge** button runs. The sensor above listens to its event:

```yml
script:
  alert_acknowledge:
    alias: Acknowledge an alert
    mode: queued
    fields:
      id:
        description: The id of the alert
        required: true
        selector: { text: {} }
    sequence:
      - event: alert_acknowledged
        event_data:
          id: "{{ id }}"
```

Everything in the list is treated as untrusted: see [SECURITY.md](https://github.com/Jabberwocky7777/shrumslab-cards/blob/main/SECURITY.md).

### Texts

`{state}` is the state the way Home Assistant writes it, `{name}` the name, and `{attr:battery_level}` an attribute.
These are not Jinja templates.

### Colours and sizes

Set these in a [theme](https://www.home-assistant.io/integrations/frontend/#defining-themes) (without the leading `--`) to change every card at once.
With `theme: auto` the cards use your theme's own colours for the ones you don't set.

| Variable | Default | Used for |
| --- | --- | --- |
| `--shrum-page` | `#0f1216` | Behind the cards |
| `--shrum-card` | `#181c22` | Cards |
| `--shrum-button` | `rgba(255, 255, 255, 0.07)` | Buttons, tiles and tracks |
| `--shrum-text` | `#edeff2` | Text |
| `--shrum-muted` | `#9aa3ae` | Less important text |
| `--shrum-music` | `#6fd6cb` | Music, active tiles and reached goals |
| `--shrum-on-accent` | `#0f1216` | Text on an accent colour |
| `--shrum-light-on` | `#f2c46d` | Tiles that are on |
| `--shrum-light-on-text` | `#3a2a08` | Text on those |
| `--shrum-stat` | `#8fb3ff` | Progress and today's bar |
| `--shrum-warning` | `#ff8a85` | Warnings |
| `--shrum-warning-bg` | `rgba(242, 95, 92, 0.2)` | Behind warnings |
| `--shrum-radius` | `20px` | Corners of cards |
| `--shrum-button-radius` | `13px` | Corners of buttons and tiles |
| `--shrum-font` | the system's | Font |

## Fire 7 and other slow tablets

The cards were designed for a 1024×600 screen and an old browser engine:

- They render at most once a second when states change, only when an entity they show changes, and at once after a touch.
- Only opacity and position are animated, for 150 ms at most.
- Use a **Panel** view with one [Panel Layout](#panel-layout) card. If something covers part of the screen,
  set `max_height` to what is left, such as `560px`.
- Hide Home Assistant's header and sidebar with your kiosk browser or a kiosk plugin, so the dashboard gets the whole screen.
- Keep heavy cards (cameras, maps, long histories) off the tablet's view. They slow down everything around them.

The tests run at this size in a current Chromium. They can't tell how fast a real Fire 7 is.

## Example dashboards

### Tablet

The dashboard at the top of this page. Paste it as the only card of a **Panel** view and replace the entities.

```yaml
type: custom:shrumslab-panel-layout
header:
  type: custom:shrumslab-status-bar-card
  weather: weather.home
  chips:
    - entity: lock.front_door
      icon: mdi:lock
      text: "{name} {state}"
      warn_when: { state: unlocked }
    - entity: cover.garage_door
      icon: mdi:garage
      text: "{name} {state}"
      warn_when: { state_not: closed }
columns:
  - weight: 1.25
    cards:
      - type: custom:shrumslab-now-playing-card
        entity: media_player.living_room_speaker
        speaker_name: Living Room
        show_up_next: true
        show_favorite: true
        show_queue: true
        show_search: true
        show_crossfade: true
        buttons:
          - name: Playlists
            icon: mdi:playlist-music
            tap_action: { action: navigate, navigation_path: "#playlists" }
          - name: Stop
            icon: mdi:stop
            tap_action:
              action: perform-action
              perform_action: media_player.media_stop
              target: { entity_id: media_player.living_room_speaker }
  - weight: 1
    cards:
      - type: custom:shrumslab-attention-card
        items:
          - entity: binary_sensor.back_window
            when: { state: "on" }
            text: "{name} is open"
          - entity: lock.front_door
            when: { state: unlocked }
            text: The front door is unlocked
            severity: alert
      - type: custom:shrumslab-tile-grid-card
        title: Living Room
        tiles:
          - { entity: light.living_room_ceiling, name: Ceiling }
          - { entity: light.living_room_lamp, name: Lamp }
          - { entity: fan.ceiling, name: Fan }
          - name: All lights ›
            style: outline
            tap_action: { action: navigate, navigation_path: "#all-lights" }
      - type: custom:shrumslab-stat-bars-card
        entity: sensor.steps_today
        name: Steps
        goal: 8000
        secondary_entity: sensor.steps_week
  - weight: 0.8
    cards:
      - type: custom:shrumslab-mini-tile-card
        entity: climate.living_room
        show_buttons: true
      - type: custom:shrumslab-mini-tile-card
        entity: climate.bedroom
      - type: custom:shrumslab-mini-tile-card
        entity: script.dinner_time
        icon: mdi:silverware
        confirmation: true
extra_cards:
  - type: custom:shrumslab-screensaver
    idle_seconds: 120
    media_player: media_player.living_room_speaker
```

A second page for the same tablet, with the people, pets and machines of the home:

![The second tablet page](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/tablet-family.png)

```yaml
type: custom:shrumslab-panel-layout
header:
  type: custom:shrumslab-status-bar-card
  weather: weather.home
columns:
  - cards:
      - type: custom:shrumslab-people-card
        people:
          - { entity: person.alex, room_entity: sensor.alex_room }
          - { entity: person.sam, battery_entity: sensor.sam_phone_battery }
      - type: custom:shrumslab-appliance-card
        title: Laundry
        appliances:
          - { name: Washer, status_entity: sensor.washer_status, remaining_entity: sensor.washer_time_left }
          - { name: Dryer, status_entity: sensor.dryer_status, end_time_entity: sensor.dryer_end }
  - cards:
      - type: custom:shrumslab-workout-card
        status_entity: sensor.treadmill_status
        speed_entity: sensor.treadmill_speed
        target_speed_entity: number.treadmill_target_speed
        speed_presets: [1, 1.5, 2]
      - type: custom:shrumslab-pets-card
        title: Cats
        pets:
          - { name: Cat 1, icon_or_picture: "mdi:cat", last_fed_entity: sensor.cat_1_last_fed, weight_entity: sensor.cat_1_weight }
        litter: { level_entity: sensor.litter_level, drawer_entity: sensor.litter_drawer }
extra_cards:
  - type: custom:shrumslab-screensaver
```

And a third, for the house itself:

![The third tablet page](https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/tablet-house.png)

```yaml
type: custom:shrumslab-panel-layout
header:
  type: custom:shrumslab-modes-card
  modes:
    - { entity: input_boolean.guest_mode, icon: "mdi:account-group" }
    - { entity: scene.evening }
    - { entity: script.dinner_time, icon: "mdi:silverware", confirmation: true }
columns:
  - cards:
      - type: custom:shrumslab-security-card
        locks: [{ entity: lock.front_door }, { entity: lock.back_door }]
        covers: [{ entity: cover.garage_door }]
        contacts: [{ entity: binary_sensor.back_window }, { entity: binary_sensor.front_window }]
        show_lock_all: true
      - type: custom:shrumslab-camera-snapshot-card
        entity: camera.driveway
        activity_entity: sensor.driveway_activity
        motion_entity: binary_sensor.driveway_motion
        aspect_ratio: "21:9"
  - cards:
      - type: custom:shrumslab-climate-card
        thermostats: [{ entity: climate.living_room }, { entity: climate.bedroom }]
      - type: custom:shrumslab-battery-card
        limit: 4
```

### Phone

<img src="https://raw.githubusercontent.com/Jabberwocky7777/shrumslab-cards/main/docs/images/phone.png" alt="The phone dashboard" width="300">

```yaml
type: custom:shrumslab-panel-layout
header:
  type: custom:shrumslab-status-bar-card
  show_date: false
  weather: weather.home
columns:
  - cards:
      - type: custom:shrumslab-people-card
        layout: chips
        people:
          - { entity: person.alex, room_entity: sensor.alex_room }
          - { entity: person.sam }
      - type: custom:shrumslab-attention-card
        items:
          - entity: binary_sensor.back_window
            when: { state: "on" }
            text: "{name} is open"
      - type: custom:shrumslab-now-playing-card
        entity: media_player.living_room_speaker
        layout: compact
      - type: custom:shrumslab-tile-grid-card
        title: Ground floor
        include: { floor: ground, domain: light }
        group_by: area
      - type: custom:shrumslab-stat-bars-card
        entity: sensor.steps_today
        name: Steps
        goal: 8000
```

The cards work just as well on their own in masonry and sections views.

## Privacy

- The cards load nothing from the internet and send nothing anywhere. They only use the connection Home Assistant gives them.
- This repository holds nothing from a real home. `npm run privacy` checks every file for entity ids that are not on a short
  list of generic ones, addresses, tokens and stray images, before each commit and in CI.
- Please keep it that way in issues and pull requests.

## Development

Needs Node 22.18 or newer.

```sh
npm ci
npx playwright install chromium
npm run check        # lint, privacy check, unit tests, build, render tests
npm run dev          # rebuild on every change
npm run serve        # then open http://127.0.0.1:4179/demo/tablet.html or /demo/phone.html
npm run screenshots  # the pictures in docs/images
```

`dist/` is not in the repository. A tag `v*` on `main` runs every check and publishes the bundle that was built there,
with its checksums and a signed record of where it was built.

MIT licensed.

[hacs-badge]: https://img.shields.io/badge/HACS-Custom-41BDF5.svg
[hacs-url]: https://hacs.xyz
[release-badge]: https://img.shields.io/github/v/release/Jabberwocky7777/shrumslab-cards
[release-url]: https://github.com/Jabberwocky7777/shrumslab-cards/releases
[ha-badge]: https://img.shields.io/badge/Home%20Assistant-2024.11%2B-41BDF5.svg
[ha-url]: https://www.home-assistant.io
[ci-badge]: https://github.com/Jabberwocky7777/shrumslab-cards/actions/workflows/ci.yml/badge.svg
[ci-url]: https://github.com/Jabberwocky7777/shrumslab-cards/actions/workflows/ci.yml
[license-badge]: https://img.shields.io/badge/license-MIT-green.svg
