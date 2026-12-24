// Apart from charts.tsx: importing that file would load the chart library with the page.

/** h-56, the height of the two charts with columns. */
export const COLUMNS_HEIGHT = 224;

const ROW_HEIGHT = 32;

/** Horizontal bars: one row each. */
export function barsHeight(rows: number): number {
  return rows * ROW_HEIGHT + 8;
}
