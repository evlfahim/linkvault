import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readdir, readFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initVault, savePage, addHighlight, exportVaultFolder, importVault } from '../src/core/index.js';

let tmp: string;
beforeEach(async () => { tmp = await mkdtemp(join(tmpdir(), 'lv-portable-')); });
afterEach(async () => { await rm(tmp, { recursive: true, force: true }); });

describe('portable vault export/import', () => {
  it('round-trips a vault folder', async () => {
    const src = join(tmp, 'src');
    await initVault(src);
    const fixture = join(__dirname, 'fixtures', 'fixture.html');
    const saved = await savePage(src, `file://${fixture}`);
    await addHighlight(src, saved.page.id, 'a highlight');

    const portable = join(tmp, 'portable');
    const exp = await exportVaultFolder(src, portable);
    expect(exp.files).toContain('manifest.json');
    expect(exp.files.some(f => f.startsWith('pages/'))).toBe(true);
    expect(exp.files.some(f => f.startsWith('notes/'))).toBe(true);

    const dest = join(tmp, 'dest');
    const imp = await importVault(portable, dest);
    expect(imp.imported).toBe(true);
    const manifest = JSON.parse(await readFile(join(dest, 'manifest.json'), 'utf8'));
    expect(manifest.vaultDir).toBe(dest);
    const pages = await readdir(join(dest, 'pages'));
    expect(pages.length).toBeGreaterThan(0);
    const notes = await readdir(join(dest, 'notes'));
    expect(notes.length).toBe(1);
    const entries = JSON.parse(await readFile(join(dest, 'notes', notes[0]), 'utf8'));
    expect(entries[0].text).toBe('a highlight');
  });

  it('rejects export to an existing dir and import of a non-vault', async () => {
    const src = join(tmp, 'src2');
    await initVault(src);
    const portable = join(tmp, 'portable2');
    await exportVaultFolder(src, portable);
    await expect(exportVaultFolder(src, portable)).rejects.toThrow(/already exists/);
    await expect(importVault(join(tmp, 'nope'), join(tmp, 'dest2'))).rejects.toThrow(/Not a vault/);
  });
});
