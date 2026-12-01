/**
 * The row of documents that are open.
 *
 * The strip sits in the middle of the toolbar, where the name of the document
 * used to be: the name of the document being read is the name of its tab, and
 * the tabs beside it are the other documents that are open.
 */

import { h } from './dom.ts';
import { icon } from './icons.ts';

export interface TabInfo {
  id: string;
  name: string;
}

export interface TabStripOptions {
  /** Brings a document to the front. */
  onSelect(id: string): void;
  /** Puts a document away. */
  onClose(id: string): void;
}

export interface TabStrip {
  element: HTMLElement;
  render(tabs: TabInfo[], activeId: string | null): void;
}

export function createTabStrip(options: TabStripOptions): TabStrip {
  const list = h('div', { class: 'tabs__list' });

  const element = h('div', { class: 'tabs' }, [list]);

  function render(tabs: TabInfo[], activeId: string | null): void {
    list.replaceChildren();

    for (const tab of tabs) {
      const active = tab.id === activeId;

      const name = h('button', {
        type: 'button',
        class: 'tabs__name',
        text: tab.name,
        title: tab.name,
        'aria-current': active ? 'page' : null,
        onclick: () => options.onSelect(tab.id),
      });

      const close = h('button', {
        type: 'button',
        class: 'tabs__close',
        'aria-label': `Close ${tab.name}`,
        title: `Close ${tab.name}`,
        onclick: () => options.onClose(tab.id),
      }, [icon('close', 11)]);

      const entry = h('div', { class: active ? 'tabs__tab is-active' : 'tabs__tab' }, [name, close]);
      list.append(entry);
    }

    element.classList.toggle('is-empty', tabs.length === 0);
  }

  return { element, render };
}
