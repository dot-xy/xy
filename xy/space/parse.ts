/**
 * Complete spatial layout parser emitting valid XY topology text and bounds.
 *
 * Implements `./xy/xy.xy:space/parse` (`bounds`, `roles`).
 */

import type { Band, Box, CutNode, Field, ParseOutput, Result, Span } from '../types';
import { lex } from './lex';
import { normalize } from './normalize';
import { topology } from './topology';

const MAX_WIDTH = 80;

/**
 * Format 0-based `(x, y, w, h)` cell bounds and 1-based `start..end` line span
 * (:space/parse/bounds).
 */
export const bounds = (box: Box, span: Span): string =>
  `(${box.x}, ${box.y}, ${box.w}, ${box.h})  ${span.startLine}..${span.endLine}`;

/** Fit a single-line preview string into the remaining 80-column budget. */
const fitPreview = (prefix: string, raw: string): string => {
  const clean = raw.replace(/\n+/g, ' ').trim();
  if (clean.length === 0) return prefix;
  const budget = MAX_WIDTH - prefix.length - 2;
  if (budget <= 1) return prefix;
  const clipped =
    clean.length <= budget ? clean : `${clean.slice(0, budget - 1)}…`;
  return `${prefix}  ${clipped}`;
};

/** Format one aligned XY topology line at the given 4-space tree depth. */
const formatNodeLine = (
  depth: number,
  label: string,
  box: Box,
  span: Span,
  preview?: string,
): string => {
  const indent = '    '.repeat(depth);
  const head = `${indent}${label}`;
  const coords = bounds(box, span);
  const stop = Math.max(head.length + 2, 24 + depth * 4);
  const base = `${head}${' '.repeat(stop - head.length)}${coords}`;
  if (base.length > MAX_WIDTH) {
    // Fall back to compact two-space gutter on deeply nested nodes.
    return fitPreview(`${head}  ${coords}`, preview ?? '');
  }
  return preview ? fitPreview(base, preview) : base;
};

/** Walk a `CutNode` subtree and append formatted XY lines for roles and fields. */
const walkRoles = (node: CutNode, depth: number, out: string[]): void => {
  if (node.role === 'document') {
    out.push(formatNodeLine(depth, 'document', node.box, node.span));
    for (let i = 0; i < node.children.length; i++) {
      walkRoles(node.children[i], depth + 1, out);
    }
    return;
  }

  if (node.role === 'table') {
    const stopsText = node.stops ? `stops [${node.stops.join(', ')}]` : '';
    out.push(formatNodeLine(depth, 'table', node.box, node.span, stopsText));
    for (let i = 0; i < node.children.length; i++) {
      walkRoles(node.children[i], depth + 1, out);
    }
    return;
  }

  if (node.role === 'body') {
    out.push(formatNodeLine(depth, 'body', node.box, node.span));
    for (let i = 0; i < node.children.length; i++) {
      walkRoles(node.children[i], depth + 1, out);
    }
    return;
  }

  // role === 'row'
  const leadPreview = node.fields.map((f: Field) => f.lines[0] ?? '').join(' | ');
  out.push(formatNodeLine(depth, 'row', node.box, node.span, leadPreview));

  if (node.fields.length > 1) {
    for (let i = 0; i < node.fields.length; i++) {
      const f = node.fields[i];
      out.push(formatNodeLine(depth + 1, 'field', f.box, f.span, f.lines[0] ?? ''));
    }
  }

  for (let i = 0; i < node.children.length; i++) {
    walkRoles(node.children[i], depth + 1, out);
  }
};

/**
 * Label and format every structural cut (`document`, `row`, `body`, `table`),
 * band, and field strictly from geometry as valid XY data (:space/parse/roles).
 */
export const roles = (
  root: CutNode,
  bandList: readonly Band[],
): string => {
  const out: string[] = [];
  walkRoles(root, 0, out);

  if (bandList.length > 0) {
    out.push('');
    out.push('bands');
    out.push('');
    for (let i = 0; i < bandList.length; i++) {
      const b = bandList[i];
      out.push(formatNodeLine(1, `#${b.index}`, b.box, b.span));
    }
  }

  return out.join('\n');
};

/**
 * Parse a byte or text stream into its normalized cell grid, bands, disjoint
 * fields, topological cut tree, and valid XY summary text (:space/parse).
 */
export const parse = (
  input: string | Uint8Array,
  file?: string,
): Result<ParseOutput> => {
  const norm = normalize(input, file);
  if (!norm.ok) return norm;

  const grid = norm.value;
  const lexed = lex(grid);
  const root = topology(lexed);
  const summary = roles(root, lexed.bands);

  return {
    ok: true,
    value: {
      grid,
      bands: lexed.bands,
      fields: lexed.fields,
      root,
      text: summary,
    },
  };
};
