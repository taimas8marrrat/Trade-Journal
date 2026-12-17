/* Traiderka: Notes. Topics with a description, a feed of short entries, optional photos, links to setups and trades. */
(function () {
  'use strict';
  const TJ = window.TJ, S = TJ.S, A = TJ.act, esc = TJ.esc, toast = TJ.toast;
  const MAX_TOPICS = 500, MAX_ENTRIES = 500, MAX_IMGS = 6;
  const topicOf = id => { const d = S.docs.get(id); return d && d.kind === 'topic' ? d : null; };
  const imgsOf = id => (S.topicImgs && S.topicImgs.get(id)) || [];
  const tradesOf = id => S.all.filter(x => Array.isArray(x.t.topicIds) && x.t.topicIds.indexOf(id) >= 0).sort((a, b) => b.t.entryTime - a.t.entryTime);
  const snip = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '...' : s; };
  const lastTime = t => Math.max(t.updatedAt || 0, t.createdAt || 0);
  TJ.topicName = id => { const t = topicOf(id); return t ? t.title : ''; };
  TJ.activeTopics = () => (S.topics || []).filter(t => !t.archived).sort((a, b) => a.title.localeCompare(b.title));

  /* ----- screen ----- */
  function view() {
    const all = S.topics || [], arch = all.filter(t => t.archived).length;
    const list = all.filter(t => S.showArchTopics || !t.archived).sort((a, b) => (!!b.pinned - !!a.pinned) || (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || lastTime(b) - lastTime(a));
    let h = `<section class="card"><div class="hd"><h2>Notes</h2><button class="btn primary" data-act="topic-new">New topic</button></div><div class="hint" style="margin-bottom:12px">One topic per situation, for example "What to do on an aggressive impulse?". Describe it, then add short entries as you learn. Link topics to setups and trades.</div>`;
    if (!list.length) return h + '<div class="empty"><b>No topics yet</b>Create a topic and write down how you handle that situation.</div></section>';
    h += '<input id="nt-q" type="search" placeholder="Search notes" aria-label="Search notes" autocomplete="off" style="width:100%;margin-bottom:8px">';
    h += '<div class="rlist" id="nt-list">' + list.map(t => {
      const n = (t.entries || []).length, nt = tradesOf(t.id).length, im = imgsOf(t.id).length;
      const q = [t.title, t.desc, (t.entries || []).map(e => e.text).join(' ')].join(' ').toLowerCase();
      const meta = [n ? `${n} entr${n === 1 ? 'y' : 'ies'}` : '', im ? `${im} photo${im === 1 ? '' : 's'}` : '', nt ? `${nt} trade${nt === 1 ? '' : 's'}` : '', 'updated ' + TJ.fdt(lastTime(t))].filter(Boolean).join(' · ');
      return `<button class="ntrow${t.archived ? ' arch' : ''}" data-act="topic-open" data-id="${esc(t.id)}" data-q="${esc(q)}"><b>${t.pinned ? '<span class="pin" aria-label="Pinned">&#9733;</span> ' : ''}${esc(t.title)}</b>${t.desc ? `<span class="ds">${esc(snip(t.desc, 140))}</span>` : ''}<span class="mut">${esc(meta)}</span></button>`;
    }).join('') + '</div><div class="hint hide" id="nt-none">Nothing found.</div>';
    if (arch) h += `<label class="mut" style="display:flex;gap:8px;align-items:center;margin-top:16px"><input type="checkbox" data-act="topic-arch-toggle"${S.showArchTopics ? ' checked' : ''}> Show archived (${arch})</label>`;
    return h + '</section>';
  }
  TJ.VIEWS.notes = view;
  document.addEventListener('input', e => {
    if (e.target.id !== 'nt-q') return;
    const q = e.target.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('#nt-list .ntrow').forEach(r => { const ok = !q || r.dataset.q.includes(q); r.classList.toggle('hide', !ok); if (ok) shown++; });
    const none = document.getElementById('nt-none'); if (none) none.classList.toggle('hide', shown > 0);
  });
  A['topic-arch-toggle'] = () => { S.showArchTopics = !S.showArchTopics; TJ.render(); };
  A['topic-open'] = (el, e) => { if (e && e.preventDefault) e.preventDefault(); TJ.topicPage(el.dataset.id); };

  A['topic-new'] = () => {
    if (!TJ.loadedGuard()) return;
    const m = TJ.modal(`<div class="mh"><h2>New topic</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div><div class="form"><div class="field full"><label for="tn-title">Topic</label><input id="tn-title" maxlength="120" autocomplete="off" placeholder="What to do on an aggressive impulse?"></div><div class="errbox full hide" id="f-err" role="alert"></div></div><div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="tn-go">Create</button></div>`);
    const go = async () => {
      if (m._busy) return;
      const title = m.el.querySelector('#tn-title').value.trim(), eb = m.el.querySelector('#f-err');
      const bad = !title ? 'Enter a topic.' : (S.topics || []).length >= MAX_TOPICS ? 'Too many topics. Delete some first.' : '';
      if (bad) { eb.textContent = bad; eb.classList.remove('hide'); return; }
      const id = TJ.uid8('tp_'), now = Date.now();
      m._busy = true;
      const ok = await TJ.put({ kind: 'topic', id, title: title.slice(0, 120), desc: '', entries: [], setupIds: [], pinned: false, archived: false, createdAt: now, updatedAt: now });
      m._busy = false;
      if (ok) { m.close(); TJ.topicPage(id); }
    };
    m.el.querySelector('#tn-go').addEventListener('click', go);
    m.el.querySelector('#tn-title').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  };

  /* ----- one topic ----- */
  async function patch(id, fn) {
    const cur = topicOf(id);
    if (!cur) return false;
    const t = JSON.parse(JSON.stringify(cur));
    fn(t); t.updatedAt = Date.now();
    return TJ.put(t);
  }
  function viewImg(d) {
    TJ.modal(`<div class="mh"><h2>Photo</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div><img class="bigimg" src="${esc(d.data)}" alt="Topic photo">`, { wide: true });
  }

  TJ.topicPage = function (id) {
    if (!topicOf(id)) return;
    const m = TJ.modal('<div id="tp-root"></div>', { wide: true });
    const root = m.el.querySelector('#tp-root'), q = sel => root.querySelector(sel);
    let editing = null;
    const err = t => { const b = q('#f-err'); if (!b) return; b.textContent = t || ''; b.classList.toggle('hide', !t); };
    function draw() {
      const t = topicOf(id);
      if (!t) { m.close(); return; }
      const draft = q('#tp-new') ? q('#tp-new').value : '';
      const ents = (t.entries || []).slice().sort((a, b) => b.t - a.t), im = imgsOf(id), tr = tradesOf(id);
      const sel = new Set(t.setupIds || []), setups = S.settings.setups.filter(s => !s.archived || sel.has(s.id));
      root.innerHTML = `<div class="mh"><h2>${esc(t.title)}${t.archived ? ' <span class="pill">Archived</span>' : ''}</h2><button class="btn ghost sm" data-act="close-modal">Done</button></div>
        <div class="form"><div class="field full"><label for="tp-title">Topic</label><input id="tp-title" maxlength="120" autocomplete="off" value="${esc(t.title)}"></div>
        <div class="field full"><label for="tp-desc">Description</label><textarea id="tp-desc" rows="5" maxlength="5000" placeholder="Details of the move: what you see, what you do, when to stay out">${esc(t.desc || '')}</textarea></div></div>
        <h3 class="sh">Entries</h3>
        <div class="ntadd"><textarea id="tp-new" rows="2" maxlength="2000" placeholder="New entry: an observation, a rule, a lesson from a trade" aria-label="New entry">${esc(draft)}</textarea><button class="btn primary" data-tp="add">Add</button></div>
        <div class="ntfeed">${ents.length ? ents.map(e => editing === e.id
          ? `<div class="nte"><textarea id="tp-edit" rows="3" maxlength="2000" aria-label="Edit entry">${esc(e.text)}</textarea><div class="ntb"><button class="btn sm primary" data-tp="save" data-id="${esc(e.id)}">Save</button><button class="btn sm" data-tp="cancel">Cancel</button></div></div>`
          : `<div class="nte"><span class="mut">${esc(TJ.fdt(e.t))}</span><p class="pre">${esc(e.text)}</p><div class="ntb"><button class="btn ghost sm" data-tp="edit" data-id="${esc(e.id)}">Edit</button><button class="btn ghost sm" data-tp="del" data-id="${esc(e.id)}">Delete</button></div></div>`).join('') : '<div class="hint">No entries yet.</div>'}</div>
        <h3 class="sh">Setups</h3>
        ${setups.length ? `<div class="chips">${setups.map(s => `<button class="chip" data-tp="setup" data-id="${esc(s.id)}" aria-pressed="${sel.has(s.id)}">${esc(s.name)}</button>`).join('')}</div><div class="hint">Linked topics show up in the trade form when you pick that setup.</div>` : '<div class="hint">No setups yet.</div>'}
        <h3 class="sh">Photos</h3><div class="imgs">${im.map((d, i) => `<span class="th"><button data-tp="view" data-i="${i}" aria-label="Open photo ${i + 1}"><img src="${esc(d.data)}" alt="Photo ${i + 1}"></button><button class="x" data-tp="delimg" data-i="${i}" aria-label="Delete photo ${i + 1}">×</button></span>`).join('')}${im.length < MAX_IMGS ? '<label class="addimg"><input id="tp-file" type="file" accept="image/*" multiple hidden>+ Add photos</label>' : ''}</div><div class="hint">Optional. Up to ${MAX_IMGS} chart screenshots, stored privately with your data.</div>
        <h3 class="sh">Trades with this topic</h3>
        ${tr.length ? `<div class="list">${tr.slice(0, 20).map(x => { const c = x.t.status === 'closed'; return `<button class="item ntt" data-act="open-trade" data-id="${esc(x.t.id)}"><span>${esc(TJ.fdt(x.t.entryTime))} · <b>${esc(x.t.symbol)}</b> ${x.t.dir === 'long' ? 'Long' : 'Short'}</span><span class="num ${TJ.sgn(x.c.R)}">${c ? TJ.rf(x.c.R) : 'Open'}</span></button>`; }).join('')}</div>${tr.length > 20 ? `<div class="hint">And ${tr.length - 20} more.</div>` : ''}` : '<div class="hint">None yet. Tag a trade with this topic in the trade form, under More.</div>'}
        <div class="errbox hide" id="f-err" role="alert" style="margin-top:8px"></div>
        <div class="mf"><button class="btn danger" data-tp="delete">Delete</button><button class="btn" data-tp="arch">${t.archived ? 'Restore' : 'Archive'}</button><button class="btn" data-tp="pin" aria-pressed="${!!t.pinned}">${t.pinned ? 'Unpin' : 'Pin'}</button><span class="grow"></span><button class="btn primary" data-act="close-modal">Done</button></div>`;
      if (editing && q('#tp-edit')) q('#tp-edit').focus();
    }
    draw();
    root.addEventListener('change', async e => {
      const t = topicOf(id);
      if (!t) return;
      if (e.target.id === 'tp-title') {
        const v = e.target.value.trim();
        if (!v) { err('The topic cannot be empty.'); e.target.value = t.title; return; }
        err(''); await patch(id, x => { x.title = v.slice(0, 120); });
        const h2 = q('.mh h2'); if (h2) h2.firstChild.textContent = v;
      } else if (e.target.id === 'tp-desc') {
        const v = e.target.value.slice(0, 5000);
        if (v !== (t.desc || '')) await patch(id, x => { x.desc = v; });
      } else if (e.target.id === 'tp-file') {
        const files = [...e.target.files], room = MAX_IMGS - imgsOf(id).length, msgs = [];
        if (!files.length) return;
        if (files.length > room) msgs.push(`Only ${room} more photo${room === 1 ? '' : 's'} fit. The rest were skipped.`);
        for (const f of files.slice(0, Math.max(0, room))) {
          if (!/^image\//.test(f.type) || f.size > 20e6) { msgs.push('One file was skipped: it is not a photo, or it is over 20 MB.'); continue; }
          try { const data = await TJ.toJpeg(f); await TJ.put({ kind: 'topicimg', id: TJ.uid8('ti_'), topicId: id, data, createdAt: Date.now() }); }
          catch (x) { msgs.push('One photo could not be read. Try a JPG or PNG.'); }
        }
        draw();
        if (msgs.length) err([...new Set(msgs)].join(' '));
      }
    });
    async function addEntry() {
      const ta = q('#tp-new'), v = ta.value.trim();
      if (!v) { ta.focus(); return; }
      const t = topicOf(id);
      if (!t) return;
      if ((t.entries || []).length >= MAX_ENTRIES) { err('This topic is full. Delete old entries or start a new topic.'); return; }
      ta.value = '';
      if (await patch(id, x => { x.entries = (x.entries || []).concat([{ id: TJ.uid8('e'), text: v.slice(0, 2000), t: Date.now() }]); })) { err(''); draw(); q('#tp-new').focus(); }
      else { ta.value = v; }
    }
    root.addEventListener('keydown', e => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        if (e.target.id === 'tp-new') { e.preventDefault(); addEntry(); }
        else if (e.target.id === 'tp-edit') { e.preventDefault(); const b = q('[data-tp=save]'); if (b) b.click(); }
      }
    });
    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-tp]');
      if (!b) return;
      const t = topicOf(id), act = b.dataset.tp, eid = b.dataset.id, i = +b.dataset.i;
      if (!t) return;
      if (act === 'add') addEntry();
      else if (act === 'edit') { editing = eid; draw(); }
      else if (act === 'cancel') { editing = null; draw(); }
      else if (act === 'save') {
        const v = q('#tp-edit').value.trim();
        if (!v) { err('An entry cannot be empty. Use Delete to remove it.'); return; }
        if (await patch(id, x => { const en = (x.entries || []).find(k => k.id === eid); if (en) en.text = v.slice(0, 2000); })) { editing = null; err(''); draw(); }
      } else if (act === 'del') {
        if (!(await TJ.confirm({ title: 'Delete this entry?', text: 'It is removed from the topic.', ok: 'Delete', danger: true }))) return;
        await patch(id, x => { x.entries = (x.entries || []).filter(k => k.id !== eid); }); draw();
      } else if (act === 'setup') {
        await patch(id, x => { const s = new Set(x.setupIds || []); s.has(eid) ? s.delete(eid) : s.add(eid); x.setupIds = [...s].slice(0, 50); }); draw();
      } else if (act === 'view') { const d = imgsOf(id)[i]; if (d) viewImg(d); }
      else if (act === 'delimg') { const d = imgsOf(id)[i]; if (d && await TJ.confirm({ title: 'Delete this photo?', text: 'It is removed from the topic.', ok: 'Delete', danger: true })) { await TJ.del([d.id]); draw(); } }
      else if (act === 'pin') { await TJ.put(Object.assign({}, t, { pinned: !t.pinned })); draw(); }
      else if (act === 'arch') { await TJ.put(Object.assign({}, t, { archived: !t.archived, pinned: t.archived ? !!t.pinned : false })); draw(); }
      else if (act === 'delete') {
        if (!(await TJ.confirm({ title: 'Delete this topic?', text: 'Its entries and photos are deleted. Trades keep their data. You can undo for a few seconds.', ok: 'Delete', danger: true }))) return;
        m.close();
        const removed = await TJ.del([id].concat(imgsOf(id).map(d => d.id)));
        toast('Topic deleted', () => TJ.restore(removed));
      }
    });
  };
})();
