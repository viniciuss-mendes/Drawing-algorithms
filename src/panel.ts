import { type Comparison, type Operations, WITH_FRACTIONS } from './compare.ts';
import { create, find, row } from './dom.ts';
import { GUIDES } from './guide.ts';
import type { ShapeKind } from './scene.ts';
import { type Step, short } from './trace.ts';

const code = find('#code');
const body = find('#values');

/** Shows an algorithm, with nothing marked. */
export function showGuide(kind: ShapeKind): void {
  const guide = GUIDES[kind];
  find('#guide-name').textContent = guide.name;
  find('#guide-text').textContent = guide.text;
  code.replaceChildren(
    ...guide.code.split('\n').map(line => create('li', {}, create('span', { textContent: line }))),
  );
}

/** Fills the table of variables. */
export function showValues(steps: readonly Step[]): void {
  const names = Object.keys(steps[0]?.values ?? {});
  find('#values-head').replaceChildren(row('th', ['step', ...names]));
  body.replaceChildren(
    ...steps.map((step, i) => row('td', [i + 1, ...Object.values(step.values).map(short)])),
  );
  body.closest('.table')!.scrollTop = 0;
}

/** Marks a step in the code and in the table. With null, marks nothing. */
export function markStep(steps: readonly Step[], current: number | null): void {
  for (const line of code.children) {
    line.classList.remove('ran');
    line.removeAttribute('aria-current');
    line.querySelector('.note')?.remove();
  }
  body.querySelector('.current')?.classList.remove('current');
  const step = current === null ? undefined : steps[current - 1];
  if (!step) return;

  // A line may run more than once in a step, such as once for each edge of a polygon.
  const notes = new Map<number, string[]>();
  for (const { line, note, taken } of step.trace) {
    const seen = notes.get(line) ?? [];
    if (note !== undefined) seen.push(taken === undefined ? note : `${note}: ${taken ? 'yes' : 'no'}`);
    notes.set(line, seen);
  }
  for (const [line, texts] of notes) {
    const item = code.children[line - 1]!;
    item.classList.add('ran');
    item.setAttribute('aria-current', 'step');
    if (texts.length) item.append(create('span', { className: 'note', textContent: texts.join(', ') }));
  }

  const marked = body.children[current! - 1] as HTMLElement;
  marked.classList.add('current');
  // Scrolls the table only. scrollIntoView would move the whole page too.
  const table = marked.closest<HTMLElement>('.table')!;
  table.scrollTop = marked.offsetTop - table.clientHeight / 2;
}

const OPERATIONS: Record<keyof Operations, string> = {
  additions: 'Sums and subtractions',
  doublings: 'Times 2 or 4',
  multiplications: 'Other multiplications and divisions',
  comparisons: 'Comparisons',
  roundings: 'Roundings',
};

export function showComparison({ first, second, both, onlyFirst, onlySecond }: Comparison): void {
  const names = [GUIDES[first.kind].name, GUIDES[second.kind].name] as const;
  find('#difference').textContent =
    onlyFirst.length + onlySecond.length === 0
      ? `Both light exactly the same ${both.length} pixels.`
      : `${both.length} pixels in common, ${onlyFirst.length} only in the ${names[0]} and ` +
        `${onlySecond.length} only in the ${names[1]}.`;

  const head = row('th', ['', ...names]);
  ['selected', 'accent'].forEach((color, i) => {
    const key = create('span', { className: 'key' });
    key.style.background = `var(--canvas-${color})`;
    head.cells[i + 1]!.prepend(key);
  });
  const line = (name: string, ...cells: (string | number)[]) => {
    const title = create('th', { textContent: name });
    title.scope = 'row';
    return create('tr', {}, title, ...cells.map(cell => create('td', { textContent: String(cell) })));
  };
  const numbers = (kind: ShapeKind) => (WITH_FRACTIONS.has(kind) ? 'fractions' : 'whole');
  find('#operations').replaceChildren(
    create('thead', {}, head),
    create(
      'tbody',
      {},
      line('Numbers', numbers(first.kind), numbers(second.kind)),
      line('Pixels', first.pixels, second.pixels),
      ...(Object.keys(OPERATIONS) as (keyof Operations)[]).map(name =>
        line(OPERATIONS[name], first.operations[name], second.operations[name]),
      ),
    ),
  );
}
