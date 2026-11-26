# Skyline Courier

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/edmames/skyline-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/edmames/skyline-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

An original browser flight game built for the make.fun
"best flight game" bounty. Pilot a mail plane over a sunny
archipelago: thread glowing rings between islands, drop mail
parcels over villages, and grease a precision landing on
Runway 36 before the fuel runs dry.

## Play

Open `game/index.html` in a desktop browser (or serve `game/`
with any static server). No build step, no network requests.

- Arrow keys: pitch and roll
- W/S: throttle
- Space: drop mail parcel
- C: chase/cockpit camera, P: pause, R: restart

## Structure

- `game/src/flight-model.js` — physics, stall, fuel, damage
- `game/src/terrain.js` — archipelago, islands, runway
- `game/src/render.js` — sky, terrain and ring rendering
- `game/src/aircraft.js` — the mail plane
- `game/src/hud.js` — gauges, compass tape, objectives
- `game/src/missions.js` — ring run, mail drop, landing grade
- `game/src/audio.js` — procedural engine and effects
- `main.ts` — hands the game in (copies `game/` and
  `screenshots/`, writes `dossier.json`)

MIT licensed.
