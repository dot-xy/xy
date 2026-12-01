import { COLUMNS } from './types';

export interface RulerBarProps {
  readonly position: 'top' | 'bottom';
  readonly activeCol: number | null;
  readonly stops?: readonly number[];
}

const DEFAULT_STOPS = [0, 4, 40];

/**
 * Render an 80-column dot ruler bar with column-stop numbers and live hover
 * column readout in the top bar (without field-width span shading or dot boosts).
 */
export const RulerBar = ({ position, activeCol, stops }: RulerBarProps) => {
  const activeStops = stops && stops.length > 0 ? stops : DEFAULT_STOPS;
  const displayNumbers = Array.from(new Set([...DEFAULT_STOPS, ...activeStops])).sort(
    (a, b) => a - b,
  );

  return (
    <>
      {position === 'top' && (
        <div class="editor-grid editor-scale-row" aria-hidden="true">
          <div />
          <div class="editor-scale-track">
            {displayNumbers.map((col) => {
              // Hide static stop number if the live hover number overlaps it.
              if (activeCol !== null && Math.abs(activeCol - col) <= 2) {
                return null;
              }
              const isCanon = col === 0 || col === 4 || col === 40;
              return (
                <span
                  key={col}
                  class={`editor-scale-num ${isCanon ? '' : 'editor-scale-stop'}`}
                  style={{ left: `calc(${col} * var(--cell-w))` }}
                >
                  {col}
                </span>
              );
            })}

            {(activeCol === null || activeCol < 77) && (
              <span class="editor-scale-num" style={{ right: '0ch' }}>
                {COLUMNS}
              </span>
            )}

            {activeCol !== null && (
              <span
                class="editor-scale-num editor-scale-live"
                style={{ left: `calc(${activeCol} * var(--cell-w))` }}
              >
                {activeCol}
              </span>
            )}
          </div>
        </div>
      )}

      <div class="editor-grid editor-bar" aria-hidden="true">
        <div />
        <div class="editor-columns">
          {Array.from({ length: COLUMNS }, (_, i) => (
            <span
              key={i}
              class="editor-col"
              data-active={activeCol === i ? '' : undefined}
            >
              <span class="editor-dot" />
            </span>
          ))}
        </div>
      </div>
    </>
  );
};
