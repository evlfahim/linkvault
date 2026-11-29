import { describe, it, expect } from 'vitest';
import { initVault } from '../src/core/vault.js';
import { savePage } from '../src/core/save.js';
import { addHighlight, addNote } from '../src/core/notes.js';
import { searchVault } from '../src/core/search.js';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fixture = fileURLToPath(new URL('./fixtures/fixture.html', import.meta.url));

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'linkvault-search-'));
  await initVault(dir);
  const { page } = await savePage(dir, pathToFileURL(fixture).toString());
  await addHighlight(dir, page.id, 'a highlight about fixture content');
  await addNote(dir, page.id, 'a note about fixture content');
  return { dir, page };
}

describe('searchVault', () => {
  it('finds pages by title and content', async () => {
    const { dir, page } = await setup();
    try {
      const byTitle = await searchVault(dir, 'fixture');
      expect(byTitle.some(r => r.kind === 'page' && r.id === page.id)).toBe(true);
      const byContent = await searchVault(dir, 'Hello world');
      expect(byContent.some(r => r.kind === 'page' && r.id === page.id)).toBe(true);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('finds highlights and notes, ranked by score', async () => {
    const { dir } = await setup();
    try {
      const res = await searchVault(dir, 'fixture');
      const kinds = res.map(r => r.kind);
      expect(kinds).toContain('highlight');
      expect(kinds).toContain('note');
      for (let i = 1; i < res.length; i++) expect(res[i - 1].score).toBeGreaterThanOrEqual(res[i].score);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('filters by type', async () => {
    const { dir } = await setup();
    try {
      const res = await searchVault(dir, 'fixture', { type: 'note' });
      expect(res.length).toBeGreaterThan(0);
      expect(res.every(r => r.kind === 'note')).toBe(true);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('filters by tag', async () => {
    const { dir, page } = await setup();
    try {
      const metaPath = join(dir, 'pages', `${page.id}.json`);
      const meta = JSON.parse(await readFile(metaPath, 'utf8'));
      meta.tags = ['reading'];
      await writeFile(metaPath, JSON.stringify(meta, null, 2));
      const res = await searchVault(dir, 'fixture', { tag: 'reading' });
      expect(res.length).toBeGreaterThan(0);
      const none = await searchVault(dir, 'fixture', { tag: 'other' });
      expect(none).toHaveLength(0);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('returns empty for blank query', async () => {
    const { dir } = await setup();
    try {
      expect(await searchVault(dir, '  ')).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
