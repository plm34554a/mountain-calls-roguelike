# When the Mountain Calls: The ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/plm34554a/mountain-calls-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/plm34554a/mountain-calls-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser roguelike drawn entirely in coloured ASCII.
One adventurer (`@`), a seeded mountain pass of **nine connected regions**,
keyboard turns — one key, one turn — and exactly **one quest per seed**:
recover a relic, break a curse, or drive out a beast. A clue-stone in the
Foothills tells the truth about where the quest waits and where the gear
lies. Finish the objective and the pass **changes** behind you: the journey
home is not the journey out. Death ends the run; every run ends with a
report.

## How to play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` directly — no build step, no network, no assets.

- `?seed=N` — play a specific mountain (seed 7: recover the Sun Relic).
  Same seed, same pass, same quest, same gear, every time.
- `?shot=start|encounter|return|end&seed=N` — deterministic scenes of a run
  (the screenshots in `screenshots/`).

## Controls

| Key | Action |
|---|---|
| Arrows / WASD / `hjkl` (+ `yubn` diagonals) | Move (bump a foe to strike it) |
| `1` | Strike the nearest foe |
| `2` | Brace — halve the next blow, +2 stamina |
| `3` | Gear move (rope-trip, lantern flare, ward pulse, crampon kick) |
| `4` | Retreat two steps toward home |
| `.` / Space | Wait (+3 stamina) |
| `q` / `e` | Drink a potion (+8 HP) / eat a ration (+6 stamina, +2 HP) |
| `R` | New seed, new mountain |

## The systems

**Nine regions.** Foothills → Pine Shelf → Scree Bowl → Icefall → Wind Col
→ Sunken Shrine → Mist Hollow → Summit Shrine → Far Descent, with two
shortcuts (the goat track and the old stair). Each region is its own ASCII
grid: `#` rock, `T` pines, `~` ice, `:` scree, `=` chasm/floodwater,
`%` curse-mist, `*` snow, `<`/`>` exits, `o` shortcuts, `H` the home gate.

**One quest, one true clue.** The seed picks relic, curse or beast; the
clue-stone (`?`) names the destination, the danger, and exactly where each
piece of gear lies. It never lies — it is generated from the actual pass.

**Gear gates danger.** Crampons (`C`) stop ice sliding and add +2 strike
there; a rope (`R`) turns the Wind Col chasm into a road and steadies
scree; a lantern (`L`) restores sight in the Sunken Shrine and burns
shades; a ward-charm (`W`) stops curse-mist draining you and sears
mist-things. Without the gear, the hazard hurts, blocks, or blinds — the
log says which, and what would have answered it.

**Tactical encounters.** Foes telegraph: approach, then a named intent with
exact damage ("snow-wolf lunges NEXT TURN for 4 dmg"), then the blow, then
a vulnerable recovery. Your four answers are priced on screen — strike
(damage range and hit chance shaped by gear and ground), brace (halve it),
a gear move (stamina for a stun that cancels the blow), or retreat (the
blow usually misses empty air). An ordinary fight is a real choice.

**The changed return.** Take the relic, break the seal, or fell the beast
and the pass changes: rockfall seals the goat track, meltwater floods the
Pine Shelf, an avalanche chokes the Icefall, storm wind shoves you east on
the Wind Col, curse-mist spreads into the shrine, and fresh beasts roam
every region. Reach the home gate `H` to win. HP 0 is death, wherever you
stand. Either way the run reports turns, regions crossed, foes felled,
gear found, and the seed.

## Source layout

- `game/index.html` — page shell and the ASCII colour palette
- `game/src/rng.js` — seeded RNG (mulberry32); one seed builds one mountain
- `game/src/world.js` — pass generation: quest, regions, gear, clue, and
  the return-journey changes (DOM-free, testable in Node)
- `game/src/combat.js` — telegraphed intents and the four priced options
- `game/src/render.js` — map + panels as coloured text
- `game/src/input.js` — keyboard mapping, one key = one turn
- `game/src/shots.js` — the four deterministic screenshot scenes
- `game/src/main.js` — run state and the turn loop
- `main.ts` / `serve.ts` — make.fun hand-in and the local static server
- `vendor/makefun-game.ts` — vendored make.fun dossier library (unchanged)

## Credits

Art: original ASCII, drawn in code — no external assets. Original game,
written for this bounty; no forks, no ports, no libraries.

## License

MIT — see `LICENSE`.
