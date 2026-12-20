import { type ClipResult, cohenSutherland, liangBarsky } from './clip.ts';
import { type Area, type Point, areaBetween, distance, pixelAt } from './geometry.ts';
import { Drawing, LIMIT, type Shape, type ShapeKind, stepsOf } from './scene.ts';
import {
  type Mirror,
  type Transform,
  reflection,
  rotation,
  scaling,
  translation,
} from './transform.ts';
import { View } from './view.ts';

type Tool = ShapeKind | 'clip';

const NAMES: Record<ShapeKind, string> = {
  dda: 'DDA line',
  bresenham: 'Bresenham line',
  circle: 'Bresenham circle',
};
const HINTS: Record<Tool, string> = {
  dda: 'Drag from one end of the line to the other.',
  bresenham: 'Drag from one end of the line to the other.',
  circle: 'Drag from the centre to the edge of the circle.',
  clip: 'Drag a window. Only the part of the lines inside it keeps its colour.',
};
const TOO_FAR = `That would go beyond ${LIMIT} pixels from the centre.`;
const PLAY_MILLIS = 60;

function find<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

const drawing = new Drawing();
const canvas = find<HTMLCanvasElement>('#canvas');
const view = new View(canvas);
const slider = find<HTMLInputElement>('#step');
const play = find<HTMLButtonElement>('#play');

let tool: Tool = 'bresenham';
let dragStart: Point | null = null;
let dragEnd: Point | null = null;
/** Steps on display, or null for all of them. */
let steps: number | null = null;
let timer = 0;

function clip(shape: Shape, area: Area): ClipResult {
  const algorithm = find<HTMLInputElement>('[name=clipper]:checked').value;
  // Lines are drawn between whole pixels, so those are what is clipped.
  const ends = [pixelAt(shape.a), pixelAt(shape.b)] as const;
  return (algorithm === 'cohen' ? cohenSutherland : liangBarsky)(...ends, area);
}

function say(message: string): void {
  find('#message').textContent = message;
}

/** Runs a change that may be refused, and shows the finished drawing again. */
function change(action: () => boolean | void): void {
  stop();
  steps = null;
  say(action() === false ? TOO_FAR : '');
  refresh();
}

function refresh(): void {
  const shape = drawing.selected;
  const { scene } = drawing;

  find<HTMLButtonElement>('#undo').disabled = !drawing.canUndo;
  find<HTMLButtonElement>('#remove').disabled = !shape;
  find<HTMLButtonElement>('#clear').disabled = !scene.shapes.length && !scene.clipArea;
  find<HTMLButtonElement>('#remove-clip').disabled = !scene.clipArea;
  for (const control of find('#transformations').querySelectorAll<
    HTMLInputElement | HTMLButtonElement
  >('input, button')) {
    control.disabled = !shape;
  }
  // Stretched on one axis only, a circle would no longer be one.
  const scaleY = find<HTMLInputElement>('#scale [name=y]');
  scaleY.disabled = !shape || shape.kind === 'circle';
  find('#pivot').textContent =
    shape?.kind === 'circle'
      ? 'A circle turns and grows around its centre, the same on both axes.'
      : 'Rotation and scale keep the first point in place.';

  find('#hint').textContent = HINTS[tool];
  listShapes();
  showSteps(shape);
  showClipping(shape);
  paint();
}

function paint(): void {
  const dragging = dragStart && dragEnd;
  view.draw({
    scene: drawing.scene,
    draft: dragging && tool !== 'clip' ? { id: 0, kind: tool, a: dragStart!, b: dragEnd! } : null,
    draftArea: dragging && tool === 'clip' ? areaBetween(dragStart!, dragEnd!) : null,
    steps,
    clip,
  });
}

function listShapes(): void {
  const { shapes, selectedId } = drawing.scene;
  const list = find('#shapes');
  const hadFocus = list.contains(document.activeElement);
  list.replaceChildren(
    ...shapes.map(shape => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = describe(shape);
      button.ariaPressed = String(shape.id === selectedId);
      button.onclick = () => change(() => drawing.select(shape.id));
      const item = document.createElement('li');
      item.append(button);
      return item;
    }),
  );
  if (!shapes.length) list.textContent = 'None yet.';
  if (hadFocus) list.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
}

function describe({ id, kind, a, b }: Shape): string {
  const show = (p: Point) => `(${pixelAt(p).x}, ${pixelAt(p).y})`;
  return kind === 'circle'
    ? `${id}. ${NAMES[kind]}, centre ${show(a)}, radius ${Math.round(distance(a, b))}`
    : `${id}. ${NAMES[kind]}, ${show(a)} to ${show(b)}`;
}

function showSteps(shape: Shape | null): void {
  find('#steps').hidden = !shape;
  find('#steps-empty').hidden = Boolean(shape);
  if (!shape) return;
  const all = stepsOf(shape);
  slider.max = String(all.length);
  slider.value = String(steps ?? all.length);

  const names = Object.keys(all[0]!.values);
  find('#values-head').replaceChildren(row('th', ['step', ...names]));
  find('#values').replaceChildren(
    ...all.map((step, i) =>
      row('td', [i + 1, ...Object.values(step.values).map(v => Number(v.toFixed(2)) + 0)]),
    ),
  );
  markStep();
}

