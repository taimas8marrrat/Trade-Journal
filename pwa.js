/* Registers the service worker (only on http/https, so opening index.html from a folder still works)
   and offers a reload when a new version has been installed. */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || document.getElementById('tj-update')) return;
    const bar = document.createElement('div');
    bar.id = 'tj-update';
    bar.setAttribute('role', 'status');
    bar.style.cssText = 'position:fixed;left:12px;right:12px;bottom:84px;z-index:60;display:flex;gap:12px;align-items:center;justify-content:space-between;padding:12px 14px;border-radius:12px;background:#1d4ed8;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)';
    const msg = document.createElement('span'); msg.textContent = 'A new version of Trade Journal is ready.';
    const btn = document.createElement('button'); btn.textContent = 'Reload';
    btn.style.cssText = 'border:0;border-radius:8px;padding:10px 14px;font:inherit;font-weight:600;background:#fff;color:#1d4ed8;cursor:pointer;min-height:44px';
    btn.onclick = () => location.reload();
    bar.append(msg, btn); document.body.appendChild(bar);
  });
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(err => { if (window.console) console.warn('Offline mode is unavailable:', err); }); });
}
