import { mkdir, readFile, writeFile, readdir, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { PageMetadata } from './save.js';
import type { VaultEntry } from './notes.js';

export interface ExportResult {
  outDir: string;
  markdownDir: string;
  epubDir: string;
  pdfDir: string;
  pageCount: number;
  files: string[];
}

async function exists(p: string): Promise<boolean> {
  try { await access(p); return true; } catch { return false; }
}

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '- ')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

async function loadPages(vaultDir: string): Promise<PageMetadata[]> {
  const pagesDir = join(vaultDir, 'pages');
  const out: PageMetadata[] = [];
  if (await exists(pagesDir)) {
    for (const f of await readdir(pagesDir)) {
      if (!f.endsWith('.json')) continue;
      try { out.push(JSON.parse(await readFile(join(pagesDir, f), 'utf8')) as PageMetadata); } catch { /* skip */ }
    }
  }
  return out.sort((a, b) => a.savedAt.localeCompare(b.savedAt));
}

async function loadEntries(vaultDir: string, pageId: string): Promise<VaultEntry[]> {
  const p = join(vaultDir, 'notes', `${pageId}.json`);
  if (!(await exists(p))) return [];
  try { return JSON.parse(await readFile(p, 'utf8')) as VaultEntry[]; } catch { return []; }
}

function pageMarkdown(meta: PageMetadata, content: string, entries: VaultEntry[]): string {
  const lines: string[] = [];
  lines.push(`# ${meta.title}`);
  lines.push('');
  lines.push(`- **URL:** ${meta.url}`);
  if (meta.author) lines.push(`- **Author:** ${meta.author}`);
  lines.push(`- **Saved:** ${meta.savedAt}`);
  if (meta.tags.length) lines.push(`- **Tags:** ${meta.tags.map(t => `#${t}`).join(' ')}`);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(content);
  const highlights = entries.filter(e => e.type === 'highlight');
  const notes = entries.filter(e => e.type === 'note');
  if (highlights.length) {
    lines.push('');
    lines.push('## Highlights');
    for (const h of highlights) lines.push(`> ${h.text}`);
  }
  if (notes.length) {
    lines.push('');
    lines.push('## Notes');
    for (const n of notes) lines.push(`- ${n.text}`);
  }
  return lines.join('\n') + '\n';
}

function pageXhtml(meta: PageMetadata, contentHtml: string, entries: VaultEntry[]): string {
  const body = `<h1>${escapeXml(meta.title)}</h1>
<p><em>${escapeXml(meta.url)}</em></p>
${contentHtml}`;
  const extras = entries.map(e => `<blockquote><p>${escapeXml(e.text)}</p></blockquote>`).join('\n');
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><title>${escapeXml(meta.title)}</title></head>
<body>
${body}
${extras}
</body>
</html>
`;
}

export async function exportVault(vaultDir: string, outDir: string): Promise<ExportResult> {
  const pages = await loadPages(vaultDir);
  const markdownDir = join(outDir, 'markdown');
  const epubDir = join(outDir, 'epub');
  const pdfDir = join(outDir, 'pdf');
  await mkdir(join(markdownDir, 'pages'), { recursive: true });
  await mkdir(join(epubDir, 'OEBPS'), { recursive: true });
  await mkdir(pdfDir, { recursive: true });

  const files: string[] = [];
  const indexLines: string[] = ['# LinkVault Export', '', `Exported ${pages.length} page(s).`, '', '## Pages', ''];

  for (const meta of pages) {
    const htmlPath = join(vaultDir, meta.file);
    let html = '';
    try { html = await readFile(htmlPath, 'utf8'); } catch { html = ''; }
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const bodyHtml = bodyMatch ? bodyMatch[1] : html;
    const text = stripHtml(bodyHtml);
    const entries = await loadEntries(vaultDir, meta.id);

    // Markdown
    const md = pageMarkdown(meta, text, entries);
    const mdPath = join(markdownDir, 'pages', `${meta.id}.md`);
    await writeFile(mdPath, md, 'utf8');
    files.push(mdPath);

    // PDF-ready (printable HTML)
    const pdfHtml = `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>${escapeXml(meta.title)}</title><style>body{max-width:760px;margin:2rem auto;padding:0 1rem;font-family:Georgia,serif;line-height:1.6;color:#222}</style></head><body>${bodyHtml}</body></html>\n`;
    const pdfPath = join(pdfDir, `${meta.id}.html`);
    await writeFile(pdfPath, pdfHtml, 'utf8');
    files.push(pdfPath);

    // ePub-ready XHTML
    const xhtml = pageXhtml(meta, bodyHtml, entries);
    const xhtmlPath = join(epubDir, 'OEBPS', `${meta.id}.xhtml`);
    await writeFile(xhtmlPath, xhtml, 'utf8');
    files.push(xhtmlPath);

    indexLines.push(`- [${meta.title}](pages/${meta.id}.md) — ${meta.url}`);
  }

  const indexMd = indexLines.join('\n') + '\n';
  const indexPath = join(markdownDir, 'index.md');
  await writeFile(indexPath, indexMd, 'utf8');
  files.push(indexPath);

  // ePub container files
  await writeFile(join(epubDir, 'mimetype'), 'application/epub+zip', 'utf8');
  const manifestItems = pages.map((p, i) => `    <item id="page-${i}" href="OEBPS/${p.id}.xhtml" media-type="application/xhtml+xml"/>`).join('\n');
  const spineItems = pages.map((p, i) => `    <itemref idref="page-${i}"/>`).join('\n');
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="vault-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="vault-id">linkvault-${Date.now()}</dc:identifier>
    <dc:title>LinkVault Export</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
${manifestItems}
  </manifest>
  <spine>
${spineItems}
  </spine>
</package>
`;
  await writeFile(join(epubDir, 'content.opf'), opf, 'utf8');
  files.push(join(epubDir, 'content.opf'));
  await writeFile(join(epubDir, 'mimetype'), 'application/epub+zip', 'utf8');
  files.push(join(epubDir, 'mimetype'));

  // PDF-ready index
  const pdfIndex = `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>LinkVault Export</title></head><body><h1>LinkVault Export</h1><ul>${pages.map(p => `<li><a href="${p.id}.html">${escapeXml(p.title)}</a></li>`).join('')}</ul></body></html>\n`;
  const pdfIndexPath = join(pdfDir, 'index.html');
  await writeFile(pdfIndexPath, pdfIndex, 'utf8');
  files.push(pdfIndexPath);

  return { outDir, markdownDir, epubDir, pdfDir, pageCount: pages.length, files };
}