function row(tag: 'th' | 'td', cells: (string | number)[]): HTMLTableRowElement {
  const line = document.createElement('tr');
  for (const cell of cells) {
    const element = document.createElement(tag);
    if (element instanceof HTMLTableCellElement && tag === 'th') element.scope = 'col';
    element.textContent = String(cell);
    line.append(element);
  }
  return line;
}

/** Shows which step is on display, without building the table again. */
function markStep(): void {
  const rows = find('#values').children;
  find('#step-count').textContent = `Step ${steps ?? rows.length} of ${rows.length}`;
  find('#values').querySelector('.current')?.classList.remove('current');
  if (steps === null) return;
  const current = rows[steps - 1];
  if (!(current instanceof HTMLElement)) return;
  current.classList.add('current');
  // Scrolls the table only. scrollIntoView would move the whole page too.
  const table = find('.table');
  table.scrollTop = current.offsetTop - table.clientHeight / 2;
}

function showClipping(shape: Shape | null): void {
  const { clipArea } = drawing.scene;
  const visible = Boolean(clipArea && shape && shape.kind !== 'circle');
  find('#clipping').hidden = !visible;
  if (!visible) return;
  find('#trace').replaceChildren(
    ...clip(shape!, clipArea!).trace.map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }),
  );
}

function showStep(step: number | null): void {
  steps = step;
  slider.value = String(step ?? slider.max);
  markStep();
  paint();
}

function stop(): void {
  clearInterval(timer);
  timer = 0;
  play.textContent = 'Play';
}

play.onclick = () => {
  if (timer) {
    stop();
    return;
  }
  const last = Number(slider.max);
  let step = steps === null || steps >= last ? 0 : steps;
  play.textContent = 'Pause';
  timer = window.setInterval(() => {
    step++;
    showStep(step);
    if (step >= last) stop();
  }, PLAY_MILLIS);
};

slider.oninput = () => {
  stop();
  showStep(Number(slider.value));
};

canvas.onpointerdown = event => {
  if (event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  stop();
  steps = null;
  dragStart = dragEnd = view.pointAt(event);
  refresh();
};

canvas.onpointermove = event => {
  const point = view.pointAt(event);
  find('#position').textContent = `x ${point.x}, y ${point.y}`;
  if (!dragStart) return;
  dragEnd = point;
  paint();
};

canvas.onpointerup = () => {
  if (!dragStart || !dragEnd) return;
  const [a, b] = [dragStart, dragEnd];
  dragStart = dragEnd = null;
  change(() => (tool === 'clip' ? drawing.setClipArea(areaBetween(a, b)) : drawing.add(tool, a, b)));
};

canvas.onpointercancel = () => {
  dragStart = dragEnd = null;
  paint();
};

canvas.onpointerleave = () => {
  find('#position').textContent = '';
};

for (const input of document.querySelectorAll<HTMLInputElement>('[name=tool]')) {
  input.onchange = () => {
    tool = input.value as Tool;
    refresh();
  };
  // A browser may keep the choice from before the page was reloaded.
  if (input.checked) tool = input.value as Tool;
}

for (const input of document.querySelectorAll<HTMLInputElement>('[name=clipper]')) {
  input.onchange = refresh;
}

/** Calls the action with the numbers of the form, instead of sending it. */
function onSubmit(selector: string, action: (number: (name: string) => number) => void): void {
  const form = find<HTMLFormElement>(selector);
  form.onsubmit = event => {
    event.preventDefault();
    action(name => form.querySelector<HTMLInputElement>(`[name=${name}]`)!.valueAsNumber);
  };
}

const transform = (make: (shape: Shape) => Transform) =>
  change(() => drawing.transform(make(drawing.selected!)));

onSubmit('#coordinates', number => {
  const a = { x: number('x1'), y: number('y1') };
  const b = { x: number('x2'), y: number('y2') };
  change(() => (tool === 'clip' ? drawing.setClipArea(areaBetween(a, b)) : drawing.add(tool, a, b)));
});
onSubmit('#translate', number => transform(() => translation(number('x'), number('y'))));
onSubmit('#rotate', number => transform(shape => rotation(number('degrees'), shape.a)));
onSubmit('#scale', number =>
  transform(shape =>
    scaling(number('x'), number(shape.kind === 'circle' ? 'x' : 'y'), shape.a)),
);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-mirror]')) {
  button.onclick = () => transform(() => reflection(button.dataset.mirror as Mirror));
}

find('#undo').onclick = () => change(() => drawing.undo());
find('#remove').onclick = () => change(() => drawing.removeSelected());
find('#clear').onclick = () => change(() => drawing.clear());
find('#remove-clip').onclick = () => change(() => drawing.setClipArea(null));

refresh();
