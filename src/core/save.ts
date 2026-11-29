import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';

export interface PageMetadata {
  id: string;
  url: string;
  title: string;
  author?: string;
  description?: string;
  savedAt: string;
  sourceFormat: 'html';
  file: string;
  tags: string[];
}

export interface SavePageResult {
  page: PageMetadata;
  htmlPath: string;
  metaPath: string;
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'page';
}

function extractMeta(html: string, name: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i');
  const m = html.match(re);
  if (m) return m[1].trim();
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`, 'i');
  const m2 = html.match(re2);
  return m2 ? m2[1].trim() : undefined;
}

function extractTitle(html: string): string {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? m[1].replace(/\s+/g, ' ').trim() : 'Untitled';
}

function stripNoise(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<header[\s\S]*?<\/header>/gi, '');
}

function extractMain(html: string): string {
  const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const content = body ? body[1] : html;
  const article = content.match(/<article[\s\S]*?<\/article>/i);
  const main = content.match(/<main[\s\S]*?<\/main>/i);
  const picked = article ? article[0] : main ? main[0] : content;
  return stripNoise(picked).trim();
}

async function fetchText(url: string): Promise<{ text: string; contentType?: string }> {
  if (url.startsWith('file://')) {
    const p = fileURLToPath(url);
    const ext = p.split('.').pop()?.toLowerCase();
    const contentType = ext === 'html' || ext === 'htm' || ext === 'xhtml' ? 'text/html' : ext === 'txt' ? 'text/plain' : ext ? `application/${ext}` : undefined;
    return { text: await readFile(p, 'utf8'), contentType };
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${res.statusText}`);
  const contentType = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase() || undefined;
  return { text: await res.text(), contentType };
}

function assertHtml(contentType: string | undefined, text: string, url: string): void {
  if (contentType) {
    const ok = contentType === 'text/html' || contentType === 'application/xhtml+xml' || contentType.endsWith('+xml');
    if (!ok) throw new Error(`Unsupported content type "${contentType}" for ${url}: expected an HTML page`);
    return;
  }
  // No content-type: sniff for HTML markup
  if (!/<\s*(html|body|article|main|div|p|h[1-6])[\s>]/i.test(text)) {
    throw new Error(`Unsupported content for ${url}: expected an HTML page (no content-type header and no HTML markup found)`);
  }
}

async function fetchBinary(url: string): Promise<{ data: Buffer; mime: string }> {
  if (url.startsWith('file://')) {
    const p = fileURLToPath(url);
    const ext = p.split('.').pop()?.toLowerCase();
    const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'gif' ? 'image/gif' : ext === 'svg' ? 'image/svg+xml' : ext === 'webp' ? 'image/webp' : 'application/octet-stream';
    return { data: await readFile(p), mime };
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  const mime = res.headers.get('content-type')?.split(';')[0] || 'application/octet-stream';
  return { data: Buffer.from(await res.arrayBuffer()), mime };
}

async function inlineImages(html: string, baseUrl: string): Promise<string> {
  const imgRe = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi;
  const matches = [...html.matchAll(imgRe)];
  let out = html;
  for (const m of matches) {
    const src = m[1];
    if (src.startsWith('data:')) continue;
    try {
      const abs = new URL(src, baseUrl).toString();
      const { data, mime } = await fetchBinary(abs);
      const dataUri = `data:${mime};base64,${data.toString('base64')}`;
      out = out.replace(m[0], m[0].replace(/src=["'][^"']+["']/i, `src="${dataUri}"`));
    } catch {
      // leave broken image as-is
    }
  }
  return out;
}

export async function savePage(vaultDir: string, url: string): Promise<SavePageResult> {
  const { text: html, contentType } = await fetchText(url);
  assertHtml(contentType, html, url);
  const title = extractTitle(html);
  const author = extractMeta(html, 'author');
  const description = extractMeta(html, 'description');
  const id = `${slugify(title)}-${createHash('sha1').update(url).digest('hex').slice(0, 8)}`;
  const pagesDir = join(vaultDir, 'pages');
  await mkdir(pagesDir, { recursive: true });
  const main = extractMain(html);
  const inlined = await inlineImages(main, url);
  const doc = `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n<style>body{max-width:760px;margin:2rem auto;padding:0 1rem;font-family:Georgia,serif;line-height:1.6;color:#222}img{max-width:100%}</style>\n</head>\n<body>\n${inlined}\n</body>\n</html>\n`;
  const htmlPath = join(pagesDir, `${id}.html`);
  await writeFile(htmlPath, doc, 'utf8');
  const meta: PageMetadata = {
    id, url, title, author, description,
    savedAt: new Date().toISOString(),
    sourceFormat: 'html',
    file: `pages/${id}.html`,
    tags: [],
  };
  const metaPath = join(pagesDir, `${id}.json`);
  await writeFile(metaPath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
  return { page: meta, htmlPath, metaPath };
}
