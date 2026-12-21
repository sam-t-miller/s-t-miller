/** Draw without replacement, using recent items only when the other items run out. */
export function sample<T>(
  pool: readonly T[],
  count: number,
  random = Math.random,
  weight: (item: T) => number = () => 1,
  wasRecent?: (item: T) => boolean,
): T[] {
  const fresh: { item: T; weight: number }[] = [];
  const recent: typeof fresh = [];
  for (const item of pool) {
    const entry = { item, weight: weight(item) };
    if (entry.weight > 0) (wasRecent?.(item) ? recent : fresh).push(entry);
  }

  const selected: T[] = [];
  for (const remaining of [fresh, recent]) {
    let total = remaining.reduce((sum, entry) => sum + entry.weight, 0);
    while (selected.length < count && remaining.length) {
      let draw = random() * total;
      const index = remaining.findIndex(entry => (draw -= entry.weight) < 0);
      const [chosen] = remaining.splice(index, 1);
      selected.push(chosen.item);
      total -= chosen.weight;
    }
  }
  return selected;
}
