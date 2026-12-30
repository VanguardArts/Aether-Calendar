export interface Placed<T> {
  item: T;
  column: number;
  columns: number;
}

/** Put overlapping items side by side. Items that only touch do not overlap. */
export function layoutOverlaps<T>(
  items: T[],
  range: (item: T) => [start: number, end: number],
): Placed<T>[] {
  const sorted = items
    .map((item) => ({ item, r: range(item) }))
    .sort((a, b) => a.r[0] - b.r[0] || b.r[1] - a.r[1]);
  const out: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let ends: number[] = [];
  const flush = () => {
    for (const p of cluster) p.columns = ends.length;
    out.push(...cluster);
    cluster = [];
    ends = [];
  };
  for (const { item, r } of sorted) {
    if (ends.length && r[0] >= Math.max(...ends)) flush();
    let column = ends.findIndex((e) => e <= r[0]);
    if (column < 0) column = ends.length;
    ends[column] = r[1];
    cluster.push({ item, column, columns: 1 });
  }
  flush();
  return out;
}
