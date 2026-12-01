import type { ComponentChildren } from 'preact';
import { CELL_HEIGHT, COLUMNS, type CellCoord } from './types';

export interface StageProps {
  readonly value: string;
  readonly rows: number;
  readonly ariaLabel?: string;
  readonly overlay?: ComponentChildren;
  readonly onChange: (value: string) => void;
  readonly onHoverCell: (cell: CellCoord | null) => void;
}

/**
 * Coordinate stage aligning the `<textarea>` and cell-positioned overlay layers
 * on the exact same `(x * 1ch, y * 20px)` grid origin.
 */
export const Stage = ({
  value,
  rows,
  ariaLabel = 'xy.xy',
  overlay,
  onChange,
  onHoverCell,
}: StageProps) => {
  const trackCell = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLTextAreaElement;
    const rect = el.getBoundingClientRect();
    const cellW = rect.width / COLUMNS;

    const x = Math.floor((e.clientX - rect.left + el.scrollLeft) / cellW);
    const y = Math.floor((e.clientY - rect.top + el.scrollTop) / CELL_HEIGHT);

    if (x < 0 || x >= COLUMNS || y < 0) {
      onHoverCell(null);
      return;
    }

    onHoverCell({ x, y });
  };

  return (
    <div class="editor-stage">
      {overlay && (
        <div class="editor-overlay-layer" aria-hidden="true">
          {overlay}
        </div>
      )}

      <textarea
        class="editor-body"
        aria-label={ariaLabel}
        spellcheck={false}
        autocomplete="off"
        autocapitalize="off"
        wrap="off"
        rows={rows}
        value={value}
        onInput={(e) => onChange((e.currentTarget as HTMLTextAreaElement).value)}
        onPointerMove={trackCell}
        onPointerLeave={() => onHoverCell(null)}
      />
    </div>
  );
};
