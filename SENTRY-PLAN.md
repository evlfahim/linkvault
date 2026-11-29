# LinkVault

> A local-first vault that saves web pages as readable offline files and links highlights, notes and pages together with backlinks, so your reading becomes a connected knowledge base instead of a URL list.

Task: LinkVault: offline reading/link organizer that saves web pages, highlights and notes into a local vault with backlinks and one-click export; better than bookmark managers by keeping context, not just URLs #productivity #obsidian #web _(idea from Jarvis)_

## Why it is better than what exists
- JonasCz/save-for-offline (abandoned, title-only search, no notes/backlinks)
- paulkoegel/redux-offline-docs (single-format PDF/ePub export, no interactivity)
- ernesto-elsaesser/OfflineWebView (single-page archive, no organization or linking)
- nicohaenggi/SafariBooks-Downloader (one-off ePub download, no notes or backlinks)
- KrisYu/Octobook (gitbook reader, no personal notes/highlights)
- IAmJordanX/Aizoban (manga reader, not a general web organizer)

## Features
- Save a URL as a self-contained offline page (HTML + assets) with title, author and date
- Highlight and annotate saved pages; notes stored alongside the page
- Backlink graph: pages, highlights and notes link to each other and to a vault index
- Full-text search across titles, page content, highlights and notes
- One-click export to Markdown/PDF/ePub bundle
- Local-only storage (plain files in a vault directory), no accounts or paid services
- Tagging and collections for organizing saved pages
- Dark/night reading mode for saved pages
- Import/export of the whole vault as a portable folder

## Stack
TypeScript/Node (core library) + plain web UI (vanilla TS, no build-heavy framework), storage as plain HTML/Markdown files in a local vault directory

## Becoming a plugin
Core logic (save, archive, search, backlinks, export) lives in a framework-agnostic TypeScript package with no DOM dependency; wrap it as a browser extension (content script + popup) or an Obsidian plugin by importing the core and rendering a small UI, keeping the vault format identical.

## Steps
- [x] 1. Set up npm project with TypeScript, vitest and a src/core directory; add a failing test for vault init and run it
- [x] 2. Implement vault init: create vault directory structure (pages/, notes/, index) and a manifest file; test that init is idempotent
- [x] 3. Implement page saving: fetch URL, extract readable HTML + assets, write self-contained page file and metadata; test with a local fixture page
- [x] 4. Implement highlights and notes: store highlight/note entries linked to a page id; test add/list/delete
- [x] 5. Implement backlink index: scan vault files and build page->note and note->page links; test graph queries
- [x] 6. Implement full-text search across titles, content, highlights and notes; test ranking and filtering
- [x] 7. Implement tagging and collections: assign tags to pages, list pages by tag; test tag filtering
- [x] 8. Implement one-click export: render vault to Markdown bundle and PDF/ePub-ready folder; test export output files exist and contain expected content
- [x] 9. Implement night/dark reading mode and a local web UI (list, reader, search, graph view) served by a tiny Node server
- [x] 10. Implement vault import/export as a portable folder; test round-trip
- [x] 11. Add browser extension wrapper: content script to save current page, popup to search/open vault, using the same core package
- [x] 12. Add Obsidian plugin wrapper: plugin entry importing core, command to save current URL and vault search
- [x] 13. Write README with how to run locally, how to use the CLI/UI, and how to build the extension/plugin
- [x] 14. Fix export.ts duplicate epub/mimetype write and make POST /api/pages/:id/entries, /tags return 404 for missing pages (and 400 for malformed JSON)
- [ ] 15. Make the extension read the vault server URL from popup settings or a configurable env/manifest value instead of hardcoding localhost:4173
- [ ] 16. Add a content-type/HTML check in savePage with a clear error for non-HTML endpoints
- [ ] 17. Correct the README vault layout (index/ stores collections.json; backlinks are computed) and consider fuzzy/partial backlink matching
