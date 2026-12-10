// world.js — the mountain itself. DOM-free on purpose: generate(seed) builds
// the whole pass (quest, nine regions, gear, clue, return-journey changes)
// as plain data, so it can be unit-checked in Node and rendered anywhere.
//
// The pass is a chain of nine regions with two shortcuts:
//   0 Foothills -> 1 Pine Shelf -> 2 Scree Bowl -> 3 Icefall -> 4 Wind Col
//   -> 5 Sunken Shrine -> 6 Mist Hollow -> 7 Summit Shrine -> 8 Far Descent
//   shortcut: goat track 2 <-> 5, old stair 8 <-> 4.
// Each seed sets exactly ONE quest (relic / curse / beast). Gear is placed
// before the hazard it answers, so finding it is a decision, not luck:
// crampons before ice, rope before the chasm, lantern before the dark,
// ward-charm before the curse-mist.

import { Rng, subSeed } from './rng.js';

export const W = 44;
export const H = 19;

export const GEAR = {
  crampons: { glyph: 'C', name: 'crampons', answers: 'ice', blurb: 'firm footing on ice: no sliding, +2 strike there' },
  rope: { glyph: 'R', name: 'rope', answers: 'chasm + scree', blurb: 'cross chasms, steady on scree, trip beasts' },
  lantern: { glyph: 'L', name: 'lantern', answers: 'dark', blurb: 'full sight in the dark shrine, +2 vs shades' },
  ward: { glyph: 'W', name: 'ward-charm', answers: 'curse-mist', blurb: 'mist cannot drain you, +3 vs mist-things' },
};

const REGION_DEFS = [
  { name: 'Foothills', ground: '.', scatter: 'T', hazard: null, foe: null,
    note: 'Home gate H is west. The clue-stone ? tells the truth.' },
  { name: 'Pine Shelf', ground: '.', scatter: 'T', hazard: null, foe: 'wolf',
    note: 'Pines break line of sight. Something nests here.' },
  { name: 'Scree Bowl', ground: ':', scatter: '#', hazard: 'scree', foe: 'imp',
    note: 'Loose scree : — footing fails without a rope in hand.' },
  { name: 'Icefall', ground: '~', scatter: '#', hazard: 'ice', foe: 'wolf',
    note: 'Ice ~ slides you onward. Crampons bite and hold.' },
  { name: 'Wind Col', ground: '.', scatter: '#', hazard: 'chasm', foe: 'harpy',
    note: 'A chasm = splits the col. A rope makes it a road.' },
  { name: 'Sunken Shrine', ground: '.', scatter: '#', hazard: 'dark', foe: 'shade',
    note: 'Dark beyond a few steps. A lantern pushes it back.' },
  { name: 'Mist Hollow', ground: '%', scatter: 'T', hazard: 'mist', foe: 'mistling',
    note: 'Curse-mist % drains the unwarded, turn by turn.' },
  { name: 'Summit Shrine', ground: '*', scatter: '#', hazard: 'ice', foe: 'guardian',
    note: 'Snowfields and old stone. The quest ends up here.' },
  { name: 'Far Descent', ground: '.', scatter: 'T', hazard: 'scree', foe: 'wolf',
    note: 'The far side. A cache, and the old stair back to the col.' },
];

export const FOES = {
  wolf:     { glyph: 'w', name: 'snow-wolf', hp: 9, dmg: 4, verb: 'lunges' },
  imp:      { glyph: 'i', name: 'scree imp', hp: 7, dmg: 3, verb: 'hurls a stone' },
  harpy:    { glyph: 'h', name: 'wind harpy', hp: 8, dmg: 4, verb: 'dives' },
  shade:    { glyph: 's', name: 'shrine shade', hp: 10, dmg: 5, verb: 'reaches through you' },
  mistling: { glyph: 'm', name: 'mistling', hp: 9, dmg: 4, verb: 'coils and squeezes' },
  guardian: { glyph: 'G', name: 'summit guardian', hp: 14, dmg: 6, verb: 'brings its staff down' },
  beast:    { glyph: 'B', name: 'the Hollow Beast', hp: 20, dmg: 6, verb: 'charges, horns low' },
};

