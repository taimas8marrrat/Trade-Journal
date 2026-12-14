/* Sets the saved theme before the page paints, so there is no dark or light flash on start.
   Also hides the page when it is shown inside another site's frame (clickjacking protection),
   and offers a repair screen if the app does not start. */
if (window.top !== window.self) document.documentElement.style.display = 'none';
(function () {
  try {
    var t = localStorage.getItem('traiderka-theme') || localStorage.getItem('tj-theme') || 'light';
    var light = t === 'light' || (t === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
  } catch (e) { /* storage blocked: the app sets the theme after it loads */ }

  /* If the app is still on its loading screen after 8 seconds, show a way out instead of freezing. */
  function started() { return !!(window.TJ && window.TJ.S && window.TJ.S.loaded); }
  function recover() {
    if (started()) return;
    var v = document.getElementById('view');
    if (!v) return;
    v.textContent = '';
    var box = document.createElement('div'); box.className = 'empty';
    var p = document.createElement('p'); p.textContent = 'Traiderka could not start. Some app files may be missing or out of date. Your trades are safe in this browser.';
    var b1 = document.createElement('button'); b1.className = 'btn'; b1.textContent = 'Reload'; b1.onclick = function () { location.reload(); };
    var b2 = document.createElement('button'); b2.className = 'btn primary'; b2.textContent = 'Repair and reload'; b2.style.marginLeft = '8px';
    b2.onclick = function () {
      var jobs = [];
      if (window.caches) jobs.push(caches.keys().then(function (k) { return Promise.all(k.map(function (n) { return caches.delete(n); })); }));
      if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function (r) { return Promise.all(r.map(function (x) { return x.unregister(); })); }));
      Promise.all(jobs).catch(function () {}).then(function () { location.reload(); });
    };
    box.appendChild(p); box.appendChild(b1); box.appendChild(b2); v.appendChild(box);
  }
  window.addEventListener('load', function () { setTimeout(recover, 8000); });
})();
