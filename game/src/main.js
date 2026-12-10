// main.js — run state and the turn loop. One key = one turn: the player
// acts, then every foe in the region acts on its telegraphed cycle, then
// the ground itself (ice, mist, flood, storm) has its say. Death ends the
// run; finishing the quest objective changes the pass and starts the
// return journey home.

import { generate, changePass, passable, GEAR, W, H } from './world.js';
import { strikeProfile, gearMove } from './combat.js';
import { actionForKey } from './input.js';
import { render } from './render.js';
import { applyShot } from './shots.js';
import { Rng } from './rng.js';

const root = document.getElementById('app');
const params = new URLSearchParams(location.search);

function newRun(seed) {
  const world = generate(seed);
  const state = {
    world,
    rng: new Rng(seed ^ 0xabcdef),
    turn: 0,
    kills: 0,
    outcome: null,
    deathCause: '',
    banner: '',
    regionsCrossed: new Set([0]),
    nearestFoe: null,
    log: [
      'The mountain called. One quest, nine regions, no way but through.',
      'Read the true clue. Take gear before the hazard it answers.',
      'East (>) begins the pass. Home gate H waits behind you — for the return.',
    ],
    player: {
      region: 0, x: 3, y: world.regions[0].westY,
      hp: 20, maxHp: 20, stamina: 10, maxStamina: 10,
      gear: new Set(), potions: 2, rations: 1,
      braced: false, carrying: null, objectiveDone: false,
    },
  };
  world.regions[0].visited = true;
  return state;
}

let seed = Number(params.get('seed')) || 7;
let state = newRun(seed);
if (params.get('shot')) applyShot(state, params.get('shot'));

const region = () => state.world.regions[state.player.region];
const tileAt = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? '#' : region().tiles[y][x]);
const foeAt = (x, y) => region().enemies.find((e) => e.hp > 0 && e.x === x && e.y === y);
const say = (line) => { state.log.push(line); };

function refreshNearest() {
  const p = state.player;
  let best = null; let bestDist = 99;
  for (const e of region().enemies) {
    if (e.hp <= 0) continue;
    const d = Math.max(Math.abs(e.x - p.x), Math.abs(e.y - p.y));
    if (d < bestDist) { bestDist = d; best = e; }
  }
  state.nearestFoe = bestDist <= 6 ? best : null;
}

function hurt(amount, cause) {
  const p = state.player;
  if (p.braced && amount > 1) amount = Math.ceil(amount / 2);
  p.hp -= amount;
  if (p.hp <= 0 && !state.outcome) {
    state.outcome = 'lose';
    state.deathCause = cause;
    say(`You fall. ${cause}`);
  }
  return amount;
}

function objectiveComplete(how) {
  const p = state.player;
  if (p.objectiveDone) return;
  p.objectiveDone = true;
  say(how);
  const changes = changePass(state.world, state.rng);
  state.banner = 'THE PASS HAS CHANGED — the way home is not the way you came';
  say('THE PASS HAS CHANGED. ' + changes[0]);
  say('Now: return west to the home gate H in the Foothills. Alive.');
}

function enterRegion(index, fromWest) {
  const p = state.player;
  p.region = index;
  const r = region();
  r.visited = true;
  state.regionsCrossed.add(index);
  p.x = fromWest ? 1 : W - 2;
  p.y = fromWest ? r.westY : r.eastY;
  if (tileAt(p.x, p.y) === '#' || tileAt(p.x, p.y) === 'T') { p.x = fromWest ? 2 : W - 3; p.y = r.westY; }
  say(`Region ${index + 1}/9 — ${r.name}. ${r.note}`);
  if (r.changed.length) say('Changed here: ' + r.changed.join('; ') + '.');
}

