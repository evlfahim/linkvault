// Pure helpers for the LinkVault Obsidian plugin (no Obsidian imports).
const core = require('../vendor/core/index.js');

async function ensureVault(vaultDir) {
  await core.initVault(vaultDir);
  return vaultDir;
}

async function saveUrl(vaultDir, url) {
  await ensureVault(vaultDir);
  const { page } = await core.savePage(vaultDir, url);
  return page;
}

async function search(vaultDir, query, limit = 20) {
  await ensureVault(vaultDir);
  return core.searchVault(vaultDir, query, { limit });
}

module.exports = { saveUrl, search, ensureVault };
