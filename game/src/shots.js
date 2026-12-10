// shots.js — deterministic screenshot scenes (?shot=start|encounter|return|end).
// These are real renders of the real game state, arranged at the four moments
// that define a run: the quest given, an ordinary encounter's tactical
// choice, the changed return journey, and the run's report. The same state
// objects the keyboard drives are positioned here; nothing is faked art.

import { changePass } from './world.js';
import { Rng } from './rng.js';

function place(state, regionIndex, x, y) {
  const region = state.world.regions[regionIndex];
  region.visited = true;
  state.player.region = regionIndex;
  state.player.x = x ?? 3;
  state.player.y = y ?? region.westY;
  state.regionsCrossed.add(regionIndex);
}

function giveGear(state, gear, regionIndex) {
  state.player.gear.add(gear);
  const region = state.world.regions[regionIndex];
  region.pickups = region.pickups.filter((p) => !(p.kind === 'gear' && p.gear === gear));
}

export function applyShot(state, shot) {
  const p = state.player;
  if (shot === 'start') {
    // Cover: Foothills, clue-stone in sight, quest and clue on the panel.
    place(state, 0, 5, state.world.regions[0].westY);
    state.turn = 3;
    state.log = [
      'The mountain called. One quest, nine regions, no way but through.',
      'The clue-stone ? tells the truth — read the CLUE panel.',
      'East (>) begins the pass. Gear first: it decides what you can survive.',
    ];
  } else if (shot === 'encounter') {
    // Ordinary encounter, mid-choice: a snow-wolf on the Icefall has just
    // telegraphed its lunge. Crampons (carried) make striking strong;
    // brace, rope-trip and retreat are priced beside it.
    giveGear(state, 'crampons', state.world.gearAt.crampons);
    giveGear(state, 'rope', state.world.gearAt.rope);
    const region = state.world.regions[3];
    // Stand on ice, wolf adjacent, windup state = intent shown.
    let spot = null;
    for (let y = 3; y < 16 && !spot; y++) {
      for (let x = 10; x < 30; x++) {
        if (region.tiles[y][x] === '~' && region.tiles[y][x + 1] !== '#' && region.tiles[y][x + 1] !== 'T') {
          spot = { x, y }; break;
        }
      }
    }
    spot = spot || { x: 14, y: region.westY };
    region.tiles[spot.y][spot.x] = '~';
    place(state, 3, spot.x, spot.y);
    const wolf = region.enemies.find((e) => e.kind === 'wolf') || region.enemies[0];
    wolf.x = spot.x + 1; wolf.y = spot.y;
    wolf.hp = 7; wolf.state = 'windup';
    for (const e of region.enemies) if (e !== wolf) { e.x = 38; e.y = 3; }
    p.hp = 14; p.stamina = 7; state.turn = 61;
    state.regionsCrossed = new Set([0, 1, 2, 3]);
    state.log = [
      'You crossed the Scree Bowl and took the rope.',
      'Icefall: without crampons you would slide — with them, you stand firm.',
      'The snow-wolf gathers itself. Its intent is written plain: choose.',
    ];
  } else if (shot === 'return') {
    // The pass changed: objective carried, rockfall behind the shortcut,
    // mist spread into the shrine, route home still to walk.
    for (const g of ['crampons', 'rope', 'lantern', 'ward']) giveGear(state, g, state.world.gearAt[g]);
    changePass(state.world, new Rng(state.world.seed ^ 0x5eed));
    const quest = state.world.quest;
    p.carrying = quest.kind === 'relic' ? quest.name : null;
    p.hp = 11; p.stamina = 6; p.potions = 1; state.turn = 148;
    state.regionsCrossed = new Set([0, 1, 2, 3, 4, 5, 6, 7]);
    state.banner = 'THE PASS HAS CHANGED — the way home is not the way you came';
    place(state, 5, 8, state.world.regions[5].westY);
    const foe = state.world.regions[5].enemies[0];
    if (foe) { foe.x = 30; foe.y = 4; }
    state.log = [
      quest.kind === 'relic' ? `You hold the ${quest.name}. The mountain noticed.` : 'The deed is done. The mountain noticed.',
      'Rockfall sealed the goat track; curse-mist drifts through this shrine.',
      'Route choice: west through storm and flood, gear answering each — or die here.',
    ];
  } else if (shot === 'end') {
    for (const g of ['crampons', 'rope', 'lantern', 'ward']) giveGear(state, g, state.world.gearAt[g]);
    changePass(state.world, new Rng(state.world.seed ^ 0x5eed));
    place(state, 0, 2, state.world.regions[0].westY);
    p.hp = 9; p.stamina = 5; state.turn = 213; state.kills = 6;
    state.regionsCrossed = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    state.outcome = 'win';
    state.log = [
      'Home gate H. Behind you: rockfall, flood, avalanche, storm, mist.',
      'The quest is done and the pass is crossed — twice, the second time changed.',
    ];
  }
  return state;
}