function tryMove(dx, dy) {
  const p = state.player;
  const nx = p.x + dx; const ny = p.y + dy;
  const foe = foeAt(nx, ny);
  if (foe) { strike(foe); return true; }
  const ch = tileAt(nx, ny);
  if (ch === 'H') {
    if (p.objectiveDone) {
      state.outcome = 'win';
      say('Home. The gate shuts behind you on a changed mountain.');
    } else {
      say('The home gate. Not yet — the quest lies east, and the clue is true.');
    }
    return true;
  }
  if (ch === '>') { enterRegion(Math.min(8, p.region + 1), true); return true; }
  if (ch === '<') { enterRegion(Math.max(0, p.region - 1), false); return true; }
  if (ch === 'o') {
    const portal = [region().portal, region().portal2].find((pt) => pt && pt.x === nx && pt.y === ny);
    if (portal && !portal.sealed) {
      const dest = portal.to;
      say(`You take the ${portal.label}.`);
      enterRegion(dest, dest > p.region);
      const back = [region().portal, region().portal2].find((pt) => pt && pt.to !== dest);
      if (back) { p.x = Math.max(1, back.x - 1); p.y = back.y; }
      return true;
    }
    say('Sealed under rockfall. The long way, then.');
    return true;
  }
  if (ch === '?') { say(state.world.clue); return true; }
  if (ch === '$') {
    p.carrying = state.world.quest.name;
    region().tiles[ny][nx] = '.';
    p.x = nx; p.y = ny;
    objectiveComplete(`You take the ${state.world.quest.name}. It is heavier than it looks.`);
    return true;
  }
  if (ch === 'X') {
    // Breaking the seal: ward-charm softens the backlash.
    const backlash = p.gear.has('ward') ? 2 : 6;
    region().tiles[ny][nx] = '.';
    p.x = nx; p.y = ny;
    say(`You strike the seal. The curse breaks — backlash ${backlash} dmg${p.gear.has('ward') ? ' (ward-charm drank the rest)' : ' (a ward-charm would have softened that)'}.`);
    hurt(backlash, 'The curse took you with it as it broke.');
    if (!state.outcome) objectiveComplete('The curse is broken. The pass exhales — then shifts.');
    return true;
  }
  if (!passable(ch, p.gear, region())) {
    if (ch === '=') say('The chasm yawns. No rope, no crossing — only the harpy-guarded ledge at the top (row 3), or go back for a rope.');
    else if (ch === 'T') say('Pines, too dense to push through.');
    else say('Rock. The mountain says no.');
    return false; // bumping scenery is not a turn
  }
  p.x = nx; p.y = ny;
  // Pickups.
  const pickIndex = region().pickups.findIndex((pk) => pk.x === nx && pk.y === ny);
  if (pickIndex >= 0) {
    const pick = region().pickups.splice(pickIndex, 1)[0];
    if (pick.kind === 'gear') {
      p.gear.add(pick.gear);
      say(`You take the ${GEAR[pick.gear].name} (${GEAR[pick.gear].glyph}) — ${GEAR[pick.gear].blurb}.`);
    } else if (pick.kind === 'potion') { p.potions++; say('A potion (!) — q drinks it for +8 HP.'); }
    else { p.rations++; say('A ration (+) — e eats it for stamina and a little HP.'); }
  }
  // Ground hazards, answered or not by gear.
  if (ch === '~' && !p.gear.has('crampons')) {
    const sx = nx + dx; const sy = ny + dy;
    if (passable(tileAt(sx, sy), p.gear, region()) && !foeAt(sx, sy)) {
      p.x = sx; p.y = sy;
      say('Ice! No crampons — you slide a step further than you meant.');
    } else say('Ice underfoot, treacherous without crampons.');
  } else if (ch === '~') say('Crampons bite the ice. Firm.');
  if (ch === ':' && !p.gear.has('rope') && state.rng.chance(0.35)) {
    p.stamina = Math.max(0, p.stamina - 2);
    say('Scree shifts; you scramble, losing 2 stamina. A rope would steady this.');
  }
  if (ch === '=' && region().hazard !== 'chasm') {
    const dmg = hurt(1, 'The floodwater took your footing, then the rest.');
    say(`Floodwater drags at you: ${dmg} dmg. Detour or endure.`);
  }
  if (ch === '=' && region().hazard === 'chasm') say('Rope taut, you cross the chasm. Gear is a road.');
  return true;
}

