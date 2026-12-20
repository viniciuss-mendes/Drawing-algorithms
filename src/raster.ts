import { type Point, pixelAt } from './geometry.ts';

/** What an algorithm did in one turn of its loop: the pixels it lit and its variables. */
export interface Step {
  readonly pixels: readonly Point[];
  /** How strong each pixel is, from 0 to 1. Without it, all of them are fully lit. */
  readonly strengths?: readonly number[];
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
 * Xiaolin Wu's line. Lights the two pixels around the ideal line, each as strongly as the line is
 * close to it, so the edges look smooth.
 */
export function wuLine(from: Point, to: Point): Step[] {
  const a = pixelAt(from);
  const b = pixelAt(to);
  const steep = Math.abs(b.y - a.y) > Math.abs(b.x - a.x);
  return dda(a, b).map(({ values }) => {
    const { x, y } = values as { x: number; y: number };
    const ideal = steep ? x : y;
    const below = Math.floor(ideal);
    const fraction = ideal - below;
    const near = steep ? { x: below, y } : { x, y: below };
    if (fraction === 0) return { pixels: [near], strengths: [1], values: { x, y, fraction } };
    const far = steep ? { x: below + 1, y } : { x, y: below + 1 };
    return { pixels: [near, far], strengths: [1 - fraction, fraction], values: { x, y, fraction } };
  });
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

/**
 * The same idea for an ellipse, in the form given by Alois Zingl. Goes from the left end to the
 * top, and mirrors each pixel three times.
 */
export function bresenhamEllipse(centre: Point, radiusX: number, radiusY: number): Step[] {
  const c = pixelAt(centre);
  const a = Math.round(radiusX);
  const b = Math.round(radiusY);
  let x = -a;
  let y = 0;
  let changeX = (1 + 2 * x) * b * b;
  let changeY = a * a;
  let error = changeX + changeY;
  const steps: Step[] = [];
  const light = () =>
    steps.push({
      pixels: unique([
        { x: c.x - x, y: c.y + y },
        { x: c.x + x, y: c.y + y },
        { x: c.x + x, y: c.y - y },
        { x: c.x - x, y: c.y - y },
      ]),
      values: { x: x + 0, y, error },
    });
  while (x <= 0) {
    light();
    const doubled = 2 * error;
    if (doubled >= changeX) {
      x++;
      changeX += 2 * b * b;
      error += changeX;
    }
    if (doubled <= changeY) {
      y++;
      changeY += 2 * a * a;
      error += changeY;
    }
  }
  // A very thin ellipse gets to the middle before it gets to the top.
  x = 0;
  while (y < b) {
    y++;
    light();
  }
  return steps;
}

/** The same pixel in the eight parts of the circle, without repeating those on the edges. */
function mirrored(c: Point, x: number, y: number): Point[] {
  const pixels: Point[] = [];
  for (const [dx, dy] of [[x, y], [y, x]] as const) {
    for (const signX of [1, -1]) {
      for (const signY of [1, -1]) {
        pixels.push({ x: c.x + signX * dx, y: c.y + signY * dy });
      }
    }
  }
  return unique(pixels);
}

function unique(pixels: Point[]): Point[] {
  return [...new Map(pixels.map(p => [`${p.x},${p.y}`, p])).values()];
}
