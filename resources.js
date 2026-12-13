/* Trade Journal: Resources. Useful links with a title, pin and archive. */
(function () {
  'use strict';
  const TJ = window.TJ, S = TJ.S, A = TJ.act, esc = TJ.esc, toast = TJ.toast;
  const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  const MAX = 300;

  function view() {
    const all = S.resources || [], arch = all.filter(r => r.archived).length;
    const list = all.filter(r => S.showArchRes || !r.archived).sort((a, b) => (!!b.pinned - !!a.pinned) || (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
    let h = `<section class="card"><div class="hd"><h2>Resources</h2><button class="btn primary" data-act="res-add">Add link</button></div><div class="hint" style="margin-bottom:12px">Keep the pages you use: calendars, brokers, research, courses. Pin the ones you open every day.</div>`;
    if (!list.length) h += '<div class="empty"><b>No links yet</b>Add a link and give it a short title.</div>';
    else h += '<div class="rlist">' + list.map(r => `<div class="rrow${r.archived ? ' arch' : ''}"><a class="rl" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer"><b>${r.pinned ? '<span class="pin" aria-label="Pinned">&#9733;</span> ' : ''}${esc(r.title)}</b><span class="mut">${esc(host(r.url))}</span></a><span class="rb"><button class="btn sm" data-act="res-pin" data-id="${esc(r.id)}" aria-pressed="${!!r.pinned}">${r.pinned ? 'Unpin' : 'Pin'}</button><button class="btn sm" data-act="res-edit" data-id="${esc(r.id)}">Edit</button><button class="btn sm" data-act="res-arch" data-id="${esc(r.id)}">${r.archived ? 'Restore' : 'Archive'}</button></span></div>`).join('') + '</div>';
    if (arch) h += `<label class="mut" style="display:flex;gap:8px;align-items:center;margin-top:16px"><input type="checkbox" data-act="res-arch-toggle"${S.showArchRes ? ' checked' : ''}> Show archived (${arch})</label>`;
    return h + '</section>';
  }
  TJ.VIEWS.resources = view;

  function form(r) {
    if (!r && !TJ.loadedGuard()) return;
    const m = TJ.modal(`<div class="mh"><h2>${r ? 'Edit link' : 'Add link'}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="form"><div class="field full"><label for="rs-title">Title</label><input id="rs-title" maxlength="120" autocomplete="off" value="${esc(r ? r.title : '')}" placeholder="Economic calendar"></div>
      <div class="field full"><label for="rs-url">Link</label><input id="rs-url" type="url" inputmode="url" maxlength="500" autocomplete="off" value="${esc(r ? r.url : '')}" placeholder="https://"></div>
      <div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div class="mf">${r ? '<button class="btn danger" id="rs-del">Delete</button>' : ''}<span class="grow"></span><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="rs-save">${r ? 'Save' : 'Add'}</button></div>`);
    const g = id => m.el.querySelector('#' + id), err = t => { const b = g('f-err'); b.textContent = t; b.classList.toggle('hide', !t); };
    m.el.addEventListener('input', () => { m.dirty = true; });
    m.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); g('rs-save').click(); } });
    g('rs-save').addEventListener('click', async () => {
      if (m._busy) return;
      let title = g('rs-title').value.trim(), url = g('rs-url').value.trim();
      if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
      if (!/^https:\/\/\S+$/i.test(url) || url.length > 500) { err('The link must start with https://'); return; }
      if (!title) title = host(url) || url.slice(0, 60);
      if (!r && (S.resources || []).length >= MAX) { err('Too many links. Delete or archive some first.'); return; }
      if (r) {
        const cur = S.docs.get(r.id);
        if (!cur) { err('This link was deleted on another device.'); return; }
        r = cur;
      }
      m._busy = true;
      const ok = await TJ.put(Object.assign({}, r || {}, { kind: 'resource', id: r ? r.id : TJ.uid8('r_'), title: title.slice(0, 120), url, pinned: r ? !!r.pinned : false, archived: r ? !!r.archived : false, createdAt: r ? r.createdAt : Date.now() }));
      m._busy = false;
      if (ok) m.close();
    });
    if (r) g('rs-del').addEventListener('click', async () => {
      if (!(await TJ.confirm({ title: 'Delete this link?', text: 'You can undo for a few seconds.', ok: 'Delete', danger: true }))) return;
      m.close();
      const removed = await TJ.del([r.id]);
      toast('Link deleted', () => TJ.restore(removed));
    });
    g('rs-title').focus();
  }
  A['res-add'] = () => form(null);
  A['res-edit'] = el => { const r = S.docs.get(el.dataset.id); if (r) form(r); };
  A['res-pin'] = el => { const r = S.docs.get(el.dataset.id); if (r) TJ.put(Object.assign({}, r, { pinned: !r.pinned })); };
  A['res-arch'] = el => { const r = S.docs.get(el.dataset.id); if (r) TJ.put(Object.assign({}, r, { archived: !r.archived, pinned: r.archived ? !!r.pinned : false })); };
  A['res-arch-toggle'] = () => { S.showArchRes = !S.showArchRes; TJ.render(); };
})();
