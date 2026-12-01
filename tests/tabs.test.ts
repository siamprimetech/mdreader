import { test } from 'node:test';
import assert from 'node:assert/strict';

import { closeTab, neighbourTab, openTab, tabId } from '../src/core/tabs.ts';

test('a document on disk is known by its path', () => {
  assert.equal(tabId('/home/cs/notes.md', 0), '/home/cs/notes.md');
});

test('every pasted text is a document of its own', () => {
  assert.notEqual(tabId(null, 1), tabId(null, 2));
});

test('a document that is already open is not opened twice', () => {
  const first = openTab([], { id: 'a' });
  const second = openTab(first.tabs, { id: 'b' });

  assert.deepEqual(second.tabs.map((entry) => entry.id), ['a', 'b']);
  assert.equal(second.activeId, 'b');

  const again = openTab(second.tabs, { id: 'a' });

  assert.equal(again.tabs.length, 2);
  assert.equal(again.activeId, 'a');
});

test('closing a document reads the one that took its place', () => {
  const open = openTab(openTab([], { id: 'a' }).tabs, { id: 'b' });
  const closed = closeTab(open.tabs, open.activeId, 'a');

  assert.deepEqual(closed.tabs.map((entry) => entry.id), ['b']);
  assert.equal(closed.activeId, 'b');
});

test('closing the last document reads the one before it', () => {
  const open = openTab(openTab([], { id: 'a' }).tabs, { id: 'b' });
  const closed = closeTab(open.tabs, open.activeId, 'b');

  assert.deepEqual(closed.tabs.map((entry) => entry.id), ['a']);
  assert.equal(closed.activeId, 'a');
});

test('closing the only document leaves the reader empty', () => {
  const open = openTab([], { id: 'a' });
  const closed = closeTab(open.tabs, open.activeId, 'a');

  assert.deepEqual(closed.tabs, []);
  assert.equal(closed.activeId, null);
});

test('closing another document leaves the one being read alone', () => {
  const open = openTab(openTab([], { id: 'a' }).tabs, { id: 'b' });
  const closed = closeTab(open.tabs, 'a', 'b');

  assert.deepEqual(closed.tabs.map((entry) => entry.id), ['a']);
  assert.equal(closed.activeId, 'a');
});

test('the neighbouring document is the one beside it', () => {
  const tabs = openTab(openTab(openTab([], { id: 'a' }).tabs, { id: 'b' }).tabs, { id: 'c' }).tabs;

  assert.equal(neighbourTab(tabs, 'a', 1), 'b');
  assert.equal(neighbourTab(tabs, 'b', 1), 'c');
  assert.equal(neighbourTab(tabs, 'c', 1), 'a');
  assert.equal(neighbourTab(tabs, 'a', -1), 'c');
});