const RELICS = ['Sun Relic', 'Bell of First Snow', 'Pilgrim Crown', 'Heartstone of the Pass'];
const CURSES = ['Curse of the Long Winter', 'Curse of the Hollow Bell', 'Curse of the Frozen Road'];
const BEASTS = ['the Hollow Beast', 'Old Horn of the Col', 'the Mist-Eater'];

function blankRegion(def, index, rng) {
  const tiles = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      let ch = def.ground;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) ch = '#';
      else if (rng.chance(0.11)) ch = def.scatter;
      else if (def.hazard === 'ice' && rng.chance(0.5)) ch = '~';
      else if (def.hazard === 'mist' && rng.chance(0.45)) ch = '%';
      else if (def.hazard === 'scree' && rng.chance(0.4)) ch = ':';
      else if (rng.chance(0.05)) ch = '*'; // drifted snow, decoration
      row.push(ch);
    }
    tiles.push(row);
  }
  // Carve one winding walking path west -> east so every region is crossable
  // even with no gear; hazards sit on and beside it, so gear still matters.
  let y = Math.floor(H / 2);
  const path = [];
  for (let x = 1; x < W - 1; x++) {
    y = Math.max(2, Math.min(H - 3, y + rng.int(-1, 1)));
    for (let dy = -1; dy <= 1; dy++) {
      if (tiles[y + dy][x] === '#') tiles[y + dy][x] = def.ground;
    }
    if (tiles[y][x] === 'T' || tiles[y][x] === '#') tiles[y][x] = '.';
    path.push({ x, y });
  }
  const midY = path[0].y;
  const endY = path[path.length - 1].y;
  tiles[midY][0] = index === 0 ? 'H' : '<';
  tiles[endY][W - 1] = index === 8 ? '#' : '>';
  if (index === 8) tiles[endY][W - 2] = '.';
  // The chasm: a vertical crack the path must cross. Without a rope the
  // crack tiles are impassable and the only way over is the narrow ledge
  // at the top, guarded by the harpy. With a rope, walk straight across.
  let ledge = null;
  if (def.hazard === 'chasm') {
    const cx = 21 + rng.int(-2, 2);
    for (let yy = 1; yy < H - 1; yy++) tiles[yy][cx] = '=';
    tiles[2][cx] = '.'; // the ledge
    ledge = { x: cx, y: 2 };
    for (const p of path) if (p.x === cx) tiles[p.y][cx] = '=';
  }
  return {
    index, name: def.name, note: def.note, hazard: def.hazard,
    tiles, path, westY: midY, eastY: endY, ledge,
    enemies: [], pickups: [], portal: null, questTile: null,
    changed: [], visited: false,
  };
}

function freeSpot(region, rng, minX = 3) {
  for (let tries = 0; tries < 200; tries++) {
    const x = rng.int(minX, W - 3);
    const y = rng.int(2, H - 3);
    const ch = region.tiles[y][x];
    if (ch === '#' || ch === 'T' || ch === '=') continue;
    if (region.pickups.some((p) => p.x === x && p.y === y)) continue;
    if (region.enemies.some((e) => e.x === x && e.y === y)) continue;
    return { x, y };
  }
  return { x: 5, y: region.westY };
}

function addFoe(region, kind, rng, bonus = 0) {
  const base = FOES[kind];
  const spot = freeSpot(region, rng, 8);
  region.enemies.push({
    kind, glyph: base.glyph, name: base.name, verb: base.verb,
    x: spot.x, y: spot.y, hp: base.hp + bonus, maxHp: base.hp + bonus,
    dmg: base.dmg, state: 'approach', stun: 0, id: `${region.index}-${region.enemies.length}-${kind}`,
  });
}

