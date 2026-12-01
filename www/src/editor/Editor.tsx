import { useMemo, useState } from 'preact/hooks';
import { parse } from '@dotxy/xy';
import xySpec from '../../../xy.xy?raw';
import { Gutter } from './Gutter';
import { inspectCell, unionBox } from './inspect';
import { Overlay } from './Overlay';
import { RulerBar } from './RulerBar';
import { Stage } from './Stage';
import type { CellCoord, CellRange } from './types';

/**
 * Root monospaced XY editor projecting `@dotxy/xy` `parse`, `at`, and `paths`
 * onto an 80-column ruler, single-increment line gutter, and field overlay.
 */
export const Editor = () => {
  const [value, setValue] = useState(xySpec);
  const [hoverCell, setHoverCell] = useState<CellCoord | null>(null);

  const parsed = useMemo(() => parse(value, 'xy.xy'), [value]);
  const hover = useMemo(
    () => inspectCell(parsed, hoverCell, './xy.xy'),
    [parsed, hoverCell],
  );

  const updateHoverCell = (next: CellCoord | null) => {
    setHoverCell((prev) => {
      if (prev === next) return prev;
      if (prev && next && prev.x === next.x && prev.y === next.y) return prev;
      return next;
    });
  };

  const match = hover?.match ?? null;
  const terminalHop =
    match && match.hops.length > 0 ? match.hops[match.hops.length - 1] : null;
  const valUnion = match ? unionBox(match.valueBoxes) : null;

  const rowPrimary: CellRange | null = terminalHop
    ? { start: terminalHop.keyBox.y, end: terminalHop.keyBox.y + terminalHop.keyBox.h }
    : valUnion
      ? { start: valUnion.y, end: valUnion.y + valUnion.h }
      : null;

  const rowSecondary: CellRange | null =
    terminalHop && valUnion
      ? { start: valUnion.y, end: valUnion.y + valUnion.h }
      : null;

  const colStops = useMemo(() => {
    if (!match) return undefined;
    const stops = new Set<number>();
    for (const hop of match.hops) {
      stops.add(hop.keyBox.x);
      if (hop.linkBox) stops.add(hop.linkBox.x);
    }
    if (match.node.stops) {
      for (const s of match.node.stops) stops.add(s);
    }
    if (valUnion) stops.add(valUnion.x);
    return Array.from(stops);
  }, [match, valUnion]);

  const lineCount = Math.max(1, value.split('\n').length);
  const gutterRows = Math.max(lineCount, (hoverCell?.y ?? -1) + 1);
  const activeCol = hoverCell?.x ?? null;
  const activeRow = hoverCell?.y ?? null;

  return (
    <main class="editor">
      <div class="editor-frame">
        <RulerBar position="top" activeCol={activeCol} stops={colStops} />

        <div class="editor-grid editor-middle">
          <Gutter
            rows={gutterRows}
            lineCount={lineCount}
            activeRow={activeRow}
            primaryRange={rowPrimary}
            secondaryRange={rowSecondary}
          />

          <Stage
            value={value}
            rows={gutterRows}
            overlay={<Overlay parsed={parsed} hover={hover} />}
            onChange={setValue}
            onHoverCell={updateHoverCell}
          />
        </div>

        <RulerBar position="bottom" activeCol={activeCol} />
      </div>
    </main>
  );
};
