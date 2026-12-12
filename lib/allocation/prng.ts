/**
 * sfc32 PRNG and seed handling — algorithm v1.0.
 *
 * See docs/allocation.md §4. This is a deterministic, non-cryptographic PRNG
 * used only for uniform tie-breaking and shuffling.
 */

const SEED_PATTERN = /^[0-9a-f]{32}$/i;

export function sfc32(a: number, b: number, c: number, d: number): () => number {
  return function next(): number {
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

/**
 * Build a PRNG from a 128-bit hex seed. Bytes are interpreted as four
 * little-endian uint32 values; the first 15 outputs are discarded.
 */
export function rngFromSeed(seedHex: string): () => number {
  if (!SEED_PATTERN.test(seedHex)) {
    throw new Error("seed must be exactly 32 hexadecimal characters");
  }

  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    bytes[i] = parseInt(seedHex.slice(i * 2, i * 2 + 2), 16);
  }

  const view = new DataView(bytes.buffer);
  const rng = sfc32(
    view.getUint32(0, true),
    view.getUint32(4, true),
    view.getUint32(8, true),
    view.getUint32(12, true),
  );

  for (let i = 0; i < 15; i++) rng(); // warm-up
  return rng;
}

/** Fisher–Yates shuffle, in place. */
export function shuffle<T>(items: T[], rng: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}
