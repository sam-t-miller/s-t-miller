/** Draw without replacement. Zero weight removes a mastered question from the round. */
export function sample<T>(
  pool: readonly T[],
  count: number,
  random = Math.random,
  weight: (item: T) => number = () => 1,
): T[] {
  const remaining = pool.map(item => ({ item, weight: weight(item) })).filter(entry => entry.weight > 0);
  let total = remaining.reduce((sum, entry) => sum + entry.weight, 0);
  const selected: T[] = [];
  while (selected.length < count && remaining.length) {
    let draw = random() * total;
    const index = remaining.findIndex(entry => (draw -= entry.weight) < 0);
    const [chosen] = remaining.splice(index, 1);
    selected.push(chosen.item);
    total -= chosen.weight;
  }
  return selected;
}
