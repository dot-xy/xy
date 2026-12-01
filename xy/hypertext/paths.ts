/**
 * Hypertext path splitting, key/header/ordinal walking, and index traversal.
 *
 * Implements `./xy/xy.xy:hypertext/paths` (`target`, `keys`, `ordinals`, `prose`).
 */

import { parse } from '../space/parse';
import type {
  Box,
  CutNode,
  Failure,
  Field,
  FileReader,
  KeyHop,
  ParseOutput,
  PathMatch,
  Result,
  TargetAddress,
} from '../types';

/** Hyphen-slug a key or query step for case-insensitive matching (:hypertext/paths/keys). */
export const slugKey = (raw: string): string =>
  raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-');

/** Check whether a `row` node carries a named lead key rather than unkeyed prose. */
export const hasRowKey = (row: CutNode): boolean =>
  row.role === 'row' &&
  row.fields.length > 0 &&
  row.fields[0].lines.length === 1 &&
  (row.children.length > 0 || row.fields.length >= 2);

/** Check whether a `table` node's first row consists of single-line column headers. */
export const hasTableHeaders = (table: CutNode): boolean =>
  table.role === 'table' &&
  table.children.length >= 2 &&
  table.children[0].fields.length >= 3 &&
  table.children[0].fields.every((f) => f.lines.length === 1);

/**
 * Split the file path from `:path` after any drive prefix, defaulting to the
 * full document when `:path` is omitted (:hypertext/paths/target).
 */
export const target = (address: string): TargetAddress => {
  const trimmed = address.trim();
  if (trimmed.length === 0) return { file: '', path: '' };

  if (trimmed.startsWith(':')) {
    return { file: '', path: trimmed.slice(1) };
  }

  const startIdx = /^[A-Za-z]:[\\/]/.test(trimmed) ? 2 : 0;
  const colonIdx = trimmed.indexOf(':', startIdx);
  if (colonIdx === -1) {
    return { file: trimmed, path: '' };
  }

  return {
    file: trimmed.slice(0, colonIdx),
    path: trimmed.slice(colonIdx + 1),
  };
};

/**
 * Identify a standalone `:`, `./`, or `../` hypertext reference while leaving
 * paths inside running prose sentences as plain text (:hypertext/paths/prose).
 */
export const prose = (field: Field): string | null => {
  if (field.lines.length !== 1) return null;
  const raw = field.text.trim();
  if (raw.length === 0 || /\s/.test(raw)) return null;
  if (raw.startsWith(':') || raw.startsWith('./') || raw.startsWith('../')) {
    return raw;
  }
  return null;
};

/**
 * Resolve a `#n` step by 1-based or negative integer position into a 0-based
 * index, returning `-1` when not an ordinal or out of bounds
 * (:hypertext/paths/ordinals).
 */
export const ordinals = (step: string, length: number): number => {
  const match = /^#(-?[1-9]\d*)$/.exec(step);
  if (!match || length <= 0) return -1;
  const n = Number(match[1]);
  const idx = n > 0 ? n - 1 : length + n;
  return idx >= 0 && idx < length ? idx : -1;
};

/** Flatten direct child rows inside a `document`, `body`, `table`, or parent `row`. */
export const scopeRows = (scope: CutNode): readonly CutNode[] => {
  if (scope.role === 'document' || scope.role === 'body') {
    const out: CutNode[] = [];
    for (let i = 0; i < scope.children.length; i++) {
      const child = scope.children[i];
      if (child.role === 'row') out.push(child);
      else if (child.role === 'table') out.push(...child.children);
    }
    return out;
  }
  if (scope.role === 'table') return scope.children;
  if (scope.role === 'row' && scope.children.length > 0) {
    return scopeRows(scope.children[0]);
  }
  return [];
};

/** Compute the unwrapped `:hypertext/get` payload boxes for a resolved match. */
const computeValueBoxes = (
  kind: PathMatch['kind'],
  node: CutNode,
  fields: readonly Field[],
): readonly Box[] => {
  if (kind === 'cell' || kind === 'column') {
    return fields.map((f) => f.box);
  }
  if (node.role === 'row') {
    if (node.children.length > 0) return [node.children[0].box];
    if (node.fields.length >= 2) return node.fields.slice(1).map((f) => f.box);
    return node.fields.length === 1 ? [node.fields[0].box] : [node.box];
  }
  return [node.box];
};

