# LinkVault

**A local-first vault that saves web pages as readable offline files and links highlights, notes and pages together with backlinks — so your reading becomes a connected knowledge base instead of a URL list.**

![LinkVault desktop](docs/screenshots/desktop.png)

![LinkVault mobile](docs/screenshots/mobile.png)

Everything lives in a plain folder on your machine — no accounts, no paid services, no cloud.

## Why LinkVault?

Bookmark managers store URLs; LinkVault keeps the page, the context and the connections.

| Tool | What it does | What it misses |
| --- | --- | --- |
| JonasCz/save-for-offline | Saves pages offline | Title-only search, no notes or backlinks |
| paulkoegel/redux-offline-docs | Offline docs export | Single-format PDF/ePub, no interactivity |
| ernesto-elsaesser/OfflineWebView | Single-page archive | No organization or linking |
| nicohaenggi/SafariBooks-Downloader | One-off ePub download | No notes or backlinks |
| KrisYu/Octobook | GitBook reader | No personal notes/highlights |
| IAmJordanX/Aizoban | Manga reader | Not a general web organizer |
| **LinkVault** | Offline pages + highlights + notes + backlinks + search + export | — |

## Features

- Save a URL as a self-contained offline page (HTML + assets) with title, author and date
- Highlight and annotate saved pages; notes stored alongside the page
- Backlink graph: pages, highlights and notes link to each other and to a vault index
- Full-text search across titles, page content, highlights and notes
- One-click export to Markdown / PDF-ready / ePub-ready bundles
- Tagging and collections for organizing saved pages
- Dark/night reading mode for saved pages
- Import/export of the whole vault as a portable folder
- Local-only storage (plain files in a vault directory)

## Install & run

Requirements: Node.js 20+ (developed on Node 22) and npm.

```bash
npm install
npm run build      # compiles TypeScript to dist/ and copies the UI assets
npm run ui         # build + start the local server
```

Then open <http://localhost:4173/>.

Environment variables:

- `VAULT_DIR` — vault directory (default: `./vault`)
- `PORT` — port (default: `4173`)

```bash
VAULT_DIR=./my-vault PORT=8080 npm run ui
```

The UI provides a **List** of saved pages (newest first), a **Reader** with night/dark mode (persisted, respects `prefers-color-scheme`), **Search** across titles/content/highlights/notes, and a **Graph** view of backlinks.

## Tests

```bash
npm test           # vitest suite (uses temp dirs + fixtures, no network)
npm run typecheck  # tsc --noEmit
```

## CLI / core library

The framework-agnostic core lives in `src/core/` and is exported from the package root (`dist/core/index.js`).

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

## Obsidian plugin

The plugin in `obsidian-plugin/` imports the same core package (compiled to CommonJS in `obsidian-plugin/vendor/core/`).

```bash
npm run plugin:build
```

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
