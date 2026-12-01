import {
  cursor,
  paths,
  type Box,
  type Failure,
  type Field,
  type ParseOutput,
  type Result,
} from '@dotxy/xy';
import type { CellCoord, HoverHit } from './types';

/** Test whether a 0-based `(x, y)` cell lies inside `box`. */
export const inBox = (box: Box, x: number, y: number): boolean =>
  x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;

/** Compute the tight bounding box enclosing a non-empty list of boxes. */
export const unionBox = (boxes: readonly Box[]): Box | null => {
  if (boxes.length === 0) return null;
  let minX = boxes[0].x;
  let minY = boxes[0].y;
  let maxX = boxes[0].x + boxes[0].w;
  let maxY = boxes[0].y + boxes[0].h;

  for (let i = 1; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.w > maxX) maxX = b.x + b.w;
    if (b.y + b.h > maxY) maxY = b.y + b.h;
  }

  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
};

/** Find the disjoint `Field` containing `(x, y)`, if any. */
export const fieldAt = (
  fields: readonly Field[],
  x: number,
  y: number,
): Field | null => {
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    if (inBox(f.box, x, y)) return f;
  }
  return null;
};

/** Find a normalization/parse `Failure` covering `(x, y)` or on the same line. */
export const failureAt = (
  failures: readonly Failure[],
  x: number,
  y: number,
): Failure | null => {
  for (let i = 0; i < failures.length; i++) {
    const f = failures[i];
    if (inBox(f, x, y)) return f;
  }
  for (let i = 0; i < failures.length; i++) {
    const f = failures[i];
    if (f.y === y) return f;
  }
  return null;
};

/**
 * Project a hovered 0-based `cell` onto its canonical `:hypertext/at` address
 * and resolve that exact address via `:hypertext/paths` (`paths ∘ cursor`).
 */
export const inspectCell = (
  parsed: Result<ParseOutput>,
  cell: CellCoord | null,
  file = 'xy.xy',
): HoverHit | null => {
  if (!cell) return null;

  if (!parsed.ok) {
    return {
      cell,
      field: null,
      address: null,
      match: null,
      failure: failureAt(parsed.failures, cell.x, cell.y),
    };
  }

  const doc = parsed.value;
  const field = fieldAt(doc.fields, cell.x, cell.y);
  if (!field) {
    return {
      cell,
      field: null,
      address: null,
      match: null,
      failure: null,
    };
  }

  const address = cursor(doc, cell.y + 1, cell.x + 1, file);
  const resolved = paths(doc, address, { file });

  return {
    cell,
    field,
    address,
    match: resolved.ok ? resolved.value : null,
    failure: resolved.ok ? null : (resolved.failures[0] ?? null),
  };
};
