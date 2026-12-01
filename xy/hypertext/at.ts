/**
 * Cursor coordinate bridge mapping 1-based `line` or `line:col` back to `:path`.
 *
 * Implements `./xy/xy.xy:hypertext/at` (`cursor`).
 */

import { parse } from '../space/parse';
import type { Box, CutNode, ParseOutput, Result } from '../types';
import { hasRowKey, hasTableHeaders, scopeRows, slugKey } from './paths';

/** Check whether `(x, y)` (or `y` alone when `x === undefined`) falls inside `box`. */
const containsCursor = (box: Box, y: number, x?: number): boolean => {
  if (y < box.y || y >= box.y + box.h) return false;
  if (x === undefined) return true;
  return x >= box.x && x < box.x + box.w;
};

/** Format a file prefix and step list into a canonical `./file:path` string. */
const formatAddress = (file: string, steps: readonly string[]): string => {
  const pathPart = steps.join('/');
  if (!file) return `:${pathPart}`;
  return pathPart.length > 0 ? `${file}:${pathPart}` : file;
};

/**
 * Map a 1-based `line` or `line:col` cell position to the deepest enclosing
 * `./file:path`, falling back to `#n` steps where rows have no keys
 * (:hypertext/at/cursor).
 */
export const cursor = (
  parsed: ParseOutput,
  line: number,
  col?: number,
  file = '',
): string => {
  const y = line - 1;
  const x = col !== undefined ? col - 1 : undefined;
  const steps: string[] = [];

  const walkScope = (scope: CutNode): void => {
    const flatRows = scopeRows(scope);

    for (let i = 0; i < scope.children.length; i++) {
      const child = scope.children[i];
      if (!containsCursor(child.box, y, undefined)) continue;

      if (child.role === 'table') {
        const headed = hasTableHeaders(child);
        for (let rIdx = 0; rIdx < child.children.length; rIdx++) {
          const tRow = child.children[rIdx];
          if (!containsCursor(tRow.box, y, undefined)) continue;

          if (headed && rIdx === 0) {
            // Cursor on header row: address the hovered column header if `x` hits a cell.
            if (x !== undefined) {
              for (let c = 0; c < tRow.fields.length; c++) {
                if (containsCursor(tRow.fields[c].box, y, x)) {
                  steps.push(slugKey(tRow.fields[c].text));
                  return;
                }
              }
            }
            const ord = flatRows.indexOf(tRow) + 1;
            steps.push(`#${ord}`);
            return;
          }

          if (hasRowKey(tRow)) {
            steps.push(slugKey(tRow.fields[0].text));
          } else {
            const ord = flatRows.indexOf(tRow) + 1;
            steps.push(`#${ord}`);
          }

          if (headed && x !== undefined) {
            for (let c = 1; c < tRow.fields.length; c++) {
              if (containsCursor(tRow.fields[c].box, y, x)) {
                steps.push(slugKey(child.children[0].fields[c].text));
                return;
              }
            }
          }
          return;
        }
        return;
      }

      if (child.role === 'row') {
        // When a parent row's entire body is a single unkeyed leaf row (e.g. `greeting -> Hello, world!`),
        // its unwrapped value IS the parent `:key` directly without a redundant `/#1` suffix.
        const isSingleUnkeyedLeafInParent =
          scope.role === 'body' &&
          flatRows.length === 1 &&
          !hasRowKey(child) &&
          child.children.length === 0;

        if (!isSingleUnkeyedLeafInParent) {
          if (hasRowKey(child)) {
            const keySlug = slugKey(child.fields[0].text);
            const childOrd = flatRows.indexOf(child);
            let shadowed = false;
            for (let p = 0; p < childOrd; p++) {
              const prev = flatRows[p];
              if (hasRowKey(prev) && slugKey(prev.fields[0].text) === keySlug) {
                shadowed = true;
                break;
              }
            }
            steps.push(shadowed ? `#${childOrd + 1}` : keySlug);
          } else {
            const ord = flatRows.indexOf(child) + 1;
            steps.push(`#${ord}`);
          }
        }

        if (child.children.length > 0) {
          const body = child.children[0];
          if (containsCursor(body.box, y, undefined)) {
            walkScope(body);
          }
        }
        return;
      }
    }
  };

  walkScope(parsed.root);
  return formatAddress(file, steps);
};

/** Parse a `"line"` or `"line:col"` coordinate string into 1-based integers. */
const parseCursorSpec = (
  spec: string | { readonly line: number; readonly col?: number },
): { readonly line: number; readonly col?: number } | null => {
  if (typeof spec === 'object') {
    return spec.line >= 1 ? spec : null;
  }
  const parts = spec.trim().split(':');
  if (parts.length === 1 && /^\d+$/.test(parts[0])) {
    const line = Number(parts[0]);
    return line >= 1 ? { line } : null;
  }
  if (parts.length === 2 && /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) {
    const line = Number(parts[0]);
    const col = Number(parts[1]);
    return line >= 1 && col >= 1 ? { line, col } : null;
  }
  return null;
};

/**
 * Resolve a 1-based `line` or `line:col` cursor coordinate to its canonical
 * `./file:path` (:hypertext/at).
 */
export const at = (
  input: ParseOutput | string | Uint8Array,
  cursorSpec: string | { readonly line: number; readonly col?: number },
  file = '',
): Result<string> => {
  const coords = parseCursorSpec(cursorSpec);
  if (!coords) {
    return {
      ok: false,
      failures: [
        {
          code: 'invalid-cursor',
          rule: ':hypertext/at/cursor',
          message: `Cursor must be a 1-based 'line' or 'line:col' coordinate.`,
          x: 0,
          y: 0,
          w: 1,
          h: 1,
          line: 1,
          col: 1,
          file: file || undefined,
        },
      ],
    };
  }

  const parsed: Result<ParseOutput> =
    typeof input === 'object' && 'root' in input
      ? { ok: true, value: input }
      : parse(input, file || undefined);

  if (!parsed.ok) return parsed;
  return {
    ok: true,
    value: cursor(parsed.value, coords.line, coords.col, file),
  };
};
