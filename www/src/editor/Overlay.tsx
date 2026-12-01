import type { JSX } from 'preact';
import type { Box, Failure, KeyHop, ParseOutput, PathMatch, Result } from '@dotxy/xy';
import type { HoverHit } from './types';

/** Convert a 0-based `Box` into CSS cell-unit inline styles. */
const boxStyle = (box: Box): JSX.CSSProperties => ({
  left: `calc(${box.x} * var(--cell-w))`,
  top: `calc(${box.y} * var(--cell-h))`,
  width: `calc(${box.w} * var(--cell-w))`,
  height: `calc(${box.h} * var(--cell-h))`,
});

/** Render a vertical dotted line in the center of column `x` from `startY` to mid-row `endMidY`. */
const VerticalSegment = ({
  x,
  startY,
  endMidY,
}: {
  readonly x: number;
  readonly startY: number;
  readonly endMidY: number;
}) => {
  const heightRows = endMidY - startY + 0.5;
  if (heightRows <= 0) return null;
  return (
    <div
      class="overlay-box overlay-bridge-v"
      style={{
        left: `calc(${x + 0.5} * var(--cell-w))`,
        top: `calc(${startY} * var(--cell-h))`,
        width: '1px',
        height: `calc(${heightRows} * var(--cell-h))`,
      }}
    />
  );
};

/** Render a horizontal dotted elbow at mid-row `y` from `startX + 0.5ch` to `endX`. */
const HorizontalElbow = ({
  y,
  startX,
  endX,
}: {
  readonly y: number;
  readonly startX: number;
  readonly endX: number;
}) => {
  const widthCols = endX - startX - 0.5;
  if (widthCols <= 0) return null;
  return (
    <div
      class="overlay-box overlay-bridge-branch"
      style={{
        left: `calc(${startX + 0.5} * var(--cell-w))`,
        top: `calc(${y + 0.5} * var(--cell-h))`,
        width: `calc(${widthCols} * var(--cell-w))`,
        height: '1px',
      }}
    />
  );
};

/** Render a horizontal dotted leader across the gutter on row `y` (`key ···· value`). */
const GutterLeader = ({
  y,
  startX,
  endX,
}: {
  readonly y: number;
  readonly startX: number;
  readonly endX: number;
}) => {
  if (endX <= startX) return null;
  return (
    <div
      class="overlay-box overlay-bridge-branch"
      style={{
        left: `calc(${startX} * var(--cell-w))`,
        top: `calc(${y + 0.5} * var(--cell-h))`,
        width: `calc(${endX - startX} * var(--cell-w))`,
        height: '1px',
      }}
    />
  );
};

/** Connect one step box (`from`) to a child/payload box (`to`) via elbow or gutter leader. */
const StepConnector = ({
  from,
  to,
}: {
  readonly from: Box;
  readonly to: Box;
}) => {
  // Same row to the right (`key ···· value`).
  if (from.y === to.y && to.x > from.x + from.w) {
    return <GutterLeader y={from.y} startX={from.x + from.w} endX={to.x} />;
  }

  // Indented child below (`parent └── child` or `key └── body`).
  if (to.y > from.y && to.x >= from.x) {
    return (
      <>
        <VerticalSegment x={from.x} startY={from.y + from.h} endMidY={to.y} />
        {to.x > from.x && (
          <HorizontalElbow y={to.y} startX={from.x} endX={to.x} />
        )}
      </>
    );
  }

  return null;
};

/**
 * Pure visual projection of a resolved `PathMatch` (`paths(doc, at(doc, cursor))`).
 *
 * Depends strictly on `match` (never on which sub-cell of the target was hovered),
 * guaranteeing 1:1 visual isomorphism across keys, values, bodies, and index hops.
 */
const MatchOverlay = ({ match }: { readonly match: PathMatch }) => {
  const { kind, hops, valueBoxes } = match;
  const lastHop: KeyHop | null = hops.length > 0 ? hops[hops.length - 1] : null;
  const firstVal: Box | null = valueBoxes.length > 0 ? valueBoxes[0] : null;

  return (
    <>
      {/* 1. Key hop boxes and step-to-step lineage connectors */}
      {hops.map((hop, idx) => {
        const nextHop = idx + 1 < hops.length ? hops[idx + 1] : null;
        const isTerminalKey = idx === hops.length - 1;

        return (
          <span key={`hop-${idx}`}>
            <div
              class={`overlay-box ${isTerminalKey ? 'overlay-key' : 'overlay-ancestor'}`}
              style={boxStyle(hop.keyBox)}
            />

            {hop.linkBox && (
              <>
                <GutterLeader
                  y={hop.keyBox.y}
                  startX={hop.keyBox.x + hop.keyBox.w}
                  endX={hop.linkBox.x}
                />
                <div
                  class="overlay-box overlay-ancestor"
                  style={boxStyle(hop.linkBox)}
                />
              </>
            )}

            {/* Connect parent key hop -> nested child key hop (skip across symlink jumps) */}
            {nextHop && !hop.linkBox && (
              <StepConnector from={hop.keyBox} to={nextHop.keyBox} />
            )}
          </span>
        );
      })}

      {/* 2. Final key hop -> unwrapped `:get` value box(es) */}
      {lastHop && firstVal && !lastHop.linkBox && (
        kind === 'column' && valueBoxes.length > 1 ? (
          <VerticalSegment
            x={lastHop.keyBox.x}
            startY={lastHop.keyBox.y + lastHop.keyBox.h}
            endMidY={valueBoxes[valueBoxes.length - 1].y}
          />
        ) : (
          <StepConnector from={lastHop.keyBox} to={firstVal} />
        )
      )}

      {/* 3. Unwrapped `:hypertext/get` value payload box(es) */}
      {valueBoxes.map((vbox, idx) => (
        <div
          key={`val-${idx}`}
          class="overlay-box overlay-value"
          style={boxStyle(vbox)}
        />
      ))}
    </>
  );
};

/** Render diagnostic squiggles when normalization fails (e.g. tabs). */
const FailureMarks = ({ failures }: { failures: readonly Failure[] }) => (
  <>
    {failures.map((f, idx) => (
      <div
        key={idx}
        class="overlay-box overlay-failure"
        style={boxStyle({
          x: f.x,
          y: f.y,
          w: Math.max(1, f.w),
          h: Math.max(1, f.h),
        })}
      />
    ))}
  </>
);

export interface OverlayProps {
  readonly parsed: Result<ParseOutput>;
  readonly hover: HoverHit | null;
}

/**
 * Spatial editor overlay rendering `paths(doc, at(doc, cursor))` and failures.
 */
export const Overlay = ({ parsed, hover }: OverlayProps) => (
  <>
    {!parsed.ok && <FailureMarks failures={parsed.failures} />}
    {hover?.match && <MatchOverlay match={hover.match} />}
  </>
);
