import { useState } from 'preact/hooks';

const DEFAULT_COLUMNS = 80;

interface CellCoord {
  x: number;
  y: number;
}

interface EditorRulerProps {
  columns?: number;
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
}

function ColumnDots({
  columns,
  position,
  activeCol,
}: {
  columns: number;
  position: 'top' | 'bottom';
  activeCol: number | null;
}) {
  return (
    <div
      class={`editor-ruler-bar editor-ruler-${position}`}
      aria-hidden="true"
    >
      <div class="editor-ruler-corner" />
      <div class="editor-ruler-columns">
        {Array.from({ length: columns }, (_, i) => (
          <span
            key={i}
            class="editor-ruler-col"
            data-col={i + 1}
            data-active={activeCol === i ? '' : undefined}
          >
            <span class="editor-ruler-dot" />
          </span>
        ))}
      </div>
    </div>
  );
}

export function EditorRuler({
  columns = DEFAULT_COLUMNS,
  value,
  onChange,
  ariaLabel = 'Editor',
}: EditorRulerProps) {
  const lineCount = Math.max(1, value.split('\n').length);
  const [hoverCell, setHoverCell] = useState<CellCoord | null>(null);
  const gutterRows = Math.max(lineCount, (hoverCell?.y ?? -1) + 1);

  const handlePointerMove = (e: PointerEvent) => {
    const el = e.currentTarget as HTMLTextAreaElement;
    const rect = el.getBoundingClientRect();
    const cellW = rect.width / columns;
    const cellH = parseFloat(getComputedStyle(el).lineHeight) || 20;

    const x = Math.floor((e.clientX - rect.left + el.scrollLeft) / cellW);
    const y = Math.floor((e.clientY - rect.top + el.scrollTop) / cellH);

    if (x < 0 || x >= columns || y < 0) {
      if (hoverCell !== null) setHoverCell(null);
      return;
    }

    if (!hoverCell || hoverCell.x !== x || hoverCell.y !== y) {
      setHoverCell({ x, y });
    }
  };

  const activeCol = hoverCell?.x ?? null;
  const activeRow = hoverCell?.y ?? null;

  return (
    <div
      class="editor-ruler"
      style={{ '--cols': String(columns) } as Record<string, string>}
    >
      <ColumnDots columns={columns} position="top" activeCol={activeCol} />

      <div class="editor-ruler-middle">
        <div class="editor-ruler-gutter" aria-hidden="true">
          {Array.from({ length: gutterRows }, (_, i) => (
            <div
              key={i}
              class="editor-ruler-line"
              data-active={activeRow === i ? '' : undefined}
            >
              {activeRow === i ? (
                <span class="editor-ruler-active-dot" />
              ) : i < lineCount ? (
                i + 1
              ) : null}
            </div>
          ))}
        </div>

        <textarea
          class="editor-body"
          aria-label={ariaLabel}
          spellcheck={false}
          autocomplete="off"
          autocapitalize="off"
          wrap="off"
          rows={gutterRows}
          value={value}
          onInput={(e) => onChange((e.currentTarget as HTMLTextAreaElement).value)}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverCell(null)}
        />
      </div>

      <ColumnDots columns={columns} position="bottom" activeCol={activeCol} />
    </div>
  );
}
