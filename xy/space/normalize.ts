/**
 * Linear byte-stream normalization into a continuous 2D character grid.
 *
 * Implements `./xy/xy.xy:space/normalize` (`bytes`, `text`, `lines`, `cells`).
 */

import type { Cell, Failure, Grid, GridLine, Result } from '../types';

const decoder = new TextDecoder('utf-8', { fatal: false });

/** Determine whether a Unicode code point is a zero-width combining mark. */
const isCombiningMark = (cp: number): boolean =>
  (cp >= 0x0300 && cp <= 0x036f) ||
  (cp >= 0x1ab0 && cp <= 0x1aff) ||
  (cp >= 0x1dc0 && cp <= 0x1dff) ||
  (cp >= 0x20d0 && cp <= 0x20ff) ||
  (cp >= 0xfe00 && cp <= 0xfe0f) ||
  (cp >= 0xfe20 && cp <= 0xfe2f);

/** Determine whether a Unicode code point occupies two monospaced columns. */
const isWideCodePoint = (cp: number): boolean =>
  (cp >= 0x1100 && cp <= 0x115f) ||
  (cp >= 0x2e80 && cp <= 0x303e) ||
  (cp >= 0x3041 && cp <= 0x33bf) ||
  (cp >= 0x3400 && cp <= 0x4dbf) ||
  (cp >= 0x4e00 && cp <= 0xa4cf) ||
  (cp >= 0xac00 && cp <= 0xd7a3) ||
  (cp >= 0xf900 && cp <= 0xfaff) ||
  (cp >= 0xfe30 && cp <= 0xfe6f) ||
  (cp >= 0xff01 && cp <= 0xff60) ||
  (cp >= 0xffe0 && cp <= 0xffe6) ||
  (cp >= 0x1f300 && cp <= 0x1faff) ||
  (cp >= 0x20000 && cp <= 0x3fffd);

/** Determine whether a Unicode code point is a hidden or non-ASCII space. */
const isHiddenSpace = (cp: number): boolean =>
  cp === 0x00a0 ||
  cp === 0x1680 ||
  (cp >= 0x2000 && cp <= 0x200b) ||
  cp === 0x202f ||
  cp === 0x205f ||
  cp === 0x3000 ||
  cp === 0xfeff;

/** Determine whether a Unicode code point is a disallowed control character. */
const isControlChar = (cp: number): boolean =>
  (cp < 0x20 && cp !== 0x09 && cp !== 0x0a && cp !== 0x0d) ||
  cp === 0x7f ||
  (cp >= 0x80 && cp <= 0x9f) ||
  cp === 0x2028 ||
  cp === 0x2029;

