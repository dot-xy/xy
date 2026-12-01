import type { CellRange } from './types';

export interface GutterProps {
  readonly rows: number;
  readonly lineCount: number;
  readonly activeRow: number | null;
  readonly primaryRange?: CellRange | null;
  readonly secondaryRange?: CellRange | null;
}

/**
 * Render traditional 1-based single-increment line numbers on the left edge,
 * highlighting active cursor row and hovered key/value line spans.
 */
export const Gutter = ({
  rows,
  lineCount,
  activeRow,
  primaryRange,
  secondaryRange,
}: GutterProps) => (
  <div class="editor-gutter" aria-hidden="true">
    {Array.from({ length: rows }, (_, i) => {
      const isActive = activeRow === i;
      const inPrimary =
        primaryRange !== null &&
        primaryRange !== undefined &&
        i >= primaryRange.start &&
        i < primaryRange.end;
      const inSecondary =
        !inPrimary &&
        secondaryRange !== null &&
        secondaryRange !== undefined &&
        i >= secondaryRange.start &&
        i < secondaryRange.end;

      return (
        <div
          key={i}
          class="editor-line"
          data-active={isActive ? '' : undefined}
          data-primary={inPrimary ? '' : undefined}
          data-secondary={inSecondary ? '' : undefined}
        >
          {i < lineCount ? i + 1 : isActive ? i + 1 : null}
        </div>
      );
    })}
  </div>
);
