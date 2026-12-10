// render.js — draws the whole screen as coloured ASCII text. The map is a
// grid of spans (one class per glyph family); the side panels carry the
// quest, the true clue, gear, vitals and — when a foe is near — the priced
// tactical options. Everything a screenshot needs to be legible is text.

import { GEAR } from './world.js';
import { groundName, intentLine, optionsFor } from './combat.js';
import { CONTROLS_LINE } from './input.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function tileClass(ch) {
  switch (ch) {
    case '#': return 'rock';
    case 'T': return 'pine';
    case '~': return 'ice';
    case ':': return 'scree';
    case '%': return 'mist';
    case '=': return 'chasm';
    case '*': return 'snow';
    case '<': case '>': case 'H': case 'o': return 'exit';
    case '?': return 'clue';
    case '$': case 'X': return 'quest';
    case '!': case '+': return 'supply';
    case 'C': case 'R': case 'L': case 'W': return 'gear';
    default: return 'path';
  }
}

function mapHtml(state) {
  const region = state.world.regions[state.player.region];
  const dark = region.hazard === 'dark' && !state.player.gear.has('lantern');
  const foeAt = new Map(region.enemies.filter((e) => e.hp > 0).map((e) => [`${e.x},${e.y}`, e]));
  const pickAt = new Map(region.pickups.map((p) => [`${p.x},${p.y}`, p]));
  const rows = [];
  for (let y = 0; y < region.tiles.length; y++) {
    let row = '';
    for (let x = 0; x < region.tiles[y].length; x++) {
      let ch = region.tiles[y][x];
      let cls = tileClass(ch);
      const pick = pickAt.get(`${x},${y}`);
      if (pick) { ch = pick.glyph; cls = tileClass(ch); }
      const foe = foeAt.get(`${x},${y}`);
      if (foe) { ch = foe.glyph; cls = foe.quest ? 'beast' : 'foe'; }
      if (x === state.player.x && y === state.player.y) { ch = '@'; cls = 'player'; }
      if (dark && Math.max(Math.abs(x - state.player.x), Math.abs(y - state.player.y)) > 4 && cls !== 'player') {
        ch = ' '; cls = 'dark';
      }
      row += `<span class="${cls}">${esc(ch)}</span>`;
    }
    rows.push(row);
  }
  return rows.join('\n');
}

function bar(value, max, cls) {
  const filled = Math.max(0, Math.min(10, Math.round((value / max) * 10)));
  return `<span class="${cls}">${'#'.repeat(filled)}${'-'.repeat(10 - filled)}</span>`;
}

function gearLine(state) {
  const carried = [...state.player.gear].map((g) => `${GEAR[g].glyph} ${GEAR[g].name}`);
  const missing = Object.keys(GEAR).filter((g) => !state.player.gear.has(g))
    .map((g) => `${GEAR[g].name} (${state.world.regions[state.world.gearAt[g]].name})`);
  return `<div><b>GEAR carried:</b> staff${carried.length ? ' · ' + carried.join(' · ') : ' only'}</div>` +
    (missing.length ? `<div class="dim">Still out there: ${missing.join(' · ')}</div>` : '<div class="dim">Full kit. The pass holds no surprise you cannot answer.</div>');
}

function encounterHtml(state) {
  const region = state.world.regions[state.player.region];
  const foe = state.nearestFoe;
  const groundCh = region.tiles[state.player.y][state.player.x];
  if (!foe) {
    return `<div class="panel"><h2>THE WAY</h2>
      <div>${esc(region.note)}</div>
      <div class="dim">Exits: &lt; west${state.player.region < 8 ? ' · &gt; east' : ''}${region.portal && !region.portal.sealed ? ` · o ${esc(region.portal.label)}` : ''}${region.portal2 && !region.portal2.sealed ? ` · o ${esc(region.portal2.label)}` : ''}. Ground: ${groundName(groundCh, region)}.</div>
      ${state.world.phase === 'return' ? '' : `<div class="legend">@ you · # rock · T pines · ~ ice · : scree · = chasm/flood · % curse-mist · * snow · C/R/L/W gear · ! potion · + ration · o shortcut · ? clue-stone · H home</div>`}</div>`;
  }
  const opts = optionsFor(state.player, foe, region, groundCh)
    .map((o) => `<div class="opt${o.enabled ? '' : ' off'}"><b>[${o.key}] ${esc(o.name)}</b> — ${esc(o.text)}</div>`)
    .join('');
  return `<div class="panel fight"><h2>ENCOUNTER — ${esc(foe.name)} ${foe.glyph} · HP ${foe.hp}/${foe.maxHp}</h2>
    <div class="intent">${esc(intentLine(foe, state.player))}</div>
    <div class="dim">Ground under you: <b>${groundName(groundCh, region)}</b>${groundCh === '~' ? (state.player.gear.has('crampons') ? ' — crampons hold you firm.' : ' — no crampons: you slide and strike poorly.') : ''}${groundCh === ':' ? (state.player.gear.has('rope') ? ' — rope steadies you.' : ' — loose footing, strikes go wide.') : ''}</div>
    ${opts}</div>`;
}

