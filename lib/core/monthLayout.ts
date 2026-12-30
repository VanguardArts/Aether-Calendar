export interface Lane<T> {
  item: T;
  lane: number;
  /** Columns 0-6 within the week. */
  from: number;
  to: number;
}

/**
 * Give every event of a week a line, so that an event lasting several days
 * is one straight bar. `span` returns the first and last day column.
 */
export function weekLanes<T>(items: T[], span: (item: T) => [number, number]): Lane<T>[] {
  const taken: boolean[][] = [];
  return items
    .map((item) => {
      const [from, to] = span(item);
      return { item, from: Math.max(0, from), to: Math.min(6, to) };
    })
    .filter((x) => x.to >= x.from)
    .sort((a, b) => a.from - b.from || b.to - b.from - (a.to - a.from))
    .map((x) => {
      let lane = 0;
      const free = (l: number) => !taken[l]?.slice(x.from, x.to + 1).some(Boolean);
      while (!free(lane)) lane++;
      taken[lane] ??= Array(7).fill(false);
      for (let d = x.from; d <= x.to; d++) taken[lane][d] = true;
      return { ...x, lane };
    });
}
