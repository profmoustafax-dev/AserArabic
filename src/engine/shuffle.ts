/**
 * Deterministic seeded PRNG (FNV-1a + Mulberry32) for consistent,
 * flicker-free option shuffling across standalone Arabic views.
 */
function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deterministicShuffle<T>(items: readonly T[], seed: string): T[] {
  const arr = [...items];
  const rng = mulberry32(hashSeed(seed));
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface ShuffledOption<T> {
  value: T;
  origIndex: number;
}

export function deterministicShuffleOptions<T>(
  items: readonly T[],
  correctIndex: number,
  seed: string,
): {
  options: ShuffledOption<T>[];
  shuffledCorrectIndex: number;
} {
  const indexed: ShuffledOption<T>[] = items.map((value, origIndex) => ({ value, origIndex }));
  const shuffled = deterministicShuffle(indexed, seed);
  const shuffledCorrectIndex = Math.max(
    0,
    shuffled.findIndex((item) => item.origIndex === correctIndex),
  );
  return { options: shuffled, shuffledCorrectIndex };
}
