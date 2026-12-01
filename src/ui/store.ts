/**
 * The reader's shared state.
 *
 * One store holds everything the panels need to know about, and changes are
 * announced as named events. Panels subscribe to the events they care about,
 * which keeps the flow of information one-directional and easy to follow.
 */

import type { ReaderSettings } from '../core/settings.ts';
import { getSettings } from '../core/settings-store.ts';
import type { RenderedDocument } from '../core/markdown.ts';
import type { ReaderDocument } from '../platform/documents.ts';
import type { RecentFile } from '../platform/recents.ts';

export interface PanelState {
  outline: boolean;
  settings: boolean;
  search: boolean;
}

export interface SearchState {
  query: string;
  hits: HTMLElement[];
  index: number;
}

/** A document that is open, with the rendering of it. */
export interface OpenDocument {
  id: string;
  document: ReaderDocument;
  rendered: RenderedDocument;
}

export interface AppState {
  /** Every document that is open, in the order they were opened. */
  documents: OpenDocument[];
  /** The document being read. */
  activeId: string | null;
  settings: ReaderSettings;
  recents: RecentFile[];
  panels: PanelState;
  search: SearchState;
}

export type AppEvent = 'document' | 'settings' | 'recents' | 'panels' | 'search';

type Handler = (event: AppEvent) => void;

const handlers = new Map<AppEvent, Set<Handler>>();

export const state: AppState = {
  documents: [],
  activeId: null,
  settings: getSettings(),
  recents: [],
  panels: { outline: false, settings: false, search: false },
  search: { query: '', hits: [], index: 0 },
};

/** The document being read, if there is one. */
export function activeDocument(): OpenDocument | null {
  if (!state.activeId) return null;
  return state.documents.find((entry) => entry.id === state.activeId) ?? null;
}

/** Registers a listener and returns a function that removes it. */
export function on(event: AppEvent, handler: Handler): () => void {
  const existing = handlers.get(event);
  if (existing) existing.add(handler);
  else handlers.set(event, new Set([handler]));

  return () => {
    handlers.get(event)?.delete(handler);
  };
}

/** Announces that something changed. */
export function emit(...events: AppEvent[]): void {
  for (const event of events) {
    for (const handler of handlers.get(event) ?? []) {
      handler(event);
    }
  }
}

/** Applies a state change and announces the events it affects. */
export function setState(change: Partial<AppState>, ...events: AppEvent[]): void {
  Object.assign(state, change);
  emit(...events);
}
