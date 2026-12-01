/**
 * The window that holds the information about a document.
 *
 * A markdown file often begins with a block of metadata: a title, a date, a
 * list of tags. The reader keeps it out of the text and shows it here, where
 * it can be read at a glance without spoiling the page, together with the
 * plain facts of the document itself.
 */

import {
  formatDate,
  isPlainValue,
  type FrontmatterField,
  type FrontmatterValue,
} from '../core/frontmatter.ts';
import { h } from './dom.ts';
import { icon } from './icons.ts';

export interface MetadataDetails {
  /** The metadata at the head of the file. */
  fields: FrontmatterField[];
  /** The name of the document, as it was opened. */
  name: string;
  /** The folder the document lives in, when it lives on disk. */
  folder: string | null;
  words: number;
  minutes: number;
  headings: number;
  /** When the document was opened, in milliseconds since the epoch. */
  openedAt: number | null;
}

export interface MetadataModal {
  element: HTMLElement;
  open(details: MetadataDetails): void;
  close(): void;
  readonly isOpen: boolean;
}

/** Turns a value into the text the window shows. */
function valueText(value: FrontmatterValue): string {
  if (value === null) return '—';
  if (value instanceof Date) return formatDate(value);
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) return value.map(valueText).join(' · ');
  return Object.entries(value)
    .map(([key, item]) => `${key}: ${valueText(item)}`)
    .join(' · ');
}

/**
 * Builds the value of a field.
 *
 * A list of plain values reads as one line, separated by a middot. A list of
 * groups has a name of its own for every entry, so it reads as a list.
 */
function renderValue(value: FrontmatterValue): Node {
  if (isPlainValue(value)) return document.createTextNode(valueText(value));

  const list = document.createElement('ul');
  list.className = 'metadata__list';

  if (Array.isArray(value)) {
    if (value.every((item) => isPlainValue(item))) {
      return document.createTextNode(value.map(valueText).join(' · '));
    }

    for (const item of value) {
      const entry = document.createElement('li');
      entry.append(renderValue(item));
      list.append(entry);
    }

    return list;
  }

  for (const [key, item] of Object.entries(value)) {
    const entry = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'metadata__subkey';
    name.textContent = key;
    entry.append(name, document.createTextNode(': '), renderValue(item));
    list.append(entry);
  }

  return list;
}

/** The moment a document was opened, in words. */
function openedText(openedAt: number | null): string {
  if (openedAt === null) return '—';

  const date = new Date(openedAt);
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** A row of the list: a name and its value. */
function row(name: string, value: Node, code = false): HTMLElement {
  const entry = h('div', { class: 'metadata__row' });

  const key = h('dt', { class: 'metadata__key', text: name });
  const content = h('dd', { class: code ? 'metadata__value metadata__value--code' : 'metadata__value' });
  content.append(value);

  entry.append(key, content);
  return entry;
}

export function createMetadataModal(): MetadataModal {
  const metadataList = h('dl', { class: 'metadata__list' });
  const documentList = h('dl', { class: 'metadata__list' });

  const body = h('div', { class: 'metadata__body' }, [
    h('section', { class: 'metadata__group' }, [
      h('h3', { class: 'metadata__group-title', text: 'At the head of the file' }),
      metadataList,
    ]),
    h('section', { class: 'metadata__group' }, [
      h('h3', { class: 'metadata__group-title', text: 'The document' }),
      documentList,
    ]),
  ]);

  const closeButton = h('button', {
    type: 'button',
    class: 'icon-button metadata__close',
    'aria-label': 'Close',
    title: 'Close',
  }, [icon('close')]);

  const card = h('div', {
    class: 'metadata__card',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'metadata-title',
  }, [
    closeButton,
    h('div', { class: 'metadata__scroll' }, [
      h('header', { class: 'metadata__head' }, [
        h('span', { class: 'metadata__mark' }, [icon('info', 18)]),
        h('div', { class: 'metadata__headings' }, [
          h('h2', { class: 'metadata__title', id: 'metadata-title', text: 'Document information' }),
          h('p', {
            class: 'metadata__note',
            text: 'What the file says, and what the reader knows.',
          }),
        ]),
      ]),
      body,
    ]),
  ]);

  const scrim = h('div', { class: 'metadata__scrim', hidden: true });
  const element = h('div', { class: 'metadata', hidden: true }, [scrim, card]);

  function close(): void {
    element.hidden = true;
    scrim.hidden = true;
  }

  closeButton.addEventListener('click', close);
  scrim.addEventListener('click', close);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !element.hidden) {
      event.preventDefault();
      close();
    }
  });

  function open(details: MetadataDetails): void {
    metadataList.replaceChildren();
    documentList.replaceChildren();

    for (const field of details.fields) {
      metadataList.append(row(field.key, renderValue(field.value)));
    }

    documentList.append(row('File', document.createTextNode(details.name)));
    if (details.folder) {
      documentList.append(row('Folder', document.createTextNode(details.folder), true));
    }
    documentList.append(row('Words', document.createTextNode(details.words.toLocaleString())));
    documentList.append(row('Reading time', document.createTextNode(`${details.minutes} min`)));
    documentList.append(row('Headings', document.createTextNode(String(details.headings))));
    documentList.append(row('Opened', document.createTextNode(openedText(details.openedAt))));

    element.hidden = false;
    scrim.hidden = false;
    closeButton.focus();
  }

  return {
    element,
    open,
    close,
    get isOpen(): boolean {
      return !element.hidden;
    },
  };
}
