/**
 * Spatial lexer slicing a 2D cell grid into bands, gutters, indents, and rails.
 *
 * Implements `./xy/xy.xy:space/lex` (`bands`, `gutters`, `indents`, `rails`).
 */

import type { Band, Box, Field, Grid, GridLine } from '../types';

/** Inclusive-start, exclusive-end horizontal cell column range. */
export interface ColumnSlice {
  readonly startX: number;
  readonly endX: number;
}

/** Contiguous slice of non-empty content lines forming one horizontal band. */
export interface BandSlice {
  readonly band: Band;
  readonly lines: readonly GridLine[];
}

/** Ordered horizontal fields belonging to one logical row inside a band. */
export interface LexRow {
  readonly band: number;
  readonly fields: readonly Field[];
}

/** Complete lexer projection over a normalized grid. */
export interface LexOutput {
  readonly bands: readonly Band[];
  readonly fields: readonly Field[];
  readonly rows: readonly LexRow[];
}

const DIVIDER_CHARS = new Set([
  '-',
  '–',
  '—',
  '=',
  '·',
  '•',
  '~',
  '_',
  '*',
]);

const RULER_TICK_CHARS = new Set(['|', "'", '.', ':']);

// ---------------------------------------------------------------------------
// Off-spec implementation details (per style.xy:typescript/details):
//
// Canonical `.xy` specifications (`xy.xy`, `style.xy`) frame the page with a
// two-line 80-column ruler header and footer:
//   0   4                                   40                                    80
//   |   |   '   '   '   '   '   '   '   '   |   '   '   '   '   '   '   '   '   '  |
// Recognizing the `| ... |` tick bar as a horizontal divider and pairing an
// adjacent `0 4 ... 80` ruler number line at the top/bottom page edge keeps
// source `(x, y)` and `line:col` coordinates 100% intact while preventing the
// decorative page ruler from polluting document keys or merging into row 1.
// ---------------------------------------------------------------------------

/** Check whether a grid line is a `|   |   ' ... |` ruler tick bar. */
const isRulerTickBar = (line: GridLine): boolean => {
  const n = line.cells.length;
  if (n < 4 || line.width < 40) return false;
  if (line.cells[0].ch !== '|' || line.cells[n - 1].ch !== '|') return false;
  for (let i = 0; i < n; i++) {
    if (!RULER_TICK_CHARS.has(line.cells[i].ch)) return false;
  }
  return true;
};

/** Check whether a grid line is a `0   4 ... 80` column-stop ruler legend. */
const isRulerStopLine = (line: GridLine): boolean => {
  if (line.cells.length < 2 || line.width < 40) return false;
  if (line.cells[0].x !== 0 || line.cells[0].ch !== '0') return false;
  const tokens = line.raw.trim().split(/ +/);
  if (tokens.length < 2) return false;
  for (let i = 0; i < tokens.length; i++) {
    if (!/^\d+$/.test(tokens[i])) return false;
  }
  return true;
};

/**
 * Check whether a grid line is a full-width repeated divider line
 * (:space/lex/bands).
 */
export const isDividerLine = (line: GridLine): boolean => {
  const n = line.cells.length;
  if (n === 0) return false;
  if (isRulerTickBar(line)) return true;
  if (n < 4 || line.width < 16) return false;

  const first = line.cells[0].ch;
  if (!DIVIDER_CHARS.has(first)) return false;

  for (let i = 1; i < n; i++) {
    if (line.cells[i].ch !== first) return false;
  }
  return true;
};

/** Compute the tight 0-based bounding box around a non-empty slice of lines. */
const measureLinesBox = (slice: readonly GridLine[]): Box => {
  let minX = Infinity;
  let maxX = 0;

  for (let i = 0; i < slice.length; i++) {
    const cells = slice[i].cells;
    if (cells.length === 0) continue;
    const first = cells[0];
    const last = cells[cells.length - 1];
    if (first.x < minX) minX = first.x;
    const end = last.x + last.width;
    if (end > maxX) maxX = end;
  }

  const startY = slice[0].y;
  const endY = slice[slice.length - 1].y;
  return {
    x: minX === Infinity ? 0 : minX,
    y: startY,
    w: minX === Infinity ? 0 : maxX - minX,
    h: endY - startY + 1,
  };
};

/** Extract visible text within `[startX, endX)` from a grid line's cells. */
const sliceLineCells = (
  line: GridLine,
  startX: number,
  endX: number,
): string => {
  let out = '';
  let cursor = startX;

  for (let i = 0; i < line.cells.length; i++) {
    const cell = line.cells[i];
    if (cell.x < startX) continue;
    if (cell.x >= endX) break;
    if (cell.x > cursor) {
      out += ' '.repeat(cell.x - cursor);
    }
    out += cell.ch;
    cursor = cell.x + cell.width;
  }

  return out.replace(/ +$/, '');
};

