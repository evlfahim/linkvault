import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { initVault } from '../src/core/vault.js';
import { createVaultServer } from '../src/server/server.js';

let vaultDir: string;
let server: Server;
let base: string;

beforeAll(async () => {
  vaultDir = await mkdtemp(join(tmpdir(), 'linkvault-ext-'));
  await initVault(vaultDir);
  server = createVaultServer(vaultDir);
  await new Promise<void>(r => server.listen(0, r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(r => server.close(r));
  await rm(vaultDir, { recursive: true, force: true });
});

describe('extension API (content script + popup)', () => {
  it('POST /api/pages saves a page from a URL', async () => {
    const fixture = new URL('./fixtures/fixture.html', import.meta.url).toString();
    const res = await fetch(`${base}/api/pages`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: fixture }),
    });
    expect(res.status).toBe(201);
    const page = await res.json() as any;
    expect(page.id).toBeTruthy();
    expect(page.title).toBeTruthy();
  });

  it('POST /api/pages rejects missing url', async () => {
    const res = await fetch(`${base}/api/pages`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    });
    expect(res.status).toBe(400);
  });

  it('GET /api/search returns hits for popup search', async () => {
    const res = await fetch(`${base}/api/search?q=fixture`);
    expect(res.status).toBe(200);
    const hits = await res.json() as any[];
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].pageId).toBeTruthy();
  });

  it('GET /api/pages lists saved pages for popup', async () => {
    const res = await fetch(`${base}/api/pages`);
    const pages = await res.json() as any[];
    expect(pages.length).toBe(1);
  });
});

describe('extension configuration', () => {
  it('manifest declares a configurable default server URL and storage permission', async () => {
    const { readFile } = await import('node:fs/promises');
    const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'));
    expect(manifest.linkvault_server_url).toMatch(/^https?:\/\//);
    expect(manifest.permissions).toContain('storage');
  });

  it('popup and content script read server URL from storage/manifest, not hardcoded', async () => {
    const { readFile } = await import('node:fs/promises');
    const popup = await readFile(new URL('../extension/popup.js', import.meta.url), 'utf8');
    const content = await readFile(new URL('../extension/content.js', import.meta.url), 'utf8');
    expect(popup).toContain('chrome.storage.local');
    expect(popup).toContain('linkvault_server_url');
    expect(content).toContain('chrome.storage.local');
    expect(content).toContain('linkvault_server_url');
  });
});