function strike(foe) {
  const p = state.player;
  const groundCh = tileAt(p.x, p.y);
  const prof = strikeProfile(p, foe, region(), groundCh);
  if (!state.rng.chance(prof.hit / 100)) {
    say(`Your staff whistles past the ${foe.name} (${prof.hit}% to hit — the ground betrayed you).`);
    return;
  }
  const dmg = state.rng.int(prof.lo, prof.hi);
  foe.hp -= dmg;
  say(`Strike: ${dmg} dmg to the ${foe.name}${prof.notes.length ? ' (' + prof.notes.join('; ') + ')' : ''}. ${foe.hp > 0 ? `It has ${foe.hp} HP left.` : ''}`);
  if (foe.hp <= 0) killFoe(foe);
}

function killFoe(foe) {
  state.kills++;
  say(`The ${foe.name} falls. The pass is quieter — briefly.`);
  if (foe.quest) objectiveComplete(`${foe.name} is driven out, bleeding into the mist. The den is empty.`);
}

function gearAction() {
  const p = state.player;
  const foe = state.nearestFoe;
  const move = gearMove(p, foe, tileAt(p.x, p.y));
  if (!foe) { say(`${move.name}: no foe near enough to matter.`); return false; }
  if (p.stamina < move.cost) { say(`${move.name} needs ${move.cost} stamina; you have ${p.stamina}. Brace or eat.`); return false; }
  p.stamina -= move.cost;
  if (!state.rng.chance(move.hit / 100)) { say(`${move.name} misses (${move.hit}% to hit). Stamina spent, intent still coming.`); return true; }
  const dmg = state.rng.int(move.lo, move.hi);
  foe.hp -= dmg;
  say(`${move.name}: ${dmg} dmg to the ${foe.name}${move.stun ? ' — STUNNED, its telegraphed blow is cancelled' : ''}.`);
  if (move.stun) { foe.stun = 1; foe.state = 'recover'; }
  if (foe.hp <= 0) killFoe(foe);
  return true;
}

function retreat() {
  const p = state.player;
  const foe = state.nearestFoe;
  let moved = 0;
  for (let step = 0; step < 2; step++) {
    const dx = foe ? Math.sign(p.x - foe.x) || -1 : -1;
    const dy = foe ? Math.sign(p.y - foe.y) : 0;
    const tries = [[dx, dy], [-1, 0], [dx, 0], [0, dy], [-1, dy], [-1, -dy]];
    let done = false;
    for (const [tx, ty] of tries) {
      if (tx === 0 && ty === 0) continue;
      const nx = p.x + tx; const ny = p.y + ty;
      if (passable(tileAt(nx, ny), p.gear, region()) && !foeAt(nx, ny) && tileAt(nx, ny) !== '<') {
        p.x = nx; p.y = ny; moved++; done = true; break;
      }
    }
    if (!done) break;
  }
  say(moved ? `You retreat ${moved} step${moved > 1 ? 's' : ''} toward home, eyes on the foe.` : 'No room to retreat — rock at your back. Brace or fight.');
  return true;
}

function foesAct() {
  const p = state.player;
  for (const foe of region().enemies) {
    if (foe.hp <= 0 || state.outcome) continue;
    const dist = Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y));
    if (foe.stun > 0) { foe.stun--; foe.state = 'recover'; continue; }
    if (foe.state === 'windup') {
      if (dist <= 1) {
        const wasBraced = p.braced;
        const dealt = hurt(foe.dmg, `The ${foe.name} finished what its intent promised.`);
        say(`${foe.name} ${foe.verb}: ${dealt} dmg${wasBraced ? ' (braced — halved, as priced)' : ''}. You have ${Math.max(0, p.hp)} HP.`);
      } else if (state.rng.chance(0.7)) {
        say(`${foe.name} ${foe.verb} — at empty air. Retreat works.`);
      } else {
        const dealt = hurt(Math.ceil(foe.dmg / 2), `The ${foe.name} caught you mid-retreat.`);
        say(`${foe.name} catches your retreat for ${dealt} dmg.`);
      }
      foe.state = 'recover';
    } else if (foe.state === 'recover') {
      foe.state = dist <= 1 ? 'windup' : 'approach';
      if (foe.state === 'windup') say(`${foe.name} gathers itself again — intent: ${foe.dmg} dmg next turn.`);
    } else if (dist <= 1) {
      foe.state = 'windup';
      say(`INTENT: ${foe.name} ${foe.verb} next turn for ${foe.dmg} dmg. [1] strike [2] brace [3] gear [4] retreat.`);
    } else if (dist <= 7) {
      const dx = Math.sign(p.x - foe.x); const dy = Math.sign(p.y - foe.y);
      const tries = [[dx, dy], [dx, 0], [0, dy]];
      for (const [tx, ty] of tries) {
        const nx = foe.x + tx; const ny = foe.y + ty;
        const ch = tileAt(nx, ny);
        if (ch !== '#' && ch !== 'T' && ch !== '=' && !foeAt(nx, ny) && !(nx === p.x && ny === p.y)) {
          foe.x = nx; foe.y = ny; break;
        }
      }
      if (Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y)) <= 1) {
        foe.state = 'windup';
        say(`INTENT: ${foe.name} ${foe.verb} next turn for ${foe.dmg} dmg. [1] strike [2] brace [3] gear [4] retreat.`);
      }
    }
  }
}

