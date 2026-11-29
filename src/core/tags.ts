import { mkdir, readFile, writeFile, access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageMetadata } from './save.js';

export interface Collection {
  name: string;
  pageIds: string[];
  createdAt: string;
  updatedAt: string;
}

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9\-_/]/g, '');
}

async function loadPage(vaultDir: string, pageId: string): Promise<{ meta: PageMetadata; path: string }> {
  const path = join(vaultDir, 'pages', `${pageId}.json`);
  if (!(await exists(path))) throw new Error(`Page not found: ${pageId}`);
  const meta = JSON.parse(await readFile(path, 'utf8')) as PageMetadata;
  return { meta, path };
}

async function savePage(vaultDir: string, meta: PageMetadata): Promise<void> {
  await writeFile(join(vaultDir, 'pages', `${meta.id}.json`), JSON.stringify(meta, null, 2) + '\n', 'utf8');
}

export async function addTags(vaultDir: string, pageId: string, tags: string[]): Promise<PageMetadata> {
  const { meta } = await loadPage(vaultDir, pageId);
  const next = new Set(meta.tags);
  for (const t of tags) {
    const n = normalizeTag(t);
    if (n) next.add(n);
  }
  meta.tags = [...next].sort();
  await savePage(vaultDir, meta);
  return meta;
}

export async function removeTag(vaultDir: string, pageId: string, tag: string): Promise<PageMetadata> {
  const { meta } = await loadPage(vaultDir, pageId);
  const n = normalizeTag(tag);
  meta.tags = meta.tags.filter(t => t !== n);
  await savePage(vaultDir, meta);
  return meta;
}

export async function setTags(vaultDir: string, pageId: string, tags: string[]): Promise<PageMetadata> {
  const { meta } = await loadPage(vaultDir, pageId);
  const next = new Set<string>();
  for (const t of tags) {
    const n = normalizeTag(t);
    if (n) next.add(n);
  }
  meta.tags = [...next].sort();
  await savePage(vaultDir, meta);
  return meta;
}

export async function listPagesByTag(vaultDir: string, tag: string): Promise<PageMetadata[]> {
  const n = normalizeTag(tag);
  const pagesDir = join(vaultDir, 'pages');
  if (!(await exists(pagesDir))) return [];
  const out: PageMetadata[] = [];
  for (const f of await readdir(pagesDir)) {
    if (!f.endsWith('.json')) continue;
    try {
      const meta = JSON.parse(await readFile(join(pagesDir, f), 'utf8')) as PageMetadata;
      if (meta.tags.includes(n)) out.push(meta);
    } catch { /* skip corrupt */ }
  }
  return out;
}

export async function listTags(vaultDir: string): Promise<{ tag: string; count: number }[]> {
  const pagesDir = join(vaultDir, 'pages');
  const counts = new Map<string, number>();
  if (await exists(pagesDir)) {
    for (const f of await readdir(pagesDir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const meta = JSON.parse(await readFile(join(pagesDir, f), 'utf8')) as PageMetadata;
        for (const t of meta.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
      } catch { /* skip corrupt */ }
    }
  }
  return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

const collectionsFile = (vaultDir: string) => join(vaultDir, 'index', 'collections.json');

async function loadCollections(vaultDir: string): Promise<Collection[]> {
  const p = collectionsFile(vaultDir);
  if (!(await exists(p))) return [];
  return JSON.parse(await readFile(p, 'utf8')) as Collection[];
}

async function saveCollections(vaultDir: string, cols: Collection[]): Promise<void> {
  await mkdir(join(vaultDir, 'index'), { recursive: true });
  await writeFile(collectionsFile(vaultDir), JSON.stringify(cols, null, 2) + '\n', 'utf8');
}

export async function createCollection(vaultDir: string, name: string, pageIds: string[] = []): Promise<Collection> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Collection name is required');
  const cols = await loadCollections(vaultDir);
  const existing = cols.find(c => c.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    for (const id of pageIds) if (!existing.pageIds.includes(id)) existing.pageIds.push(id);
    existing.updatedAt = new Date().toISOString();
    await saveCollections(vaultDir, cols);
    return existing;
  }
  const now = new Date().toISOString();
  const col: Collection = { name: trimmed, pageIds: [...new Set(pageIds)], createdAt: now, updatedAt: now };
  cols.push(col);
  await saveCollections(vaultDir, cols);
  return col;
}

export async function addToCollection(vaultDir: string, name: string, pageId: string): Promise<Collection> {
  const cols = await loadCollections(vaultDir);
  const col = cols.find(c => c.name.toLowerCase() === name.trim().toLowerCase());
  if (!col) throw new Error(`Collection not found: ${name}`);
  if (!col.pageIds.includes(pageId)) col.pageIds.push(pageId);
  col.updatedAt = new Date().toISOString();
  await saveCollections(vaultDir, cols);
  return col;
}

export async function removeFromCollection(vaultDir: string, name: string, pageId: string): Promise<Collection> {
  const cols = await loadCollections(vaultDir);
  const col = cols.find(c => c.name.toLowerCase() === name.trim().toLowerCase());
  if (!col) throw new Error(`Collection not found: ${name}`);
  col.pageIds = col.pageIds.filter(id => id !== pageId);
  col.updatedAt = new Date().toISOString();
  await saveCollections(vaultDir, cols);
  return col;
}

export async function listCollections(vaultDir: string): Promise<Collection[]> {
  return await loadCollections(vaultDir);
}

export async function getCollectionPages(vaultDir: string, name: string): Promise<PageMetadata[]> {
  const cols = await loadCollections(vaultDir);
  const col = cols.find(c => c.name.toLowerCase() === name.trim().toLowerCase());
  if (!col) return [];
  const pagesDir = join(vaultDir, 'pages');
  const out: PageMetadata[] = [];
  for (const id of col.pageIds) {
    const p = join(pagesDir, `${id}.json`);
    if (await exists(p)) {
      try { out.push(JSON.parse(await readFile(p, 'utf8')) as PageMetadata); } catch { /* skip */ }
    }
  }
  return out;
}
