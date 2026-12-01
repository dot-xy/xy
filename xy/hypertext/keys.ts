/**
 * First-column key and table header inspection at any hierarchy coordinate.
 *
 * Implements `./xy/xy.xy:hypertext/keys` (`listing`).
 */

import type { CutNode, FileReader, ParseOutput, PathMatch, Result } from '../types';
import { hasRowKey, hasTableHeaders, paths, scopeRows } from './paths';

/** Check whether a scope consists of a single headed table group. */
const singleHeadedTable = (node: CutNode): CutNode | null => {
  if (node.role === 'table' && hasTableHeaders(node)) return node;
  if (
    node.role === 'row' &&
    node.children.length === 1 &&
    node.children[0].children.length === 1 &&
    hasTableHeaders(node.children[0].children[0])
  ) {
    return node.children[0].children[0];
  }
  if (
    node.role === 'document' &&
    node.children.length === 1 &&
    hasTableHeaders(node.children[0])
  ) {
    return node.children[0];
  }
  return null;
};

/**
 * Return first-column keys of a document or nested body, or single-line header
 * names of a table group, one per line (:hypertext/keys/listing).
 */
export const listing = (match: PathMatch): readonly string[] => {
  if (match.kind === 'cell' || match.kind === 'column') return [];

  const table = singleHeadedTable(match.node);
  if (table) {
    return table.children[0].fields.map((f) => f.text.trim());
  }

  const rows = scopeRows(match.node);
  const out: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (hasRowKey(r)) {
      out.push(r.fields[0].text.trim());
    }
  }
  return out;
};

/**
 * Resolve `:path` and list its available named keys or table headers one per
 * line (:hypertext/keys).
 */
export const keys = (
  input: ParseOutput | string | Uint8Array,
  address = '',
  options?: {
    readonly file?: string;
    readonly readFile?: FileReader;
  },
): Result<string> => {
  const resolved = paths(input, address, options);
  if (!resolved.ok) return resolved;
  return { ok: true, value: listing(resolved.value).join('\n') };
};
