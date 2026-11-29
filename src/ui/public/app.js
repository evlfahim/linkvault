const app = document.getElementById('app');
const themeToggle = document.getElementById('theme-toggle');
const navButtons = document.querySelectorAll('nav button');

// night mode
const savedTheme = localStorage.getItem('linkvault-theme');
if (savedTheme === 'night' || (!savedTheme && matchMedia('(prefers-color-scheme: dark)').matches)) {
  document.body.classList.add('night');
  themeToggle.textContent = '☀️';
}
themeToggle.addEventListener('click', () => {
  const night = document.body.classList.toggle('night');
  themeToggle.textContent = night ? '☀️' : '🌙';
  localStorage.setItem('linkvault-theme', night ? 'night' : 'day');
});

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmtDate = iso => { try { return new Date(iso).toLocaleString(); } catch { return iso; } };

let currentView = 'list';
let currentPageId = null;

navButtons.forEach(b => b.addEventListener('click', () => {
  navButtons.forEach(x => x.classList.remove('active'));
  b.classList.add('active');
  currentView = b.dataset.view;
  currentPageId = null;
  render();
}));

async function api(path, opts) {
  const res = await fetch(path, opts);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

async function render() {
  if (currentView === 'list') return renderList();
  if (currentView === 'search') return renderSearch();
  if (currentView === 'graph') return renderGraph();
}

async function renderList() {
  const pages = await api('/api/pages');
  if (!pages.length) { app.innerHTML = '<div class="empty">No pages yet. Save a URL with the CLI or extension.</div>'; return; }
  app.innerHTML = pages.map(p => `
    <div class="card">
      <h2><button class="link" data-open="${esc(p.id)}">${esc(p.title)}</button></h2>
      <div class="meta">${esc(p.url)} · ${fmtDate(p.savedAt)}</div>
      <div style="margin-top:0.4rem">${p.tags.map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
    </div>`).join('');
  app.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openPage(b.dataset.open)));
}

async function openPage(id) {
  currentPageId = id;
  const data = await api(`/api/pages/${encodeURIComponent(id)}`);
  const { page, html, entries, backlinks } = data;
  app.innerHTML = `
    <button class="link" id="back">← back to list</button>
    <div class="card">
      <h2>${esc(page.title)}</h2>
      <div class="meta">${esc(page.url)} · saved ${fmtDate(page.savedAt)}${page.author ? ' · ' + esc(page.author) : ''}</div>
      <div style="margin-top:0.4rem">${page.tags.map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
    </div>
    <div class="card reader-body">${html}</div>
    <div class="card">
      <h2>Highlights &amp; notes</h2>
      <div id="entries"></div>
      <form id="entry-form" style="display:flex;gap:0.5rem;margin-top:0.5rem">
        <select id="entry-type"><option value="highlight">Highlight</option><option value="note">Note</option></select>
        <input type="text" id="entry-text" placeholder="Add a highlight or note…" required>
        <button class="primary" type="submit">Add</button>
      </form>
    </div>
    <div class="card">
      <h2>Backlinks</h2>
      <div class="meta">Mentioned by: ${backlinks.mentionedBy.length ? backlinks.mentionedBy.map(id => esc(id)).join(', ') : 'none'}</div>
      <div class="meta">Mentions: ${backlinks.mentions.length ? backlinks.mentions.map(id => esc(id)).join(', ') : 'none'}</div>
    </div>`;
  document.getElementById('back').addEventListener('click', () => { currentPageId = null; renderList(); });
  const entriesEl = document.getElementById('entries');
  const renderEntries = () => {
    entriesEl.innerHTML = entries.length ? entries.map(e => `
      <div class="entry"><button data-del="${esc(e.id)}" title="Delete">✕</button>
        <div class="kind">${esc(e.type)} · ${fmtDate(e.createdAt)}</div>
        <div>${esc(e.text)}</div>
      </div>`).join('') : '<div class="meta">No highlights or notes yet.</div>';
    entriesEl.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      await api(`/api/pages/${encodeURIComponent(id)}/entries/${encodeURIComponent(b.dataset.del)}`, { method: 'DELETE' });
      const fresh = await api(`/api/pages/${encodeURIComponent(id)}`);
      entries.length = 0; entries.push(...fresh.entries);
      renderEntries();
    }));
  };
  renderEntries();
  document.getElementById('entry-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const text = document.getElementById('entry-text').value.trim();
    if (!text) return;
    const type = document.getElementById('entry-type').value;
    const entry = await api(`/api/pages/${encodeURIComponent(id)}/entries`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type, text }),
    });
    entries.push(entry);
    document.getElementById('entry-text').value = '';
    renderEntries();
  });
}

async function renderSearch() {
  app.innerHTML = `
    <div class="card">
      <form id="search-form"><input type="text" id="search-q" placeholder="Search titles, content, highlights, notes…" autofocus></form>
      <div id="search-results" style="margin-top:0.75rem"></div>
    </div>`;
  const q = document.getElementById('search-q');
  const results = document.getElementById('search-results');
  const run = async () => {
    const query = q.value.trim();
    if (!query) { results.innerHTML = ''; return; }
    const hits = await api(`/api/search?q=${encodeURIComponent(query)}`);
    results.innerHTML = hits.length ? hits.map(h => `
      <div class="card search-hit" data-page="${esc(h.pageId)}">
        <div class="meta">${esc(h.kind)} · ${esc(h.title)}</div>
        <div class="snippet">${esc(h.snippet)}</div>
      </div>`).join('') : '<div class="empty">No matches.</div>';
    results.querySelectorAll('[data-page]').forEach(el => el.addEventListener('click', () => openPage(el.dataset.page)));
  };
  document.getElementById('search-form').addEventListener('submit', e => { e.preventDefault(); run(); });
  q.addEventListener('input', () => { clearTimeout(q._t); q._t = setTimeout(run, 250); });
}

async function renderGraph() {
  const { nodes, edges } = await api('/api/graph');
  if (!nodes.length) { app.innerHTML = '<div class="empty">No pages yet.</div>'; return; }
  const W = 900, H = 520, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 60;
  const pos = new Map();
  nodes.forEach((n, i) => {
    const a = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
    pos.set(n.id, { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) });
  });
  const edgeSvg = edges.map(e => {
    const a = pos.get(e.from), b = pos.get(e.to);
    if (!a || !b) return '';
    return `<line class="graph-edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
  }).join('');
  const nodeSvg = nodes.map(n => {
    const p = pos.get(n.id);
    return `<g class="graph-node" data-open="${esc(n.id)}">
      <circle cx="${p.x}" cy="${p.y}" r="10"/>
      <text x="${p.x}" y="${p.y - 16}" text-anchor="middle">${esc(n.title.slice(0, 28))}</text>
    </g>`;
  }).join('');
  app.innerHTML = `<div class="card"><svg viewBox="0 0 ${W} ${H}" width="100%" style="background:var(--panel);border-radius:8px">${edgeSvg}${nodeSvg}</svg></div>`;
  app.querySelectorAll('[data-open]').forEach(g => g.addEventListener('click', () => openPage(g.dataset.open)));
}

render();