/** Build the entire pass for a seed. Pure data out; no DOM, no globals. */
export function generate(seed) {
  const rng = new Rng(seed);
  const questKind = rng.pick(['relic', 'curse', 'beast']);
  const regions = REGION_DEFS.map((def, i) => blankRegion(def, i, new Rng(subSeed(seed, i + 11))));

  // Gear placement: seeded, but always before the hazard it answers.
  const gearAt = {
    crampons: rng.pick([1, 2]),
    rope: rng.pick([2, 3]),
    lantern: rng.pick([3, 4]),
    ward: rng.pick([4, 5]),
  };
  for (const [gear, regionIndex] of Object.entries(gearAt)) {
    const spot = freeSpot(regions[regionIndex], rng, 4);
    regions[regionIndex].pickups.push({ kind: 'gear', gear, glyph: GEAR[gear].glyph, x: spot.x, y: spot.y });
  }
  // Supplies: a potion or ration in most regions, never in the Foothills.
  for (let i = 1; i < 9; i++) {
    if (!rng.chance(0.8)) continue;
    const spot = freeSpot(regions[i], rng, 4);
    const potion = rng.chance(0.55);
    regions[i].pickups.push({ kind: potion ? 'potion' : 'ration', glyph: potion ? '!' : '+', x: spot.x, y: spot.y });
  }
  // Enemies: one or two per wild region, tougher deeper in.
  for (let i = 1; i < 9; i++) {
    const def = REGION_DEFS[i];
    addFoe(regions[i], def.foe, rng, Math.floor(i / 3));
    if (i >= 3 && rng.chance(0.65)) addFoe(regions[i], rng.pick(['wolf', def.foe]), rng, Math.floor(i / 3));
  }
  // Shortcuts: goat track 2<->5 and old stair 8<->4.
  const link = (a, b, label) => {
    const sa = freeSpot(regions[a], rng, 6);
    const sb = freeSpot(regions[b], rng, 6);
    regions[a].tiles[sa.y][sa.x] = 'o';
    regions[b].tiles[sb.y][sb.x] = 'o';
    regions[a].portal = { x: sa.x, y: sa.y, to: b, label, sealed: false };
    regions[b].portal = { x: sb.x, y: sb.y, to: a, label, sealed: false };
  };
  link(2, 5, 'goat track');
  // The second shortcut needs its own slots; store it as an extra portal.
  const s8 = freeSpot(regions[8], rng, 6);
  const s4 = freeSpot(regions[4], rng, 6);
  regions[8].tiles[s8.y][s8.x] = 'o';
  regions[4].tiles[s4.y][s4.x] = 'o';
  regions[8].portal = { x: s8.x, y: s8.y, to: 4, label: 'old stair', sealed: false };
  regions[4].portal2 = { x: s4.x, y: s4.y, to: 8, label: 'old stair', sealed: false };

  // The one quest for this seed.
  let quest;
  if (questKind === 'relic') {
    const name = rng.pick(RELICS);
    const spot = freeSpot(regions[7], rng, W - 10);
    regions[7].tiles[spot.y][spot.x] = '$';
    regions[7].questTile = { x: spot.x, y: spot.y };
    quest = { kind: 'relic', name, region: 7, verb: 'Recover',
      text: `Recover the ${name} from the Summit Shrine (region 8/9), then bring it home to the gate H.` };
  } else if (questKind === 'curse') {
    const name = rng.pick(CURSES);
    const spot = freeSpot(regions[7], rng, W - 10);
    regions[7].tiles[spot.y][spot.x] = 'X';
    regions[7].questTile = { x: spot.x, y: spot.y };
    quest = { kind: 'curse', name, region: 7, verb: 'Break',
      text: `Break the ${name}: strike its seal X in the Summit Shrine (region 8/9), then get home to H.` };
  } else {
    const name = rng.pick(BEASTS);
    regions[8].name = "Beast's Den";
    const beast = { kind: 'beast', glyph: 'B', name, verb: FOES.beast.verb,
      x: W - 6, y: regions[8].eastY, hp: FOES.beast.hp, maxHp: FOES.beast.hp,
      dmg: FOES.beast.dmg, state: 'approach', stun: 0, id: 'quest-beast', quest: true };
    regions[8].enemies.push(beast);
    quest = { kind: 'beast', name, region: 8, verb: 'Drive out',
      text: `Drive out ${name} from the Beast's Den (region 9/9), then return home to the gate H.` };
  }

  // The true clue, carved on the clue-stone in the Foothills. Every word of
  // it is generated from the actual pass, so it can never lie.
  const gearLine = Object.entries(gearAt)
    .map(([g, i]) => `${GEAR[g].name} in ${regions[i].name}`)
    .join(' · ');
  const danger = questKind === 'beast'
    ? 'It charges for 6 — brace, stun it with gear, or retreat; do not trade blows.'
    : 'Ice, chasm, dark and curse-mist guard the way; the guardian hits for 6.';
  const clue = `True clue: ${quest.text} Gear lies ready — ${gearLine}. ${danger}`;

  // Clue-stone tile in the Foothills, beside the path.
  const stone = { x: 8, y: Math.max(2, regions[0].westY - 2) };
  regions[0].tiles[stone.y][stone.x] = '?';
  regions[0].clueStone = stone;

  return { seed, quest, clue, gearAt, regions, phase: 'outward', changes: [] };
}