function endHtml(state) {
  const p = state.player;
  const won = state.outcome === 'win';
  const title = won ? 'QUEST COMPLETE — YOU CAME HOME' : 'THE MOUNTAIN KEEPS YOU';
  const sub = won
    ? `${state.world.quest.verb === 'Recover' ? 'The ' + state.world.quest.name + ' is home' : state.world.quest.name + ' is done'} — and the pass changed behind you, and still you crossed it.`
    : `Death in ${state.world.regions[p.region].name}. ${state.deathCause || ''} The quest — ${state.world.quest.text}`;
  return `<div class="panel end ${won ? 'win' : 'lose'}"><h2>${title}</h2>
    <div>${esc(sub)}</div>
    <div class="stats">
      <div>Seed <b>${state.world.seed}</b> · Quest <b>${esc(state.world.quest.kind)}</b></div>
      <div>Turns <b>${state.turn}</b> · Regions crossed <b>${state.regionsCrossed.size}/9</b> · Foes felled <b>${state.kills}</b></div>
      <div>Gear found <b>${p.gear.size}/4</b> (${[...p.gear].map((g) => GEAR[g].name).join(', ') || 'none'}) · HP left <b>${Math.max(0, p.hp)}/${p.maxHp}</b></div>
      <div>Return journey: ${state.world.phase === 'return' ? 'the pass changed — rockfall, flood, avalanche, storm, mist, roaming beasts' : 'never began'}</div>
    </div>
    <div class="restart">Press <b>R</b> for a new seed and a new mountain.</div></div>`;
}

/** Render the full screen into the root element. */
export function render(state, root) {
  const p = state.player;
  const region = state.world.regions[p.region];
  const phase = state.world.phase === 'return'
    ? '<span class="phase-return">RETURN JOURNEY — get home to H</span>'
    : '<span class="phase-out">OUTWARD — quest ahead, east</span>';
  const banner = state.banner ? `<div class="banner">${esc(state.banner)}</div>` : '';
  const changes = state.world.phase === 'return' && !state.outcome
    ? `<div class="panel changed"><h2>THE PASS HAS CHANGED</h2>${state.world.changes.map((c) => `<div>· ${esc(c)}</div>`).join('')}</div>`
    : '';
  const log = state.log.slice(-6).map((l) => `<div>${esc(l)}</div>`).join('');
  root.innerHTML = `
  <header>
    <div class="title">WHEN THE MOUNTAIN CALLS</div>
    <div class="subtitle">the ASCII roguelike · seed ${state.world.seed} · turn ${state.turn} · ${phase}</div>
  </header>
  ${banner}
  <main>
    <section class="left">
      <div class="mapwrap"><pre class="map">${mapHtml(state)}</pre></div>
      <div class="panel log"><h2>LOG</h2>${log}</div>
    </section>
    <section class="right">
      <div class="panel">
        <h2>REGION ${p.region + 1}/9 — ${esc(region.name).toUpperCase()}</h2>
        <div><b>QUEST (${esc(state.world.quest.kind)}):</b> ${esc(state.world.quest.text)}</div>
        <div class="clue"><b>CLUE:</b> ${esc(state.world.clue.replace(/^True clue: /, ''))}</div>
        ${p.carrying ? `<div class="carrying">Carrying: <b>${esc(p.carrying)}</b> — now get it home.</div>` : ''}
      </div>
      <div class="panel">
        <div><b>@ HP</b> ${p.hp}/${p.maxHp} ${bar(p.hp, p.maxHp, 'hp')} &nbsp;<b>Stamina</b> ${p.stamina}/${p.maxStamina} ${bar(p.stamina, p.maxStamina, 'stam')}</div>
        ${gearLine(state)}
        <div class="dim">Potions ! x${p.potions} (q: +8 HP) · Rations + x${p.rations} (e: +6 stamina, +2 HP)${p.braced ? ' · <b>BRACED</b>' : ''}</div>
      </div>
      ${state.outcome ? endHtml(state) : encounterHtml(state)}
      ${changes}
    </section>
  </main>
  <footer>
    <div>${CONTROLS_LINE}</div>
    <div class="credits">Art: original ASCII, drawn in code — no external assets. One key = one turn; death ends the run.</div>
  </footer>`;
}