/** Build a `Field` from an accumulated vertical slice of grid lines and column bounds. */
const buildField = (
  sliceLines: readonly GridLine[],
  colSlice: ColumnSlice,
  bandIndex: number,
  colIndex: number,
): Field | null => {
  let minX = Infinity;
  let maxX = 0;
  let firstIdx = -1;
  let lastIdx = -1;

  for (let i = 0; i < sliceLines.length; i++) {
    const cells = sliceLines[i].cells;
    for (let j = 0; j < cells.length; j++) {
      const c = cells[j];
      if (c.x < colSlice.startX || c.x >= colSlice.endX) continue;
      if (firstIdx === -1) firstIdx = i;
      lastIdx = i;
      if (c.x < minX) minX = c.x;
      const right = c.x + c.width;
      if (right > maxX) maxX = right;
    }
  }

  if (firstIdx === -1 || lastIdx === -1) return null;

  const activeLines = sliceLines.slice(firstIdx, lastIdx + 1);
  const extracted: string[] = new Array(activeLines.length);
  for (let i = 0; i < activeLines.length; i++) {
    extracted[i] = sliceLineCells(activeLines[i], minX, maxX);
  }

  const firstLine = activeLines[0];
  const lastLine = activeLines[activeLines.length - 1];

  return {
    box: {
      x: minX,
      y: firstLine.y,
      w: maxX - minX,
      h: lastLine.y - firstLine.y + 1,
    },
    span: {
      startLine: firstLine.line,
      endLine: lastLine.line,
    },
    band: bandIndex,
    col: colIndex,
    lines: extracted,
    text: extracted.join('\n'),
  };
};

/**
 * Slice a normalized grid horizontally into bands separated by empty lines or
 * full-width divider lines (:space/lex/bands).
 */
export const bands = (grid: Grid): readonly BandSlice[] => {
  const n = grid.lines.length;
  if (n === 0) return [];

  // Identify optional top/bottom ruler stop lines paired with a tick bar.
  let firstNonEmpty = 0;
  while (firstNonEmpty < n && grid.lines[firstNonEmpty].cells.length === 0) {
    firstNonEmpty++;
  }
  let lastNonEmpty = n - 1;
  while (lastNonEmpty >= 0 && grid.lines[lastNonEmpty].cells.length === 0) {
    lastNonEmpty--;
  }

  const skipTopRuler =
    firstNonEmpty + 1 <= lastNonEmpty &&
    isRulerStopLine(grid.lines[firstNonEmpty]) &&
    isRulerTickBar(grid.lines[firstNonEmpty + 1]);

  const skipBottomRuler =
    lastNonEmpty - 1 >= firstNonEmpty &&
    isRulerStopLine(grid.lines[lastNonEmpty]) &&
    isRulerTickBar(grid.lines[lastNonEmpty - 1]);

  const slices: BandSlice[] = [];
  let buf: GridLine[] = [];

  const flush = (): void => {
    if (buf.length === 0) return;
    const index = slices.length + 1;
    const box = measureLinesBox(buf);
    slices.push({
      band: {
        index,
        box,
        span: {
          startLine: buf[0].line,
          endLine: buf[buf.length - 1].line,
        },
      },
      lines: buf,
    });
    buf = [];
  };

  for (let i = 0; i < n; i++) {
    if (skipTopRuler && (i === firstNonEmpty || i === firstNonEmpty + 1)) {
      flush();
      continue;
    }
    if (skipBottomRuler && (i === lastNonEmpty - 1 || i === lastNonEmpty)) {
      flush();
      continue;
    }

    const line = grid.lines[i];
    if (line.cells.length === 0 || isDividerLine(line)) {
      flush();
      continue;
    }

    buf.push(line);
  }

  flush();
  return slices;
};

/**
 * Split a band into side-by-side column ranges at every vertical gap of at
 * least two empty cells from top to bottom where at least one line has text on
 * both sides (:space/lex/gutters).
 */
