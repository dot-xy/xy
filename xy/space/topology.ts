/**
 * Topological tree projection over flat lexer rows and fields.
 *
 * Implements `./xy/xy.xy:space/topology` (`rows`, `nesting`, `tables`).
 */

import type { Box, CutNode, Field, Span } from '../types';
import type { LexOutput, LexRow } from './lex';

/** Intermediate mutable row frame used while assembling indentation nesting. */
export interface RowFrame {
  readonly indent: number;
  readonly band: number;
  readonly fields: readonly Field[];
  readonly leadBox: Box;
  readonly leadSpan: Span;
  readonly children: RowFrame[];
}

/** Merge multiple 0-based cell boxes into their tight enclosing box. */
const unionBoxes = (boxes: readonly Box[]): Box => {
  if (boxes.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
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

/** Merge 1-based spans into their inclusive outer span. */
const unionSpans = (spans: readonly Span[]): Span => {
  if (spans.length === 0) return { startLine: 1, endLine: 1 };
  let startLine = spans[0].startLine;
  let endLine = spans[0].endLine;

  for (let i = 1; i < spans.length; i++) {
    if (spans[i].startLine < startLine) startLine = spans[i].startLine;
    if (spans[i].endLine > endLine) endLine = spans[i].endLine;
  }

  return { startLine, endLine };
};

/**
 * Project horizontally aligned lexer fields into ordered row frames
 * (:space/topology/rows).
 */
export const rows = (lexRows: readonly LexRow[]): readonly RowFrame[] => {
  const out: RowFrame[] = new Array(lexRows.length);

  for (let i = 0; i < lexRows.length; i++) {
    const lr = lexRows[i];
    const fieldBoxes = lr.fields.map((f) => f.box);
    const fieldSpans = lr.fields.map((f) => f.span);
    out[i] = {
      indent: lr.fields[0].box.x,
      band: lr.band,
      fields: lr.fields,
      leadBox: unionBoxes(fieldBoxes),
      leadSpan: unionSpans(fieldSpans),
      children: [],
    };
  }

  return out;
};

/**
 * Nest any row indented at least two cells from a preceding row beneath that
 * parent while consecutive sibling rows maintain that indent
 * (:space/topology/nesting).
 */
export const nesting = (frames: readonly RowFrame[]): readonly RowFrame[] => {
  const top: RowFrame[] = [];
  const stack: RowFrame[] = [];

  for (let i = 0; i < frames.length; i++) {
    const current = frames[i];

    while (
      stack.length > 0 &&
      current.indent < stack[stack.length - 1].indent + 2
    ) {
      stack.pop();
    }

    if (stack.length === 0) {
      top.push(current);
    } else {
      stack[stack.length - 1].children.push(current);
    }

    stack.push(current);
  }

  return top;
};

/** Check whether two sibling leaf rows belong to the same 3+ column table group. */
const sharesTableStops = (a: CutNode, b: CutNode): boolean => {
  if (a.role !== 'row' || b.role !== 'row') return false;
  if (a.children.length > 0 || b.children.length > 0) return false;
  if (a.band !== b.band) return false;
  if (a.fields.length < 3 || a.fields.length !== b.fields.length) return false;

  for (let i = 0; i < a.fields.length; i++) {
    if (a.fields[i].box.x !== b.fields[i].box.x) return false;
  }

  return true;
};

/**
 * Group consecutive sibling rows with three or more aligned columns into
 * `table` cut nodes sharing fixed column stops (:space/topology/tables).
 */
export const tables = (siblings: readonly CutNode[]): readonly CutNode[] => {
  if (siblings.length === 0) return [];
  const out: CutNode[] = [];
  let i = 0;

  while (i < siblings.length) {
    const start = siblings[i];
    if (start.role === 'row' && start.children.length === 0 && start.fields.length >= 3) {
      let j = i + 1;
      while (j < siblings.length && sharesTableStops(start, siblings[j])) {
        j++;
      }

      if (j - i >= 2) {
        const group = siblings.slice(i, j);
        const stops = start.fields.map((f) => f.box.x);
        out.push({
          role: 'table',
          box: unionBoxes(group.map((n) => n.box)),
          span: unionSpans(group.map((n) => n.span)),
          band: start.band,
          fields: [],
          children: group,
          stops,
        });
        i = j;
        continue;
      }
    }

    out.push(start);
    i++;
  }

  return out;
};

/** Materialize a mutable `RowFrame` bottom-up into an immutable `CutNode`. */
const materializeRow = (frame: RowFrame): CutNode => {
  if (frame.children.length === 0) {
    return {
      role: 'row',
      box: frame.leadBox,
      span: frame.leadSpan,
      band: frame.band,
      fields: frame.fields,
      children: [],
    };
  }

  const rawChildren = frame.children.map(materializeRow);
  const groupedChildren = tables(rawChildren);
  const bodyBox = unionBoxes(groupedChildren.map((c) => c.box));
  const bodySpan = unionSpans(groupedChildren.map((c) => c.span));

  const bodyNode: CutNode = {
    role: 'body',
    box: bodyBox,
    span: bodySpan,
    band: groupedChildren[0].band,
    fields: [],
    children: groupedChildren,
  };

  return {
    role: 'row',
    box: unionBoxes([frame.leadBox, bodyBox]),
    span: unionSpans([frame.leadSpan, bodySpan]),
    band: frame.band,
    fields: frame.fields,
    children: [bodyNode],
  };
};

/**
 * Project lexer output into a nested `document` cut tree of rows, bodies, and
 * 3+ column tables (:space/topology).
 */
export const topology = (lexed: LexOutput): CutNode => {
  const rowFrames = rows(lexed.rows);
  const nestedFrames = nesting(rowFrames);
  const topNodes = tables(nestedFrames.map(materializeRow));

  return {
    role: 'document',
    box: unionBoxes(topNodes.map((n) => n.box)),
    span: unionSpans(topNodes.map((n) => n.span)),
    band: 0,
    fields: [],
    children: topNodes,
  };
};
