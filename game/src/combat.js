// combat.js — the tactical heart. Every ordinary encounter is a readable
// choice, not a dice roll you watch: the foe telegraphs its intent and the
// exact damage, and the four answers have visible costs and odds.
//
//   [1] Strike   — staff damage, shaped by gear and ground. Kill it before
//                  its telegraphed blow lands, or don't.
//   [2] Brace    — halve the incoming blow, recover stamina. Safe, slow.
//   [3] Gear move— spend stamina on what you carry: rope-trip, lantern
//                  flare, ward pulse, crampon kick. Stuns: the blow never
//                  comes. This is why the gear you picked up matters.
//   [4] Retreat  — fall back two steps toward home; a lunging foe usually
//                  misses empty air. Ground for safety.
//
// Foe cycle: approach -> windup (intent shown, damage named) -> strike ->
// recover (vulnerable: +2 to your strike). Read the intent, pick the answer.

/** Terrain under the player's feet, as a word for the encounter panel. */
export function groundName(ch, region) {
  if (ch === '~') return 'ice';
  if (ch === ':') return 'scree';
  if (ch === '%') return 'curse-mist';
  if (ch === '=') return region.hazard === 'chasm' ? 'chasm edge' : 'floodwater';
  if (region.hazard === 'dark') return 'shrine dark';
  if (ch === '*') return 'deep snow';
  return 'firm path';
}

/** Strike numbers against `foe`, given gear (Set), ground and foe state. */
export function strikeProfile(player, foe, region, groundCh) {
  let lo = 3; let hi = 5; let hit = 85;
  const notes = [];
  if (groundCh === '~') {
    if (player.gear.has('crampons')) { lo += 2; hi += 2; notes.push('crampons bite: +2 on ice'); }
    else { hit = 60; notes.push('sliding on ice: hit chance falls'); }
  }
  if (groundCh === ':' && !player.gear.has('rope')) { hit = 65; notes.push('scree shifts underfoot'); }
  if (groundCh === ':' && player.gear.has('rope')) notes.push('rope in hand: footing sure');
  if ((foe.kind === 'shade') && player.gear.has('lantern')) { lo += 2; hi += 2; notes.push('lantern-light burns it: +2'); }
  if ((foe.kind === 'mistling' || foe.kind === 'beast') && player.gear.has('ward')) { lo += 3; hi += 3; notes.push('ward-charm sears it: +3'); }
  if (region.hazard === 'dark' && !player.gear.has('lantern')) { hit = 55; notes.push('swinging blind in the dark'); }
  if (foe.state === 'recover') { lo += 2; hi += 2; notes.push('it is recovering: +2, an opening'); }
  return { lo, hi, hit, notes };
}

/** The gear move available right now: the best answer you actually carry. */
export function gearMove(player, foe, groundCh) {
  if (foe && (foe.kind === 'shade') && player.gear.has('lantern')) {
    return { name: 'Lantern flare', cost: 4, lo: 4, hi: 6, hit: 90, stun: true,
      text: 'blind it with lantern-light: it loses its telegraphed blow' };
  }
  if (foe && (foe.kind === 'mistling' || foe.kind === 'beast') && player.gear.has('ward')) {
    return { name: 'Ward pulse', cost: 4, lo: 5, hi: 8, hit: 85, stun: true,
      text: 'the ward-charm flares: heavy damage and it reels, stunned' };
  }
  if (player.gear.has('rope')) {
    return { name: 'Rope-trip', cost: 4, lo: 2, hi: 4, hit: 85, stun: true,
      text: 'loop the rope round its legs: down it goes, blow cancelled' };
  }
  if (groundCh === '~' && player.gear.has('crampons')) {
    return { name: 'Crampon kick', cost: 4, lo: 5, hi: 7, hit: 80, stun: false,
      text: 'spiked kick from firm footing: the biggest hit you own' };
  }
  if (player.gear.has('lantern')) {
    return { name: 'Lantern flare', cost: 4, lo: 2, hi: 4, hit: 90, stun: true,
      text: 'a flare in its eyes: it loses its telegraphed blow' };
  }
  if (player.gear.has('ward')) {
    return { name: 'Ward pulse', cost: 4, lo: 3, hi: 5, hit: 85, stun: true,
      text: 'the ward-charm flares: it reels, stunned' };
  }
  if (player.gear.has('crampons')) {
    return { name: 'Crampon kick', cost: 4, lo: 4, hi: 6, hit: 80, stun: false,
      text: 'spiked kick: heavy, but it still gets its blow' };
  }
  return { name: 'Staff sweep', cost: 4, lo: 3, hi: 5, hit: 75, stun: true,
    text: 'sweep its legs with the staff: may stun, no gear needed' };
}

/** One line naming what the foe will do next turn, with the number. */
export function intentLine(foe, player) {
  if (!foe) return 'No foe near. The pass is quiet — for now.';
  if (foe.stun > 0) return `${foe.name} is stunned and loses its next turn. Strike freely.`;
  if (foe.state === 'windup') {
    const braced = Math.ceil(foe.dmg / 2);
    return `INTENT: ${foe.name} ${foe.verb} NEXT TURN for ${foe.dmg} dmg (brace: only ${braced}). Kill it, stun it, brace, or be elsewhere.`;
  }
  if (foe.state === 'recover') return `${foe.name} is recovering from its blow — vulnerable (+2 to your strike), no attack next turn.`;
  const dist = Math.max(Math.abs(foe.x - player.x), Math.abs(foe.y - player.y));
  if (dist <= 1) return `${foe.name} circles you, gathering itself. It will telegraph a ${foe.dmg}-dmg blow, then strike.`;
  return `${foe.name} closes in (${dist} steps away). When adjacent it telegraphs a ${foe.dmg}-dmg blow before striking.`;
}

/** The four options, priced, for the encounter panel and the log. */
export function optionsFor(player, foe, region, groundCh) {
  const s = strikeProfile(player, foe, region, groundCh);
  const g = gearMove(player, foe, groundCh);
  const adjacent = foe && Math.max(Math.abs(foe.x - player.x), Math.abs(foe.y - player.y)) <= 1;
  return [
    { key: '1', name: 'Strike', enabled: !!adjacent,
      text: adjacent
        ? `${s.lo}-${s.hi} dmg, ${s.hit}% to hit${s.notes.length ? ' — ' + s.notes.join('; ') : ''}`
        : 'needs an adjacent foe (or bump into it)' },
    { key: '2', name: 'Brace', enabled: true,
      text: `halve the next blow (${foe && foe.state === 'windup' ? foe.dmg + ' -> ' + Math.ceil(foe.dmg / 2) : 'any dmg'}), +2 stamina, hold your ground` },
    { key: '3', name: g.name, enabled: player.stamina >= g.cost,
      text: `${g.lo}-${g.hi} dmg, ${g.hit}% hit, costs ${g.cost} stamina — ${g.text}` },
    { key: '4', name: 'Retreat', enabled: true,
      text: 'fall back 2 steps toward home; a telegraphed blow misses empty air 70% of the time' },
  ];
}
