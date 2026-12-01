/**
 * Isomorphic zero-I/O spatial types and deterministic failure geometry
 * across `./xy.xy:space` and `./xy.xy:hypertext`.
 */

/** Single visible character mapped onto the 0-based 2D grid (:space/normalize/cells). */
export interface Cell {
  readonly x: number;
  readonly y: number;
  readonly ch: string;
  readonly width: number;
}

/** 0-based (x, y, w, h) rectangular cell bounds (:space/parse/bounds). */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** 1-based inclusive source line span (:space/parse/bounds). */
export interface Span {
  readonly startLine: number;
  readonly endLine: number;
}

/** Single normalized line in the 2D character grid (:space/normalize/lines). */
export interface GridLine {
  readonly y: number;
  readonly line: number;
  readonly raw: string;
  readonly width: number;
  readonly cells: readonly Cell[];
}

/** Continuous 2D character grid produced by normalization (:space/normalize). */
export interface Grid {
  readonly lines: readonly GridLine[];
  readonly width: number;
  readonly height: number;
}

/** Horizontal slice bounded by empty lines or full-width dividers (:space/lex/bands). */
export interface Band {
  readonly index: number;
  readonly box: Box;
  readonly span: Span;
}

/** Disjoint rectangular text region produced by lexing (:space/lex). */
export interface Field {
  readonly box: Box;
  readonly span: Span;
  readonly band: number;
  readonly col: number;
  readonly lines: readonly string[];
  readonly text: string;
}

/** Geometric structural role assigned to each cut node (:space/parse/roles). */
export type CutRole = 'document' | 'row' | 'body' | 'table';

/** Nested integer cut tree node (:space/topology, :space/parse). */
export interface CutNode {
  readonly role: CutRole;
  readonly box: Box;
  readonly span: Span;
  readonly band: number;
  readonly fields: readonly Field[];
  readonly children: readonly CutNode[];
  readonly stops?: readonly number[];
}

/** Complete spatial structure emitted by :space/parse. */
export interface ParseOutput {
  readonly grid: Grid;
  readonly bands: readonly Band[];
  readonly fields: readonly Field[];
  readonly root: CutNode;
  readonly text: string;
}

/** Split file and `:path` coordinate (:hypertext/paths/target). */
export interface TargetAddress {
  readonly file: string;
  readonly path: string;
}

/** Single key or index hop recorded while resolving a `:hypertext/paths` query. */
export interface KeyHop {
  readonly file: string;
  readonly keyBox: Box;
  readonly linkBox?: Box;
}

/** Resolved spatial target produced by `:hypertext/paths`. */
export interface PathMatch {
  readonly kind: 'document' | 'row' | 'column' | 'cell';
  readonly file: string;
  readonly parsed: ParseOutput;
  readonly node: CutNode;
  readonly fields: readonly Field[];
  readonly hops: readonly KeyHop[];
  readonly valueBoxes: readonly Box[];
}

/** Spatial failure coordinate and diagnostic record (:lab/error-geometry). */
export interface Failure {
  readonly code: string;
  readonly rule: string;
  readonly message: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly line: number;
  readonly col: number;
  readonly file?: string;
  readonly snippet?: string;
}

/** Zero-exception discriminated result union (:lab/contracts). */
export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly failures: readonly Failure[] };

/** Virtual zero-I/O file lookup callback across CLI disk and browser memory (:lab/contracts). */
export type FileReader = (path: string) => string | undefined;

const VALUE_STOP = 40;
const MAX_COLS = 80;

/** Escape invisible control bytes so snippets print safely on one monospaced line. */
export const visualizeLine = (raw: string): string => {
  let out = '';
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    if (ch === '\t') {
      out += '\\t';
    } else if (code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f)) {
      out += `\\x${code.toString(16).padStart(2, '0')}`;
    } else {
      out += ch;
    }
  }
  return out;
};

/** Clamp a single-line value so formatted XY diagnostic rows stay within 80 cells. */
const clampValue = (value: string, stop: number): string => {
  const budget = MAX_COLS - stop;
  if (value.length <= budget) return value;
  return `${value.slice(0, Math.max(1, budget - 1))}…`;
};

/** Format a two-column XY property row indented at column 4 with value at column 40. */
const formatRow = (key: string, value: string): string => {
  const prefix = `    ${key}`;
  const gap = Math.max(2, VALUE_STOP - prefix.length);
  return `${prefix}${' '.repeat(gap)}${clampValue(value, prefix.length + gap)}`;
};

/**
 * Render deterministic XY plaintext failure geometry (:lab/error-geometry).
 *
 * Emits a valid two-column XY block suitable for CLI stderr and the web
 * sandbox terminal pane, with exact `file:line:col` and 0-based `(x, y, w, h)`.
 */
export const formatFailure = (f: Failure): string => {
  const loc = f.file ? `${f.file}:${f.line}:${f.col}` : `${f.line}:${f.col}`;
  const headGap = Math.max(2, VALUE_STOP - 'failure'.length);
  const rows = [
    `failure${' '.repeat(headGap)}${clampValue(loc, VALUE_STOP)}`,
    formatRow('rule', f.rule),
    formatRow('code', f.code),
    formatRow('bounds', `(${f.x}, ${f.y}, ${f.w}, ${f.h})`),
    formatRow('message', f.message),
  ];

  if (f.snippet !== undefined) {
    rows.push(formatRow('source', visualizeLine(f.snippet)));
  }

  return rows.join('\n');
};
