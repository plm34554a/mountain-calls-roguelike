// input.js — keyboard only, one key = one turn. Arrows, WASD and vi-keys
// all move; bump a foe to strike it; 1-4 answer a telegraphed intent.

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

/** Translate a keydown into a game action, or null if the key is not ours. */
export function actionForKey(event) {
  const key = event.key;
  if (key === 'R') return { type: 'restart' };
  if (MOVES[key]) return { type: 'move', dx: MOVES[key][0], dy: MOVES[key][1] };
  if (key === '.' || key === ' ') return { type: 'wait' };
  if (key === '1' || key === 'f') return { type: 'strike' };
  if (key === '2') return { type: 'brace' };
  if (key === '3' || key === 'g') return { type: 'gear' };
  if (key === '4') return { type: 'retreat' };
  if (key === 'q') return { type: 'potion' };
  if (key === 'e') return { type: 'eat' };
  if (key === 'Enter') return { type: 'confirm' };
  return null;
}

export const CONTROLS_LINE =
  'Move: arrows / WASD / hjkl (+yubn diagonals) · bump foe = strike · 1 strike · 2 brace · 3 gear move · 4 retreat · . wait · q potion · e eat ration · R new seed';
