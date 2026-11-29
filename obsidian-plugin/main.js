/* LinkVault Obsidian plugin — saves URLs into a local vault and searches it. */
const { Plugin, Notice, Modal, Setting, TextComponent } = require('obsidian');
const path = require('path');
const { saveUrl, search, ensureVault } = require('./src/vault-actions.js');

class SaveUrlModal extends Modal {
  constructor(app, vaultDir, onSaved) {
    super(app);
    this.vaultDir = vaultDir;
    this.onSaved = onSaved;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl('h2', { text: 'Save URL to LinkVault' });
    this.input = new TextComponent(contentEl);
    this.input.setPlaceholder('https://example.com/article');
    this.input.inputEl.style.width = '100%';
    new Setting(contentEl)
      .addButton(btn => btn.setButtonText('Save').setCta().onClick(async () => {
        const url = this.input.getValue().trim();
        if (!url) return;
        btn.setDisabled(true);
        try {
          const page = await saveUrl(this.vaultDir, url);
          new Notice(`Saved: ${page.title}`);
          this.onSaved && this.onSaved(page);
          this.close();
        } catch (err) {
          new Notice(`Save failed: ${err.message}`);
          btn.setDisabled(false);
        }
      }))
      .addButton(btn => btn.setButtonText('Cancel').onClick(() => this.close()));
  }
  onClose() { this.contentEl.empty(); }
}

class SearchModal extends Modal {
  constructor(app, vaultDir) {
    super(app);
    this.vaultDir = vaultDir;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.createEl('h2', { text: 'LinkVault search' });
    this.input = new TextComponent(contentEl);
    this.input.setPlaceholder('Search pages, highlights, notes…');
    this.input.inputEl.style.width = '100%';
    this.resultsEl = contentEl.createDiv();
    this.input.inputEl.addEventListener('input', () => this.run());
    this.run();
  }
  async run() {
    const q = this.input.getValue().trim();
    this.resultsEl.empty();
    if (!q) return;
    try {
      const results = await search(this.vaultDir, q, 20);
      if (results.length === 0) {
        this.resultsEl.createEl('p', { text: 'No results.' });
        return;
      }
      for (const r of results) {
        const div = this.resultsEl.createDiv({ cls: 'linkvault-result' });
        div.createEl('strong', { text: `[${r.kind}] ${r.title}` });
        div.createEl('div', { text: r.snippet, cls: 'linkvault-snippet' });
      }
    } catch (err) {
      this.resultsEl.createEl('p', { text: `Search failed: ${err.message}` });
    }
  }
  onClose() { this.contentEl.empty(); }
}

module.exports = class LinkVaultPlugin extends Plugin {
  async onload() {
    const base = (this.app.vault.adapter && (this.app.vault.adapter.basePath || this.app.vault.adapter.getBasePath?.())) || '';
    this.vaultDir = path.join(base, '.linkvault');
    await ensureVault(this.vaultDir);

    this.addCommand({
      id: 'save-url',
      name: 'Save URL to LinkVault',
      callback: () => new SaveUrlModal(this.app, this.vaultDir, () => {}).open(),
    });

    this.addCommand({
      id: 'search-vault',
      name: 'Search LinkVault',
      callback: () => new SearchModal(this.app, this.vaultDir).open(),
    });
  }
  onunload() {}
};