/** Resolve a relative `./` or `../` path against `baseFile`. */
const joinRelativeFile = (baseFile: string, rel: string): string => {
  if (!baseFile || !rel.startsWith('.')) return rel;
  const baseParts = baseFile.replace(/\\/g, '/').split('/');
  baseParts.pop();
  const relParts = rel.replace(/\\/g, '/').split('/');
  for (let i = 0; i < relParts.length; i++) {
    const seg = relParts[i];
    if (seg === '' || seg === '.') continue;
    if (seg === '..') baseParts.pop();
    else baseParts.push(seg);
  }
  return baseParts.join('/');
};

interface KeyStepMatch {
  readonly row?: CutNode;
  readonly table?: CutNode;
  readonly colIndex?: number;
  readonly consumed: number;
}

/**
 * Match `/key` steps by longest exact or hyphen-slugged match against
 * first-column keys or single-line first-row table headers (:hypertext/paths/keys).
 */
export const keys = (
  scope: CutNode,
  segments: readonly string[],
  pos: number,
): readonly KeyStepMatch[] => {
  const candidates = scopeRows(scope);
  const matches: KeyStepMatch[] = [];
  const seenRows = new Set<CutNode>();
  const singleTable =
    scope.role === 'table'
      ? scope
      : scope.role === 'row' &&
          scope.children.length === 1 &&
          scope.children[0].children.length === 1 &&
          scope.children[0].children[0].role === 'table'
        ? scope.children[0].children[0]
        : scope.role === 'document' &&
            scope.children.length === 1 &&
            scope.children[0].role === 'table'
          ? scope.children[0]
          : null;

  // Try longest segment span first so keys containing `/` match without escapes.
  for (let end = segments.length; end > pos; end--) {
    const rawCandidate = segments.slice(pos, end).join('/');
    const slugCandidate = slugKey(rawCandidate);
    const consumed = end - pos;

    // 1. Exact first-column key matches.
    for (let i = 0; i < candidates.length; i++) {
      const r = candidates[i];
      if (!hasRowKey(r) || seenRows.has(r)) continue;
      if (r.fields[0].text.trim() === rawCandidate) {
        seenRows.add(r);
        matches.push({ row: r, table: singleTable ?? undefined, consumed });
      }
    }

    // 2. Hyphen-slugged first-column key matches.
    for (let i = 0; i < candidates.length; i++) {
      const r = candidates[i];
      if (!hasRowKey(r) || seenRows.has(r)) continue;
      if (slugKey(r.fields[0].text) === slugCandidate) {
        seenRows.add(r);
        matches.push({ row: r, table: singleTable ?? undefined, consumed });
      }
    }

    // 3. Single-line first-row table header match when addressing a table group.
    if (singleTable && hasTableHeaders(singleTable)) {
      const headerFields = singleTable.children[0].fields;
      for (let c = 0; c < headerFields.length; c++) {
        const hf = headerFields[c];
        if (
          hf.text.trim() === rawCandidate ||
          slugKey(hf.text) === slugCandidate
        ) {
          matches.push({ table: singleTable, colIndex: c, consumed });
        }
      }
    }
  }

  return matches;
};

/** Create a deterministic `:hypertext/paths` resolution failure at `box`. */
const pathFailure = (
  code: string,
  message: string,
  file: string,
  box: Box,
): Result<PathMatch> => ({
  ok: false,
  failures: [
    {
      code,
      rule: ':hypertext/paths',
      message,
      x: box.x,
      y: box.y,
      w: Math.max(1, box.w),
      h: Math.max(1, box.h),
      line: box.y + 1,
      col: box.x + 1,
      file: file || undefined,
    },
  ],
});

/** Check whether a matched two-column leaf row holds an index symlink to traverse. */
const extractIndexTarget = (row: CutNode): string | null => {
  if (row.children.length > 0 || row.fields.length !== 2) return null;
  return prose(row.fields[1]);
};

