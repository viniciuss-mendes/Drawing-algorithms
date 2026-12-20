import type { ClipResult } from './clip.ts';
import type { Area, Point } from './geometry.ts';
import { type Scene, type Shape, stepsOf } from './scene.ts';

/** Pixels from the centre to each edge of the drawing. */
const HALF_WIDTH = 48;
const HALF_HEIGHT = 36;
const CELL = 10;

const COLORS = {
  background: '#ffffff',
  grid: '#e6eaf0',
  axis: '#d3dbe8',
  shape: '#475569',
  selected: '#1d4ed8',
  clipped: '#cbd5e1',
  current: '#ea580c',
  area: '#ea580c',
};

export interface Frame {
  readonly scene: Scene;
  /** The shape being dragged, which is not in the scene yet. */
  readonly draft: Shape | null;
  readonly draftArea: Area | null;
  /** How many steps of the selected shape to show, or null for the finished drawing. */
  readonly steps: number | null;
  readonly clip: (shape: Shape, area: Area) => ClipResult;
}

/** Draws the scene as big pixels on a canvas. */
export class View {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser has no canvas');
    this.#canvas = canvas;
    this.#context = context;
  }

  /** The pixel of the drawing under the pointer, kept inside the edges. */
  pointAt(event: PointerEvent): Point {
    const box = this.#canvas.getBoundingClientRect();
    const column = Math.floor(((event.clientX - box.left) / box.width) * (2 * HALF_WIDTH + 1));
    const row = Math.floor(((event.clientY - box.top) / box.height) * (2 * HALF_HEIGHT + 1));
    return {
      x: clamp(column - HALF_WIDTH, HALF_WIDTH),
      y: clamp(HALF_HEIGHT - row, HALF_HEIGHT),
    };
  }

  draw({ scene, draft, draftArea, steps, clip }: Frame): void {
    this.#drawGrid();
    for (const shape of scene.shapes) {
      const selected = shape.id === scene.selectedId;
      const color = selected ? COLORS.selected : COLORS.shape;
      if (selected && steps !== null) {
        const shown = stepsOf(shape).slice(0, steps);
        for (const step of shown) this.#light(step.pixels, color);
        this.#light(shown.at(-1)?.pixels ?? [], COLORS.current);
      } else if (scene.clipArea && shape.kind !== 'circle') {
        this.#drawShape(shape, COLORS.clipped);
        const { visible } = clip(shape, scene.clipArea);
        if (visible) this.#drawShape({ ...shape, a: visible[0], b: visible[1] }, color);
      } else {
        this.#drawShape(shape, color);
      }
    }
    if (draft) this.#drawShape(draft, COLORS.current);
    const area = draftArea ?? scene.clipArea;
    if (area) this.#outline(area);
  }

  #drawShape(shape: Shape, color: string): void {
    for (const step of stepsOf(shape)) this.#light(step.pixels, color);
  }

  #light(pixels: readonly Point[], color: string): void {
    this.#context.fillStyle = color;
    for (const { x, y } of pixels) {
      const left = (x + HALF_WIDTH) * CELL;
      const top = (HALF_HEIGHT - y) * CELL;
      // The line of the grid stays visible between one pixel and the next.
      this.#context.fillRect(left + 1, top + 1, CELL - 1, CELL - 1);
    }
  }

  #drawGrid(): void {
    const { width, height } = this.#canvas;
    const context = this.#context;
    context.fillStyle = COLORS.background;
    context.fillRect(0, 0, width, height);
    context.fillStyle = COLORS.axis;
    context.fillRect(HALF_WIDTH * CELL, 0, CELL, height);
    context.fillRect(0, HALF_HEIGHT * CELL, width, CELL);
    context.fillStyle = COLORS.grid;
    for (let x = 0; x < width; x += CELL) context.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += CELL) context.fillRect(0, y, width, 1);
  }

  #outline({ min, max }: Area): void {
    this.#context.strokeStyle = COLORS.area;
    this.#context.lineWidth = 3;
    this.#context.strokeRect(
      (min.x + HALF_WIDTH) * CELL,
      (HALF_HEIGHT - max.y) * CELL,
      (max.x - min.x + 1) * CELL,
      (max.y - min.y + 1) * CELL,
    );
  }
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}
