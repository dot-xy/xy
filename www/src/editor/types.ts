import type { Failure, Field, PathMatch } from '@dotxy/xy';

export const COLUMNS = 80;
export const CELL_HEIGHT = 20;

/** 0-based character cell coordinate in the editor grid. */
export interface CellCoord {
  readonly x: number;
  readonly y: number;
}

/** Inclusive `[start, end)` half-open cell interval along an axis. */
export interface CellRange {
  readonly start: number;
  readonly end: number;
}

/** Isomorphic spatial query result at a hovered `(x, y)` cell coordinate. */
export interface HoverHit {
  readonly cell: CellCoord;
  readonly field: Field | null;
  readonly address: string | null;
  readonly match: PathMatch | null;
  readonly failure: Failure | null;
}
