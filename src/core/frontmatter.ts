/**
 * The metadata at the head of a markdown file.
 *
 * Many writers keep a block of YAML in front of a document: a title, a date, a
 * list of tags. The reader takes that block off the file and keeps it beside
 * it, so that the `---` never appears in the text as a pair of horizontal
 * rules and the words of the metadata are not counted as reading.
 */

import { load } from 'js-yaml';

export type FrontmatterValue =
  | string
  | number
  | boolean
  | null
  | Date
  | FrontmatterValue[]
  | { [key: string]: FrontmatterValue };

export interface FrontmatterField {
  key: string;
  value: FrontmatterValue;
}

export interface Frontmatter {
  fields: FrontmatterField[];
}

export interface FrontmatterDocument {
  frontmatter: Frontmatter | null;
  body: string;
}

/** The line that opens a block of metadata, and the one that closes it. */
const DELIMITER = '---';
const END_DELIMITER = '...';

/**
 * Finds the block of YAML at the head of a document.
 *
 * The block has to open on the very first line and to close on a line of its
 * own. A `---` that is not closed is a horizontal rule in the text, and a file
 * like that carries no metadata at all.
 */
function findBlock(source: string): { yaml: string; body: string } | null {
  const text = source.startsWith('\uFEFF') ? source.slice(1) : source;
  const lines = text.split('\n');

  if (lines[0]?.trimEnd() !== DELIMITER) return null;

  for (let index = 1; index < lines.length; index += 1) {
    const line = (lines[index] ?? '').trimEnd();
    if (line !== DELIMITER && line !== END_DELIMITER) continue;

    return {
      yaml: lines.slice(1, index).join('\n'),
      body: lines.slice(index + 1).join('\n'),
    };
  }

  return null;
}

/**
 * Splits a document into its metadata and its text.
 *
 * A block that is not valid YAML, or that holds something other than a set of
 * fields, is not metadata: the file is then read as it stands, with the `---`
 * left in the text as a rule.
 */
export function splitFrontmatter(source: string): FrontmatterDocument {
  const block = findBlock(source);
  if (!block) return { frontmatter: null, body: source };

  let parsed: unknown;
  try {
    parsed = load(block.yaml);
  } catch {
    return { frontmatter: null, body: source };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { frontmatter: null, body: source };
  }

  const fields = Object.entries(parsed as Record<string, unknown>).map(([key, value]) => ({
    key,
    value: value as FrontmatterValue,
  }));

  if (fields.length === 0) return { frontmatter: null, body: source };

  return { frontmatter: { fields }, body: block.body };
}

/** The title of the document, if the metadata carries one. */
export function frontmatterTitle(frontmatter: Frontmatter | null): string | null {
  const field = frontmatter?.fields.find((entry) => entry.key.toLowerCase() === 'title');
  const value = field?.value;

  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (typeof value === 'number') return String(value);
  return null;
}

/**
 * A date, as the day it names.
 *
 * A date with a time in it keeps the time, in the same clock as the file
 * itself: a writer means UTC when they write `2026-04-12T09:00:00Z`.
 */
export function formatDate(value: Date): string {
  const iso = value.toISOString();
  if (iso.endsWith('T00:00:00.000Z')) return iso.slice(0, 10);
  return iso.slice(0, 16).replace('T', ' ');
}

/** Whether a value is one the reader can put on a line of its own. */
export function isPlainValue(
  value: FrontmatterValue,
): value is string | number | boolean | null | Date {
  return value === null || value instanceof Date || typeof value !== 'object';
}
