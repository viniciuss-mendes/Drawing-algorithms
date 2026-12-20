import { type Point, pixelAt } from './geometry.ts';
import { Recorder, type Step, short } from './trace.ts';

/**
 * Scanline fill. For each row, finds where the edges cross it and lights what is between each pair
 * of crossings, so a polygon that crosses itself gets holes.
 *
 * The lower and left edges belong to the polygon and the upper and right ones do not. This way, two
 * polygons that share an edge neither overlap nor leave a gap.
 */
export function scanlineFill(corners: readonly Point[]): Step[] {
  const points = corners.map(pixelAt);
  const edges = points.map((a, i) => [a, points[(i + 1) % points.length]!] as const);
  const heights = points.map(p => p.y);
  const top = Math.max(...heights);
  const record = new Recorder();
  let y = Math.min(...heights);
  record.note(1, y);
  while (record.check(2, y, '<', top)) {
    const crossings: number[] = [];
    record.run(3);
    for (const [a, b] of edges) {
      record.run(4, 5);
      if (a.y <= y !== b.y <= y) {
        const x = a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y);
        crossings.push(x);
        record.run(6, 7);
      }
    }
    crossings.sort((p, q) => p - q);
    record.note(10, crossings.map(short).join(', '));
    const pixels: Point[] = [];
    for (let i = 0; i < crossings.length; i += 2) {
      const left = Math.ceil(crossings[i]!) + 0;
      const right = Math.ceil(crossings[i + 1]!) + 0;
      record.run(11, 12);
      record.note(13, left < right ? `${left} to ${right - 1}` : 'nothing');
      for (let x = left; x < right; x++) pixels.push({ x, y });
    }
    record.run(11);
    record.step({ pixels, values: { y, crossings: crossings.length, pixels: pixels.length } });
    y++;
    record.run(15);
  }
  return record.finish();
}
