import { readdir, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageMetadata } from './save.js';
import type { VaultEntry } from './notes.js';

export interface SearchResult {
  kind: 'page' | 'highlight' | 'note';
  id: string;
  pageId: string;
  title: string;
  text: string;
  snippet: string;
  score: number;
}

export interface SearchOptions {
  type?: 'page' | 'highlight' | 'note';
  tag?: string;
  limit?: number;
}

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    count++;
    idx = haystack.indexOf(needle, idx + needle.length);
  }
  return count;
}

function snippet(text: string, needle: string, width = 160): string {
  const lower = text.toLowerCase();
  const i = lower.indexOf(needle);
  if (i === -1) return text.slice(0, width);
  const start = Math.max(0, i - Math.floor(width / 2));
  const end = Math.min(text.length, start + width);
  return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
}

export async function searchVault(vaultDir: string, query: string, opts: SearchOptions = {}): Promise<SearchResult[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const results: SearchResult[] = [];

  const pagesDir = join(vaultDir, 'pages');
  const pages: PageMetadata[] = [];
  if (await exists(pagesDir)) {
    for (const f of await readdir(pagesDir)) {
      if (!f.endsWith('.json')) continue;
      try {
        const meta = JSON.parse(await readFile(join(pagesDir, f), 'utf8')) as PageMetadata;
        pages.push(meta);
      } catch { /* skip corrupt */ }
    }
  }

  const pageById = new Map(pages.map(p => [p.id, p]));

  // pages
  if (!opts.type || opts.type === 'page') {
    for (const p of pages) {
      if (opts.tag && !p.tags.includes(opts.tag)) continue;
      const title = p.title.toLowerCase();
      const titleHits = countOccurrences(title, q);
      let content = '';
      try {
        const html = await readFile(join(vaultDir, p.file), 'utf8');
        content = stripHtml(html);
      } catch { /* missing file */ }
      const contentLower = content.toLowerCase();
      const contentHits = countOccurrences(contentLower, q);
      const desc = (p.description ?? '').toLowerCase();
      const descHits = countOccurrences(desc, q);
      const score = titleHits * 10 + descHits * 4 + Math.min(contentHits, 20);
      if (score === 0) continue;
      results.push({
        kind: 'page',
        id: p.id,
        pageId: p.id,
        title: p.title,
        text: p.description ?? '',
        snippet: snippet(content || p.title, q),
        score,
      });
    }
  }

  // entries
  const notesDir = join(vaultDir, 'notes');
  if (await exists(notesDir)) {
    for (const f of await readdir(notesDir)) {
      if (!f.endsWith('.json')) continue;
      let list: VaultEntry[];
      try { list = JSON.parse(await readFile(join(notesDir, f), 'utf8')) as VaultEntry[]; }
      catch { continue; }
      for (const e of list) {
        if (opts.type && opts.type !== 'page' && opts.type !== e.type) continue;
        if (opts.tag) {
          const page = pageById.get(e.pageId);
          if (!page || !page.tags.includes(opts.tag)) continue;
        }
        const text = e.text.toLowerCase();
        const hits = countOccurrences(text, q);
        if (hits === 0) continue;
        const page = pageById.get(e.pageId);
        results.push({
          kind: e.type,
          id: e.id,
          pageId: e.pageId,
          title: page?.title ?? e.pageId,
          text: e.text,
          snippet: snippet(e.text, q),
          score: hits * 5,
        });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  const limit = opts.limit ?? 50;
  return results.slice(0, limit);
}
