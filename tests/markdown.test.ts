import { test } from 'node:test';
import assert from 'node:assert/strict';

import { installDom, parseFragment } from './dom.ts';

installDom();

// The modules under test are imported after the DOM is in place: the
// sanitiser binds to the global when it is loaded, and without a document it
// has no `sanitize` method at all.
const { renderMarkdown } = await import('../src/core/markdown.ts');

test('headings become an outline, in order', async () => {
  const rendered = await renderMarkdown('# One\n\n## Two\n\n### Three\n');

  assert.deepEqual(
    rendered.outline.map((entry) => [entry.level, entry.text]),
    [
      [1, 'One'],
      [2, 'Two'],
      [3, 'Three'],
    ],
  );
});

test('heading identifiers are unique', async () => {
  const rendered = await renderMarkdown('# Notes\n\n# Notes\n');
  const ids = rendered.outline.map((entry) => entry.id);

  assert.equal(new Set(ids).size, ids.length);
});

test('identifiers that shadow document properties are kept', async () => {
  // A heading called "Title" produces the identifier "title", which the
  // sanitiser would otherwise remove.
  const rendered = await renderMarkdown('# Title\n\n## Body\n');
  const container = parseFragment(rendered.html);

  const heading = container.querySelector('h1');
  assert.equal(heading?.id, 'title');
  assert.equal(container.querySelector('h2')?.id, 'body');
});

test('the outline shows the text of a heading, not its markup', async () => {
  const rendered = await renderMarkdown('## **Bold** and `code`\n');
  assert.equal(rendered.outline[0]?.text, 'Bold and code');
});

test('scripts are removed', async () => {
  const rendered = await renderMarkdown('<script>window.stolen = true;</script>\n\nText.\n');
  const container = parseFragment(rendered.html);

  assert.equal(container.querySelector('script'), null);
  assert.equal(container.textContent?.includes('window.stolen'), false);
  assert.match(container.textContent ?? '', /Text\./);
});

test('event handlers and inline styles are removed', async () => {
  const rendered = await renderMarkdown('<p onclick="steal()" style="color: red">Text.</p>\n');
  const container = parseFragment(rendered.html);
  const paragraph = container.querySelector('p');

  assert.equal(paragraph?.getAttribute('onclick'), null);
  assert.equal(paragraph?.getAttribute('style'), null);
});

test('frames and objects are removed', async () => {
  const rendered = await renderMarkdown('<iframe src="https://example.com"></iframe>\n');
  assert.equal(parseFragment(rendered.html).querySelector('iframe'), null);
});

test('external links open outside the reader', async () => {
  const rendered = await renderMarkdown('[Example](https://example.com)\n');
  const link = parseFragment(rendered.html).querySelector('a');

  assert.equal(link?.getAttribute('target'), '_blank');
  assert.equal(link?.getAttribute('rel'), 'noopener noreferrer');
});

test('the word count and reading time are derived from the text', async () => {
  const rendered = await renderMarkdown('one two three four five\n');
  assert.equal(rendered.wordCount, 5);
  assert.equal(rendered.readingMinutes, 1);
});

test('a long document takes a sensible amount of time to read', async () => {
  const words = new Array(440).fill('word').join(' ');
  const rendered = await renderMarkdown(words);

  assert.equal(rendered.wordCount, 440);
  assert.equal(rendered.readingMinutes, 2);
});

test('the title is the first top level heading', async () => {
  assert.equal((await renderMarkdown('# The Title\n\n## Section\n')).title, 'The Title');
  assert.equal((await renderMarkdown('Just a paragraph.\n')).title, '');
});

test('a document without headings still renders', async () => {
  const rendered = await renderMarkdown('Just a paragraph.\n');
  assert.deepEqual(rendered.outline, []);
  assert.match(rendered.html, /Just a paragraph\./);
});

test('a table is put in a box that can scroll', async () => {
  // A table that has to fit in the page breaks the words in its columns.
  // The box lets it keep its shape and scroll instead.
  const rendered = await renderMarkdown('| one | two |\n| --- | --- |\n| a | b |\n');
  const container = parseFragment(rendered.html);

  const box = container.querySelector('.prose__table-scroll');
  assert.ok(box, 'the table has no box of its own');
  assert.ok(box.querySelector('table'), 'the table is not in the box');
});

test('the metadata at the head of a file is read as metadata', async () => {
  const rendered = await renderMarkdown('---\ntitle: Notes\ndate: 2026-04-12\n---\n\n# Notes\n\nText.\n');

  assert.deepEqual(
    rendered.frontmatter?.fields.map((field) => [field.key, field.value]),
    [
      ['title', 'Notes'],
      ['date', new Date('2026-04-12T00:00:00Z')],
    ],
  );
});

test('the rules around the metadata never show up in the text', async () => {
  const rendered = await renderMarkdown('---\ntitle: Notes\n---\n\nText.\n');
  const container = parseFragment(rendered.html);

  assert.equal(container.querySelector('hr'), null);
  assert.equal(container.textContent?.includes('title:'), false);
});

test('the metadata is not counted as reading', async () => {
  const rendered = await renderMarkdown('---\ntitle: A Long Title Here\n---\n\none two three\n');
  assert.equal(rendered.wordCount, 3);
});

test('a file without metadata is read as it stands', async () => {
  const rendered = await renderMarkdown('Text.\n\n---\n\nMore text.\n');
  const container = parseFragment(rendered.html);

  assert.equal(rendered.frontmatter, null);
  assert.equal(container.querySelectorAll('hr').length, 1);
});

test('a block that is not valid yaml is not metadata', async () => {
  const rendered = await renderMarkdown('---\ntitle: [unclosed\n---\n\nText.\n');

  assert.equal(rendered.frontmatter, null);
});

test('the title of the metadata names a document without a heading', async () => {
  const rendered = await renderMarkdown('---\ntitle: The Quiet Hour\n---\n\nJust a paragraph.\n');
  assert.equal(rendered.title, 'The Quiet Hour');
});

test('a heading is still the title of the document', async () => {
  const rendered = await renderMarkdown('---\ntitle: The Quiet Hour\n---\n\n# A Heading\n');
  assert.equal(rendered.title, 'A Heading');
});

test('a list of tags is read as a list', async () => {
  const rendered = await renderMarkdown('---\ntags:\n  - reading\n  - notes\n---\n\nText.\n');

  assert.deepEqual(rendered.frontmatter?.fields[0]?.value, ['reading', 'notes']);
});
