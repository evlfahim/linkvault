import { describe, it, expect } from 'vitest';
import { initVault } from '../src/core/vault.js';
import { savePage } from '../src/core/save.js';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fixture = fileURLToPath(new URL('./fixtures/fixture.html', import.meta.url));

describe('savePage', () => {
  it('saves a local fixture page with metadata', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'linkvault-'));
    try {
      await initVault(dir);
      const result = await savePage(dir, pathToFileURL(fixture).toString());
      expect(result.page.title).toBe('Fixture Article');
      expect(result.page.author).toBe('Jane Doe');
      expect(result.page.description).toBe('A fixture page');
      const html = await readFile(result.htmlPath, 'utf8');
      expect(html).toContain('Hello world');
      expect(html).not.toContain('nav junk');
      expect(html).not.toContain('footer junk');
      expect(html).not.toContain('<script');
      expect(html).toContain('data:image/png;base64,');
      const meta = JSON.parse(await readFile(result.metaPath, 'utf8'));
      expect(meta.id).toBe(result.page.id);
      expect(meta.url).toContain('fixture.html');
      const pages = await readdir(join(dir, 'pages'));
      expect(pages.some(f => f.endsWith('.html'))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