/**
 * The return journey: once the quest objective is done the pass changes.
 * Mutates the world and returns the list of changes to announce. The way
 * home stays possible — but never the way you came.
 */
export function changePass(world, rng) {
  const changes = [];
  // 1. Rockfall seals the goat track (the shortcut you may have relied on).
  for (const i of [2, 5]) {
    const p = world.regions[i].portal;
    if (p && p.label === 'goat track') {
      p.sealed = true;
      world.regions[i].tiles[p.y][p.x] = '#';
      world.regions[i].changed.push('rockfall sealed the goat track');
    }
  }
  changes.push('ROCKFALL: goat track (Scree Bowl <-> Shrine) sealed.');
  // 2. Meltwater floods the Pine Shelf low path.
  const pine = world.regions[1];
  for (const p of pine.path) {
    if (p.x > 8 && p.x < 34 && rng.chance(0.55)) pine.tiles[p.y][p.x] = '=';
  }
  pine.changed.push('meltwater flood on the low path');
  changes.push('FLOOD: Pine Shelf path under meltwater (=). Wade or detour.');
  // 3. Avalanche debris chokes the Icefall.
  const ice = world.regions[3];
  for (let n = 0; n < 26; n++) {
    const x = rng.int(6, W - 6); const y = rng.int(2, H - 3);
    if (ice.tiles[y][x] !== '<' && ice.tiles[y][x] !== '>') ice.tiles[y][x] = '#';
  }
  // Keep one winding line open so home is always reachable.
  for (const p of ice.path) if (ice.tiles[p.y][p.x] === '#') ice.tiles[p.y][p.x] = '~';
  ice.changed.push('avalanche debris');
  changes.push('AVALANCHE: Icefall choked; only the ice line remains.');
  // 4. Storm on the Wind Col: wind shoves you east, away from home.
  world.regions[4].changed.push('storm wind pushes east each turn');
  changes.push('STORM: Wind Col wind shoves you east. Brace to hold.');
  // 5. Curse-mist spreads into the Sunken Shrine; beasts roam everywhere.
  const shrine = world.regions[5];
  for (let n = 0; n < 30; n++) {
    const x = rng.int(2, W - 3); const y = rng.int(2, H - 3);
    if (shrine.tiles[y][x] === '.') shrine.tiles[y][x] = '%';
  }
  shrine.changed.push('curse-mist has spread here');
  changes.push('MIST SPREADS: curse-mist drifts through the Shrine.');
  for (let i = 1; i < 8; i++) {
    addFoe(world.regions[i], rng.pick(['wolf', 'mistling']), rng, 1);
    world.regions[i].changed.push('a roaming beast');
  }
  changes.push('BEASTS ROAM: a fresh beast in every wild region.');
  world.phase = 'return';
  world.changes = changes;
  return changes;
}

/** Is this tile walkable for a traveller carrying `gear` (a Set)?
 *  '=' is the Wind Col chasm (rope or the ledge) but only floodwater in the
 *  Pine Shelf, which anyone can wade — slowly, and it hurts. */
export function passable(ch, gear, region) {
  if (ch === '#' || ch === 'T') return false;
  if (ch === '=' && region && region.hazard === 'chasm') return gear.has('rope');
  return true;
}