/**
 * Resolve a `:path` or `./file:path` coordinate across parsed XY documents,
 * walking named keys, table headers, `#n` ordinals, and two-column index trees
 * (:hypertext/paths).
 */
export const paths = (
  input: ParseOutput | string | Uint8Array,
  address: string,
  options?: {
    readonly file?: string;
    readonly readFile?: FileReader;
  },
): Result<PathMatch> => {
  const baseFile = options?.file ?? '';
  const cache = new Map<string, ParseOutput>();

  const loadDoc = (
    docInput: ParseOutput | string | Uint8Array,
    docFile: string,
  ): Result<ParseOutput> => {
    if (typeof docInput === 'object' && 'root' in docInput) {
      if (docFile) cache.set(docFile, docInput);
      return { ok: true, value: docInput };
    }
    const parsed = parse(docInput, docFile || undefined);
    if (parsed.ok && docFile) cache.set(docFile, parsed.value);
    return parsed;
  };

  const initial = loadDoc(input, baseFile);
  if (!initial.ok) return initial;

  const visited = new Set<string>();

  const resolveInDoc = (
    doc: ParseOutput,
    currentFile: string,
    rawPath: string,
    baseTrail: readonly KeyHop[],
  ): Result<PathMatch> => {
    const visitKey = `${currentFile}:${rawPath}`;
    if (visited.has(visitKey)) {
      return pathFailure(
        'path-cycle',
        `Reference cycle detected while resolving ${visitKey}.`,
        currentFile,
        doc.root.box,
      );
    }
    visited.add(visitKey);

    const segments = rawPath
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (segments.length === 0) {
      visited.delete(visitKey);
      return {
        ok: true,
        value: {
          kind: 'document',
          file: currentFile,
          parsed: doc,
          node: doc.root,
          fields: [],
          hops: baseTrail,
          valueBoxes: computeValueBoxes('document', doc.root, []),
        },
      };
    }

    const walkFrom = (
      current: CutNode,
      pos: number,
      trail: readonly KeyHop[],
    ): Result<PathMatch> => {
      if (pos >= segments.length) {
        return {
          ok: true,
          value: {
            kind: 'row',
            file: currentFile,
            parsed: doc,
            node: current,
            fields: current.fields,
            hops: trail,
            valueBoxes: computeValueBoxes('row', current, current.fields),
          },
        };
      }

      const advanceNode = (
        nextNode: CutNode,
        nextPos: number,
        nextTrail: readonly KeyHop[],
      ): Result<PathMatch> => {
        // Traverse two-column index trees when matched (:hypertext/paths/keys).
        const symlink = extractIndexTarget(nextNode);
        if (symlink !== null) {
          const splitRef = target(symlink);
          const remaining = segments.slice(nextPos).join('/');
          const combinedPath = [splitRef.path, remaining]
            .filter((s) => s.length > 0)
            .join('/');

          const targetFile = splitRef.file
            ? joinRelativeFile(currentFile, splitRef.file)
            : currentFile;

          const sameDoc =
            !splitRef.file ||
            targetFile === currentFile ||
            (baseFile !== '' &&
              splitRef.file.replace(/^\.\//, '') ===
                baseFile.replace(/^\.\//, ''));

          const linkedTrail =
            nextTrail.length > 0
              ? [
                  ...nextTrail.slice(0, -1),
                  {
                    ...nextTrail[nextTrail.length - 1],
                    linkBox: nextNode.fields[1].box,
                  },
                ]
              : nextTrail;

          if (sameDoc) {
            return resolveInDoc(doc, currentFile, combinedPath, linkedTrail);
          }

          if (options?.readFile) {
            let nextDoc = cache.get(targetFile);
            if (!nextDoc) {
              const rawContent = options.readFile(targetFile);
              if (rawContent !== undefined) {
                const parsedNext = loadDoc(rawContent, targetFile);
                if (!parsedNext.ok) return parsedNext;
                nextDoc = parsedNext.value;
              }
            }
            if (nextDoc) {
              return resolveInDoc(nextDoc, targetFile, combinedPath, linkedTrail);
            }
          }
        }

        return walkFrom(nextNode, nextPos, nextTrail);
      };

      const seg = segments[pos];
      const candidates = scopeRows(current);

      // 1. Check `#n` ordinal step (:hypertext/paths/ordinals).
      const ordIdx = ordinals(seg, candidates.length);
      if (ordIdx !== -1) {
        const picked = candidates[ordIdx];
        const nextTrail = hasRowKey(picked)
          ? [...trail, { file: currentFile, keyBox: picked.fields[0].box }]
          : trail;
        return advanceNode(picked, pos + 1, nextTrail);
      }

      // 2. Check `/key` or table header candidates (:hypertext/paths/keys).
      const matchedList = keys(current, segments, pos);
      if (matchedList.length === 0) {
        return pathFailure(
          'unresolved-key',
          `Unresolved path step '${seg}' in ${currentFile || 'document'}.`,
          currentFile,
          current.box,
        );
      }

      let lastErr: Result<PathMatch> | null = null;

      for (let m = 0; m < matchedList.length; m++) {
        const matched = matchedList[m];
        const nextPos = pos + matched.consumed;

        // Matched a column header directly on a headed table (`:ledger/rule`).
        if (matched.colIndex !== undefined && matched.table && !matched.row) {
          const tbl = matched.table;
          const colIdx = matched.colIndex;
          const headerField = tbl.children[0].fields[colIdx];
          const colTrail = [
            ...trail,
            { file: currentFile, keyBox: headerField.box },
          ];

          const colFields: Field[] = [];
          for (let r = 1; r < tbl.children.length; r++) {
            const f = tbl.children[r].fields[colIdx];
            if (f) colFields.push(f);
          }

          if (nextPos < segments.length) {
            const nextOrd = ordinals(segments[nextPos], colFields.length);
            if (nextOrd !== -1 && nextPos + 1 === segments.length) {
              const cell = colFields[nextOrd];
              return {
                ok: true,
                value: {
                  kind: 'cell',
                  file: currentFile,
                  parsed: doc,
                  node: tbl.children[nextOrd + 1],
                  fields: [cell],
                  hops: colTrail,
                  valueBoxes: [cell.box],
                },
              };
            }
            continue;
          }

          return {
            ok: true,
            value: {
              kind: 'column',
              file: currentFile,
              parsed: doc,
              node: tbl,
              fields: colFields,
              hops: colTrail,
              valueBoxes: computeValueBoxes('column', tbl, colFields),
            },
          };
        }

        if (matched.row) {
          const rowNode = matched.row;
          const rowTrail = [
            ...trail,
            { file: currentFile, keyBox: rowNode.fields[0].box },
          ];

          // Check headed table cell lookup (`:ledger/lex/rule`).
          if (
            matched.table &&
            hasTableHeaders(matched.table) &&
            nextPos < segments.length
          ) {
            const headerFields = matched.table.children[0].fields;
            const colStep = segments[nextPos];
            const colSlug = slugKey(colStep);
            let colIdx = -1;
            for (let c = 0; c < headerFields.length; c++) {
              if (
                headerFields[c].text.trim() === colStep ||
                slugKey(headerFields[c].text) === colSlug
              ) {
                colIdx = c;
                break;
              }
            }
            if (
              colIdx !== -1 &&
              rowNode.fields[colIdx] &&
              nextPos + 1 === segments.length
            ) {
              const cell = rowNode.fields[colIdx];
              return {
                ok: true,
                value: {
                  kind: 'cell',
                  file: currentFile,
                  parsed: doc,
                  node: rowNode,
                  fields: [cell],
                  hops: rowTrail,
                  valueBoxes: [cell.box],
                },
              };
            }
          }

          const attempt = advanceNode(rowNode, nextPos, rowTrail);
          if (attempt.ok) return attempt;
          lastErr = attempt;
        }
      }

      return (
        lastErr ??
        pathFailure(
          'unresolved-key',
          `Unresolved path step '${seg}' in ${currentFile || 'document'}.`,
          currentFile,
          current.box,
        )
      );
    };

    const outcome = walkFrom(doc.root, 0, baseTrail);
    visited.delete(visitKey);
    return outcome;
  };

  const addr = target(address);
  return resolveInDoc(initial.value, baseFile || addr.file, addr.path, []);
};
