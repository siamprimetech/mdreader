/**
 * The documents that are open, and the one being read.
 *
 * A reader that holds more than one document keeps them in a list, and the
 * document being read is the one the list points at. The rules of the list
 * are worked out here, in plain functions, so that they can be read and
 * tested without a window.
 */

export interface Tab {
  id: string;
}

/**
 * The identity of a document.
 *
 * A document on disk is known by its path, so that the same file opened twice
 * is one document. A pasted text has no path, and every paste is a document
 * of its own.
 */
export function tabId(path: string | null, pasted: number): string {
  return path ?? `pasted:${pasted}`;
}

/**
 * Adds a document to the list.
 *
 * A document that is already open is not opened twice: the reader brings it
 * to the front instead.
 */
export function openTab<T extends Tab>(tabs: T[], tab: T): { tabs: T[]; activeId: string } {
  const existing = tabs.find((entry) => entry.id === tab.id);
  if (existing) return { tabs, activeId: existing.id };

  return { tabs: [...tabs, tab], activeId: tab.id };
}

/**
 * Removes a document from the list and says which one is read next.
 *
 * The document that took its place is read next; if it was the last one, the
 * one before it is. A reader with no documents left shows the start screen.
 */
export function closeTab<T extends Tab>(
  tabs: T[],
  activeId: string | null,
  id: string,
): { tabs: T[]; activeId: string | null } {
  const index = tabs.findIndex((entry) => entry.id === id);
  if (index < 0) return { tabs, activeId };

  const rest = tabs.filter((entry) => entry.id !== id);
  if (activeId !== id) return { tabs: rest, activeId };

  const next = rest[Math.min(index, rest.length - 1)];
  return { tabs: rest, activeId: next ? next.id : null };
}

/** The document next to the one being read. */
export function neighbourTab<T extends Tab>(
  tabs: T[],
  activeId: string | null,
  direction: 1 | -1,
): string | null {
  if (tabs.length === 0) return null;

  const index = tabs.findIndex((entry) => entry.id === activeId);
  if (index < 0) return tabs[0]?.id ?? null;

  const next = (index + direction + tabs.length) % tabs.length;
  return tabs[next]?.id ?? null;
}
