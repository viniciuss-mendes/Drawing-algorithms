export function find<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

export function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<Pick<HTMLElementTagNameMap[K], 'className' | 'textContent'>> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

/** A row of a table, with headers for columns or with plain cells. */
export function row(tag: 'th' | 'td', cells: readonly (string | number)[]): HTMLTableRowElement {
  return create(
    'tr',
    {},
    ...cells.map(text => {
      const cell = create(tag, { textContent: String(text) });
      if (tag === 'th') cell.setAttribute('scope', 'col');
      return cell;
    }),
  );
}
