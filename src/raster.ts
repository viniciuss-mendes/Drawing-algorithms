import { type Point, pixelAt } from './geometry.ts';

/** What an algorithm did in one turn of its loop: the pixels it lit and its variables. */
export interface Step {
  readonly pixels: readonly Point[];
  readonly values: Readonly<Record<string, number>>;
}

/**
 * Digital differential analyser. Walks the longer axis one pixel at a time and adds the slope to
 * the other, so it needs fractions and rounding.
 */
export function dda(from: Point, to: Point): Step[] {
  const a = pixelAt(from);
  const b = pixelAt(to);
  const length = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  // A line of a single pixel has no direction, and dividing by its length would give NaN.
  const stepX = length === 0 ? 0 : (b.x - a.x) / length;
  const stepY = length === 0 ? 0 : (b.y - a.y) / length;
  const steps: Step[] = [];
  for (let i = 0; i <= length; i++) {
    // Multiplying instead of adding up keeps the rounding errors from piling up.
    const x = a.x + i * stepX;
    const y = a.y + i * stepY;
    steps.push({ pixels: [pixelAt({ x, y })], values: { x, y } });
  }
  return steps;
}

/**
 * Bresenham's line. Keeps the distance to the ideal line in an integer, and moves along each axis
 * only when that brings it closer.
 */
export function bresenhamLine(from: Point, to: Point): Step[] {
  let { x, y } = pixelAt(from);
  const end = pixelAt(to);
  const dx = Math.abs(end.x - x);
  const dy = Math.abs(end.y - y);
  const directionX = x < end.x ? 1 : -1;
  const directionY = y < end.y ? 1 : -1;
  let error = dx - dy;
  const steps: Step[] = [];
  while (true) {
    steps.push({ pixels: [{ x, y }], values: { x, y, error } });
    if (x === end.x && y === end.y) return steps;
    const doubled = 2 * error;
    if (doubled > -dy) {
      error -= dy;
      x += directionX;
    }
    if (doubled < dx) {
      error += dx;
      y += directionY;
    }
  }
}

/**
 * Bresenham's circle. Works out one eighth of it, from the top to the diagonal, and mirrors each
 * pixel seven times.
 */
export function bresenhamCircle(centre: Point, radius: number): Step[] {
  const c = pixelAt(centre);
  let x = 0;
  let y = Math.round(radius);
  let decision = 3 - 2 * y;
  const steps: Step[] = [];
  while (x <= y) {
    steps.push({ pixels: mirrored(c, x, y), values: { x, y, decision } });
    if (decision < 0) {
      decision += 4 * x + 6;
    } else {
      decision += 4 * (x - y) + 10;
      y--;
    }
    x++;
  }
  return steps;
}

/** The same pixel in the eight parts of the circle, without repeating those on the edges. */
function mirrored(c: Point, x: number, y: number): Point[] {
  const pixels = new Map<string, Point>();
  for (const [dx, dy] of [[x, y], [y, x]] as const) {
    for (const signX of [1, -1]) {
      for (const signY of [1, -1]) {
        const pixel = { x: c.x + signX * dx, y: c.y + signY * dy };
        pixels.set(`${pixel.x},${pixel.y}`, pixel);
      }
    }
  }
  return [...pixels.values()];
}
