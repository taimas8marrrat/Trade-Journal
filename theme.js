/* Sets the saved theme before the page paints, so there is no dark or light flash on start. */
(function () {
  try {
    var t = localStorage.getItem('tj-theme') || 'light';
    var light = t === 'light' || (t === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
  } catch (e) { /* storage blocked: the app sets the theme after it loads */ }
})();
