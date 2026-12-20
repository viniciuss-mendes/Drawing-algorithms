import { type Point, pixelAt } from './geometry.ts';
import { Recorder, type Step } from './trace.ts';

// The numbers given to the recorder are lines of the listings in guide.ts. The tests run those
// listings, and fail if they light other pixels or run other lines than the code here.

/**
 * Digital differential analyser. Walks the longer axis one pixel at a time and adds the slope to
 * the other, so it needs fractions and rounding.
 */
export function dda(from: Point, to: Point): Step[] {
  const a = pixelAt(from);
  const b = pixelAt(to);
  const record = new Recorder();
  const { length, stepX, stepY } = slope(a, b);
  record.run(1);
  record.note(2, length);
  record.note(3, stepX);
  record.note(4, stepY);
  record.run(5);
  let i = 0;
  while (record.check(6, i, '<=', length)) {
    // Multiplying instead of adding up keeps the rounding errors from piling up.
    const x = a.x + i * stepX;
    const y = a.y + i * stepY;
    record.note(7, x);
    record.note(8, y);
    const pixel = pixelAt({ x, y });
    record.note(9, `(${pixel.x}, ${pixel.y})`);
    record.step({ pixels: [pixel], values: { x, y } });
    i++;
    record.run(10);
  }
  return record.finish();
}

/** The longer side of a line, and how much each axis changes for each of its pixels. */
function slope(a: Point, b: Point): { length: number; stepX: number; stepY: number } {
  const length = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
  // A line of a single pixel has no direction, and dividing by its length would give NaN.
  return { length, stepX: (b.x - a.x) / (length || 1), stepY: (b.y - a.y) / (length || 1) };
}

/**
 * Bresenham's line. Keeps the distance to the ideal line in an integer, and moves along each axis
 * only when that brings it closer.
 */
export function bresenhamLine(from: Point, to: Point): Step[] {
  let { x, y } = pixelAt(from);
  const end = pixelAt(to);
  const record = new Recorder();
  const dx = Math.abs(end.x - x);
  const dy = Math.abs(end.y - y);
  const directionX = x < end.x ? 1 : -1;
  const directionY = y < end.y ? 1 : -1;
  let error = dx - dy;
  record.note(1, dx);
  record.note(2, dy);
  record.note(3, directionX);
  record.note(4, directionY);
  record.run(5);
  record.note(6, error);
  while (true) {
    record.run(7, 8);
    record.step({ pixels: [{ x, y }], values: { x, y, error } });
    record.run(9);
    if (x === end.x && y === end.y) return record.finish();
    const doubled = 2 * error;
    record.note(10, doubled);
    if (record.check(11, doubled, '>', -dy)) {
      error -= dy;
      x += directionX;
      record.run(12);
    }
    if (record.check(14, doubled, '<', dx)) {
      error += dx;
      y += directionY;
      record.run(15);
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
  const record = new Recorder();
  const { length, stepX, stepY } = slope(a, b);
  record.note(2, length);
  // The listing is for a line that is wider than tall. The others swap x and y.
  record.note(3, steep ? stepY : stepX);
  record.note(4, steep ? stepX : stepY);
  record.run(5);
  let i = 0;
  while (record.check(6, i, '<=', length)) {
    const x = a.x + i * stepX;
    const y = a.y + i * stepY;
    const ideal = steep ? x : y;
    const below = Math.floor(ideal);
    const fraction = ideal - below;
    record.note(7, steep ? y : x);
    record.note(8, ideal);
    record.note(9, below);
    record.note(10, fraction);
    record.note(11, 1 - fraction);
    record.note(12, fraction);
    const near = steep ? { x: below, y } : { x, y: below };
    const far = steep ? { x: below + 1, y } : { x, y: below + 1 };
    record.step({
      ...(fraction === 0
        ? { pixels: [near], strengths: [1] }
        : { pixels: [near, far], strengths: [1 - fraction, fraction] }),
      values: { x, y, fraction },
    });
    i++;
    record.run(13);
  }
  return record.finish();
}

/**
 * Bresenham's circle. Works out one eighth of it, from the top to the diagonal, and mirrors each
 * pixel seven times.
 */
export function bresenhamCircle(centre: Point, radius: number): Step[] {
  const c = pixelAt(centre);
  const record = new Recorder();
  let x = 0;
  let y = Math.round(radius);
  let decision = 3 - 2 * y;
  record.run(1);
  record.note(2, decision);
  while (record.check(3, x, '<=', y)) {
    record.run(4);
    record.step({ pixels: mirrored(c, x, y), values: { x, y, decision } });
    if (record.check(5, decision, '<', 0)) {
      decision += 4 * x + 6;
      record.note(6, decision);
    } else {
      decision += 4 * (x - y) + 10;
      y--;
      record.note(8, decision);
      record.run(9);
    }
    x++;
    record.run(11);
  }
  return record.finish();
}

/**
 * The same idea for an ellipse, in the form given by Alois Zingl. Goes from the left end to the
 * top, and mirrors each pixel three times.
 */
export function bresenhamEllipse(centre: Point, radiusX: number, radiusY: number): Step[] {
  const c = pixelAt(centre);
  const a = Math.round(radiusX);
  const b = Math.round(radiusY);
  const record = new Recorder();
  let x = -a;
  let y = 0;
  let changeX = (1 + 2 * x) * b * b;
  let changeY = a * a;
  let error = changeX + changeY;
  record.run(1);
  record.note(2, changeX);
  record.note(3, changeY);
  record.note(4, error);
  const light = () =>
    record.step({
      pixels: unique([
        { x: c.x - x, y: c.y + y },
        { x: c.x + x, y: c.y + y },
        { x: c.x + x, y: c.y - y },
        { x: c.x - x, y: c.y - y },
      ]),
      values: { x: x + 0, y, error },
    });
  while (record.check(5, x, '<=', 0)) {
    record.run(6);
    light();
    const doubled = 2 * error;
    record.note(7, doubled);
    if (record.check(8, doubled, '>=', changeX)) {
      x++;
      changeX += 2 * b * b;
      error += changeX;
      record.run(9, 10);
    }
    if (record.check(12, doubled, '<=', changeY)) {
      y++;
      changeY += 2 * a * a;
      error += changeY;
      record.run(13, 14);
    }
  }
  // A very thin ellipse gets to the middle before it gets to the top.
  x = 0;
  while (record.check(18, y, '<', b)) {
    y++;
    record.run(19, 20);
    light();
  }
  return record.finish();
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
