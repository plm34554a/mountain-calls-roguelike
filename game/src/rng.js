// rng.js — seeded randomness. One seed builds one whole pass: the quest,
// the nine regions, where the gear lies and how the return journey changes.
// Same seed in, same mountain out, on every machine. No Math.random anywhere
// in world generation; combat rolls draw from the run's own stream so a
// replayed seed with the same keys tells the same story.

/** mulberry32: tiny, fast, good enough distribution for a mountain pass. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small friendly wrapper so call sites read like the design notes. */
export class Rng {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.next = mulberry32(this.seed);
  }
  /** float in [0, 1) */
  float() { return this.next(); }
  /** integer in [lo, hi], both ends included */
  int(lo, hi) { return lo + Math.floor(this.next() * (hi - lo + 1)); }
  /** true with probability p */
  chance(p) { return this.next() < p; }
  /** one element of a non-empty array */
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
  /** a shuffled copy; the original is left alone */
  shuffled(list) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
}

/** Derive an independent stream for one region / one system from the seed. */
export function subSeed(seed, salt) {
  let h = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad);
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97);
  return (h ^ (h >>> 15)) >>> 0;
}
