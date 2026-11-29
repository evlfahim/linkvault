const DEFAULT_SERVER = 'http://localhost:4173';
const results = document.getElementById('results');
const search = document.getElementById('search');
const saveBtn = document.getElementById('save-btn');
const openVault = document.getElementById('open-vault');
const serverForm = document.getElementById('server-form');
const serverUrl = document.getElementById('server-url');

let SERVER = DEFAULT_SERVER;

function manifestDefault() {
  try {
    const m = chrome.runtime.getManifest();
    return (m && m.linkvault_server_url) || DEFAULT_SERVER;
  } catch { return DEFAULT_SERVER; }
}

async function loadServerUrl() {
  try {
    const stored = await chrome.storage.local.get('serverUrl');
    if (stored && stored.serverUrl) return stored.serverUrl.replace(/\/+$/, '');
  } catch { /* fall through */ }
  return manifestDefault().replace(/\/+$/, '');
}

async function api(path, opts) {
  const res = await fetch(`${SERVER}${path}`, opts);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function render(items, emptyMsg) {
  results.innerHTML = '';
  if (!items.length) {
    const li = document.createElement('li');
    li.className = 'empty'; li.textContent = emptyMsg;
    results.appendChild(li); return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    const t = document.createElement('div'); t.className = 'title'; t.textContent = item.title ?? item.page?.title ?? 'Untitled';
    const m = document.createElement('div'); m.className = 'meta';
    m.textContent = item.url ?? item.page?.url ?? (item.snippet ?? '');
    li.append(t, m);
    li.addEventListener('click', () => {
      const id = item.pageId ?? item.id ?? item.page?.id;
      if (id) chrome.tabs.create({ url: `${SERVER}/?page=${encodeURIComponent(id)}` });
    });
    results.appendChild(li);
  }
}

async function load() {
  const q = search.value.trim();
  try {
    if (q) {
      const hits = await api(`/api/search?q=${encodeURIComponent(q)}`);
      render(hits, 'No matches');
    } else {
      const pages = await api('/api/pages');
      render(pages.slice(0, 20), 'Vault is empty — save a page first');
    }
  } catch {
    render([], `LinkVault server not running at ${SERVER} — start it with: npm run ui`);
  }
}

let timer;
search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 200); });

saveBtn.addEventListener('click', async () => {
  saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await api('/api/pages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: tab.url })
    });
    saveBtn.textContent = 'Saved ✓';
    await load();
  } catch {
    saveBtn.textContent = 'Save failed';
  } finally {
    setTimeout(() => { saveBtn.disabled = false; saveBtn.textContent = 'Save this page'; }, 2000);
  }
});

openVault.addEventListener('click', (e) => { e.preventDefault(); chrome.tabs.create({ url: SERVER }); });

serverForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = serverUrl.value.trim().replace(/\/+$/, '');
  if (!url) return;
  try {
    await chrome.storage.local.set({ serverUrl: url });
  } catch { /* ignore */ }
  SERVER = url;
  openVault.href = url;
  await load();
});

(async () => {
  SERVER = await loadServerUrl();
  serverUrl.value = SERVER;
  openVault.href = SERVER;
  await load();
})();
