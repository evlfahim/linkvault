import { readdir, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageMetadata } from './save.js';
import type { VaultEntry } from './notes.js';

export interface BacklinkIndex {
  pages: Map<string, PageMetadata>;
  entries: Map<string, VaultEntry>;
  /** pageId -> entries attached to that page */
  pageEntries: Map<string, VaultEntry[]>;
  /** pageId -> pageIds mentioned in that page's entries (via [[...]]) */
  pageMentions: Map<string, string[]>;
  /** pageId -> pageIds that mention this page */
  backlinks: Map<string, string[]>;
}

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

function mentionsIn(text: string): string[] {
  const out: string[] = [];
  const re = /\[\[([^\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) out.push(m[1].trim());
  return out;
}

export async function buildBacklinkIndex(vaultDir: string): Promise<BacklinkIndex> {
  const pages = new Map<string, PageMetadata>();
  const entries = new Map<string, VaultEntry>();
  const pageEntries = new Map<string, VaultEntry[]>();
  const pageMentions = new Map<string, string[]>();

  const pagesDir = join(vaultDir, 'pages');
  if (await exists(pagesDir)) {
    for (const f of await readdir(pagesDir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const meta = JSON.parse(await readFile(join(pagesDir, f), 'utf8')) as PageMetadata;
        pages.set(meta.id, meta);
      } catch { /* skip corrupt */ }
    }
  }

  const notesDir = join(vaultDir, 'notes');
  if (await exists(notesDir)) {
    for (const f of await readdir(notesDir)) {
      if (!f.endsWith('.json')) continue;
      let list: VaultEntry[];
      try { list = JSON.parse(await readFile(join(notesDir, f), 'utf8')) as VaultEntry[]; }
      catch { continue; }
      for (const e of list) {
        entries.set(e.id, e);
        if (!pageEntries.has(e.pageId)) pageEntries.set(e.pageId, []);
        pageEntries.get(e.pageId)!.push(e);
      }
    }
  }

  // resolve mentions: [[pageId]], [[title]] (exact, case-insensitive),
  // then partial title match (e.g. [[fixture]] matches "Fixture Article")
  const byTitle = new Map<string, string>();
  for (const p of pages.values()) byTitle.set(p.title.toLowerCase(), p.id);

  const resolveMention = (raw: string): string[] => {
    if (pages.has(raw)) return [raw];
    const key = raw.toLowerCase();
    const exact = byTitle.get(key);
    if (exact) return [exact];
    const partial: string[] = [];
    for (const p of pages.values()) {
      const t = p.title.toLowerCase();
      if (t.includes(key) || key.includes(t)) {
        if (!partial.includes(p.id)) partial.push(p.id);
      }
    }
    return partial;
  };

  for (const [pageId, list] of pageEntries) {
    const refs = new Set<string>();
    for (const e of list) {
      for (const raw of mentionsIn(e.text)) {
        for (const id of resolveMention(raw)) refs.add(id);
      }
    }
    pageMentions.set(pageId, [...refs]);
  }

  const backlinks = new Map<string, string[]>();
  for (const [pageId, refs] of pageMentions) {
    for (const ref of refs) {
      if (!backlinks.has(ref)) backlinks.set(ref, []);
      if (!backlinks.get(ref)!.includes(pageId)) backlinks.get(ref)!.push(pageId);
    }
  }

  return { pages, entries, pageEntries, pageMentions, backlinks };
}

export async function getBacklinksForPage(vaultDir: string, pageId: string): Promise<{
  page: PageMetadata | undefined;
  entries: VaultEntry[];
  mentionedBy: string[];
  mentions: string[];
}> {
  const idx = await buildBacklinkIndex(vaultDir);
  return {
    page: idx.pages.get(pageId),
    entries: idx.pageEntries.get(pageId) ?? [],
    mentionedBy: idx.backlinks.get(pageId) ?? [],
    mentions: idx.pageMentions.get(pageId) ?? [],
  };
}

export async function getEntryPage(vaultDir: string, entryId: string): Promise<string | undefined> {
  const idx = await buildBacklinkIndex(vaultDir);
  return idx.entries.get(entryId)?.pageId;
}
