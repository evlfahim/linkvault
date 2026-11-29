import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initVault } from '../src/core/vault.js';
import { addNote, addHighlight } from '../src/core/notes.js';
import { buildBacklinkIndex, getBacklinksForPage, getEntryPage } from '../src/core/backlinks.js';
import type { PageMetadata } from '../src/core/save.js';

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'lv-backlinks-')); await initVault(dir); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

async function addPage(id: string, title: string) {
  const meta: PageMetadata = { id, url: `https://example.com/${id}`, title, savedAt: new Date().toISOString(), sourceFormat: 'html', file: `pages/${id}.html`, tags: [] };
  await writeFile(join(dir, 'pages', `${id}.json`), JSON.stringify(meta), 'utf8');
  await writeFile(join(dir, 'pages', `${id}.html`), '<html></html>', 'utf8');
}

describe('backlink index', () => {
  it('builds page->note and note->page links', async () => {
    await addPage('page-a', 'Alpha');
    await addPage('page-b', 'Beta');
    await addNote(dir, 'page-a', 'See [[page-b]] for details');
    await addHighlight(dir, 'page-b', 'Highlight on beta');

    const idx = await buildBacklinkIndex(dir);
    expect(idx.pages.size).toBe(2);
    expect(idx.pageEntries.get('page-a')).toHaveLength(1);
    expect(idx.pageMentions.get('page-a')).toContain('page-b');
    expect(idx.backlinks.get('page-b')).toContain('page-a');

    const res = await getBacklinksForPage(dir, 'page-b');
    expect(res.page?.title).toBe('Beta');
    expect(res.entries).toHaveLength(1);
    expect(res.mentionedBy).toContain('page-a');
  });

  it('resolves mentions by title and maps entry to page', async () => {
    await addPage('page-a', 'Alpha');
    await addPage('page-b', 'Beta');
    const e = await addNote(dir, 'page-a', 'See [[Beta]]');
    const idx = await buildBacklinkIndex(dir);
    expect(idx.pageMentions.get('page-a')).toContain('page-b');
    expect(await getEntryPage(dir, e.id)).toBe('page-a');
  });

  it('returns empty results for unknown page', async () => {
    const res = await getBacklinksForPage(dir, 'nope');
    expect(res.page).toBeUndefined();
    expect(res.entries).toEqual([]);
    expect(res.mentionedBy).toEqual([]);
  });
});

describe('fuzzy backlink matching', () => {
  it('resolves partial title mentions', async () => {
    await addPage('page-a', 'Fixture Article');
    await addPage('page-b', 'Other');
    await addNote(dir, 'page-b', 'See [[fixture]] for details');
    const idx = await buildBacklinkIndex(dir);
    expect(idx.pageMentions.get('page-b')).toContain('page-a');
    expect(idx.backlinks.get('page-a')).toContain('page-b');
  });
});
