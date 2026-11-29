import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { initVault } from '../src/core/vault.js';
import { addHighlight, addNote, listEntries, listHighlights, listNotes, deleteEntry } from '../src/core/notes.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'linkvault-notes-')); await initVault(dir); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('highlights and notes', () => {
  it('adds and lists highlights and notes linked to a page', async () => {
    const h = await addHighlight(dir, 'page-1', 'a great passage');
    const n = await addNote(dir, 'page-1', 'my takeaway');
    expect(h.pageId).toBe('page-1');
    expect(h.type).toBe('highlight');
    expect(n.type).toBe('note');
    const all = await listEntries(dir, 'page-1');
    expect(all).toHaveLength(2);
    expect(await listHighlights(dir, 'page-1')).toHaveLength(1);
    expect(await listNotes(dir, 'page-1')).toHaveLength(1);
  });

  it('deletes an entry', async () => {
    const h = await addHighlight(dir, 'page-1', 'to delete');
    await addNote(dir, 'page-1', 'keep');
    expect(await deleteEntry(dir, 'page-1', h.id)).toBe(true);
    expect(await listEntries(dir, 'page-1')).toHaveLength(1);
    expect(await deleteEntry(dir, 'page-1', h.id)).toBe(false);
  });

  it('rejects empty text', async () => {
    await expect(addNote(dir, 'page-1', '   ')).rejects.toThrow();
  });

  it('keeps entries separate per page', async () => {
    await addNote(dir, 'page-a', 'a');
    await addNote(dir, 'page-b', 'b');
    expect(await listEntries(dir, 'page-a')).toHaveLength(1);
    expect(await listEntries(dir, 'page-b')).toHaveLength(1);
  });
});
