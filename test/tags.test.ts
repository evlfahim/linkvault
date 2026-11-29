import { describe, it, expect } from 'vitest';
import { initVault } from '../src/core/vault.js';
import { savePage } from '../src/core/save.js';
import { addTags, removeTag, setTags, listPagesByTag, listTags, createCollection, addToCollection, removeFromCollection, listCollections, getCollectionPages } from '../src/core/tags.js';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fixture = fileURLToPath(new URL('./fixtures/fixture.html', import.meta.url));

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), 'linkvault-tags-'));
  await initVault(dir);
  const { page } = await savePage(dir, pathToFileURL(fixture).toString());
  return { dir, page };
}

describe('tags', () => {
  it('adds, normalizes and lists tags', async () => {
    const { dir, page } = await setup();
    try {
      await addTags(dir, page.id, ['Reading', 'Web Dev', 'reading']);
      const meta = await addTags(dir, page.id, ['notes']);
      expect(meta.tags).toEqual(['notes', 'reading', 'web-dev']);
      const tags = await listTags(dir);
      expect(tags.map(t => t.tag)).toContain('reading');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('removes and sets tags', async () => {
    const { dir, page } = await setup();
    try {
      await addTags(dir, page.id, ['a', 'b']);
      await removeTag(dir, page.id, 'a');
      const meta = await setTags(dir, page.id, ['c']);
      expect(meta.tags).toEqual(['c']);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('lists pages by tag', async () => {
    const { dir, page } = await setup();
    try {
      await addTags(dir, page.id, ['reading']);
      const byTag = await listPagesByTag(dir, 'reading');
      expect(byTag.map(p => p.id)).toContain(page.id);
      expect(await listPagesByTag(dir, 'missing')).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('throws for unknown page', async () => {
    const { dir } = await setup();
    try {
      await expect(addTags(dir, 'nope', ['x'])).rejects.toThrow('Page not found');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});

describe('collections', () => {
  it('creates, adds, removes and lists collections', async () => {
    const { dir, page } = await setup();
    try {
      await createCollection(dir, 'Reading List', [page.id]);
      await addToCollection(dir, 'Reading List', page.id); // idempotent
      const cols = await listCollections(dir);
      expect(cols).toHaveLength(1);
      expect(cols[0].pageIds).toEqual([page.id]);
      const pages = await getCollectionPages(dir, 'reading list');
      expect(pages.map(p => p.id)).toContain(page.id);
      await removeFromCollection(dir, 'Reading List', page.id);
      expect((await getCollectionPages(dir, 'Reading List'))).toEqual([]);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });

  it('throws for unknown collection', async () => {
    const { dir } = await setup();
    try {
      await expect(addToCollection(dir, 'nope', 'x')).rejects.toThrow('Collection not found');
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
