/* Trade Journal: local storage layer.
   Keeps every record in this browser (IndexedDB) and provides file saving.
   Nothing is sent anywhere. Use Settings > Export all data for backups. */
(function () {
  'use strict';
  const DB_NAME = 'trade-journal', STORE = 'docs';
  let dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB is not available')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbp;
  }
  function tx(mode, fn) {
    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const store = t.objectStore(STORE);
      let out;
      try { out = fn(store); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(out && 'result' in out ? out.result : undefined);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Transaction aborted'));
    }));
  }

  /* Same shape the app already uses: db.doc(path).set(doc) / .delete(). The last path part is the record id. */
  const idOf = path => String(path).split('/').pop();
  const local = {
    doc(path) {
      const id = idOf(path);
      return {
        set: doc => tx('readwrite', s => { s.put(JSON.parse(JSON.stringify(doc)), id); }),
        delete: () => tx('readwrite', s => { s.delete(id); })
      };
    },
    loadAll() { return tx('readonly', s => s.getAll()); }
  };

  /* Save a text or Blob as a file through the browser's normal download. */
  const downloads = {
    save({ filename, data }) {
      const blob = data instanceof Blob ? data : new Blob([data], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      return Promise.resolve();
    }
  };

  window.TJLocal = { db: local, downloads, open };
})();
