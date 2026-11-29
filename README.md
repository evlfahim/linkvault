# LinkVault

A local-first vault that saves web pages as readable offline files and links highlights, notes and pages together with backlinks — so your reading becomes a connected knowledge base instead of a URL list.

Everything lives in a plain folder on your machine (no accounts, no paid services).

## Features

- Save a URL as a self-contained offline page (HTML + assets) with title, author and date
- Highlight and annotate saved pages; notes stored alongside the page
- Backlink graph: pages, highlights and notes link to each other and to a vault index
- Full-text search across titles, page content, highlights and notes
- One-click export to Markdown / PDF-ready / ePub-ready bundles
- Tagging and collections for organizing saved pages
- Dark/night reading mode for saved pages
- Import/export of the whole vault as a portable folder

## Requirements

- Node.js 20+ (developed on Node 22)
- npm

## Install & build

```bash
npm install
npm run build      # compiles TypeScript to dist/ and copies the UI assets
npm test           # runs the vitest suite
```

## Run the web UI

```bash
npm run ui
```

This builds the project and starts the local server, then opens the UI at <http://localhost:4173/>.

Environment variables:

- `VAULT_DIR` — vault directory (default: `./vault`)
- `PORT` — port (default: `4173`)

Example:

```bash
VAULT_DIR=./my-vault PORT=8080 npm run ui
```

The UI provides:

- **List** — all saved pages, newest first
- **Reader** — rendered offline page with night/dark mode toggle (persisted in localStorage, respects `prefers-color-scheme`)
- **Search** — full-text search across titles, content, highlights and notes
- **Graph** — backlink view of pages, highlights and notes

## CLI / core library

The framework-agnostic core lives in `src/core/` and is exported from the package root (`dist/core/index.js`). Example usage:

```ts
import {
  initVault, savePage, addHighlight, addNote, listEntries,
  searchVault, buildBacklinkIndex, addTags, listPagesByTag,
  exportVault, exportVaultFolder, importVault,
} from 'linkvault';

await initVault('./vault');
const { page } = await savePage('./vault', 'https://example.com/article');
await addHighlight('./vault', page.id, 'a memorable sentence');
await addNote('./vault', page.id, 'my takeaway');
await addTags('./vault', page.id, ['reading', 'ai']);

const results = await searchVault('./vault', 'sentence');
const index = await buildBacklinkIndex('./vault');

await exportVault('./vault', './vault-export');          // Markdown + PDF-ready + ePub-ready
await exportVaultFolder('./vault', './vault-backup');    // portable folder
await importVault('./vault-backup', './vault-restored'); // round-trip restore
```

### Vault layout

```
vault/
  manifest.json      # vault version, id, timestamps
  pages/             # one <id>.html + <id>.json per saved page
  notes/             # highlight/note entries per page (<pageId>.json)
  index/             # collections.json (named collections of pages)
```

Backlinks are **computed**, not stored: `buildBacklinkIndex()` scans `pages/` and `notes/` on demand and resolves `[[...]]` mentions (by page id, exact title, or partial title match).

## Browser extension

The Manifest V3 extension in `extension/` saves the current page and searches the vault.

1. Start the vault server (`npm run ui`). The default URL is `http://localhost:4173`; if you use a different `PORT`, set the server URL in the popup (the URL field at the top) or edit `linkvault_server_url` in `extension/manifest.json`.
2. Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, click **Load unpacked** and select the `extension/` directory.
3. Click the LinkVault toolbar button or the in-page **Save to LinkVault** button.

The popup reads the server URL from `chrome.storage.local` (set via the URL field), falling back to the `linkvault_server_url` value in `extension/manifest.json`, then to `http://localhost:4173`. The content script uses the same resolution order.

The content script injects a save button on every page; the popup offers Save-this-page, live search and a recent-pages list.

## Obsidian plugin

The plugin in `obsidian-plugin/` imports the same core package (compiled to CommonJS in `obsidian-plugin/vendor/core/`).

Build it:

```bash
npm run plugin:build
```

Install:

1. Copy `obsidian-plugin/` (including `vendor/core/`) into your vault's `.obsidian/plugins/linkvault/` directory.
2. In Obsidian, enable **LinkVault** under Settings → Community plugins.
3. Use the commands **Save URL to LinkVault** and **Search LinkVault** from the command palette.

## Export formats

`exportVault(vaultDir, outDir)` produces:

- `markdown/` — `index.md` plus one `.md` per page (title, URL, author, tags, content, highlights, notes)
- `pdf/` — printable per-page HTML plus an `index.html` (open in a browser and print to PDF)
- `epub/` — `mimetype`, `content.opf`, `OEBPS/*.xhtml` (ePub-ready folder)

## Development

```bash
npm test           # vitest suite
npm run typecheck  # tsc --noEmit
npm run build      # compile + copy UI assets
npm run plugin:build  # compile core to CommonJS for the Obsidian plugin
```

Tests use temporary directories and fixtures under `test/fixtures/`; no network access is required.
