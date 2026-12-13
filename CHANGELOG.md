# Changelog

## 0.3.0

### Added

- **Alert feed**: cards can show a list of alerts that one entity keeps in an attribute, each in its own colour. A new alert in Home
  Assistant needs no change of the dashboard. The README has the format, and an example of the sensor and the script.
- **Attention**: `feed` shows those alerts with *Go to* and *Acknowledge*, alone or between the card's own items.
- **Status Bar**: a chip of the type `feed` with the most important alert. A tap opens all of them in a pop-up.
- **Legend**: a new card with what each colour means, and which ones are on now.
- **Screensaver**: `feed` adds a coloured edge and a line with the most important alert.

## 0.2.0

### Added

- **Appliance**: what a washer, dryer or dishwasher is doing, time left, progress, "needs emptying" and errors.
- **Pets**: time since the last meal, feed buttons that ask first, weight over 30 days, and the litter box.
- **People**: who is home and in which room, who is out and for how long, phone batteries. As a row, a list or chips.
- **Workout**: a treadmill's speed, time, distance and controls. Takes no room while it is not used.
- **Screensaver**: a clock with music and chips that covers a tablet dashboard when nobody touches it.
- **Security**: locks, garage doors, contacts and the alarm, with their batteries. Unlocking and opening are off unless you allow
  them, and always ask first.
- **Battery**: every battery at home, lowest first, with limits of your own per kind of device.
- **Modes**: pills for helpers, scripts, scenes and buttons, lit while they are on.
- **Climate**: thermostats in rows, with one or two targets, modes and a fan button.
- **Camera Snapshot**: a still picture that refreshes only while you can see it.

- The card picker suggests fitting cards when you pick an entity.
- **Climate** takes water heaters, **Camera Snapshot** takes image entities, and **Battery** takes entities with a battery level in
  their attributes. The README lists which entities work with which card.
- New cards start with entities that are available, and icon pickers show the icon of the chosen entity.

### Changed

- **Panel Layout**: in edit mode every card in it has a pencil that opens its own editor, and *Edit layout* opens the layout.
  Pop-ups no longer cover the *Edit* bar of Home Assistant. Visibility conditions of the cards in it work.
- Icons: an entity without one of its own gets the icon Home Assistant shows for its kind and state.
- **Panel Layout**: a Bubble Card pop-up placed directly in `extra_cards` no longer hides the whole layout. Pop-ups that were
  wrapped in a `vertical-stack` for this keep working.
- **Now Playing**: optional buttons for Music Assistant players: add to favourites, the queue, and search. A crossfade
  button for players that have a switch for it. Each one shows only when your Home Assistant offers what it needs.
- **Tile Grid**: fans show their speed and covers their position. Garage doors and gates have their own icons.

## 0.1.0

The first version: seven cards, each with a full visual editor.

- **Now Playing**: a music panel, or one compact row.
- **Stat Bars**: a daily number, its goal and the last days.
- **Tile Grid**: tiles by hand or by area, floor, label and domain.
- **Status Bar**: clock, date, weather and status chips.
- **Mini Tile**: a thermostat, an action or any entity.
- **Attention**: what needs attention, or nothing at all.
- **Panel Layout**: header and columns that fit a fixed-size screen.
