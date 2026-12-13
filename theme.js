/* Sets the saved theme before the page paints, so there is no dark or light flash on start.
   Also hides the page when it is shown inside another site's frame (clickjacking protection). */
if (window.top !== window.self) document.documentElement.style.display = 'none';
(function () {
  try {
    var t = localStorage.getItem('tj-theme') || 'light';
    var light = t === 'light' || (t === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
  } catch (e) { /* storage blocked: the app sets the theme after it loads */ }
})();
