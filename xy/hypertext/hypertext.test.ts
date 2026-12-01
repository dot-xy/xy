import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { at, get, keys, node, parse, paths, target } from '../index';

const repoRoot = resolve(import.meta.dirname, '../../..');
const xySpec = readFileSync(resolve(repoRoot, 'xy/xy.xy'), 'utf8');
const helloWorld = readFileSync(
  resolve(repoRoot, 'strands/hello-world/hello-world.xy'),
  'utf8',
);
const helloSymlink = readFileSync(
  resolve(repoRoot, 'strands/hello-symlink/hello-symlink.xy'),
  'utf8',
);
const probeTables = readFileSync(
  resolve(repoRoot, 'strands/probe-tables/probe-tables.xy'),
  'utf8',
);
const failIndex = readFileSync(
  resolve(repoRoot, 'strands/fail-index/fail-index.xy'),
  'utf8',
);

describe(':hypertext/paths', () => {
  test('target splits file and :path after drive prefixes', () => {
    expect(target('./xy.xy:space/lex')).toEqual({
      file: './xy.xy',
      path: 'space/lex',
    });
    expect(target('./xy.xy')).toEqual({ file: './xy.xy', path: '' });
    expect(target(':space/lex')).toEqual({ file: '', path: 'space/lex' });
    expect(target('C:\\dir\\spec.xy:cli')).toEqual({
      file: 'C:\\dir\\spec.xy',
      path: 'cli',
    });
  });

  test('keys matches slash-bearing keys without escape characters', () => {
    const res = get(xySpec, './xy.xy:cli/xy-cut-./file-1/2', { file: './xy.xy' });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value).toBe(
        'Slice pure integer band, row, or column\ncoordinates in cut space.',
      );
    }
  });

  test('keys traverses two-column index trees (:model/greeting -> :spec/greeting)', () => {
    const res = get(helloSymlink, ':model/greeting');
    expect(res).toEqual({ ok: true, value: 'Hello, world!' });

    const spaceLex = get(xySpec, ':space/lex/gutters');
    expect(spaceLex.ok).toBe(true);
    if (spaceLex.ok) {
      expect(spaceLex.value.startsWith('A gap of at least two empty cells')).toBe(
        true,
      );
    }

    const closure = get(xySpec, ':expand/expand/recursion');
    expect(closure.ok).toBe(true);
    if (closure.ok) {
      expect(closure.value.startsWith('Recursively apply splice')).toBe(true);
    }
  });

  test('ordinals selects unkeyed prose rows by 1-based #n step', () => {
    const intro = get(xySpec, ':cli/#1');
    expect(intro.ok).toBe(true);
    if (intro.ok) {
      expect(
        intro.value.startsWith('Each command performs one projection'),
      ).toBe(true);
    }
  });

  test('reports unresolved :path steps cleanly on fail-index specimen', () => {
    const missing = get(failIndex, './fail-index.xy:ghost-section', {
      file: './fail-index.xy',
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.failures[0].code).toBe('unresolved-key');
    }
  });
});

describe(':hypertext/get & :hypertext/node', () => {
  test('hello-world :greeting unwraps leaf body and preserves node frame', () => {
    expect(get(helloWorld, ':greeting')).toEqual({
      ok: true,
      value: 'Hello, world!',
    });
    expect(node(helloWorld, ':greeting')).toEqual({
      ok: true,
      value: 'greeting\n\n    Hello, world!',
    });
  });

  test('table queries resolve column headers, row keys, and cells', () => {
    expect(keys(probeTables, ':ledger')).toEqual({
      ok: true,
      value: 'unit\ndomain\nrule\nexpected',
    });
    expect(get(probeTables, ':ledger/lex/rule')).toEqual({
      ok: true,
      value: ':space/lex',
    });
    expect(get(probeTables, ':ledger/domain')).toEqual({
      ok: true,
      value: 'space\nspace\nspace\nspace',
    });
  });
});

describe(':hypertext/at isomorphism', () => {
  test('every field in xy.xy round-trips cleanly through paths(doc, at(doc, cursor))', () => {
    const parsed = parse(xySpec, './xy.xy');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const doc = parsed.value;
    for (const field of doc.fields) {
      const addr = at(doc, { line: field.box.y + 1, col: field.box.x + 1 }, './xy.xy');
      expect(addr.ok).toBe(true);
      if (!addr.ok) continue;

      const resolved = paths(doc, addr.value, { file: './xy.xy' });
      expect(resolved.ok).toBe(true);
    }
  });

  test('key and value cells of a row resolve to the exact same isomorphic PathMatch', () => {
    const parsed = parse(xySpec, './xy.xy');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const doc = parsed.value;

    // Key (`xy cut ./file 1/2` at 20:5) vs Value (`Slice pure...` at 20:41)
    const keyAddr = at(doc, '20:5', './xy.xy');
    const valAddr = at(doc, '20:41', './xy.xy');
    expect(keyAddr).toEqual(valAddr);

    // Single-child parent (`greeting` at 10:1) vs (`Hello, world!` at 12:5) in hello-world.xy
    const hw = parse(helloWorld, './hello-world.xy');
    expect(hw.ok).toBe(true);
    if (hw.ok) {
      expect(at(hw.value, '10:1', './hello-world.xy')).toEqual(
        at(hw.value, '12:5', './hello-world.xy'),
      );
    }

    // `./xy.xy:canon` row under `index` (13:5 vs 13:41) resolves to its own row value, not line 364
    const indexCanonKey = at(doc, '13:5', './xy.xy');
    const indexCanonVal = at(doc, '13:41', './xy.xy');
    expect(indexCanonKey).toEqual({
      ok: true,
      value: './xy.xy:index/./xy.xy:canon',
    });
    expect(indexCanonKey).toEqual(indexCanonVal);
    expect(get(doc, './xy.xy:index/./xy.xy:canon', { file: './xy.xy' })).toEqual({
      ok: true,
      value: 'Self-hosting repository control map.',
    });
  });
});
