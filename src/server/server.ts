import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, extname, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initVault } from '../core/vault.js';
import { searchVault } from '../core/search.js';
import { buildBacklinkIndex, getBacklinksForPage } from '../core/backlinks.js';
import { listEntries, addHighlight, addNote, deleteEntry } from '../core/notes.js';
import { listTags, addTags } from '../core/tags.js';
import { savePage } from '../core/save.js';
import type { PageMetadata } from '../core/save.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(__dirname, '../ui/public');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(data);
}

function sendText(res: ServerResponse, status: number, body: string, type = 'text/plain; charset=utf-8'): void {
  res.writeHead(status, { 'content-type': type });
  res.end(body);
}

async function readBody(req: IncomingMessage): Promise<string> {
  let data = '';
  for await (const chunk of req) data += chunk;
  return data;
}

async function pageExists(vaultDir: string, id: string): Promise<boolean> {
  const pages = await listPages(vaultDir);
  return pages.some(p => p.id === id);
}

async function parseJsonBody(req: IncomingMessage): Promise<{ ok: true; value: any } | { ok: false }> {
  try {
    const raw = await readBody(req);
    return { ok: true, value: raw ? JSON.parse(raw) : {} };
  } catch {
    return { ok: false };
  }
}

async function listPages(vaultDir: string): Promise<PageMetadata[]> {
  const pagesDir = join(vaultDir, 'pages');
  const out: PageMetadata[] = [];
  try {
    for (const f of await readdir(pagesDir)) {
      if (!f.endsWith('.json')) continue;
      try { out.push(JSON.parse(await readFile(join(pagesDir, f), 'utf8')) as PageMetadata); } catch { /* skip */ }
    }
  } catch { /* no pages dir */ }
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function createVaultServer(vaultDir: string) {
  return createServer(async (req, res) => {
    try {
      await initVault(vaultDir);
      const url = new URL(req.url ?? '/', 'http://localhost');
      const path = url.pathname;

      // API routes
      if (path === '/api/pages' && req.method === 'GET') {
        return sendJson(res, 200, await listPages(vaultDir));
      }
      if (path === '/api/pages' && req.method === 'POST') {
        const parsed = await parseJsonBody(req);
        if (!parsed.ok) return sendJson(res, 400, { error: 'invalid JSON body' });
        const body = parsed.value as { url?: string };
        const url = (body.url ?? '').trim();
        if (!url) return sendJson(res, 400, { error: 'url required' });
        try {
          const { page } = await savePage(vaultDir, url);
          return sendJson(res, 201, page);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const status = /Unsupported content/.test(msg) ? 400 : 502;
          return sendJson(res, status, { error: msg });
        }
      }
      const pageMatch = path.match(/^\/api\/pages\/([^/]+)$/);
      if (pageMatch && req.method === 'GET') {
        const id = decodeURIComponent(pageMatch[1]);
        const pages = await listPages(vaultDir);
        const page = pages.find(p => p.id === id);
        if (!page) return sendJson(res, 404, { error: 'not found' });
        const html = await readFile(join(vaultDir, page.file), 'utf8').catch(() => '');
        const entries = await listEntries(vaultDir, id);
        const backlinks = await getBacklinksForPage(vaultDir, id);
        return sendJson(res, 200, { page, html, entries, backlinks });
      }
      const entriesMatch = path.match(/^\/api\/pages\/([^/]+)\/entries$/);
      if (entriesMatch && req.method === 'POST') {
        const id = decodeURIComponent(entriesMatch[1]);
        if (!(await pageExists(vaultDir, id))) return sendJson(res, 404, { error: 'page not found' });
        const parsed = await parseJsonBody(req);
        if (!parsed.ok) return sendJson(res, 400, { error: 'invalid JSON body' });
        const body = parsed.value as { type?: string; text?: string };
        const text = (body.text ?? '').trim();
        if (!text) return sendJson(res, 400, { error: 'text required' });
        const entry = body.type === 'highlight'
          ? await addHighlight(vaultDir, id, text)
          : await addNote(vaultDir, id, text);
        return sendJson(res, 201, entry);
      }
      const entryMatch = path.match(/^\/api\/pages\/([^/]+)\/entries\/([^/]+)$/);
      if (entryMatch && req.method === 'DELETE') {
        const id = decodeURIComponent(entryMatch[1]);
        const entryId = decodeURIComponent(entryMatch[2]);
        const ok = await deleteEntry(vaultDir, id, entryId);
        return sendJson(res, ok ? 200 : 404, { ok });
      }
      const tagsMatch = path.match(/^\/api\/pages\/([^/]+)\/tags$/);
      if (tagsMatch && req.method === 'POST') {
        const id = decodeURIComponent(tagsMatch[1]);
        if (!(await pageExists(vaultDir, id))) return sendJson(res, 404, { error: 'page not found' });
        const parsed = await parseJsonBody(req);
        if (!parsed.ok) return sendJson(res, 400, { error: 'invalid JSON body' });
        const body = parsed.value as { tags?: string[] };
        if (!Array.isArray(body.tags)) return sendJson(res, 400, { error: 'tags must be an array' });
        const meta = await addTags(vaultDir, id, body.tags);
        return sendJson(res, 200, meta);
      }
      if (path === '/api/search' && req.method === 'GET') {
        const q = url.searchParams.get('q') ?? '';
        return sendJson(res, 200, await searchVault(vaultDir, q));
      }
      if (path === '/api/tags' && req.method === 'GET') {
        return sendJson(res, 200, await listTags(vaultDir));
      }
      if (path === '/api/graph' && req.method === 'GET') {
        const idx = await buildBacklinkIndex(vaultDir);
        const nodes = [...idx.pages.values()].map(p => ({ id: p.id, title: p.title, tags: p.tags }));
        const edges: { from: string; to: string }[] = [];
        for (const [pageId, refs] of idx.pageMentions) {
          for (const ref of refs) edges.push({ from: pageId, to: ref });
        }
        return sendJson(res, 200, { nodes, edges });
      }

      // Static files
      const rel = path === '/' ? '/index.html' : path;
      const filePath = join(PUBLIC_DIR, rel);
      if (!filePath.startsWith(PUBLIC_DIR)) return sendText(res, 403, 'Forbidden');
      try {
        const st = await stat(filePath);
        if (st.isDirectory()) return sendText(res, 404, 'Not found');
        const data = await readFile(filePath);
        return sendText(res, 200, data.toString('utf8'), MIME[extname(filePath)] ?? 'application/octet-stream');
      } catch {
        return sendText(res, 404, 'Not found');
      }
    } catch (err) {
      return sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
    }
  });
}

// Run directly
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  const vaultDir = resolve(process.env.VAULT_DIR ?? './vault');
  const port = Number(process.env.PORT ?? 4173);
  const server = createVaultServer(vaultDir);
  server.listen(port, () => {
    console.log(`LinkVault UI running at http://localhost:${port}`);
    console.log(`Vault: ${vaultDir}`);
  });
}
