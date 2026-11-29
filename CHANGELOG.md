# Changelog

## 0.1.0

Initial release.

- Vault init: plain-file vault directory (`pages/`, `notes/`, `index/`) with a manifest; idempotent init
- Page saving: fetch a URL, extract readable HTML + assets, write a self-contained page file with title/author/date; content-type check with a clear error for non-HTML endpoints
- Highlights and notes: store highlight/note entries linked to a page id; add/list/delete
- Backlink index: computed page↔note links with `[[...]]` mention resolution (id, exact title, partial title)
- Full-text search across titles, content, highlights and notes, with ranking and filtering
- Tagging and collections: assign tags to pages, list pages by tag
- One-click export: Markdown bundle, PDF-ready folder, ePub-ready folder
- Night/dark reading mode and a local web UI (list, reader, search, graph) served by a tiny Node server
- Vault import/export as a portable folder (round-trip)
- Browser extension (Manifest V3): content script to save the current page, popup to search/open the vault; server URL configurable via popup settings or manifest value
- Obsidian plugin: imports the same core package; commands to save a URL and search the vault
