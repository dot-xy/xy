/**
 * Public zero-I/O `@dotxy/xy` package entrypoint (`./xy.xy:api`, `./xy.xy:space`, `./xy.xy:hypertext`).
 */

export {
  formatFailure,
  visualizeLine,
  type Band,
  type Box,
  type Cell,
  type CutNode,
  type CutRole,
  type Failure,
  type Field,
  type FileReader,
  type Grid,
  type GridLine,
  type KeyHop,
  type ParseOutput,
  type PathMatch,
  type Result,
  type Span,
  type TargetAddress,
} from './types';

export {
  bytes,
  cellWidth,
  cells,
  lines,
  normalize,
  text,
} from './space/normalize';

export {
  bands,
  gutters,
  indents,
  isDividerLine,
  lex,
  rails,
  type BandSlice,
  type ColumnSlice,
  type LexOutput,
  type LexRow,
} from './space/lex';

export {
  nesting,
  rows,
  tables,
  topology,
  type RowFrame,
} from './space/topology';

export { bounds, parse, roles } from './space/parse';

export {
  hasRowKey,
  hasTableHeaders,
  keys as matchKeys,
  ordinals,
  paths,
  prose,
  scopeRows,
  slugKey,
  target,
} from './hypertext/paths';

export { node, sliceGridBox, subtree } from './hypertext/node';

export { get, values } from './hypertext/get';

export { keys, listing } from './hypertext/keys';

export { at, cursor } from './hypertext/at';
