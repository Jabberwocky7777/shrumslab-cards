# Security

## What the cards can and cannot do

A dashboard card runs inside your Home Assistant page with your rights. These are the limits this project sets itself.
The build, the linter and the tests enforce them.

- **No network access of their own.** No `fetch`, CDN, analytics, remote fonts or remote images. Data comes from the `hass`
  object Home Assistant hands to every card, and pictures (album art, people, cameras) only from paths on your own Home Assistant.
- **Nothing is loaded or built while running.** Everything is in the one file. There is no `eval`, `new Function` or import of a URL.
- **Names, titles and states are never treated as HTML.** They are shown as text, so a song title or a sensor cannot run code.
- **Alerts from an entity are treated as untrusted**, because anything in your home may have written them. In an
  [alert feed](README.md#alert-feed) labels are only shown as text. A colour is read into numbers by a strict check (`parseColor` in
  `src/lib/color.ts`) and only those numbers reach the page, in one CSS property; anything else becomes the warning colour. *Go to* only opens pages of your own Home Assistant. An alert's id
  can fill in values of the acknowledge action, never add to it or name another action, and the result goes through the same rule for locks and doors as every tap.
- **No tokens.** The cards never read `hass.auth`, and store nothing in the browser. A camera's picture address holds a short-lived key
  that Home Assistant puts there; the card only hands it to the picture, and never logs or keeps it.
- **Nothing about your home in the console**, unless you set `debug: true` on a card.
- **Locks, covers (garage doors), alarm panels, sirens and valves never move from a single tap.** A tap opens their details,
  unless you chose an action for it and turned on `confirmation`. This also holds for groups that contain them and for actions that
  target them. The rule is in `src/lib/actions.ts`, the one place all taps go through.
- **The Security card cannot unlock or open anything** unless you set `allow_unlock: true`, and then still asks first.

The limit of that last rule: a card cannot see what a **script, scene or automation** does. If one of yours opens a lock, turn on
confirmation for its tile. Cards of other authors inside Panel Layout follow their own rules.

## How releases are made

- Only the release workflow publishes, from a tagged commit on `main`, after every check has passed. `dist/` is never committed.
- Each release has `SHA256SUMS` and a signed build provenance:
  `gh attestation verify shrumslab-cards.js --repo Jabberwocky7777/shrumslab-cards`.
- Lit is the only dependency that ends up in the file. Versions are locked, and CI fails on a known high or critical vulnerability in it.
- Workflows can only read the repository, except for the job that creates the release and the one that uploads CodeQL results.
  Actions are pinned to a full commit. One exception we cannot pin: HACS's own validation action is pinned, but starts HACS's latest
  container image. It runs with read-only rights and has no part in a release.

## Reporting a problem

Please don't open a public issue. Use **[Report a vulnerability](https://github.com/Jabberwocky7777/shrumslab-cards/security/advisories/new)**
on the repository's Security tab. Leave out real entity ids, addresses and tokens.

Only the latest release gets fixes.
