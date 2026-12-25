const KEY_STEP: Record<string, (i: number, n: number) => number> = {
  ArrowRight: (i, n) => (i + 1) % n,
  ArrowLeft: (i, n) => (i - 1 + n) % n,
  Home: () => 0,
  End: (_i, n) => n - 1,
};

/** The tab a key press moves to from tab `current` of `count`, wrapping around; null for any other key. */
export function nextTabIndex(key: string, current: number, count: number): number | null {
  const step = KEY_STEP[key];
  return step && count > 0 ? step(Math.max(0, current), count) : null;
}
