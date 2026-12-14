/* Traiderka: local storage layer.
   Keeps every record in this browser (IndexedDB) and provides file saving.
   Nothing is sent anywhere. Use Settings > Export all data for backups. */
(function () {
  'use strict';
  const DB_NAME = 'traiderka', LEGACY_DB = 'trade-journal', STORE = 'docs';
  let dbp = null;

  /* Reads the records of the database used before the app was renamed. Never creates it. */
  function legacyDocs() {
    return new Promise(resolve => {
      let r;
      try { r = indexedDB.open(LEGACY_DB); } catch (e) { resolve(null); return; }
      r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (e) { /* ignore */ } };
      r.onerror = () => resolve(null);
      r.onblocked = () => resolve(null);
      r.onsuccess = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(STORE)) { db.close(); resolve(null); return; }
        const q = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
        q.onsuccess = () => { db.close(); resolve(q.result); };
        q.onerror = () => { db.close(); resolve(null); };
      };
    });
  }
  /* One time copy of old records into the new database. The old database is left untouched as a backup. */
  async function migrate(db) {
    let done = false;
    try { done = localStorage.getItem('traiderka-migrated') === '1'; } catch (e) { /* ignore */ }
    if (done) return;
    const old = await legacyDocs();
    if (old && old.length) {
      await new Promise((resolve, reject) => {
        const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
        old.forEach(d => { if (d && d.id) { const g = s.getKey(d.id); g.onsuccess = () => { if (g.result === undefined) s.put(d, d.id); }; } });
        t.oncomplete = resolve; t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
      });
    }
    try { localStorage.setItem('traiderka-migrated', '1'); } catch (e) { /* ignore */ }
  }

  function open() {
    if (dbp) return dbp;
    dbp = new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('IndexedDB is not available')); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
      req.onsuccess = () => { const db = req.result; migrate(db).catch(() => {}).then(() => resolve(db)); };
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
  /* Other open tabs of the app are told about every write, so they never work on stale data. */
  const chan = typeof BroadcastChannel === 'function' ? new BroadcastChannel('traiderka') : null;
  const ping = () => { try { if (chan) chan.postMessage('changed'); } catch (e) { /* ignore */ } };
  const local = {
    doc(path) {
      const id = idOf(path);
      return {
        set: doc => tx('readwrite', s => { s.put(JSON.parse(JSON.stringify(doc)), id); }).then(ping),
        delete: () => tx('readwrite', s => { s.delete(id); }).then(ping)
      };
    },
    loadAll() { return tx('readonly', s => s.getAll()); },
    clearAll() { return tx('readwrite', s => { s.clear(); }).then(ping); },
    onChange(cb) { if (chan) chan.onmessage = () => cb(); }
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
