/* Traiderka: forms and dialogs (trade, close, account, assets, export/import). */
(function () {
  'use strict';
  const TJ = window.TJ, C = TJ.C, S = TJ.S, A = TJ.act, $ = TJ.$, esc = TJ.esc;
  const { money, rf, px, toast } = TJ;
  const n = C.num;
  const off = () => S.settings.tzOffset;
  const r2 = v => Math.round(v * 100) / 100;
  const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;

  function assetsOf(accId, keepId) {
    return S.assets.filter(a => a.accountId === accId && (!a.archived || a.id === keepId))
      .sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || a.symbol.localeCompare(b.symbol));
  }
  const findAsset = (accId, sym, keepId) => assetsOf(accId, keepId).find(a => a.symbol.toLowerCase() === String(sym).trim().toLowerCase()) || null;
  const lastTrade = accId => S.trades.filter(t => !accId || t.accountId === accId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];

  /* ---------- exit section (shared by close dialog and edit form) ---------- */
  function closeFields() {
    return `<div class="field"><label for="cf-exit">Exit price</label><div style="display:flex;flex-direction:column;align-items:flex-start;gap:6px"><input id="cf-exit" class="num" inputmode="decimal" autocomplete="off" style="width:100%;min-width:0"><button type="button" class="btn sm" data-be="exit" title="Exit at the entry price">Breakeven</button></div></div>
      <div class="field"><label for="cf-time">Exit time</label><input id="cf-time" type="datetime-local"></div>
      <div class="field"><label for="cf-err">Error</label><select id="cf-err"></select></div>
      <div class="field"><label for="cf-net">Net result override (optional)</label><input id="cf-net" class="num" inputmode="decimal" autocomplete="off" placeholder="Broker net"></div>
      <div class="field"><label for="cf-comm">Commission</label><input id="cf-comm" class="num" inputmode="decimal" autocomplete="off"><span class="hint">Filled from the asset, editable.</span></div>
      <div class="field"><label for="cf-swap">Swap charge</label><input id="cf-swap" class="num" inputmode="decimal" autocomplete="off"><span class="hint" id="cf-swaph"></span></div>
      <div class="prev full" id="cf-prev"></div>`;
  }
  const keepTime = (val, orig) => (orig != null && val === C.toInput(orig, off()) ? orig : C.fromInput(val, off()));
  const DAYN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function mountClose(root, getCtx, init) {
    const g = id => root.querySelector('#' + id);
    const closed = init && init.status === 'closed';
    const sel = g('cf-err');
    const errs = S.settings.errors.filter(e => !e.archived || (closed && init.errorId === e.id));
    sel.innerHTML = opt('', 'Select...', !closed) + opt('none', 'No error', closed && !init.errorId) + errs.map(e => opt(e.id, e.name, closed && init.errorId === e.id)).join('');
    if (!closed && init && init.slMoves && init.slMoves.length) { const me = errs.find(x => /moved\s*sl/i.test(x.name)); if (me) sel.value = me.id; }
    g('cf-exit').value = closed ? px(init.exit) : '';
    g('cf-time').value = C.toInput(closed ? init.exitTime : Date.now(), off());
    g('cf-net').value = closed && init.netOverride != null ? init.netOverride : '';
    const dirty = { comm: false, swap: false };
    function auto() {
      const c = getCtx(), exitTime = C.fromInput(g('cf-time').value, off());
      let comm = 0, swap = 0, nights = 0;
      if (c.asset && c.lot) {
        comm = r2((c.asset.commission || 0) * c.lot);
        if (c.entryTime != null && exitTime != null) {
          nights = C.swapNights(c.entryTime, exitTime, c.asset.tripleDay);
          swap = r2(nights * c.lot * ((c.dir === 'long' ? c.asset.swapLong : c.asset.swapShort) || 0));
        }
      }
      return { comm, swap, nights };
    }
    function refresh() {
      const a = auto();
      if (!dirty.comm) g('cf-comm').value = a.comm;
      if (!dirty.swap) g('cf-swap').value = a.swap;
      const tdc = getCtx().asset, tdv = tdc && tdc.tripleDay != null ? tdc.tripleDay : 3;
      g('cf-swaph').textContent = `${a.nights} swap night${a.nights === 1 ? '' : 's'} (${tdv < 0 ? 'no triple swap day' : DAYN[tdv] + ' counts 3'}), editable.`;
      const c = getCtx(), exit = n(g('cf-exit').value), exitTime = C.fromInput(g('cf-time').value, off());
      const pv = g('cf-prev');
      if (exit == null || c.entry == null || c.sl == null || !c.lot || !c.pipSize || !c.pipValue) { pv.innerHTML = '<span class="mut">Enter the exit price to see the result.</span>'; return; }
      const t = Object.assign({}, c, { status: 'closed', exit, exitTime, commission: n(g('cf-comm').value) || 0, swap: n(g('cf-swap').value) || 0, netOverride: n(g('cf-net').value) });
      const x = C.calcTrade(t, c.acc), cur = (c.acc && c.acc.currency) || 'USD';
      pv.innerHTML = `<div><span>Gross</span><b class="num">${money(x.gross, cur)}</b></div><div><span>Net</span><b class="num ${TJ.sgn(x.net)}">${money(x.net, cur)}</b></div><div><span>Result in R</span><b class="num ${TJ.sgn(x.R)}">${rf(x.R)}</b></div><div><span>RR actual</span><b class="num">${x.rrFact == null ? '—' : x.rrFact.toFixed(2)}</b></div><div><span>Pips</span><b class="num">${x.pips == null ? '—' : x.pips.toFixed(1)}</b></div>`;
    }
    if (closed) {
      const a = auto();
      g('cf-comm').value = init.commission != null ? init.commission : a.comm;
      g('cf-swap').value = init.swap != null ? init.swap : a.swap;
      dirty.comm = Math.abs((init.commission || 0) - a.comm) > 0.005;
      dirty.swap = Math.abs((init.swap || 0) - a.swap) > 0.005;
    }
    root.addEventListener('click', e => {
      if (!e.target.closest('[data-be=exit]')) return;
      const c = getCtx();
      if (c.entry == null) return;
      g('cf-exit').value = px(c.entry);
      g('cf-exit').dispatchEvent(new Event('input', { bubbles: true }));
    });
    root.addEventListener('input', e => {
      if (e.target.id === 'cf-comm') dirty.comm = true;
      if (e.target.id === 'cf-swap') dirty.swap = true;
      if (/^cf-/.test(e.target.id)) refresh();
    });
    root.addEventListener('change', e => { if (/^cf-/.test(e.target.id)) refresh(); });
    refresh();
    return {
      refresh,
      read() {
        const errsOut = [];
        const c = getCtx(), exit = n(g('cf-exit').value), exitTime = keepTime(g('cf-time').value, init && init.exitTime);
        if (exit == null || exit <= 0) errsOut.push('Enter the exit price.');
        else if (exit >= 1e9) errsOut.push('The exit price is too large (limit 1,000,000,000).');
        if (exitTime == null) errsOut.push('Enter the exit time.');
        else if (c.entryTime != null && exitTime < c.entryTime) errsOut.push('Exit time must be after the entry time.');
        else if (exitTime > Date.now() + 864e5) errsOut.push('The exit time is in the future. Check the date and your time zone in Settings.');
        if (!g('cf-err').value) errsOut.push('Choose an error tag, or "No error".');
        const comm = g('cf-comm').value.trim() === '' ? 0 : n(g('cf-comm').value);
        const swap = g('cf-swap').value.trim() === '' ? 0 : n(g('cf-swap').value);
        if (comm == null || comm < 0) errsOut.push('Commission must be a number, zero or more.');
        if (swap == null) errsOut.push('Swap must be a number (negative means you received swap).');
        const net = g('cf-net').value.trim() === '' ? null : n(g('cf-net').value);
        if (g('cf-net').value.trim() !== '' && net == null) errsOut.push('Net result override must be a number.');
        const ev = g('cf-err').value;
        return { errors: errsOut, data: { status: 'closed', exit, exitTime, errorId: ev === 'none' ? null : ev, commission: comm, swap, netOverride: net } };
      }
    };
  }
  /* Save a doc and close the dialog only when the write worked. A second click while saving is ignored. */
  /* If the record changed or was deleted on another device while a form was open, ask before overwriting. */
  async function staleOk(orig) {
    if (!orig) return true;
    const cur = S.docs.get(orig.id);
    if (cur && JSON.stringify(cur) === JSON.stringify(orig)) return true;
    return TJ.confirm({ title: cur ? 'Changed elsewhere' : 'Deleted elsewhere', text: cur ? 'This record was changed after you opened the form, for example on another device. Saving overwrites those changes.' : 'This record was deleted after you opened the form. Saving adds it again.', ok: 'Save anyway', danger: true });
  }
  async function saveIn(m, doc) {
    if (m._busy) return false;
    m._busy = true;
    const ok = await TJ.put(doc);
    m._busy = false;
    if (ok) m.close();
    return ok;
  }
  const showErr = (m, list) => { const b = m.el.querySelector('#f-err'); if (!list.length) { b.classList.add('hide'); return; } b.innerHTML = list.map(esc).join('<br>'); b.classList.remove('hide'); b.scrollIntoView({ block: 'nearest' }); };
  const onEnter = (m, btn) => m.el.addEventListener('keydown', e => { if (e.key === 'Enter' && !/TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) { e.preventDefault(); m.el.querySelector(btn).click(); } });

  /* ---------- trade form ---------- */
  TJ.tradeForm = function (opts) {
    opts = opts || {};
    if (!opts.id && !TJ.loadedGuard()) return;
    const editing = opts.id ? S.docs.get(opts.id) : null;
    const accs = S.accounts.filter(a => !a.archived || (editing && a.id === editing.accountId));
    if (!accs.length) { toast('Add an account first.'); TJ.accountForm(); return; }
    const last = lastTrade();
    let accId = editing ? editing.accountId
      : S.filters.acc !== 'all' && accs.some(a => a.id === S.filters.acc) ? S.filters.acc
      : last && accs.some(a => a.id === last.accountId) ? last.accountId : accs[0].id;
    const lastAcc = () => lastTrade(accId);
    const init = editing || { dir: 'long', symbol: (lastAcc() || {}).symbol || '', setupId: (lastAcc() || {}).setupId || '', entryTime: Date.now(), links: {} };
    const L = init.links || {};
    const closedEdit = editing && editing.status === 'closed';
    const riskOf = t0 => { const c0 = t0 ? C.calcTrade(t0, S.accMap.get(t0.accountId)) : null; return c0 && c0.riskPct != null ? String(Math.round(c0.riskPct * 100) / 100) : ''; };
    const riskInit = editing ? riskOf(editing) : String(TJ.riskLimit(S.accMap.get(accId)));
    let riskTouched = !!editing;
    const html = `<div class="mh"><h2>${editing ? 'Edit trade' : 'New trade'}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="form f6">
        ${editing ? '' : TJ.dayRules().map(m => `<div class="banner bad full">${esc(m)}</div>`).join('')}
        ${accs.length > 1 ? `<div class="field full"><label for="tf-acc">Account</label><select id="tf-acc">${accs.map(a => opt(a.id, a.name + (a.type === 'prop' ? ' (Prop)' : ''), a.id === accId)).join('')}</select></div>` : `<input type="hidden" id="tf-acc" value="${esc(accId)}">`}
        <div class="field full"><label for="tf-asset">Asset</label><div style="display:flex;gap:6px"><input id="tf-asset" list="tf-assets" autocomplete="off" placeholder="EURUSD" value="${esc(init.symbol)}" style="flex:1"><datalist id="tf-assets"></datalist><button type="button" class="btn" data-act="tf-add-asset">+ asset</button></div></div>
        <div class="field full"><div class="lb">Direction</div><div class="dirs"><label><input type="radio" name="tf-dir" value="long"${init.dir === 'long' ? ' checked' : ''}>Long</label><label><input type="radio" name="tf-dir" value="short"${init.dir === 'short' ? ' checked' : ''}>Short</label></div></div>
        <div class="field c2"><label for="tf-entry">Entry</label><input id="tf-entry" class="num" inputmode="decimal" autocomplete="off" value="${editing ? esc(px(init.entry)) : ''}"></div>
        <div class="field c2"><label for="tf-sl">Stop loss</label><input id="tf-sl" class="num" inputmode="decimal" autocomplete="off" value="${editing ? esc(px(init.sl)) : ''}"></div>
        <div class="field c2"><label for="tf-tp">Take profit</label><input id="tf-tp" class="num" inputmode="decimal" autocomplete="off" value="${editing && init.tp != null ? esc(px(init.tp)) : ''}"></div>
        <div class="field c3"><label for="tf-risk">Risk, % of account</label><input id="tf-risk" class="num" inputmode="decimal" autocomplete="off" value="${esc(riskInit)}"></div>
        <div class="field c3"><div class="lb">Lot</div><div class="lotv num" id="tf-lotline">—</div></div>
        <div class="prev full" id="tf-prev"></div><div class="full" id="tf-rk" aria-live="polite"></div><div class="full" id="tf-prop"></div>
        <details class="more full"${closedEdit ? ' open' : ''}><summary>More: lot, time, setup, notes, chart links</summary><div class="form f6" style="margin-top:12px">
        <div class="field c3"><label for="tf-lot">Lot (manual)</label><input id="tf-lot" class="num" inputmode="decimal" autocomplete="off" value="${editing ? esc(init.lot) : ''}"></div>
        <div class="field c3"><label for="tf-time">Entry time</label><input id="tf-time" type="datetime-local" value="${C.toInput(init.entryTime, off())}"></div>
        <div class="field full"><label for="tf-setup">Setup</label><select id="tf-setup"></select><span class="hint" id="tf-setupnote" style="white-space:pre-wrap"></span></div>
        <div class="field full"><label for="tf-topic">Notes</label><div class="chips" id="tf-topics"></div><select id="tf-topic"></select><span class="hint" id="tf-topichint"></span></div>
        <div class="field c3"><label for="tf-l1">Chart 1h</label><input id="tf-l1" type="url" inputmode="url" placeholder="https://" value="${esc(L.h1 || '')}"></div>
        <div class="field c3"><label for="tf-l2">Chart 15m</label><input id="tf-l2" type="url" inputmode="url" placeholder="https://" value="${esc(L.m15 || '')}"></div>
        <div class="field full"><label for="tf-l3">Chart 5m / 3m</label><input id="tf-l3" type="url" inputmode="url" placeholder="https://" value="${esc(L.m5 || '')}"></div>
        </div></details>
        ${closedEdit ? '<div class="full"><b>Exit</b></div>' + closeFields() : ''}
        <div class="errbox full hide" id="f-err" role="alert"></div>
      </div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="tf-save">${editing ? 'Save changes' : 'Open trade'}</button></div>`;
    let closeApi = null;
    const m = TJ.modal(html, { wide: !!closedEdit, noFocus: false, onClose: () => { TJ._tf = null; } });
    const f = id => m.el.querySelector('#' + id);
    function fillAssets() {
      const list = assetsOf(f('tf-acc').value, editing && editing.assetId);
      f('tf-assets').innerHTML = list.map(a => `<option value="${esc(a.symbol)}">${a.fav ? 'Favorite' : ''}</option>`).join('');
    }
    function fillSetups() {
      const cur = f('tf-setup').value || init.setupId || '';
      f('tf-setup').innerHTML = opt('', 'No setup', !cur) + S.settings.setups.filter(s => !s.archived || s.id === cur).map(s => opt(s.id, s.name, s.id === cur)).join('');
      setupNote();
    }
    let topicIds = (init.topicIds || []).filter(id => TJ.topicName(id));
    function drawTopics() {
      const all = TJ.activeTopics(), sid = f('tf-setup').value;
      f('tf-topics').innerHTML = topicIds.map(id => `<span class="chip on"><a href="#" class="lnk" data-act="topic-open" data-id="${esc(id)}">${esc(TJ.topicName(id))}</a><button type="button" class="x" data-tf-untopic="${esc(id)}" aria-label="Remove ${esc(TJ.topicName(id))}">×</button></span>`).join('');
      const rest = all.filter(t => topicIds.indexOf(t.id) < 0);
      f('tf-topic').innerHTML = opt('', rest.length ? 'Add a note topic...' : all.length ? 'All topics added' : 'No topics yet. Create them on the Notes screen.', true) + rest.map(t => opt(t.id, t.title, false)).join('');
      f('tf-topic').disabled = !rest.length || topicIds.length >= 20;
      const sug = sid ? rest.filter(t => (t.setupIds || []).indexOf(sid) >= 0) : [];
      f('tf-topichint').innerHTML = sug.length ? 'For this setup: ' + sug.map(t => `<button type="button" class="chip" data-tf-topic="${esc(t.id)}">+ ${esc(t.title)}</button>`).join(' ') : '';
    }
    const addTopic = id => { if (id && topicIds.indexOf(id) < 0 && topicIds.length < 20) { topicIds.push(id); m.dirty = true; } drawTopics(); };
    function setupNote() {
      const su = S.settings.setups.find(s => s.id === f('tf-setup').value), el = f('tf-setupnote');
      const has = su && ((su.notes && su.notes.trim()) || (su.links && su.links.length) || (S.setupImgs && (S.setupImgs.get(su.id) || []).length));
      el.innerHTML = has ? `${su.notes ? esc(su.notes.length > 140 ? su.notes.slice(0, 140) + '...' : su.notes) + ' ' : ''}<a href="#" class="lnk" data-act="setup-guide" data-id="${esc(su.id)}">Open guide</a>` : '';
      if (f('tf-topics')) drawTopics();
    }
    function read() {
      const lk = id => f(id).value.trim();
      return {
        accId: f('tf-acc').value, symbol: f('tf-asset').value.trim(), dir: m.el.querySelector('input[name=tf-dir]:checked').value,
        entry: n(f('tf-entry').value), sl: n(f('tf-sl').value), tp: f('tf-tp').value.trim() === '' ? null : n(f('tf-tp').value), tpText: f('tf-tp').value.trim(),
        lot: n(f('tf-lot').value), entryTime: keepTime(f('tf-time').value, editing && editing.entryTime), setupId: f('tf-setup').value,
        links: { h1: lk('tf-l1'), m15: lk('tf-l2'), m5: lk('tf-l3') }
      };
    }
    function pipData(r) {
      const asset = findAsset(r.accId, r.symbol, editing && editing.assetId);
      if (editing && asset && asset.id === editing.assetId && r.accId === editing.accountId) return { ps: editing.pipSize, pv: editing.pipValue, asset };
      return asset ? { ps: asset.pipSize, pv: asset.pipValue, asset } : { ps: null, pv: null, asset: null };
    }
    function ctx() {
      const r = read(), pd = pipData(r);
      return { dir: r.dir, entry: r.entry, sl: r.sl, tp: r.tp, lot: r.lot, entryTime: r.entryTime, pipSize: pd.ps, pipValue: pd.pv, asset: pd.asset, acc: S.accMap.get(r.accId) };
    }
    function preview() {
      const c = ctx(), pv = f('tf-prev'), pp = f('tf-prop'), rkEl = f('tf-rk');
      pp.innerHTML = ''; rkEl.innerHTML = '';
      if (c.entry == null || c.sl == null || !c.lot || !c.pipSize) { pv.innerHTML = '<span class="mut">Fill the entry and stop loss to see the lot and the risk.</span>'; return; }
      const x = C.calcTrade({ dir: c.dir, entry: c.entry, sl: c.sl, tp: c.tp, lot: c.lot, pipSize: c.pipSize, pipValue: c.pipValue, status: 'open' }, c.acc), cur = (c.acc && c.acc.currency) || 'USD';
      const rk = c.acc ? C.riskCheck(x.riskPct, TJ.riskLimit(c.acc), TJ.prevRiskPcts(c.acc.id, c.entryTime == null ? Date.now() : c.entryTime, editing && editing.id)) : null;
      const rkc = rk && rk.lvl !== 'ok' ? ' ' + rk.lvl : '';
      pv.innerHTML = `<div><span>Risk</span><b class="num${rkc}">${money(x.risk, cur, false)}</b></div><div><span>% of account</span><b class="num${rkc}">${x.riskPct == null ? '—' : x.riskPct.toFixed(2) + '%'}</b></div><div><span>Stop distance</span><b class="num">${x.slPips.toFixed(1)} pips</b></div><div><span>RR plan</span><b class="num">${x.rrPlan == null ? '—' : x.rrPlan.toFixed(2)}</b></div>`;
      if (rk && rk.lvl !== 'ok') rkEl.innerHTML = `<div class="banner${rk.lvl === 'bad' ? ' bad' : ''}" style="margin-bottom:6px"><b>${rk.lvl === 'bad' ? 'High risk.' : 'Risk is above your limit.'}</b> ${esc(TJ.riskText(rk, x.riskPct))} You can still open the trade.</div>`;
      if (c.acc && c.acc.type === 'prop' && x.risk > 0) {
        const items = TJ.itemsFor(c.acc.id).filter(i => !editing || i.t.id !== editing.id);
        const ps = C.propState(c.acc, items, S.settings, Date.now(), TJ.adjsFor(c.acc.id));
        const total = x.risk + (editing && editing.status === 'open' ? 0 : ps.openRisk);
        const msgs = [];
        if (total > ps.dLeft) msgs.push(`A stop-out together with open trades (${money(total, cur, false)}) would breach the daily limit. ${money(Math.max(0, ps.dLeft), cur, false)} is left today.`);
        if (total > ps.tLeft) msgs.push(`A stop-out together with open trades would breach the total limit. ${money(Math.max(0, ps.tLeft), cur, false)} is left.`);
        pp.innerHTML = msgs.length ? msgs.map(t => `<div class="banner bad" style="margin-bottom:6px">${esc(t)}</div>`).join('') : `<div class="hint">Prop check: ${(x.risk / Math.max(ps.dLeft, 0.01) * 100).toFixed(0)}% of the daily room left (${money(Math.max(0, ps.dLeft), cur, false)}).</div>`;
      }
    }
    let lotDirty = !!editing;
    function lotFromRisk() {
      const c = ctx(), rk = n(f('tf-risk').value);
      if (c.entry == null || c.sl == null || !c.pipSize || !c.pipValue || !c.acc || rk == null || rk <= 0) return null;
      const d = Math.abs(c.entry - c.sl) / c.pipSize;
      if (!(d > 0)) return null;
      const lot = Math.floor((c.acc.size * rk / 100) / (d * c.pipValue) * 100 + 1e-9) / 100;
      return lot >= 0.01 ? lot : 0.01;
    }
    function riskFromLot() {
      const c = ctx(), lot = n(f('tf-lot').value);
      if (c.entry == null || c.sl == null || !c.pipSize || !c.pipValue || !c.acc || !lot) return;
      const x = C.calcTrade({ dir: c.dir, entry: c.entry, sl: c.sl, tp: c.tp, lot, pipSize: c.pipSize, pipValue: c.pipValue, status: 'open' }, c.acc);
      if (x.riskPct != null) f('tf-risk').value = String(Math.round(x.riskPct * 100) / 100);
    }
    function syncLot() {
      if (!lotDirty) { const l = lotFromRisk(); f('tf-lot').value = l == null ? '' : l; }
      const lot = n(f('tf-lot').value);
      f('tf-lotline').textContent = lot ? `${lot}${lotDirty ? ' (manual)' : ''}` : '—';
    }
    fillAssets(); fillSetups(); syncLot(); preview();
    if (closedEdit) closeApi = mountClose(m.el, ctx, editing);
    TJ._tf = { fillAssets, setAsset: s => { f('tf-asset').value = s; preview(); if (closeApi) closeApi.refresh(); } };
    m.el.addEventListener('input', e => {
      m.dirty = true;
      if (e.target.id === 'tf-lot') { lotDirty = true; riskFromLot(); }
      else if (e.target.id === 'tf-risk') { lotDirty = false; riskTouched = true; }
      syncLot(); preview();
    });
    f('tf-setup').addEventListener('change', setupNote);
    f('tf-topic').addEventListener('change', e => { e.stopPropagation(); addTopic(e.target.value); });
    m.el.addEventListener('click', e => {
      const a = e.target.closest('[data-tf-topic]'), x = e.target.closest('[data-tf-untopic]');
      if (a) addTopic(a.dataset.tfTopic);
      else if (x) { topicIds = topicIds.filter(id => id !== x.dataset.tfUntopic); m.dirty = true; drawTopics(); }
    });
    m.el.addEventListener('change', e => {
      if (e.target.id === 'tf-acc') {
        accId = e.target.value; fillAssets();
        if (!findAsset(accId, f('tf-asset').value)) f('tf-asset').value = !editing ? (lastTrade(accId) || {}).symbol || '' : '';
        if (!editing) { const lt = lastTrade(accId); if (lt) f('tf-setup').value = lt.setupId || ''; }
        if (!riskTouched && !lotDirty) f('tf-risk').value = String(TJ.riskLimit(S.accMap.get(accId)));
      }
      syncLot(); preview(); if (closeApi) closeApi.refresh();
    });
    onEnter(m, '#tf-save');
    f('tf-save').addEventListener('click', async () => {
      const r = read(), pd = pipData(r), errs = [];
      if (!pd.asset) errs.push('Pick an asset that belongs to this account. Use "+ asset" to add a new one.');
      if (r.entry == null || r.entry <= 0) errs.push('Enter a valid entry price. Use a dot for decimals, for example 1.0850. A value like 1,085 is ambiguous and is not accepted.');
      else if (r.entry >= 1e9) errs.push('The entry price is too large (limit 1,000,000,000).');
      if (r.sl == null || r.sl <= 0) errs.push('Enter a valid stop loss. Use a dot for decimals, for example 1.0750.');
      else if (r.sl >= 1e9) errs.push('The stop loss is too large (limit 1,000,000,000).');
      if (r.lot == null || r.lot <= 0) errs.push('The lot could not be worked out. Check the entry, stop loss and risk %.');
      else if (r.lot > 1e4) errs.push('The lot is too large (limit 10,000).');
      if (r.tpText !== '' && r.tp == null) errs.push('Take profit is not a number. Use a dot for decimals, for example 1.0950, or leave it empty.');
      else if (r.tp != null && r.tp >= 1e9) errs.push('The take profit is too large (limit 1,000,000,000).');
      { const rk = n(f('tf-risk').value); if (rk != null && rk > 100) errs.push('Risk cannot be more than 100% of the account.'); }
      if (r.entry > 0 && r.sl > 0) {
        if (r.dir === 'long' && !(r.sl < r.entry)) errs.push('For a long trade the stop loss must be below the entry.');
        if (r.dir === 'short' && !(r.sl > r.entry)) errs.push('For a short trade the stop loss must be above the entry.');
        if (r.tp != null && r.dir === 'long' && !(r.tp > r.entry)) errs.push('For a long trade the take profit must be above the entry.');
        if (r.tp != null && r.dir === 'short' && !(r.tp < r.entry)) errs.push('For a short trade the take profit must be below the entry.');
      }
      if (r.entryTime == null) errs.push('Enter the entry time.');
      else if (r.entryTime > Date.now() + 864e5) errs.push('The entry time is in the future. Check the date and your time zone in Settings.');
      Object.values(r.links).forEach(u => { if (u && !/^https:\/\//i.test(u)) errs.push('Chart links must start with https://'); });
      let cd = null;
      if (closeApi) { const cr = closeApi.read(); cd = cr.data; cr.errors.forEach(e => errs.push(e)); }
      showErr(m, [...new Set(errs)]);
      if (errs.length) return;
      if (editing && !(await staleOk(editing))) return;
      const doc = Object.assign({}, editing || {}, {
        kind: 'trade', id: editing ? editing.id : TJ.uid8('t_'), accountId: r.accId, assetId: pd.asset.id, symbol: pd.asset.symbol,
        dir: r.dir, entry: r.entry, sl: r.sl, tp: r.tp, lot: r.lot, pipSize: pd.ps, pipValue: pd.pv, entryTime: r.entryTime,
        setupId: r.setupId, topicIds: topicIds.slice(0, 20), links: r.links, status: editing ? editing.status : 'open', createdAt: editing ? editing.createdAt : Date.now()
      });
      if (cd) Object.assign(doc, cd);
      if (await saveIn(m, doc)) toast(editing ? 'Trade updated' : 'Trade opened');
    });
  };
  A['new-trade'] = () => TJ.tradeForm();
  A['tf-add-asset'] = () => {
    const accId = $('#tf-acc').value;
    TJ.assetForm({ accId, onSave: a => { if (TJ._tf) { TJ._tf.fillAssets(); TJ._tf.setAsset(a.symbol); } } });
  };

  /* ---------- close dialog ---------- */
  TJ.closeForm = function (id) {
    const t = S.docs.get(id);
    if (!t || t.status === 'closed') return;
    const acc = S.accMap.get(t.accountId), cur = (acc && acc.currency) || 'USD';
    const x = C.calcTrade(t, acc);
    const m = TJ.modal(`<div class="mh"><h2>Close ${esc(t.symbol)} ${t.dir === 'long' ? 'long' : 'short'}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="hint num">Entry ${px(t.entry)} · SL ${px(t.sl)} · TP ${px(t.tp)} · ${t.lot} lot · risk ${money(x.risk, cur, false)} · opened ${esc(TJ.fdt(t.entryTime))}</div>
      <div class="form">${closeFields()}<div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="cl-save">Close trade</button></div>`);
    const api = mountClose(m.el, () => Object.assign({}, t, { asset: S.assetMap.get(t.assetId) || null, acc }), t);
    m.el.querySelector('#cl-exit,#cf-exit').focus();
    onEnter(m, '#cl-save');
    m.el.querySelector('#cl-save').addEventListener('click', async () => {
      const r = api.read();
      showErr(m, r.errors);
      if (r.errors.length) return;
      if (!(await staleOk(t))) return;
      const doc = Object.assign({}, t, r.data);
      if (await saveIn(m, doc)) { const c = C.calcTrade(doc, acc); toast(`Trade closed: ${money(c.net, cur)} (${rf(c.R)})`); }
    });
  };
  A['close-trade'] = el => { const w = el.closest('.mback'); if (w) w._api.close(); TJ.closeForm(el.dataset.id); };

  /* ---------- details, delete ---------- */
  TJ.tradeDetail = function (id) {
    const t = S.docs.get(id);
    if (!t) return;
    const acc = S.accMap.get(t.accountId) || {}, cur = acc.currency || 'USD', x = C.calcTrade(t, acc), closed = t.status === 'closed';
    const kv = (k, v) => `<div><span class="k">${k}</span><span class="v num">${v}</span></div>`;
    const cell = (k, v, cls) => `<div class="lv ${cls || ''}"><span class="k">${k}</span><span class="v num">${v}</span></div>`;
    const stat = (k, v, cls) => `<div class="st"><span class="k">${k}</span><span class="v num ${cls || ''}">${v}</span></div>`;
    const stats = closed
      ? stat('Result', money(x.net, cur), TJ.sgn(x.net)) + stat('R', rf(x.R), TJ.sgn(x.R)) + stat('RR', x.rrFact == null ? '—' : x.rrFact.toFixed(2))
      : stat('Risk', money(x.risk, cur, false)) + stat('Risk %', x.riskPct == null ? '—' : x.riskPct.toFixed(2) + '%') + stat('RR plan', x.rrPlan == null ? '—' : x.rrPlan.toFixed(2));
    const gx = S.all.find(i => i.t.id === t.id), rkT = gx ? TJ.riskText(gx.rk, gx.c.riskPct) : '';
    const rkRow = rkT ? kv('Risk check', `<span class="pill ${gx.rk.lvl}">${gx.rk.lvl === 'bad' ? 'High risk' : 'Risk up'}</span> ${esc(rkT)}`) : '';
    const moves = (t.slMoves && t.slMoves.length) ? kv('Stop moved', '<span class="pill bad">Possible error</span> ' + t.slMoves.map(m => `${px(m.from)} to ${px(m.to)}`).join(', ')) : '';
    TJ.modal(`<div class="mh"><h2>${esc(t.symbol)} <span class="pill ${t.dir === 'long' ? 'ok' : 'bad'}">${t.dir === 'long' ? 'Long' : 'Short'}</span>${closed ? '' : ' <span class="pill acc">Open</span>'}</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div>
      <div class="td-sub mut">${esc(acc.name || '')}${t.setupId ? ' · ' + esc(TJ.setupName(t.setupId)) : ''}</div>
      <div class="td-stats">${stats}</div>
      <div class="td-levels">${cell('Entry', px(t.entry))}${cell('Stop loss', px(t.sl), 'sl')}${cell('Take profit', px(t.tp), 'tp')}${cell('Exit', closed ? px(t.exit) : '—')}</div>
      <div class="td-kv">${kv('Opened', esc(TJ.fdt(t.entryTime)))}${closed ? kv('Closed', esc(TJ.fdt(t.exitTime)) + ' · ' + TJ.fdur(t.exitTime - t.entryTime)) : ''}${kv('Lot', t.lot)}${closed ? kv('Risk', `${money(x.risk, cur, false)}${x.riskPct == null ? '' : ' (' + x.riskPct.toFixed(2) + '%)'}`) + kv('RR plan', x.rrPlan == null ? '—' : x.rrPlan.toFixed(2)) : ''}${rkRow}${kv('Session', esc(C.sessionOf(t.entryTime, S.settings)))}${closed ? kv('Error', esc(TJ.errorName(t.errorId))) : ''}${moves}${kv('Charts', TJ.links(t))}${(t.topicIds || []).filter(TJ.topicName).length ? kv('Notes', t.topicIds.filter(TJ.topicName).map(id => `<a href="#" class="lnk" data-act="topic-open" data-id="${esc(id)}">${esc(TJ.topicName(id))}</a>`).join(', ')) : ''}</div>
      <details class="more"><summary>Contract and costs</summary><div class="td-kv" style="margin-top:6px">${kv('Pip size', px(t.pipSize))}${kv('Value of 1 pip, 1 lot', money(t.pipValue, cur, false))}${closed ? kv('Pips', x.pips == null ? '—' : x.pips.toFixed(1)) + kv('Gross', money(x.gross, cur)) + kv('Commission', money(-(t.commission || 0), cur)) + kv('Swap', money(-(t.swap || 0), cur)) + (t.netOverride != null ? kv('Net', 'set by hand') : '') : ''}</div></details>
      <div class="mf"><button class="btn danger" data-act="del-trade" data-id="${esc(t.id)}">Delete</button><span class="grow"></span><button class="btn" data-act="edit-trade" data-id="${esc(t.id)}">Edit</button><button class="btn" data-act="share-img" data-id="${esc(t.id)}">Share image</button>${closed ? '' : `<button class="btn" data-act="move-sl" data-id="${esc(t.id)}">Move stop</button><button class="btn primary" data-act="close-trade" data-id="${esc(t.id)}">Close trade</button>`}</div>`, { wide: true });
  };
  A['open-trade'] = el => TJ.tradeDetail(el.dataset.id);
  A['move-sl'] = el => {
    const w = el.closest('.mback'); if (w) w._api.close();
    const t = S.docs.get(el.dataset.id);
    if (!t || t.status === 'closed') return;
    const cur = (t.slMoves && t.slMoves.length) ? t.slMoves[t.slMoves.length - 1].to : t.sl;
    const m = TJ.modal(`<div class="mh"><h2>Move stop, ${esc(t.symbol)}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="banner" style="margin-bottom:10px">Moving a stop is logged as a possible error. The risk and R of the trade stay based on the original stop (${px(t.sl)}).</div>
      <div class="form"><div class="field"><label for="ms-sl">Current stop</label><input id="ms-cur" class="num" value="${esc(px(cur))}" disabled></div>
      <div class="field"><label for="ms-sl">New stop</label><div style="display:flex;flex-direction:column;align-items:flex-start;gap:6px"><input id="ms-sl" class="num" inputmode="decimal" autocomplete="off" style="width:100%;min-width:0"><button type="button" class="btn sm" id="ms-be" title="Stop at the entry price">Breakeven</button></div></div>
      <div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="ms-save">Log the move</button></div>`);
    onEnter(m, '#ms-save');
    m.el.querySelector('#ms-be').addEventListener('click', () => { m.el.querySelector('#ms-sl').value = px(t.entry); });
    m.el.querySelector('#ms-sl').focus();
    m.el.querySelector('#ms-save').addEventListener('click', async () => {
      const v = n(m.el.querySelector('#ms-sl').value), errs = [];
      if (v == null || v <= 0) errs.push('Enter the new stop price.');
      else if (v === cur) errs.push('The new stop equals the current one.');
      showErr(m, errs);
      if (errs.length) return;
      if (!(await staleOk(t))) return;
      const doc = Object.assign({}, t, { slMoves: (t.slMoves || []).concat([{ t: Date.now(), from: cur, to: v }]) });
      if (await saveIn(m, doc)) toast('Stop move logged as a possible error');
    });
  };
  A['share-img'] = el => { const w = el.closest('.mback'); if (w) w._api.close(); TJ.shareImage(el.dataset.id); };
  A['edit-trade'] = el => { const w = el.closest('.mback'); if (w) w._api.close(); TJ.tradeForm({ id: el.dataset.id }); };
  A['del-trade'] = async el => {
    const w = el.closest('.mback');
    if (!(await TJ.confirm({ title: 'Delete this trade?', text: 'It leaves your stats right away. You can undo for a few seconds.', ok: 'Delete', danger: true }))) return;
    if (w) w._api.close();
    const removed = await TJ.del([el.dataset.id]);
    toast('Trade deleted', () => TJ.restore(removed));
  };
  A['bulk-del'] = async () => {
    const ids = [...S.jr.sel];
    if (!ids.length) return;
    if (!(await TJ.confirm({ title: `Delete ${ids.length} trade${ids.length === 1 ? '' : 's'}?`, text: 'They leave your stats right away. You can undo for a few seconds.', ok: 'Delete', danger: true }))) return;
    S.jr.sel.clear();
    const removed = await TJ.del(ids);
    toast(`${removed.length} deleted`, () => TJ.restore(removed));
  };

  /* ---------- accounts ---------- */
  const TZS = [['Europe/Berlin', 'Midnight CET/CEST (usual prop rule)'], ['UTC', 'Midnight UTC'], ['America/New_York', 'Midnight New York'], ['Etc/GMT-5', 'Midnight UTC+5']];
  TJ.accountForm = function (o) {
    o = o || {};
    const editing = o.id ? S.accMap.get(o.id) : null;
    if (!editing && !o.type) {
      if (!TJ.loadedGuard()) return;
      const m = TJ.modal(`<div class="mh"><h2>Add account</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div><div class="typebtns"><button data-type="prop">Prop</button><button data-type="broker">Broker</button></div><div class="hint">Prop accounts get daily and total drawdown control and a payout target.</div>`, { noFocus: true });
      m.el.addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) { m.close(); TJ.accountForm({ type: b.dataset.type }); } });
      return;
    }
    const type = editing ? editing.type : o.type, prop = type === 'prop';
    const hasTrades = editing && S.trades.some(t => t.accountId === editing.id);
    const a = editing || { name: '', size: '', currency: 'USD', dailyPct: '', totalPct: '', payoutPct: 2, resetTz: 'Europe/Berlin' };
    const unit0 = a.limUnit === 'money' ? 'money' : 'pct';
    const show = p => (p === '' || p == null ? '' : unit0 === 'money' ? String(Math.round(a.size * p) / 100) : String(+(+p).toFixed(4)));
    const m = TJ.modal(`<div class="mh"><h2>${editing ? 'Edit' : 'New'} ${prop ? 'Prop' : 'Broker'} account</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="form">
        <div class="field"><label for="ac-name">Name</label><input id="ac-name" value="${esc(a.name)}" maxlength="120" autocomplete="off"></div>
        <div class="field"><label for="ac-size">Account size</label><input id="ac-size" class="num" inputmode="decimal" value="${esc(a.size)}" autocomplete="off">${editing && hasTrades ? '<span class="hint">Changing the size recalculates risk % and limits for all trades.</span>' : ''}</div>
        <div class="field"><label for="ac-risk">Risk limit per trade, %</label><input id="ac-risk" class="num" inputmode="decimal" value="${esc(a.riskPct > 0 ? a.riskPct : '')}" placeholder="${esc(S.settings.defaultRisk)}" autocomplete="off"><span class="hint">New trades start with it. Trades above it are marked yellow or red, never blocked. Empty uses the default from Settings.</span></div>
        <div class="field"><label for="ac-cur">Currency</label><select id="ac-cur"${hasTrades ? ' disabled' : ''}>${['USD', 'EUR', 'GBP'].map(c => opt(c, c, c === (a.currency || 'USD'))).join('')}</select></div>
        ${prop ? `<div class="field full"><div class="lb">Enter limits and target in</div><div class="seg" id="ac-unit" role="group" aria-label="Unit"><button type="button" data-u="pct" aria-pressed="${unit0 === 'pct'}">Percent</button><button type="button" data-u="money" aria-pressed="${unit0 === 'money'}">Money</button></div></div>
        <div class="field"><label for="ac-day">Daily drawdown limit</label><input id="ac-day" class="num" inputmode="decimal" value="${esc(show(a.dailyPct))}" autocomplete="off"><span class="hint" id="ac-day-h"></span></div>
        <div class="field"><label for="ac-tot">Total drawdown limit</label><input id="ac-tot" class="num" inputmode="decimal" value="${esc(show(a.totalPct))}" autocomplete="off"><span class="hint" id="ac-tot-h"></span></div>
        <div class="field"><label for="ac-pay">Profit target (payout)</label><input id="ac-pay" class="num" inputmode="decimal" value="${esc(show(a.payoutPct == null ? 2 : a.payoutPct))}" autocomplete="off"><span class="hint" id="ac-pay-h"></span></div>
        <div class="field full"><label for="ac-tz">Daily limit resets at</label><select id="ac-tz">${TZS.map(z => opt(z[0], z[1], z[0] === (a.resetTz || 'Europe/Berlin'))).join('')}</select><span class="hint">Drawdown is static from the start balance, counted on closed trades only.</span></div>` : ''}
        <div class="errbox full hide" id="f-err" role="alert"></div>
      </div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="ac-save">${editing ? 'Save' : 'Create and add assets'}</button></div>`);
    onEnter(m, '#ac-save');
    let unit = unit0;
    const gq = id => m.el.querySelector('#' + id);
    const toPct = v => { const sz = n(gq('ac-size').value); return v == null ? null : unit === 'pct' ? v : sz > 0 ? Math.round(v / sz * 1e6) / 1e4 : null; };
    function hints() {
      if (!prop) return;
      const sz = n(gq('ac-size').value), cu = gq('ac-cur').value;
      [['day', 'ac-day'], ['tot', 'ac-tot'], ['pay', 'ac-pay']].forEach(([k, id]) => {
        const v = n(gq(id).value), h = gq(id + '-h');
        h.textContent = v == null || !(sz > 0) ? '' : unit === 'pct' ? '= ' + money(sz * v / 100, cu, false) : '= ' + (+(v / sz * 100).toFixed(4)) + '% of the account';
      });
    }
    if (prop) {
      hints();
      m.el.addEventListener('input', e => { if (/^ac-(size|day|tot|pay)$/.test(e.target.id)) hints(); });
      m.el.addEventListener('change', e => { if (e.target.id === 'ac-cur') hints(); });
      gq('ac-unit').addEventListener('click', e => {
        const b = e.target.closest('[data-u]');
        if (!b || b.dataset.u === unit) return;
        const sz = n(gq('ac-size').value);
        if (!(sz > 0)) { showErr(m, ['Enter the account size first, the conversion needs it.']); return; }
        showErr(m, []);
        ['ac-day', 'ac-tot', 'ac-pay'].forEach(id => {
          const v = n(gq(id).value);
          if (v == null) return;
          gq(id).value = b.dataset.u === 'money' ? String(Math.round(sz * v) / 100) : String(+(v / sz * 100).toFixed(4));
        });
        unit = b.dataset.u;
        m.el.querySelectorAll('#ac-unit [data-u]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.u === unit)));
        m.dirty = true; hints();
      });
    }
    m.el.querySelector('#ac-save').addEventListener('click', async () => {
      const g = id => m.el.querySelector('#' + id), errs = [];
      const name = g('ac-name').value.trim(), size = n(g('ac-size').value);
      if (!name) errs.push('Enter an account name.');
      else if (S.accounts.some(x => x.name.toLowerCase() === name.toLowerCase() && (!editing || x.id !== editing.id))) errs.push('An account with this name already exists.');
      if (size == null || size <= 0) errs.push('Enter the account size, above zero. Type digits only, for example 100000.');
      else if (size >= 1e12) errs.push('The account size is too large (limit 1,000,000,000,000).');
      const riskTxt = g('ac-risk').value.trim(), riskPct = riskTxt === '' ? null : n(riskTxt);
      if (riskTxt !== '' && (riskPct == null || riskPct < 0.01 || riskPct > 100)) errs.push('Risk limit must be between 0.01 and 100 percent, or empty.');
      let day = null, tot = null, pay = null;
      if (prop) {
        day = toPct(n(g('ac-day').value)); tot = toPct(n(g('ac-tot').value)); pay = toPct(n(g('ac-pay').value));
        const rng = unit === 'pct' ? 'between 0 and 100 percent' : 'above zero and not above the account size';
        if (day == null || day <= 0 || day > 100) errs.push('Daily limit must be ' + rng + '.');
        if (tot == null || tot <= 0 || tot > 100) errs.push('Total limit must be ' + rng + '.');
        if (pay == null || pay < 0.01 || pay > 100) errs.push('Profit target must be ' + (unit === 'pct' ? 'between 0.01 and 100 percent' : 'above zero and not above the account size') + '.');
      }
      showErr(m, errs);
      if (errs.length) return;
      const doc = Object.assign({}, editing || {}, { kind: 'account', id: editing ? editing.id : TJ.uid8('a_'), type, name, size, currency: g('ac-cur').value, archived: editing ? !!editing.archived : false, createdAt: editing ? editing.createdAt : Date.now() });
      if (riskPct != null) doc.riskPct = riskPct; else delete doc.riskPct;
      if (prop) Object.assign(doc, { dailyPct: day, totalPct: tot, payoutPct: pay, limUnit: unit, resetTz: g('ac-tz').value });
      if ((await saveIn(m, doc)) && !editing) { toast('Account created. Add the assets you trade.'); TJ.assetsEditor(doc.id, true); }
    });
  };
  /* Balance correction. Broker: deposit, withdrawal, fee, or a fix to the real balance. Prop: a fix to the real balance only.
     Each entry is saved in the account history and counted in the balance (and in prop drawdown). */
  const ADJ_LABEL = { deposit: 'Deposit', withdrawal: 'Withdrawal', fee: 'Fee', fix: 'Balance fix' };
  TJ.adjLabel = j => ADJ_LABEL[j.type] || 'Balance fix';
  A['adj-open'] = el => {
    const a = S.accMap.get(el.dataset.id);
    if (!a) return;
    if (!TJ.loadedGuard()) return;
    const prop = a.type === 'prop', cur = a.currency || 'USD', done = TJ.itemsFor(a.id).filter(x => x.t.status === 'closed' && x.c.net != null);
    const calc = TJ.accBalance(a, done);
    const hist = () => TJ.adjsFor(a.id).slice().reverse();
    const types = prop ? ['fix'] : ['deposit', 'withdrawal', 'fee', 'fix'];
    let type = prop ? 'fix' : 'deposit';
    const m = TJ.modal(`<div class="mh"><h2>Correct balance, ${esc(a.name)}</h2><button class="btn ghost sm" data-act="close-modal">Done</button></div>
      <div class="hint">${prop ? 'Use it when the real balance at the prop firm differs from the journal, for example a trade you did not log or a fee. The difference is saved in the account history and counts in the balance, the profit target and the daily and total drawdown.' : 'Log money moving in or out of the account, or fix the balance to match the broker. Each entry is saved in the account history and drawn on the balance curve.'} Risk % still uses the account size.</div>
      <div class="td-kv" style="margin:10px 0"><div><span class="k">Balance in the journal</span><span class="v num">${money(calc, cur, false)}</span></div></div>
      <div class="form">
      ${types.length > 1 ? `<div class="field full"><div class="lb">Type</div><div class="seg" id="aj-type" role="group" aria-label="Type">${types.map(t => `<button type="button" data-t="${t}" aria-pressed="${t === type}">${ADJ_LABEL[t]}</button>`).join('')}</div></div>` : ''}
      <div class="field"><label for="aj-val" id="aj-lbl"></label><input id="aj-val" class="num" inputmode="decimal" autocomplete="off"><span class="hint" id="aj-diff"></span></div>
      <div class="field"><label for="aj-note">Note (optional)</label><input id="aj-note" maxlength="200" autocomplete="off"></div>
      <div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div id="aj-hist"></div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="aj-save">Save</button></div>`);
    const g = id => m.el.querySelector('#' + id);
    const r2 = v => Math.round(v * 100) / 100;
    /* Signed amount to save, or null when the input is not valid. */
    function amount() {
      const v = n(g('aj-val').value);
      if (v == null) return null;
      if (type === 'fix') return v < 0 ? null : r2(v - calc);
      if (!(v > 0)) return null;
      return type === 'deposit' ? r2(v) : -r2(v);
    }
    function setType(t) {
      type = t;
      m.el.querySelectorAll('#aj-type [data-t]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.t === type)));
      g('aj-lbl').textContent = type === 'fix' ? 'Real balance now' : type === 'deposit' ? 'Amount deposited' : type === 'withdrawal' ? 'Amount withdrawn' : 'Fee amount';
      g('aj-val').value = type === 'fix' ? String(r2(calc)) : '';
      g('aj-note').placeholder = type === 'fix' ? (prop ? 'Unlogged trade, fee' : 'Why the balance differs') : type === 'fee' ? 'Platform fee, data feed' : '';
      showErr(m, []); hint();
    }
    function drawHist() {
      const l = hist();
      g('aj-hist').innerHTML = l.length ? `<h3 class="sh">Account history</h3><div class="list">${l.map(j => `<div class="item"><span class="pill">${esc(TJ.adjLabel(j))}</span><span class="num ${TJ.sgn(j.amount)}">${money(j.amount, cur)}</span><span class="mut" style="flex:1">${esc(TJ.fdt(j.time))}${j.note ? ' · ' + esc(j.note) : ''}</span><button class="btn sm danger" data-aj-del="${esc(j.id)}">Delete</button></div>`).join('')}</div>` : '';
    }
    function hint() {
      const d = amount();
      g('aj-diff').textContent = d == null ? (type === 'fix' ? 'Enter a number, zero or more.' : 'Enter an amount above zero.') : d === 0 ? 'No difference.' : 'Balance change: ' + money(d, cur) + ' · new balance ' + money(calc + d, cur, false);
    }
    setType(type); drawHist();
    m.el.addEventListener('input', e => { if (e.target.id === 'aj-val') hint(); m.dirty = true; });
    onEnter(m, '#aj-save');
    m.el.addEventListener('click', async e => {
      const tb = e.target.closest('#aj-type [data-t]');
      if (tb) { if (tb.dataset.t !== type) setType(tb.dataset.t); return; }
      const b = e.target.closest('[data-aj-del]');
      if (!b) return;
      const removed = await TJ.del([b.dataset.ajDel]);
      toast('Entry deleted', () => TJ.restore(removed));
      m.close();
    });
    g('aj-save').addEventListener('click', async () => {
      const d = amount();
      if (d == null) { showErr(m, [type === 'fix' ? 'Enter the real balance, zero or more.' : 'Enter an amount above zero.']); return; }
      if (d === 0) { showErr(m, ['The balance already matches the journal.']); return; }
      if (await saveIn(m, { kind: 'adjust', id: TJ.uid8('j_'), accountId: a.id, type, amount: d, time: Date.now(), note: g('aj-note').value.trim().slice(0, 200) })) toast(ADJ_LABEL[type] + ' saved: ' + money(d, cur));
    });
  };
  A['new-account'] = () => TJ.accountForm();
  A['edit-account'] = el => TJ.accountForm({ id: el.dataset.id });
  A['archive-account'] = async el => {
    const a = S.accMap.get(el.dataset.id);
    if (!a) return;
    if (!a.archived && !(await TJ.confirm({ title: `Archive ${a.name}?`, text: 'It disappears from the account switcher and the trade form. Its trades stay in the journal and in All accounts.', ok: 'Archive' }))) return;
    if (!a.archived && S.filters.acc === a.id) S.filters.acc = 'all';
    TJ.put(Object.assign({}, a, { archived: !a.archived }));
  };

  /* ---------- assets ---------- */
  const PRESETS = [
    { s: 'EURUSD', ps: 0.0001, pv: 10 }, { s: 'GBPUSD', ps: 0.0001, pv: 10 }, { s: 'AUDUSD', ps: 0.0001, pv: 10 }, { s: 'NZDUSD', ps: 0.0001, pv: 10 }, { s: 'XAUUSD', ps: 0.1, pv: 10 },
    { s: 'USDJPY', ps: 0.01, pv: 6.5, approx: true }, { s: 'GBPJPY', ps: 0.01, pv: 6.5, approx: true }, { s: 'USDCAD', ps: 0.0001, pv: 7.3, approx: true }, { s: 'USDCHF', ps: 0.0001, pv: 12.5, approx: true },
    { s: 'US30', ps: 1, pv: 1, approx: true, idx: true }, { s: 'NAS100', ps: 1, pv: 1, approx: true, idx: true }, { s: 'SPX500', ps: 1, pv: 1, approx: true, idx: true },
    { s: 'GER40', ps: 1, pv: 1, approx: true, idx: true }, { s: 'UK100', ps: 1, pv: 1, approx: true, idx: true }
  ];
  TJ.assetForm = function (o) {
    const ed = o.id ? S.assetMap.get(o.id) : null, p = o.preset || {};
    const a = ed || { symbol: p.s || '', pipSize: p.ps != null ? p.ps : '', pipValue: p.pv != null ? p.pv : '', commission: 0, swapLong: 0, swapShort: 0, fav: false };
    const m = TJ.modal(`<div class="mh"><h2>${ed ? 'Edit' : 'New'} asset</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      ${p.idx ? '<div class="banner">Index: 1 pip is 1 index point. The value of 1 point for 1 lot differs between brokers (often 1 in account currency, sometimes 10 or 0.1). Set it from your broker specification.</div>' : p.approx ? '<div class="banner">Pip value of this pair moves with the exchange rate. The number is a rough start, set yours from your broker.</div>' : ''}
      <div class="form">
        <div class="field"><label for="as-sym">Name</label><input id="as-sym" maxlength="40" value="${esc(a.symbol)}" placeholder="EURUSD" autocomplete="off"></div>
        <div class="field"><label for="as-fav">Favorite</label><label style="display:flex;gap:8px;align-items:center;min-height:36px"><input id="as-fav" type="checkbox"${a.fav ? ' checked' : ''}> Show first in lists</label></div>
        <div class="field"><label for="as-ps">Pip size</label><input id="as-ps" class="num" inputmode="decimal" value="${esc(a.pipSize)}" autocomplete="off"><span class="hint">Price step of 1 pip: 0.0001 for most pairs, 0.01 for JPY pairs, 0.1 for gold, 1 for indices (one point).</span></div>
        <div class="field"><label for="as-pv">Value of 1 pip (index point) for 1 lot</label><input id="as-pv" class="num" inputmode="decimal" value="${esc(a.pipValue)}" autocomplete="off"><span class="hint">In account currency. Set once, check your broker's contract specification.</span></div>
        <div class="field"><label for="as-cm">Commission per lot, round turn</label><input id="as-cm" class="num" inputmode="decimal" value="${esc(a.commission)}" autocomplete="off"><span class="hint">Entry plus exit.</span></div>
        <div class="field"><label>Swap charge per lot per night</label><div style="display:flex;gap:8px"><input id="as-sl" class="num" inputmode="decimal" value="${esc(a.swapLong)}" aria-label="Swap long" placeholder="Long" autocomplete="off"><input id="as-ss" class="num" inputmode="decimal" value="${esc(a.swapShort)}" aria-label="Swap short" placeholder="Short" autocomplete="off"></div><span class="hint">Long, then Short. A cost is positive, a credit is negative.</span></div>
        <div class="field"><label for="as-td">Triple swap day</label><select id="as-td">${[[3, 'Wednesday (forex usual)'], [5, 'Friday (often indices)'], [1, 'Monday'], [2, 'Tuesday'], [4, 'Thursday'], [-1, 'None (for example crypto)']].map(d => opt(d[0], d[1], d[0] === (a.tripleDay != null ? a.tripleDay : 3))).join('')}</select><span class="hint">The day the broker charges swap for 3 nights. Check your broker specification.</span></div>
        <div class="errbox full hide" id="f-err" role="alert"></div>
      </div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="as-save">Save asset</button></div>`);
    onEnter(m, '#as-save');
    m.el.querySelector('#as-save').addEventListener('click', async () => {
      const g = id => m.el.querySelector('#' + id), errs = [];
      const sym = g('as-sym').value.trim().toUpperCase(), ps = n(g('as-ps').value), pv = n(g('as-pv').value);
      const num0 = id => (g(id).value.trim() === '' ? 0 : n(g(id).value));
      const cm = num0('as-cm'), sl = num0('as-sl'), ss = num0('as-ss');
      if (!sym) errs.push('Enter the asset name.');
      else if (S.assets.some(x => x.accountId === o.accId && x.symbol.toLowerCase() === sym.toLowerCase() && (!ed || x.id !== ed.id))) errs.push('This account already has that asset.');
      if (ps == null || ps <= 0) errs.push('Pip size must be above zero.');
      if (pv == null || pv <= 0) errs.push('Pip value must be above zero.');
      if (cm == null || cm < 0) errs.push('Commission must be zero or more.');
      if (sl == null || ss == null) errs.push('Swap must be a number.');
      showErr(m, errs);
      if (errs.length) return;
      const doc = Object.assign({}, ed || {}, { kind: 'asset', id: ed ? ed.id : TJ.uid8('s_'), accountId: o.accId, symbol: sym, pipSize: ps, pipValue: pv, commission: cm, swapLong: sl, swapShort: ss, tripleDay: +g('as-td').value, fav: g('as-fav').checked, archived: ed ? !!ed.archived : false, createdAt: ed ? ed.createdAt : Date.now() });
      if ((await saveIn(m, doc)) && o.onSave) o.onSave(doc);
    });
  };
  TJ.assetsEditor = function (accId, first) {
    const acc = S.accMap.get(accId);
    if (!acc) return;
    const cur = acc.currency || 'USD';
    let m;
    function draw() {
      const list = S.assets.filter(a => a.accountId === accId).sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || a.symbol.localeCompare(b.symbol));
      const have = new Set(list.map(a => a.symbol));
      const used = id => S.trades.some(t => t.assetId === id);
      m.el.querySelector('#ae-body').innerHTML = (list.length ? `<div class="arows">${list.map(a => `<div class="arow${a.archived ? ' dim' : ''}"><div class="ai"><b>${esc(a.symbol)}</b>${a.fav ? ' ★' : ''}${a.archived ? ' <span class="pill">Archived</span>' : ''}<div class="mut">pip ${px(a.pipSize)} · ${money(a.pipValue, cur, false)}/pip · comm ${money(a.commission, cur, false)} · swap ${a.swapLong} / ${a.swapShort}</div></div><div class="ab"><button class="btn sm" data-act="ae-edit" data-id="${esc(a.id)}">Edit</button><button class="btn sm" data-act="ae-arch" data-id="${esc(a.id)}">${a.archived ? 'Restore' : 'Archive'}</button>${used(a.id) ? '' : `<button class="btn sm danger" data-act="ae-del" data-id="${esc(a.id)}">Delete</button>`}</div></div>`).join('')}</div>` : '<div class="empty"><b>No assets yet</b>Add the pairs you trade on this account.</div>')
        + `<div><div class="hint" style="margin:10px 0 6px">Quick add, forex, gold and indices. Costs differ between Prop and Broker, so check each asset after adding.</div><div style="display:flex;gap:6px;flex-wrap:wrap">${PRESETS.filter(p => !have.has(p.s)).map(p => `<button class="btn sm" data-act="ae-preset" data-s="${p.s}">+ ${p.s}</button>`).join('')}<button class="btn sm primary" data-act="ae-custom">+ Custom asset</button></div></div>`;
    }
    m = TJ.modal(`<div class="mh"><h2>${first ? 'Step 2: add assets' : 'Assets and costs'} for ${esc(acc.name)}</h2><button class="btn ghost sm" data-act="close-modal">Done</button></div><div class="hint">Each account keeps its own assets, commissions and swaps. New assets can also be added from the trade form.</div><div id="ae-body" class="list"></div>`, { wide: true, noFocus: true, onClose: () => { TJ._ae = null; } });
    TJ._ae = { accId, draw };
    draw();
  };
  const aeDraw = () => { if (TJ._ae) TJ._ae.draw(); };
  A.assets = el => TJ.assetsEditor(el.dataset.id);
  A['ae-preset'] = el => { const p = PRESETS.find(x => x.s === el.dataset.s); TJ.assetForm({ accId: TJ._ae.accId, preset: p, onSave: aeDraw }); };
  A['ae-custom'] = () => TJ.assetForm({ accId: TJ._ae.accId, onSave: aeDraw });
  A['ae-edit'] = el => TJ.assetForm({ accId: TJ._ae.accId, id: el.dataset.id, onSave: aeDraw });
  A['ae-arch'] = async el => { const a = S.assetMap.get(el.dataset.id); if (a) { await TJ.put(Object.assign({}, a, { archived: !a.archived })); aeDraw(); } };
  A['ae-del'] = async el => {
    const a = S.assetMap.get(el.dataset.id);
    if (!a || !(await TJ.confirm({ title: `Delete ${a.symbol}?`, text: 'Only assets without trades can be deleted.', ok: 'Delete', danger: true }))) return;
    await TJ.del([a.id]); aeDraw();
  };

  /* ---------- export / import ---------- */
  function csvCell(v, text) {
    if (v == null) return '';
    let s = String(v);
    if (text && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function tradesCsv() {
    const head = ['opened', 'closed', 'account', 'asset', 'direction', 'setup', 'entry', 'sl', 'tp', 'exit', 'lot', 'risk', 'rr_plan', 'rr_actual', 'gross', 'commission', 'swap', 'net', 'R', 'session', 'error', 'status', 'sl_moved'];
    const rows = S.all.slice().sort((a, b) => a.t.entryTime - b.t.entryTime).map(x => {
      const t = x.t, c = x.c, a = S.accMap.get(t.accountId) || {};
      return [C.toInput(t.entryTime, off()), t.exitTime != null ? C.toInput(t.exitTime, off()) : '', [a.name, 1], [t.symbol, 1], t.dir, [TJ.setupName(t.setupId), 1], t.entry, t.sl, t.tp, t.exit, t.lot, c.risk == null ? '' : r2(c.risk), c.rrPlan == null ? '' : r2(c.rrPlan), c.rrFact == null ? '' : r2(c.rrFact), c.gross == null ? '' : r2(c.gross), t.commission, t.swap, c.net == null ? '' : r2(c.net), c.R == null ? '' : r2(c.R), C.sessionOf(t.entryTime, S.settings), t.status === 'closed' ? [TJ.errorName(t.errorId), 1] : '', t.status, t.slMoves ? t.slMoves.length : 0]
        .map(v => (Array.isArray(v) ? csvCell(v[0], true) : csvCell(v))).join(',');
    });
    return [head.join(','), ...rows].join('\n');
  }
  function exportModal(title, text, filename, onDone) {
    const m = TJ.modal(`<div class="mh"><h2>${esc(title)}</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div><textarea id="ex-t" readonly aria-label="${esc(title)}"></textarea><div class="mf"><button class="btn" id="ex-copy">Copy</button>${TJ.downloads ? '<button class="btn primary" id="ex-dl">Save file</button>' : ''}</div>`, { wide: true });
    const ta = m.el.querySelector('#ex-t');
    ta.value = text;
    m.el.querySelector('#ex-copy').onclick = async () => {
      try { await navigator.clipboard.writeText(text); if (onDone) onDone(); toast('Copied'); } catch (e) { ta.focus(); ta.select(); toast('Press Ctrl+C or long-press to copy.'); }
    };
    const dl = m.el.querySelector('#ex-dl');
    if (dl) dl.onclick = async () => { try { await TJ.downloads.save({ filename, data: text }); if (onDone) onDone(); toast('File saved'); } catch (e) { if (!e || e.code !== 'declined') toast('Could not save the file. Use Copy instead.'); } };
  }
  TJ.exportModal = exportModal; TJ.csvCell = csvCell; TJ.parseCsv = parseCsv;
  A['export-json'] = () => exportModal('Export all data', JSON.stringify({ app: 'traiderka', version: 1, exportedAt: Date.now(), docs: [...S.docs.values()] }, null, 1), 'traiderka-backup-' + C.dayKeyLocal(Date.now(), off()) + '.json', TJ.markBackup);
  A['export-csv'] = () => exportModal('Export trades', tradesCsv(), 'trades-' + C.dayKeyLocal(Date.now(), off()) + '.csv');
  function validDoc(d) {
    if (!C.validateDoc(d)) return false;
    if (d.kind === 'trade' && d.sl === d.entry) return false;
    const ex = S.docs.get(d.id);
    return !ex || ex.kind === d.kind;
  }
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => c.trim() !== ''));
  }
  function csvToTrades(text) {
    const rows = parseCsv(text.replace(/^﻿/, ''));
    if (rows.length < 2) return { error: 'No rows found. Use a file from Export trades.' };
    const head = rows[0].map(h => h.trim().toLowerCase()), ix = k => head.indexOf(k);
    for (const k of ['opened', 'account', 'asset', 'direction', 'entry', 'sl', 'lot']) if (ix(k) < 0) return { error: 'Column "' + k + '" is missing. Use a file from Export trades.' };
    const unq = v => String(v || '').replace(/^'(?=[=+\-@\t\r])/, '').trim();
    const mn = ms => Math.floor(ms / 60000), skipped = [], docs = [], seen = new Set(S.trades.map(t => [t.accountId, t.assetId, mn(t.entryTime), t.entry].join('|')));
    rows.slice(1).forEach((r, i) => {
      const g = k => (ix(k) < 0 ? '' : (r[ix(k)] || '').trim());
      const acc = S.accounts.find(a => a.name.toLowerCase() === unq(g('account')).toLowerCase());
      if (!acc) { skipped.push('account "' + unq(g('account')) + '" not found'); return; }
      const asset = S.assets.find(a => a.accountId === acc.id && a.symbol.toLowerCase() === unq(g('asset')).toLowerCase());
      if (!asset) { skipped.push('asset "' + unq(g('asset')) + '" not found in ' + acc.name); return; }
      const entryTime = C.fromInput(g('opened'), off()), entry = n(g('entry')), sl = n(g('sl')), lot = n(g('lot'));
      const dir = g('direction').toLowerCase();
      if (entryTime == null || entry == null || sl == null || lot == null || (dir !== 'long' && dir !== 'short')) { skipped.push('row ' + (i + 2) + ' is incomplete'); return; }
      if (!(entry > 0 && entry < 1e9 && sl > 0 && sl < 1e9 && lot > 0 && lot <= 1e4)) { skipped.push('row ' + (i + 2) + ' has a price or lot out of range'); return; }
      if (dir === 'long' ? !(sl < entry) : !(sl > entry)) { skipped.push('row ' + (i + 2) + ' has a stop loss on the wrong side of the entry'); return; }
      const key = [acc.id, asset.id, mn(entryTime), entry].join('|');
      if (seen.has(key)) { skipped.push('already in the journal'); return; }
      seen.add(key);
      const su = S.settings.setups.find(x => x.name.toLowerCase() === unq(g('setup')).toLowerCase());
      const er = S.settings.errors.find(x => x.name.toLowerCase() === unq(g('error')).toLowerCase());
      const d = { kind: 'trade', id: TJ.uid8('t_'), accountId: acc.id, assetId: asset.id, symbol: asset.symbol, dir, entry, sl, tp: g('tp') === '' ? null : n(g('tp')), lot, pipSize: asset.pipSize, pipValue: asset.pipValue, entryTime, setupId: su ? su.id : '', links: {}, status: 'open', createdAt: Date.now() + i };
      const exit = n(g('exit')), exitTime = C.fromInput(g('closed'), off());
      if (g('status').toLowerCase() === 'closed' && exit != null && exitTime != null && exitTime >= entryTime) Object.assign(d, { status: 'closed', exit, exitTime, errorId: er ? er.id : null, commission: n(g('commission')) || 0, swap: n(g('swap')) || 0, netOverride: null });
      docs.push(d);
    });
    if (!docs.length) return { error: skipped.length ? 'Nothing to import: ' + [...new Set(skipped)].slice(0, 3).join('; ') + '.' : 'No rows found.' };
    return { docs, skipped };
  }
  A.import = () => {
    if (!TJ.loadedGuard()) return;
    const m = TJ.modal(`<div class="mh"><h2>Import data</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div><div class="hint">Use a JSON file from Export all (restores everything), or a CSV file from Export trades (trades only). CSV rows need an account and an asset that already exist here, and rows already in the journal are skipped.</div><div class="field"><label for="im-f">File</label><input id="im-f" type="file" accept=".json,.csv,application/json,text/csv"></div><div class="field"><label for="im-t">Or paste the JSON</label><textarea id="im-t"></textarea></div><div class="errbox hide" id="f-err" role="alert"></div><div class="mf"><button class="btn primary" id="im-go">Import</button></div>`);
    let fileText = null;
    m.el.querySelector('#im-f').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; if (f.size > 60e6) { showErr(m, ['This file is too large. The limit is 60 MB.']); e.target.value = ''; return; } f.text().then(t => { fileText = t; const ta = m.el.querySelector('#im-t'); ta.value = ''; ta.placeholder = 'Loaded file: ' + f.name + ' (' + (f.size / 1e6).toFixed(1) + ' MB). Press Import.'; }); });
    m.el.querySelector('#im-t').addEventListener('input', () => { fileText = null; });
    m.el.querySelector('#im-go').addEventListener('click', async () => {
      const raw = (fileText != null ? fileText : m.el.querySelector('#im-t').value).trim();
      if (raw.length > 60e6) { showErr(m, ['This file is too large. The limit is 60 MB.']); return; }
      let docs, csvNote = '', isCsv = false;
      if (/^[\[{]/.test(raw)) {
        let data;
        try { data = JSON.parse(raw); } catch (e) { showErr(m, ['This is not valid JSON.']); return; }
        docs = Array.isArray(data) ? data : data && Array.isArray(data.docs) ? data.docs : null;
        if (!docs) { showErr(m, ['No records found. Use a file from Export all.']); return; }
      } else {
        const r = csvToTrades(raw);
        if (r.error) { showErr(m, [r.error]); return; }
        docs = r.docs; isCsv = true; csvNote = r.skipped.length ? ' ' + r.skipped.length + ' rows skipped: ' + [...new Set(r.skipped)].slice(0, 3).join('; ') + '.' : '';
      }
      if (docs.length > 20000) { showErr(m, ['Too many records. The limit is 20000.']); return; }
      const good = docs.filter(validDoc), bad = docs.length - good.length;
      if (!good.length) { showErr(m, ['No valid records in this file.']); return; }
      if (!(await TJ.confirm({ title: `Import ${good.length} records?`, text: (bad ? `${bad} invalid records will be skipped.` : isCsv ? 'The trades are added to the journal.' : 'Matching records will be replaced.' + (good.some(d => d.kind === 'settings') ? ' Your settings, setups and error tags will be replaced by the ones in the file.' : '')) + csvNote, ok: 'Import' }))) return;
      m.close();
      good.forEach(d => S.docs.set(d.id, d));
      TJ.derive(); TJ.render();
      let failed = 0, done = 0;
      for (let i = 0; i < good.length; i += 25) {
        await Promise.all(good.slice(i, i + 25).map(async d => { try { await S.db.doc('data/users/' + S.uid + '/' + d.id).set(d); } catch (e) { failed++; } done++; }));
        if (good.length > 100 && i % 250 === 0) toast(`Importing ${done} of ${good.length}`);
      }
      toast(failed ? `Imported with ${failed} save errors. Try again.` : `Imported ${good.length} records`);
    });
  };
})();
