/* Traiderka: Setups library. Each setup keeps its instructions, example links and example photos. */
(function () {
  'use strict';
  const TJ = window.TJ, C = TJ.C, S = TJ.S, A = TJ.act, esc = TJ.esc, { rf, toast } = TJ;
  const MAX_IMGS = 6, MAX_LINKS = 10;
  const imgsOf = id => (S.setupImgs && S.setupImgs.get(id)) || [];
  const setupOf = id => S.settings.setups.find(s => s.id === id) || null;
  function statsOf(id) {
    const l = S.all.filter(x => x.t.setupId === id && x.t.status === 'closed');
    const n = l.length, r = l.reduce((q, x) => q + (x.c.R || 0), 0), w = l.filter(x => (x.c.R || 0) > 0).length;
    return { n, avg: n ? r / n : null, win: n ? Math.round(w / n * 100) : null };
  }

  /* ----- screen ----- */
  function setupsView() {
    const list = S.settings.setups.filter(s => S.showArchSetups || !s.archived);
    let h = `<section class="card"><div class="hd"><h2>Setups</h2><button class="btn primary" data-act="setup-new">Add setup</button></div><div class="hint" style="margin-bottom:16px">Write down what an ideal setup looks like, with photos and links, and check yourself against it before you enter.</div>`;
    h += '<div class="sgrid">' + list.map(s => {
      const im = imgsOf(s.id), st = statsOf(s.id), hasSome = (s.notes && s.notes.trim()) || im.length || (s.links && s.links.length);
      return `<button class="sc${s.archived ? ' arch' : ''}" data-act="setup-open" data-id="${esc(s.id)}"><span class="cov">${im.length ? `<img src="${esc(im[0].data)}" alt="">` : `<i>${esc((s.name || '?').slice(0, 1).toUpperCase())}</i>`}</span><span class="nm">${esc(s.name)}</span><span class="mut">${st.n ? `${st.n} trades · ${rf(st.avg)} avg` : 'No trades yet'}</span>${hasSome ? '' : '<span class="mut">Not filled in</span>'}</button>`;
    }).join('') + '</div>';
    if (S.settings.setups.some(s => s.archived)) h += `<label class="mut" style="display:flex;gap:8px;align-items:center;margin-top:16px"><input type="checkbox" data-act="setup-arch-toggle"${S.showArchSetups ? ' checked' : ''}> Show archived</label>`;
    return h + '</section>';
  }
  TJ.VIEWS.setups = setupsView;
  A['setup-open'] = el => TJ.setupPage(el.dataset.id);
  A['setup-arch-toggle'] = () => { S.showArchSetups = !S.showArchSetups; TJ.render(); };
  A['setup-new'] = () => {
    if (!TJ.loadedGuard()) return;
    const m = TJ.modal(`<div class="mh"><h2>New setup</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div><div class="form"><div class="field full"><label for="sn-name">Name</label><input id="sn-name" maxlength="80" autocomplete="off"></div><div class="errbox full hide" id="f-err" role="alert"></div></div><div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="sn-go">Create</button></div>`);
    const go = async () => {
      const name = m.el.querySelector('#sn-name').value.trim(), eb = m.el.querySelector('#f-err');
      const bad = !name ? 'Enter a name.' : S.settings.setups.some(s => s.name.toLowerCase() === name.toLowerCase()) ? 'This name already exists.' : '';
      if (bad) { eb.textContent = bad; eb.classList.remove('hide'); return; }
      const id = TJ.uid8('su');
      if (await TJ.saveSettings(s => { s.setups.push({ id, name, notes: '', links: [], archived: false }); })) { m.close(); TJ.setupPage(id); }
    };
    m.el.querySelector('#sn-go').addEventListener('click', go);
    m.el.querySelector('#sn-name').addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  };

  /* ----- images ----- */
  function toJpeg(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1400 / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(1, Math.round(img.naturalWidth * k)), h = Math.max(1, Math.round(img.naturalHeight * k));
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
        let q = 0.8, d = cv.toDataURL('image/jpeg', q);
        while (d.length > 700000 && q > 0.35) { q -= 0.1; d = cv.toDataURL('image/jpeg', q); }
        URL.revokeObjectURL(url);
        d.length <= 800000 ? res(d) : rej(new Error('big'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad')); };
      img.src = url;
    });
  }
  TJ.toJpeg = toJpeg;
  function viewImg(d) {
    TJ.modal(`<div class="mh"><h2>Example</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div><img class="bigimg" src="${esc(d.data)}" alt="Setup example">`, { wide: true });
  }
  const thumbs = (id, editable) => imgsOf(id).map((d, i) => `<span class="th"><button data-sp="view" data-i="${i}" aria-label="Open example ${i + 1}"><img src="${esc(d.data)}" alt="Example ${i + 1}"></button>${editable ? `<button class="x" data-sp="delimg" data-i="${i}" aria-label="Delete photo ${i + 1}">×</button>` : ''}</span>`).join('');
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
  const linksHtml = (s, editable) => (s.links || []).map((l, i) => `<div class="lk"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label || l.url)}</a> <span class="mut">${esc(hostOf(l.url))}</span>${editable ? `<button class="btn ghost sm" data-sp="dellink" data-i="${i}" aria-label="Remove link">Remove</button>` : ''}</div>`).join('');

  /* ----- one setup, editable ----- */
  TJ.setupPage = function (id) {
    if (!setupOf(id)) return;
    const m = TJ.modal('<div id="sp-root"></div>', { wide: true });
    const root = m.el.querySelector('#sp-root');
    const q = sel => root.querySelector(sel);
    function draw() {
      const s = setupOf(id);
      if (!s) { m.close(); return; }
      const st = statsOf(id), im = imgsOf(id);
      root.innerHTML = `<div class="mh"><h2>${esc(s.name)}${s.archived ? ' <span class="pill">Archived</span>' : ''}</h2><button class="btn ghost sm" data-act="close-modal">Done</button></div>
        <div class="td-stats"><div class="st"><span class="k">Trades</span><span class="v num">${st.n}</span></div><div class="st"><span class="k">Win rate</span><span class="v num">${st.win == null ? '—' : st.win + '%'}</span></div><div class="st"><span class="k">Average</span><span class="v num ${TJ.sgn(st.avg)}">${st.avg == null ? '—' : rf(st.avg)}</span></div></div>
        <div class="form"><div class="field full"><label for="sp-name">Name</label><input id="sp-name" maxlength="80" value="${esc(s.name)}" autocomplete="off"></div>
        <div class="field full"><label for="sp-notes">How to trade it</label><textarea id="sp-notes" rows="6" maxlength="3000" placeholder="Conditions, entry, stop, target, when to skip">${esc(s.notes || '')}</textarea></div></div>
        <h3 class="sh">Photos of an ideal setup</h3><div class="imgs">${thumbs(id, true)}${im.length < MAX_IMGS ? '<label class="addimg"><input id="sp-file" type="file" accept="image/*" multiple hidden>+ Add photos</label>' : ''}</div><div class="hint">Up to ${MAX_IMGS} photos. They are shrunk and stored privately with your data.</div>
        <h3 class="sh">Links with examples</h3><div class="lks">${linksHtml(s, true) || '<div class="hint">No links yet.</div>'}</div>
        ${(s.links || []).length < MAX_LINKS ? '<div class="addlk"><input id="sp-ll" maxlength="80" placeholder="Label" aria-label="Link label"><input id="sp-lu" type="url" inputmode="url" placeholder="https://" aria-label="Link address"><button class="btn" data-sp="addlink">Add</button></div>' : ''}
        <div class="errbox hide" id="f-err" role="alert" style="margin-top:8px"></div>
        <div class="mf"><button class="btn" data-sp="arch">${s.archived ? 'Restore' : 'Archive'}</button><span class="grow"></span><button class="btn primary" data-act="close-modal">Done</button></div>`;
    }
    const err = t => { const b = q('#f-err'); if (!b) return; b.textContent = t || ''; b.classList.toggle('hide', !t); };
    draw();
    root.addEventListener('change', async e => {
      const s = setupOf(id);
      if (!s) return;
      if (e.target.id === 'sp-name') {
        const v = e.target.value.trim();
        if (!v) { err('The name cannot be empty.'); e.target.value = s.name; return; }
        if (S.settings.setups.some(x => x.id !== id && x.name.toLowerCase() === v.toLowerCase())) { err('This name already exists.'); e.target.value = s.name; return; }
        err(''); await TJ.saveSettings(x => { const t = x.setups.find(i => i.id === id); if (t) t.name = v; });
        const h2 = q('.mh h2'); if (h2) h2.firstChild.textContent = v;
      } else if (e.target.id === 'sp-notes') {
        const v = e.target.value.slice(0, 3000);
        await TJ.saveSettings(x => { const t = x.setups.find(i => i.id === id); if (t) t.notes = v; });
      } else if (e.target.id === 'sp-file') {
        const files = [...e.target.files], room = MAX_IMGS - imgsOf(id).length;
        if (!files.length) return;
        const msgs = [];
        if (files.length > room) msgs.push(`Only ${room} more photo${room === 1 ? '' : 's'} fit. The rest were skipped.`);
        for (const f of files.slice(0, Math.max(0, room))) {
          if (!/^image\//.test(f.type) || f.size > 20e6) { msgs.push('One file was skipped: it is not a photo, or it is over 20 MB.'); continue; }
          try { const data = await toJpeg(f); await TJ.put({ kind: 'setupimg', id: TJ.uid8('si_'), setupId: id, data, createdAt: Date.now() }); }
          catch (x) { msgs.push('One photo could not be read. Try a JPG or PNG.'); }
        }
        draw();
        if (msgs.length) err([...new Set(msgs)].join(' '));
      }
    });
    root.addEventListener('click', async e => {
      const b = e.target.closest('[data-sp]');
      if (!b) return;
      const s = setupOf(id), act = b.dataset.sp, i = +b.dataset.i;
      if (!s) return;
      if (act === 'view') { const d = imgsOf(id)[i]; if (d) viewImg(d); }
      else if (act === 'delimg') { const d = imgsOf(id)[i]; if (d && await TJ.confirm({ title: 'Delete this photo?', text: 'It is removed from the setup.', ok: 'Delete', danger: true })) { await TJ.del([d.id]); draw(); } }
      else if (act === 'dellink') { await TJ.saveSettings(x => { const t = x.setups.find(k => k.id === id); if (t) t.links.splice(i, 1); }); draw(); }
      else if (act === 'addlink') {
        const u = q('#sp-lu').value.trim(), l = q('#sp-ll').value.trim();
        if (!/^https:\/\//i.test(u) || u.length > 500) { err('The link must start with https://'); return; }
        err(''); await TJ.saveSettings(x => { const t = x.setups.find(k => k.id === id); if (t) t.links.push({ url: u, label: l.slice(0, 80) }); }); draw();
      } else if (act === 'arch') { await TJ.saveSettings(x => { const t = x.setups.find(k => k.id === id); if (t) t.archived = !t.archived; }); draw(); }
    });
  };

  /* ----- read-only guide, opened from the trade form ----- */
  TJ.setupGuide = function (id) {
    const s = setupOf(id);
    if (!s) return;
    const im = imgsOf(id);
    const m = TJ.modal(`<div class="mh"><h2>${esc(s.name)}</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div>
      ${s.notes ? `<p class="pre">${esc(s.notes)}</p>` : '<div class="hint">No instructions yet.</div>'}
      ${im.length ? `<div class="imgs">${thumbs(id, false)}</div>` : ''}
      ${(s.links || []).length ? `<div class="lks">${linksHtml(s, false)}</div>` : ''}
      <div class="mf"><button class="btn" data-sp="edit">Edit setup</button><span class="grow"></span><button class="btn primary" data-act="close-modal">Close</button></div>`, { wide: true });
    m.el.addEventListener('click', e => {
      const b = e.target.closest('[data-sp]');
      if (!b) return;
      if (b.dataset.sp === 'view') { const d = im[+b.dataset.i]; if (d) viewImg(d); }
      else if (b.dataset.sp === 'edit') { m.close(); TJ.setupPage(id); }
    });
  };
  A['setup-guide'] = (el, e) => { if (e) e.preventDefault(); TJ.setupGuide(el.dataset.id); };
})();
