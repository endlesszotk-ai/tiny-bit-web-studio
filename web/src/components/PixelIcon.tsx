interface PixelIconProps {
  name: "close" | "check" | "github";
}

const CLOSE_RECTS: readonly [number, number, number, number][] = [
  [1, 1, 2, 1],
  [7, 1, 2, 1],
  [1, 2, 3, 1],
  [6, 2, 3, 1],
  [2, 3, 6, 1],
  [3, 4, 4, 2],
  [2, 6, 6, 1],
  [1, 7, 3, 1],
  [6, 7, 3, 1],
  [1, 8, 2, 1],
  [7, 8, 2, 1],
];

const CHECK_RECTS: readonly [number, number, number, number][] = [
  [8, 2, 2, 1],
  [7, 3, 2, 1],
  [6, 4, 2, 1],
  [0, 5, 2, 1],
  [5, 5, 2, 1],
  [1, 6, 2, 1],
  [4, 6, 2, 1],
  [2, 7, 3, 1],
  [3, 8, 1, 1],
];

const GITHUB_RECTS: readonly [number, number, number, number][] = [
  [1, 1, 2, 1],
  [7, 1, 2, 1],
  [1, 2, 3, 1],
  [6, 2, 3, 1],
  [1, 3, 8, 1],
  [0, 4, 10, 2],
  [1, 6, 8, 1],
  [2, 7, 6, 1],
  [3, 8, 4, 1],
];

export function PixelIcon({ name }: PixelIconProps) {
  const rects = name === "close" ? CLOSE_RECTS : name === "check" ? CHECK_RECTS : GITHUB_RECTS;
  return (
    <svg
      viewBox="0 0 10 10"
      width="1em"
      height="1em"
      fill="currentColor"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      style={{ display: "inline-block", verticalAlign: "-0.125em" }}
    >
      {rects.map(([x, y, width, height]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} />
      ))}
    </svg>
  );
}