/** Format a code point as `U+XXXX` for clear human diagnostics. */
const hexCode = (cp: number): string =>
  `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * Measure the monospaced cell width (0, 1, or 2) of a Unicode code point
 * (:space/normalize/cells).
 */
export const cellWidth = (codePoint: number): number => {
  if (isCombiningMark(codePoint)) return 0;
  if (isWideCodePoint(codePoint)) return 2;
  return 1;
};

/**
 * Read a byte or string stream as valid text and ignore leading hidden BOM
 * markers so the document begins at the first visible character
 * (:space/normalize/bytes).
 */
export const bytes = (input: string | Uint8Array): string => {
  const decoded = typeof input === 'string' ? input : decoder.decode(input);
  return decoded.charCodeAt(0) === 0xfeff ? decoded.slice(1) : decoded;
};

/**
 * Standardize line endings, split into lines, and trim trailing ASCII spaces
 * from the right edge (:space/normalize/lines).
 *
 * Trailing tabs are intentionally preserved here so `:space/normalize/text`
 * still reports them with exact column coordinates.
 */
export const lines = (stream: string): readonly string[] => {
  if (stream.length === 0) return [];
  const unix = stream.replace(/\r\n?/g, '\n');
  const body = unix.endsWith('\n') ? unix.slice(0, -1) : unix;
  if (body.length === 0) return [''];
  const split = body.split('\n');
  const out: string[] = new Array(split.length);
  for (let i = 0; i < split.length; i++) {
    out[i] = split[i].replace(/ +$/, '');
  }
  return out;
};

/**
 * Validate that lines contain only visible characters and single-width ASCII
 * spaces, rejecting tabs and control characters that warp perceived alignment
 * (:space/normalize/text).
 */
export const text = (
  rawLines: readonly string[],
  file?: string,
): readonly Failure[] => {
  const failures: Failure[] = [];

  for (let y = 0; y < rawLines.length; y++) {
    const raw = rawLines[y];
    let x = 0;

    for (const ch of raw) {
      const cp = ch.codePointAt(0) ?? 0;

      if (cp === 0x20) {
        x += 1;
        continue;
      }

      if (cp === 0x09) {
        failures.push({
          code: 'tab-char',
          rule: ':space/normalize/text',
          message: 'Tab character (\\t) warps column alignment; use spaces.',
          x,
          y,
          w: 1,
          h: 1,
          line: y + 1,
          col: x + 1,
          file,
          snippet: raw,
        });
        x += 1;
        continue;
      }

      if (isHiddenSpace(cp)) {
        failures.push({
          code: 'hidden-space',
          rule: ':space/normalize/text',
          message: `Hidden or non-ASCII space (${hexCode(cp)}) warps column alignment.`,
          x,
          y,
          w: 1,
          h: 1,
          line: y + 1,
          col: x + 1,
          file,
          snippet: raw,
        });
        x += 1;
        continue;
      }

      if (isControlChar(cp)) {
        failures.push({
          code: 'control-char',
          rule: ':space/normalize/text',
          message: `Control character (${hexCode(cp)}) warps column alignment.`,
          x,
          y,
          w: 1,
          h: 1,
          line: y + 1,
          col: x + 1,
          file,
          snippet: raw,
        });
        x += 1;
        continue;
      }

      x += cellWidth(cp);
    }
  }

  return failures;
};

/**
 * Map each normalized line's visible characters to `(x, y)` cells from `(0, 0)`
 * using their monospaced column width (:space/normalize/cells).
 */
export const cells = (cleanLines: readonly string[]): Grid => {
  const gridLines: GridLine[] = new Array(cleanLines.length);
  let maxWidth = 0;

  for (let y = 0; y < cleanLines.length; y++) {
    const raw = cleanLines[y];
    const lineCells: Cell[] = [];
    let x = 0;

    for (const ch of raw) {
      const cp = ch.codePointAt(0) ?? 0;
      if (cp === 0x20) {
        x += 1;
        continue;
      }

      const w = cellWidth(cp);
      if (w === 0) {
        // Attach combining marks to the preceding visible cell when present.
        if (lineCells.length > 0) {
          const prev = lineCells[lineCells.length - 1];
          lineCells[lineCells.length - 1] = {
            x: prev.x,
            y: prev.y,
            ch: prev.ch + ch,
            width: prev.width,
          };
        }
        continue;
      }

      lineCells.push({ x, y, ch, width: w });
      x += w;
    }

    if (x > maxWidth) maxWidth = x;
    gridLines[y] = {
      y,
      line: y + 1,
      raw,
      width: x,
      cells: lineCells,
    };
  }

  return {
    lines: gridLines,
    width: maxWidth,
    height: gridLines.length,
  };
};

/**
 * Normalize a linear byte or text stream into a continuous 2D character grid
 * (:space/normalize).
 */
export const normalize = (
  input: string | Uint8Array,
  file?: string,
): Result<Grid> => {
  const cleanBytes = bytes(input);
  const splitLines = lines(cleanBytes);
  const failures = text(splitLines, file);

  if (failures.length > 0) {
    return { ok: false, failures };
  }

  return { ok: true, value: cells(splitLines) };
};