function groundActs() {
  const p = state.player;
  const ch = tileAt(p.x, p.y);
  if (ch === '%' && !p.gear.has('ward')) {
    if (p.stamina > 0) { p.stamina--; say('Curse-mist drains 1 stamina. A ward-charm would stop this.'); }
    else { const d = hurt(1, 'The curse-mist drank the last of you.'); say(`Curse-mist, no stamina left to give: ${d} dmg.`); }
  } else if (ch === '%' && p.gear.has('ward')) say('Mist curls off your ward-charm, harmless.');
  if (region().hazard === 'dark' && !p.gear.has('lantern')) say('Dark presses in — sight is four steps, strikes go blind. A lantern answers this.');
  if (state.world.phase === 'return' && p.region === 4 && !p.braced) {
    if (passable(tileAt(p.x + 1, p.y), p.gear, region()) && !foeAt(p.x + 1, p.y)) {
      p.x++;
      say('Storm wind shoves you east, away from home. Brace to hold ground.');
    }
  }
}

function takeTurn(action) {
  const p = state.player;
  if (state.outcome) return;
  state.banner = state.turn === 0 ? state.banner : state.banner;
  let acted = true;
  if (action.type === 'move') acted = tryMove(action.dx, action.dy);
  else if (action.type === 'wait') { p.stamina = Math.min(p.maxStamina, p.stamina + 3); say('You wait, breathing thin air. +3 stamina.'); }
  else if (action.type === 'strike') {
    const foe = state.nearestFoe;
    if (foe && Math.max(Math.abs(foe.x - p.x), Math.abs(foe.y - p.y)) <= 1) strike(foe);
    else { say('No foe within staff reach. Move adjacent, or bump it.'); acted = false; }
  } else if (action.type === 'brace') { p.braced = true; p.stamina = Math.min(p.maxStamina, p.stamina + 2); say('You brace behind the staff. Next blow halved, +2 stamina.'); }
  else if (action.type === 'gear') acted = gearAction();
  else if (action.type === 'retreat') acted = retreat();
  else if (action.type === 'potion') {
    if (p.potions > 0) { p.potions--; p.hp = Math.min(p.maxHp, p.hp + 8); say(`Potion down: +8 HP, now ${p.hp}.`); }
    else { say('No potions left. The pass provides — sometimes.'); acted = false; }
  } else if (action.type === 'eat') {
    if (p.rations > 0) { p.rations--; p.stamina = Math.min(p.maxStamina, p.stamina + 6); p.hp = Math.min(p.maxHp, p.hp + 2); say('Ration eaten: +6 stamina, +2 HP.'); }
    else { say('No rations left.'); acted = false; }
  }
  if (!acted) { refreshNearest(); render(state, root); return; }
  state.turn++;
  foesAct();
  groundActs();
  if (action.type !== 'brace') p.braced = false;
  else if (state.nearestFoe && state.nearestFoe.state !== 'windup') p.braced = false;
  p.stamina = Math.min(p.maxStamina, p.stamina + 1);
  refreshNearest();
  render(state, root);
}

document.addEventListener('keydown', (event) => {
  const action = actionForKey(event);
  if (!action) return;
  event.preventDefault();
  if (action.type === 'restart') {
    seed = (seed * 1103515245 + 12345) % 100000;
    state = newRun(seed);
    refreshNearest();
    render(state, root);
    return;
  }
  if (action.type === 'confirm') return;
  takeTurn(action);
});

refreshNearest();
render(state, root);
