(() => {
  const SERVER = 'http://localhost:4173';
  if (document.getElementById('linkvault-save-btn')) return;
  const btn = document.createElement('button');
  btn.id = 'linkvault-save-btn';
  btn.textContent = 'Save to LinkVault';
  Object.assign(btn.style, {
    position: 'fixed', bottom: '24px', right: '24px', zIndex: '2147483647',
    padding: '10px 16px', borderRadius: '999px', border: 'none',
    background: '#1f6feb', color: '#fff', font: '600 14px system-ui, sans-serif',
    cursor: 'pointer', boxShadow: '0 4px 14px rgba(0,0,0,.35)'
  });
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const res = await fetch(`${SERVER}/api/pages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ url: location.href })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const page = await res.json();
      btn.textContent = 'Saved ✓';
      btn.style.background = '#1a7f37';
      setTimeout(() => { btn.textContent = 'Save to LinkVault'; btn.style.background = '#1f6feb'; btn.disabled = false; }, 2500);
    } catch (err) {
      btn.textContent = 'LinkVault not running';
      btn.style.background = '#b42318';
      setTimeout(() => { btn.textContent = 'Save to LinkVault'; btn.style.background = '#1f6feb'; btn.disabled = false; }, 3000);
    }
  });
  document.body.appendChild(btn);
})();
