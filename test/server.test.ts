import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { initVault } from '../src/core/vault.js';
import { savePage } from '../src/core/save.js';
import { addHighlight } from '../src/core/notes.js';
import { createVaultServer } from '../src/server/server.js';

let vaultDir: string;
let server: Server;
let base: string;

beforeAll(async () => {
  vaultDir = await mkdtemp(join(tmpdir(), 'linkvault-server-'));
  await initVault(vaultDir);
  const fixture = new URL('./fixtures/fixture.html', import.meta.url).toString();
  const { page } = await savePage(vaultDir, fixture);
  await addHighlight(vaultDir, page.id, 'a great fixture highlight');
  server = createVaultServer(vaultDir);
  await new Promise<void>(r => server.listen(0, r));
  const port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise(r => server.close(r));
  await rm(vaultDir, { recursive: true, force: true });
});

describe('vault server', () => {
  it('serves the UI shell', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('LinkVault');
  });

  it('lists pages via API', async () => {
    const res = await fetch(`${base}/api/pages`);
    const pages = await res.json() as any[];
    expect(pages.length).toBe(1);
    expect(pages[0].title).toBeTruthy();
  });

  it('serves page detail with entries and backlinks', async () => {
    const pages = await (await fetch(`${base}/api/pages`)).json() as any[];
    const res = await fetch(`${base}/api/pages/${pages[0].id}`);
    const data = await res.json() as any;
    expect(data.html).toContain('<');
    expect(data.entries.length).toBe(1);
    expect(data.backlinks).toBeDefined();
  });

  it('adds and deletes an entry via API', async () => {
    const pages = await (await fetch(`${base}/api/pages`)).json() as any[];
    const id = pages[0].id;
    const res = await fetch(`${base}/api/pages/${id}/entries`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'note', text: 'test note' }),
    });
    expect(res.status).toBe(201);
    const entry = await res.json() as any;
    const del = await fetch(`${base}/api/pages/${id}/entries/${entry.id}`, { method: 'DELETE' });
    expect((await del.json() as any).ok).toBe(true);
  });

  it('searches via API', async () => {
    const res = await fetch(`${base}/api/search?q=fixture`);
    const hits = await res.json() as any[];
    expect(hits.length).toBeGreaterThan(0);
  });

  it('returns graph data', async () => {
    const res = await fetch(`${base}/api/graph`);
    const data = await res.json() as any;
    expect(data.nodes.length).toBe(1);
    expect(Array.isArray(data.edges)).toBe(true);
  });
});

describe('vault server error handling', () => {
  it('returns 404 for entries on missing page', async () => {
    const res = await fetch(`${base}/api/pages/nope/entries`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: 'hi' }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 404 for tags on missing page', async () => {
    const res = await fetch(`${base}/api/pages/nope/tags`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tags: ['x'] }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 400 for malformed JSON on POST /api/pages', async () => {
    const res = await fetch(`${base}/api/pages`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops',
    });
    expect(res.status).toBe(400);
  });

  it('returns 400 for malformed JSON on entries', async () => {
    const pages = await (await fetch(`${base}/api/pages`)).json() as any[];
    const res = await fetch(`${base}/api/pages/${pages[0].id}/entries`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: 'not json',
    });
    expect(res.status).toBe(400);
  });
});
