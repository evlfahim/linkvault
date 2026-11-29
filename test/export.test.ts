import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, rm, readFile, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { initVault } from '../src/core/vault.js';
import { savePage } from '../src/core/save.js';
import { addHighlight, addNote } from '../src/core/notes.js';
import { exportVault } from '../src/core/export.js';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('./fixtures/fixture.html', import.meta.url));

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), 'lv-export-')); await initVault(dir); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

describe('exportVault', () => {
  it('exports markdown, epub-ready and pdf-ready files', async () => {
    const { page } = await savePage(dir, `file://${fixture}`);
    await addHighlight(dir, page.id, 'a key insight');
    await addNote(dir, page.id, 'a personal note');
    const out = join(dir, 'export');
    const res = await exportVault(dir, out);
    expect(res.pageCount).toBe(1);
    // markdown
    const md = await readFile(join(res.markdownDir, 'pages', `${page.id}.md`), 'utf8');
    expect(md).toContain('# ');
    expect(md).toContain('a key insight');
    expect(md).toContain('a personal note');
    const index = await readFile(join(res.markdownDir, 'index.md'), 'utf8');
    expect(index).toContain('LinkVault Export');
    // epub
    await access(join(res.epubDir, 'mimetype'));
    await access(join(res.epubDir, 'content.opf'));
    const xhtml = await readFile(join(res.epubDir, 'OEBPS', `${page.id}.xhtml`), 'utf8');
    expect(xhtml).toContain('<html');
    // pdf-ready
    const pdf = await readFile(join(res.pdfDir, `${page.id}.html`), 'utf8');
    expect(pdf).toContain('<body');
    await access(join(res.pdfDir, 'index.html'));
  });
});
