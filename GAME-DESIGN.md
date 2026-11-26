# Skyline Courier — Game Design

Original browser flight game for the make.fun "best flight game" bounty.
Static files under `game/`, no build step, no network requests. Pure
Canvas 2D with a custom 3D projection (no library needed). `main.ts` at
the repo root copies `game/` and `screenshots/` to the output dir and
writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`
(already in the repo, do not modify it).

## Fantasy

You pilot a small mail plane over a sunny archipelago. Deliver mail,
thread glowing rings between islands, and land gently on the home
runway before the fuel runs dry.

## What every screenshot must show (judge criterion 1)

- Chase view (default camera) with the aircraft large in frame, detailed:
  fuselage, wings, tail, spinning propeller, lit cockpit windows, nav
  lights, banking visibly when turning.
- Recognisable terrain below/ahead: sea with sun glitter, green islands
  with beaches, a volcano island, clouds, distant mountains.
- A target ring or the runway clearly ahead of the plane.
- A full HUD: altitude, airspeed and heading readouts (digital + analog
  gauges: altimeter, speedometer, compass tape, artificial horizon),
  fuel gauge, hull/damage indicator, mission objective text, score.

## Missions (criterion 2: different goals, fuel/damage decisions)

1. **Ring Run** — fly through 8 rings in order over the islands. The
   next ring glows and pulses; a guide arrow points to it.
2. **Mail Drop** — drop parcels (Space) over 5 marked island drop zones;
   a falling parcel with a tiny parachute, splash/land feedback.
3. **Precision Landing** — take off, circle once, and land on the home
   runway: touchdown speed and sink rate are graded (Smooth / Firm /
   Rough / Crash).

Fuel burns with throttle; landing refuels. Hard impacts, water contact
at speed, or hitting terrain damage the hull; hull 0 ends the sortie.
Score: rings/parcels + landing grade + remaining fuel bonus.

## Feel (criterion 3)

- Smooth pitch/roll with inertia; throttle changes spool up/down.
- Stall warning + nose drop at low speed; controls soften near stall.
- Camera lags gently behind the plane, never fights the pilot.
- Landing gear touches with a dust puff; crashes show a readable
  splash/bounce and a clear result banner.

## Look (criterion 4)

- One cohesive style: warm late-afternoon light, teal sea, green
  islands, cream-and-red mail plane, soft clouds, sun disc + lens glow.
- Instruments look flown: round analog gauges with needles, tick marks
  and glass highlights, plus clean digital readouts.
- Procedural WebAudio: engine hum tied to throttle, wind, ring chime,
  parcel thump, landing roll. All generated in code, no audio files.

## Controls

- ArrowUp/ArrowDown: pitch. ArrowLeft/ArrowRight: roll/turn.
- W/S or Shift/Ctrl: throttle up/down.
- Space: drop parcel (Mail Drop). C: chase/cockpit camera. P: pause.
- Enter: start/confirm. R: restart sortie.

## Structure (criterion 5: one clear job per file)

- `game/index.html` — page shell + canvas + HUD containers.
- `game/src/main.js` — boot, game loop, state machine (menu/fly/end).
- `game/src/flight-model.js` — physics: speed, lift, stall, fuel, damage.
- `game/src/terrain.js` — archipelago heightfield, islands, runway, sea.
- `game/src/aircraft.js` — drawing the mail plane (chase + cockpit).
- `game/src/render.js` — 3D projection, sky, terrain, rings, clouds.
- `game/src/hud.js` — gauges, compass tape, objective + score panels.
- `game/src/missions.js` — the three missions, scoring, landing grade.
- `game/src/input.js` — keyboard state.
- `game/src/audio.js` — procedural engine/wind/effects.

Keep total source well under 160 KiB. Every file and function named for
what it does. No external assets, no network, no copied names/art from
any commercial game.
