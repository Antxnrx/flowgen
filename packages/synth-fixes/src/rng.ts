/**
 * Seeded randomness. mulberry32 for uniforms, Box-Muller for normals — the same pair
 * `attach-core/test/rice.test.ts` and `attach-state/test/reducer.test.ts` already use, so a
 * number quoted from any of them was produced the same way.
 *
 * ## Why named sub-streams
 *
 * Every concern draws from its **own** stream, derived from `(seed, label)`. Position noise,
 * outliers, speed noise and dropped speeds never share a generator. The consequence is the
 * property worth having: changing one knob does not reshuffle the others. Turn
 * `speedNullProb` up and the position track is bit-identical; double σ and every error
 * vector exactly doubles. That is *common random numbers* — a comparison between two runs
 * measures the knob, not the luck of the draw — and it is what lets FG-19's harness drag a
 * σ slider and watch the same walk widen rather than a different walk appear.
 */

/** mulberry32. 32-bit state, period 2^32, uniform on `[0, 1)`. */
export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A uniform stream for one concern of one run. FNV-1a over the label, folded into the
 * seed, then one mulberry32 round to decorrelate neighbouring seeds.
 */
export function substream(seed: number, label: string): () => number {
  if (!Number.isInteger(seed)) throw new RangeError(`substream: seed must be an integer, got ${seed}`);
  let h = 0x811c9dc5 ^ (seed >>> 0);
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // also mix the high bits of large seeds, which `>>> 0` above would drop
  h = (h ^ Math.floor(seed / 4294967296)) >>> 0;
  const mix = mulberry32(h);
  return mulberry32(Math.floor(mix() * 4294967296));
}

/**
 * Standard normals from a uniform stream. Box-Muller, both outputs used in order, so two
 * consecutive draws are independent N(0, 1).
 */
export function gaussian(u: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) {
      const z = spare;
      spare = null;
      return z;
    }
    // `1 - u()` is in (0, 1], so the log is finite
    const r = Math.sqrt(-2 * Math.log(1 - u()));
    const a = 2 * Math.PI * u();
    spare = r * Math.sin(a);
    return r * Math.cos(a);
  };
}
