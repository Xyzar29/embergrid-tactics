# EMBERGRID — Lanterns Against the Ash

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Xyzar29/embergrid-tactics/rank.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Xyzar29/embergrid-tactics/reward.svg)

A complete turn-based tactics campaign in the browser, built for the
[make.fun](https://make.fun) "best turn-based tactics game" bounty.
The ash took the valley. Five lantern-keepers take it back — one initiative
order, one bridge, one shrine, one Tyrant at a time.

## The campaign

Three missions with unlock progression (saved in your browser):

1. **Emberwood Crossing** — hold the bridge, break the ash-hound pack, rout every creature.
2. **The Flooded Shrine** — kill the Shrine Revenant before Round 8, when the ash tide rises.
3. **Heart of Ash** — face the Ash Tyrant in a caldera where the burning ash spreads every round.

## How it plays

- **Initiative turn order** — every unit acts by Speed, shown in the bar above the board.
- **2 action points** per activation: move and act in any order, undo a move before you commit.
- **Four hero classes**, each with a signature ability: Warden (Shield Shove — push + stagger),
  Arbalist (Piercing Bolt — spears a whole line), Embermage (Ember Nova — 3×3 blast, friendly
  fire included), Lanterner (Radiant Mend — heal + shield).
- **Terrain that changes the plan** — emberwood cover (-30% to be hit), high ground (+1 range,
  +2 damage), rivers and bridges, ruin walls that block sight, burning ash, healing shrines.
- **Honest combat forecasts** — click any enemy to see hit %, damage, crit, shield absorption
  and counterattack before you strike; misses tell you why ("Missed — Emberwood cover -30%").
- **Combined-arms enemy AI** — hounds lunge at the wounded, acolytes take cover and high ground,
  brutes slam, wraiths drift through ruins, and the Tyrant calls Ashfall on clustered keepers.
- Enemy threat overlay (T), animated movement/attacks, floating damage, synthesised WebAudio
  sound effects with mute, full keyboard + mouse control, help / victory / defeat screens.

Controls: mouse to move and target · WASD/arrows cursor · Enter confirm · 1 attack ·
2 ability · T threat · U undo · E end turn · H help · M mute.

## Run it

No build step, no network, no dependencies — static files only:

```sh
cd game
python3 -m http.server 8080
# open http://localhost:8080
```

Any static HTTP server works; `game/index.html` is the entry point and every
asset is drawn or synthesised in code.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` + `game/style.css` | Page shell, HUD, turn-order bar, screens |
| `game/src/data.js` | Classes, terrain rules, the three missions |
| `game/src/board.js` | Movement reach, paths, ranges, line of sight, threat |
| `game/src/combat.js` | Forecasts, damage, crits, counters, seeded RNG |
| `game/src/ai.js` | Enemy activation scoring (kills, cover, focus fire) |
| `game/src/render.js` | Canvas terrain, overlays, unit silhouettes, effects |
| `game/src/audio.js` | WebAudio sound effects, no audio files |
| `game/src/game.js` | Campaign flow, turns, abilities, input, screens |
| `game/src/shots.js` | Deterministic screenshot staging (`?shot=cover` etc.) |
| `main.ts` | make.fun hand-in: copies `game/` + `screenshots/`, writes `dossier.json` |

## make.fun

Entered in [Make the best turn-based tactics game](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
on [make.fun](https://make.fun). New to make.fun? Join with referral code
[`86zc8pnt`](https://make.fun/r/86zc8pnt).

MIT licensed — see `LICENSE`.
