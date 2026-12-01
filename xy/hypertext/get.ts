/**
 * Payload unwrapping returning only the addressed body or value at `(0, 0)`.
 *
 * Implements `./xy/xy.xy:hypertext/get` (`values`).
 */

import type { Box, FileReader, ParseOutput, PathMatch, Result } from '../types';
import { sliceGridBox } from './node';
import { paths } from './paths';

/** Compute the tight bounding box enclosing a non-empty list of boxes. */
const mergeBoxes = (boxes: readonly Box[]): Box => {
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

/**
 * Unwrap a resolved `PathMatch` to return only its payload flush at `(0, 0)`:
 * the nested body of a parent row, the second column of a two-column leaf row,
 * the cell of a table match, or a single-column leaf itself
 * (:hypertext/get/values).
 */
export const values = (match: PathMatch): string => {
  const { kind, parsed, valueBoxes } = match;
  if (valueBoxes.length === 0) return '';

  if (kind === 'column') {
    return valueBoxes.map((b) => sliceGridBox(parsed.grid, b)).join('\n');
  }

  const bounds = valueBoxes.length === 1 ? valueBoxes[0] : mergeBoxes(valueBoxes);
  return sliceGridBox(parsed.grid, bounds);
};

/**
 * Resolve `:path` and return only its unwrapped value flush at `(0, 0)`
 * (:hypertext/get).
 */
export const get = (
  input: ParseOutput | string | Uint8Array,
  address = '',
  options?: {
    readonly file?: string;
    readonly readFile?: FileReader;
  },
): Result<string> => {
  const resolved = paths(input, address, options);
  if (!resolved.ok) return resolved;
  return { ok: true, value: values(resolved.value) };
};
