/**
 * Subtree selection preserving lead key, aligned columns, and nested body.
 *
 * Implements `./xy/xy.xy:hypertext/node` (`subtree`).
 */

import type { Box, FileReader, Grid, ParseOutput, PathMatch, Result } from '../types';
import { paths } from './paths';

/** Slice a rectangular `Box` out of `grid` shifted flush left to column `0`. */
export const sliceGridBox = (grid: Grid, box: Box): string => {
  if (box.w <= 0 || box.h <= 0 || grid.lines.length === 0) return '';
  const endY = Math.min(grid.lines.length, box.y + box.h);
  const out: string[] = [];

  for (let y = box.y; y < endY; y++) {
    const line = grid.lines[y];
    let rowText = '';
    let cursor = box.x;

    for (let i = 0; i < line.cells.length; i++) {
      const cell = line.cells[i];
      if (cell.x < box.x) continue;
      if (cell.x >= box.x + box.w) break;
      if (cell.x > cursor) {
        rowText += ' '.repeat(cell.x - cursor);
      }
      rowText += cell.ch;
      cursor = cell.x + cell.width;
    }

    out.push(rowText.replace(/ +$/, ''));
  }

  return out.join('\n');
};

/**
 * Format a resolved `PathMatch` with its structural frame intact shifted flush
 * to `(0, 0)` (:hypertext/node/subtree).
 */
export const subtree = (match: PathMatch): string => {
  const { kind, parsed, node: targetNode, fields } = match;
  if (kind === 'cell' && fields.length > 0) {
    return sliceGridBox(parsed.grid, fields[0].box);
  }
  if (kind === 'column') {
    return fields.map((f) => sliceGridBox(parsed.grid, f.box)).join('\n');
  }
  return sliceGridBox(parsed.grid, targetNode.box);
};

/**
 * Resolve `:path` and return the intact subtree shifted flush to `(0, 0)`
 * (:hypertext/node).
 */
export const node = (
  input: ParseOutput | string | Uint8Array,
  address = '',
  options?: {
    readonly file?: string;
    readonly readFile?: FileReader;
  },
): Result<string> => {
  const resolved = paths(input, address, options);
  if (!resolved.ok) return resolved;
  return { ok: true, value: subtree(resolved.value) };
};
