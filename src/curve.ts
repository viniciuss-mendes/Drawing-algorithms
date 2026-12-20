import { type Point, type Segment, distance, pixelAt } from './geometry.ts';
import { bresenhamLine } from './raster.ts';
import { Recorder, type Step } from './trace.ts';

/** About how many pixels each straight piece of a curve covers. */
const PIECE = 4;

/**
 * A cubic Bézier curve. De Casteljau's algorithm finds a point of it by cutting the lines between
 * the control points again and again, and short straight lines join one point to the next.
 */
export function bezier(controls: readonly Point[]): Step[] {
  const [p0, p1, p2, p3] = controls.map(pixelAt) as [Point, Point, Point, Point];
  // The curve is never longer than the path through its control points.
  const pieces = Math.max(
    1,
    Math.ceil((distance(p0, p1) + distance(p1, p2) + distance(p2, p3)) / PIECE),
  );
  const record = new Recorder();
  let from = p0;
  let i = 0;
  record.run(1);
  while (record.check(2, i, '<', pieces)) {
    i++;
    const t = i / pieces;
    const a = mix(p0, p1, t);
    const b = mix(p1, p2, t);
    const c = mix(p2, p3, t);
    const d = mix(a, b, t);
    const e = mix(b, c, t);
    const point = mix(d, e, t);
    const to = pixelAt(point);
    record.run(3);
    record.note(4, t);
    record.run(5, 6, 7, 8, 9);
    record.note(10, `(${to.x}, ${to.y})`);
    record.run(11);
    const guides: Segment[] = [[a, b], [b, c], [d, e]];
    record.step({
      pixels: bresenhamLine(from, to).flatMap(step => step.pixels),
      values: { t, x: point.x, y: point.y },
      guides,
    });
    from = to;
    record.run(12);
  }
  return record.finish();
}

/** The point that is t of the way from p to q. */
export function mix(p: Point, q: Point, t: number): Point {
  return { x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) };
}