export const gutters = (
  bandLines: readonly GridLine[],
): readonly ColumnSlice[] => {
  if (bandLines.length === 0) return [];
  const box = measureLinesBox(bandLines);
  const minX = box.x;
  const maxX = box.x + box.w;
  if (box.w === 0) return [];

  const occupied = new Uint8Array(maxX);
  const lineMin = new Int32Array(bandLines.length);
  const lineMax = new Int32Array(bandLines.length);

  for (let i = 0; i < bandLines.length; i++) {
    const cells = bandLines[i].cells;
    if (cells.length === 0) {
      lineMin[i] = maxX;
      lineMax[i] = -1;
      continue;
    }
    lineMin[i] = cells[0].x;
    const last = cells[cells.length - 1];
    lineMax[i] = last.x + last.width - 1;

    for (let j = 0; j < cells.length; j++) {
      const c = cells[j];
      for (let k = 0; k < c.width; k++) {
        occupied[c.x + k] = 1;
      }
    }
  }

  const slices: ColumnSlice[] = [];
  let colStart = minX;
  let x = minX;

  while (x < maxX) {
    if (occupied[x] === 1) {
      x++;
      continue;
    }

    let gapEnd = x;
    while (gapEnd + 1 < maxX && occupied[gapEnd + 1] === 0) {
      gapEnd++;
    }

    const gapWidth = gapEnd - x + 1;
    if (gapWidth >= 2) {
      let hasBothSides = false;
      for (let i = 0; i < bandLines.length; i++) {
        if (lineMin[i] < x && lineMax[i] > gapEnd) {
          hasBothSides = true;
          break;
        }
      }

      if (hasBothSides) {
        slices.push({ startX: colStart, endX: x });
        colStart = gapEnd + 1;
      }
    }

    x = gapEnd + 1;
  }

  slices.push({ startX: colStart, endX: maxX });
  return slices;
};

/**
 * Slice a single-column band into vertical fields whenever a line's left edge
 * shifts by at least two cells (:space/lex/indents).
 */
export const indents = (
  bandLines: readonly GridLine[],
  colSlice: ColumnSlice,
  bandIndex: number,
): readonly LexRow[] => {
  if (bandLines.length === 0) return [];
  const rows: LexRow[] = [];
  let group: GridLine[] = [bandLines[0]];
  let prevLeft = bandLines[0].cells[0].x;

  const flushGroup = (): void => {
    const field = buildField(group, colSlice, bandIndex, 0);
    if (field) {
      rows.push({ band: bandIndex, fields: [field] });
    }
  };

  for (let i = 1; i < bandLines.length; i++) {
    const line = bandLines[i];
    const left = line.cells[0].x;
    if (Math.abs(left - prevLeft) >= 2) {
      flushGroup();
      group = [line];
    } else {
      group.push(line);
    }
    prevLeft = left;
  }

  flushGroup();
  return rows;
};

/** Check whether a grid line has any visible cell inside a column slice. */
const occupiesColumn = (line: GridLine, col: ColumnSlice): boolean => {
  for (let i = 0; i < line.cells.length; i++) {
    const x = line.cells[i].x;
    if (x >= col.startX && x < col.endX) return true;
    if (x >= col.endX) break;
  }
  return false;
};

/**
 * Slice a multi-column band into horizontal rows of fields wherever a line
 * occupies the first column, wrapping blank-first-column continuation lines
 * into the fields directly above (:space/lex/rails).
 */
export const rails = (
  bandLines: readonly GridLine[],
  columns: readonly ColumnSlice[],
  bandIndex: number,
): readonly LexRow[] => {
  if (bandLines.length === 0 || columns.length === 0) return [];
  const rowGroups: GridLine[][] = [];
  const firstCol = columns[0];

  for (let i = 0; i < bandLines.length; i++) {
    const line = bandLines[i];
    if (occupiesColumn(line, firstCol) || rowGroups.length === 0) {
      rowGroups.push([line]);
    } else {
      rowGroups[rowGroups.length - 1].push(line);
    }
  }

  const rows: LexRow[] = [];
  for (let r = 0; r < rowGroups.length; r++) {
    const linesInRow = rowGroups[r];
    const rowFields: Field[] = [];
    for (let c = 0; c < columns.length; c++) {
      const field = buildField(linesInRow, columns[c], bandIndex, rowFields.length);
      if (field) {
        rowFields.push(field);
      }
    }
    if (rowFields.length > 0) {
      rows.push({ band: bandIndex, fields: rowFields });
    }
  }

  return rows;
};

/**
 * Recursively slice a normalized 2D cell grid into bands, rows, and disjoint
 * `(x, y, w, h)` fields (:space/lex).
 */
export const lex = (grid: Grid): LexOutput => {
  const bandSlices = bands(grid);
  const allBands: Band[] = new Array(bandSlices.length);
  const allFields: Field[] = [];
  const allRows: LexRow[] = [];

  for (let i = 0; i < bandSlices.length; i++) {
    const slice = bandSlices[i];
    allBands[i] = slice.band;
    const cols = gutters(slice.lines);
    const bandRows =
      cols.length <= 1
        ? indents(slice.lines, cols[0] ?? { startX: 0, endX: 0 }, slice.band.index)
        : rails(slice.lines, cols, slice.band.index);

    for (let r = 0; r < bandRows.length; r++) {
      const row = bandRows[r];
      allRows.push(row);
      for (let f = 0; f < row.fields.length; f++) {
        allFields.push(row.fields[f]);
      }
    }
  }

  return {
    bands: allBands,
    fields: allFields,
    rows: allRows,
  };
};
