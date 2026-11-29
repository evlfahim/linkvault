import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const pluginActions = await import('../obsidian-plugin/src/vault-actions.js');

describe('obsidian plugin actions', () => {
  let dir: string;
  beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'linkvault-plugin-')); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it('ensureVault creates a vault', async () => {
    const v = await pluginActions.ensureVault(dir);
    expect(v).toBe(dir);
  });

  it('saveUrl saves a page and search finds it', async () => {
    const fixture = new URL('./fixtures/fixture.html', import.meta.url).toString();
    const page = await pluginActions.saveUrl(dir, fixture);
    expect(page.title).toBeTruthy();
    const results = await pluginActions.search(dir, page.title.split(' ')[0]);
    expect(results.length).toBeGreaterThan(0);
  });
});
