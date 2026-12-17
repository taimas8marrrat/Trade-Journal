/* Traiderka: start-up. Opens local browser storage and draws the first screen. */
(async function () {
  'use strict';
  const TJ = window.TJ, S = TJ.S;
  S.booted = true;
  TJ.route();
  TJ.downloads = window.TJLocal.downloads;
  try {
    await window.TJLocal.open();
    S.uid = 'local';
    S.db = window.TJLocal.db;
    const docs = await S.db.loadAll();
    S.docs = new Map(docs.filter(v => v && v.id).map(v => [v.id, v]));
    TJ.derive();
    S.loaded = true; S.cacheOnly = false;
    let t = null;
    S.db.onChange(() => {
      clearTimeout(t);
      t = setTimeout(async () => {
        try {
          const fresh = await S.db.loadAll();
          S.docs = new Map(fresh.filter(v => v && v.id).map(v => [v.id, v]));
          TJ.derive(); TJ.render();
        } catch (e) { /* keep what is on screen */ }
      }, 150);
    });
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {
    S.db = null; S.loaded = true;
  }
  TJ.render();
  if (window.TJIntro) window.TJIntro.maybeStart();
})();
