/** Draw up to count distinct entries without changing the source array. */
export function sample<T>(pool: readonly T[], count: number, random = Math.random): T[] {
  const shuffled = [...pool];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled.slice(0, Math.min(count, shuffled.length));
}
