/* Traiderka: state, data layer, views. Forms live in forms.js, boot in boot.js. */
(function () {
  'use strict';
  const C = window.TJCore;
  const TJ = (window.TJ = { C, act: {} });
  const S = (TJ.S = {
    docs: new Map(), loaded: false, db: null, uid: null, booted: false, route: 'dash',
    accounts: [], assets: [], trades: [], all: [], accMap: new Map(), assetMap: new Map(), settings: C.mergeSettings(null),
    filters: { acc: 'all', period: 'all', from: '', to: '', asset: '', setup: '', session: '', dir: '' },
    moreOpen: false, jr: { sortK: 'time', sortD: -1, q: '', sel: new Set() }, openTile: null, curveKey: 'R', showArchived: false,
    stab: null, banner: ''
  });
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  TJ.$ = $; TJ.esc = esc;
  TJ.uid8 = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* ---------- formatting ---------- */
  const SYM = { USD: '$', EUR: '€', GBP: '£' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const group = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const money = (v, cur, signed) => {
    if (v == null || !isFinite(v)) return '—';
    v = Math.sign(v) * Math.round(Math.abs(v) * 100) / 100;
    const a = group(Math.abs(v).toFixed(2));
    return (v < 0 ? '−' : signed !== false && v > 0 ? '+' : '') + (SYM[cur] || String(cur || 'USD').replace(/[^A-Za-z]/g, '').slice(0, 5) + ' ') + a;
  };
  const rf = v => { if (v == null || !isFinite(v)) return '—'; v = Math.sign(v) * Math.round(Math.abs(v) * 100) / 100; return (v < 0 ? '−' : v > 0 ? '+' : '') + Math.abs(v).toFixed(2) + 'R'; };
  const px = v => (v == null || !isFinite(v) ? '—' : String(+Number(v).toFixed(6)));
  const pc = (v, d) => (v == null || !isFinite(v) ? '—' : v.toFixed(d == null ? 0 : d) + '%');
  const sgn = v => (v > 0 ? 'good' : v < 0 ? 'bad' : '');
  const fdt = ms => {
    if (ms == null) return '—';
    const off = S.settings.tzOffset, p = C.localParts(ms, off), y = C.localParts(Date.now(), off).y;
    return `${p.d} ${MON[p.m - 1]}${p.y !== y ? ' ' + p.y : ''}, ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
  };
  const fday = ms => fdt(ms).split(',')[0];
  const fdur = ms => {
    if (ms == null || ms < 0) return '—';
    const m = Math.round(ms / 60000);
    if (m < 60) return m + 'm';
    if (m < 1440) return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
    return Math.floor(m / 1440) + 'd ' + Math.floor((m % 1440) / 60) + 'h';
  };
  Object.assign(TJ, { money, rf, px, pc, sgn, fdt, fdur, group });

  /* ---------- data layer ---------- */
  const path = id => 'data/users/' + S.uid + '/' + id;
  function derive() {
    const accounts = [], assets = [], trades = [], adjusts = [], resources = [], topics = [], btests = [], btrades = [], baccs = [], bsess = [];
    let settings = null;
    const imgs = new Map(), timgs = new Map();
    let bad = 0; const badIds = [];
    for (const d of S.docs.values()) {
      if (!d || !d.kind) continue;
      if (!C.validateDoc(d)) { bad++; badIds.push(d.id); continue; }
      if (d.kind === 'account') accounts.push(d);
      else if (d.kind === 'asset') assets.push(d);
      else if (d.kind === 'trade') trades.push(d);
      else if (d.kind === 'settings') settings = d;
      else if (d.kind === 'adjust') adjusts.push(d);
      else if (d.kind === 'btest') btests.push(d);
      else if (d.kind === 'btrade') btrades.push(d);
      else if (d.kind === 'bacc') baccs.push(d);
      else if (d.kind === 'bsess') bsess.push(d);
      else if (d.kind === 'resource') resources.push(d);
      else if (d.kind === 'topic') topics.push(d);
      else if (d.kind === 'topicimg') { if (!timgs.has(d.topicId)) timgs.set(d.topicId, []); timgs.get(d.topicId).push(d); }
      else if (d.kind === 'setupimg') { if (!imgs.has(d.setupId)) imgs.set(d.setupId, []); imgs.get(d.setupId).push(d); }
    }
    accounts.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    S.accounts = accounts; S.assets = assets; S.trades = trades;
    S.adjusts = adjusts.filter(a => accounts.some(x => x.id === a.accountId)).sort((x, y) => x.time - y.time);
    S.resources = resources; S.topics = topics;
    S.btests = btests; S.btrades = btrades; S.baccs = baccs; S.bsess = bsess;
    S.settings = C.mergeSettings(settings);
    imgs.forEach(l => l.sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0)));
    S.setupImgs = imgs;
    timgs.forEach(l => l.sort((x, y) => (x.createdAt || 0) - (y.createdAt || 0)));
    S.topicImgs = timgs;
    S.badDocs = bad; S.badIds = badIds;
    S.accMap = new Map(accounts.map(a => [a.id, a]));
    if (S.filters.acc !== 'all' && !S.accMap.has(S.filters.acc)) S.filters.acc = 'all';
    S.assetMap = new Map(assets.map(a => [a.id, a]));
    S.all = trades.map(t => ({ t, c: C.calcTrade(t, S.accMap.get(t.accountId)) }));
    gradeRisk();
  }
  /* Risk limit of an account: its own setting, else the default risk from Settings. */
  TJ.riskLimit = a => (a && a.riskPct > 0 ? a.riskPct : S.settings.defaultRisk);
  /* Earlier risk % on the account (up to 20 trades opened before the time), for the "above your average" check. */
  TJ.prevRiskPcts = (accId, before, skipId) => S.all.filter(x => x.t.accountId === accId && x.t.id !== skipId && x.t.entryTime < before && x.c.riskPct > 0)
    .sort((p, q) => p.t.entryTime - q.t.entryTime).slice(-20).map(x => x.c.riskPct);
  /* Grades every trade against its account limit and the account's earlier trades. Stored as x.rk. */
  function gradeRisk() {
    const by = new Map();
    S.all.forEach(x => { if (!by.has(x.t.accountId)) by.set(x.t.accountId, []); by.get(x.t.accountId).push(x); });
    by.forEach((l, accId) => {
      const lim = TJ.riskLimit(S.accMap.get(accId)), prev = [];
      l.sort((p, q) => p.t.entryTime - q.t.entryTime || String(p.t.id).localeCompare(String(q.t.id))).forEach(x => {
        x.rk = C.riskCheck(x.c.riskPct, lim, prev.slice(-20));
        if (x.c.riskPct > 0) prev.push(x.c.riskPct);
      });
    });
  }
  /* Short text for a risk grade, used in the journal badge tooltip and the trade card. */
  TJ.riskText = function (rk, riskPct) {
    if (!rk || rk.lvl === 'ok') return '';
    const p = v => (Math.round(v * 100) / 100) + '%', out = [];
    if (rk.overLimit) out.push(`Risk ${p(riskPct)} is ${rk.lvl === 'bad' ? rk.ratio.toFixed(1) + 'x' : 'above'} the account limit of ${p(rk.limit)}.`);
    if (rk.overAvg) out.push(`It is ${rk.avgRatio.toFixed(1)}x your average risk over the previous ${rk.avgN} trades (${p(rk.avg)}).`);
    return out.join(' ');
  };
  TJ.riskPill = (x, cls) => (x.rk && x.rk.lvl !== 'ok' ? ` <span class="pill ${x.rk.lvl}${cls ? ' ' + cls : ''}" title="${esc(TJ.riskText(x.rk, x.c.riskPct))}">${x.rk.lvl === 'bad' ? 'High risk' : 'Risk up'}</span>` : '');
  TJ.derive = derive;
  TJ.put = async function (doc) {
    const prev = S.docs.get(doc.id);
    const undo = () => { if (S.docs.get(doc.id) === doc) { if (prev) S.docs.set(doc.id, prev); else S.docs.delete(doc.id); derive(); render(); } };
    S.docs.set(doc.id, doc); derive(); render();
    if (!S.db) { undo(); toast('Storage is unavailable, so this change is not saved.'); return false; }
    try { await S.db.doc(path(doc.id)).set(doc); return true; }
    catch (e) { undo(); toast('Could not save, nothing was changed. The browser storage may be full or blocked. Export a backup and try again.'); return false; }
  };
  TJ.del = async function (ids) {
    const removed = [];
    ids.forEach(id => { const d = S.docs.get(id); if (d) { removed.push(d); S.docs.delete(id); } });
    derive(); render();
    if (!S.db) { toast('Storage is unavailable, so this change is not saved.'); return removed; }
    for (let i = 0; i < ids.length; i++) {
      try { await S.db.doc(path(ids[i])).delete(); }
      catch (e) {
        removed.filter(d => ids.indexOf(d.id) >= i).forEach(d => S.docs.set(d.id, d));
        derive(); render();
        toast('Could not delete everything. The browser storage may be blocked. Nothing else was changed.');
        break;
      }
    }
    return removed;
  };
  TJ.restore = async function (docs) { for (const d of docs) await TJ.put(d); };
  TJ.saveSettings = function (mut) {
    if (S.cacheOnly || !S.loaded) { toast('Settings are locked until your data finishes loading.'); render(); return Promise.resolve(false); }
    const s = JSON.parse(JSON.stringify(S.settings));
    mut(s);
    return TJ.put(Object.assign({}, s, { kind: 'settings', id: 'settings' }));
  };
  TJ.ingest = function (snap) {
    const m = new Map();
    snap.docs.forEach(d => { const v = d.data(); if (v && v.id) m.set(v.id, v); });
    S.docs = m; derive();
  };

  /* Daily rules from Settings: a trade count limit and a loss stop in R, over all active accounts. */
  TJ.dayRules = function () {
    const s = S.settings, off = s.tzOffset, key = C.dayKeyLocal(Date.now(), off), out = [];
    const active = new Set(S.accounts.filter(x => !x.archived).map(x => x.id));
    const mine = S.all.filter(x => active.has(x.t.accountId));
    const opened = mine.filter(x => C.dayKeyLocal(x.t.entryTime, off) === key).length;
    const r = mine.filter(x => x.t.status === 'closed' && C.dayKeyLocal(x.t.exitTime, off) === key).reduce((q, x) => q + (x.c.R || 0), 0);
    if (s.maxTradesDay > 0 && opened >= s.maxTradesDay) out.push(`Trade limit for today is reached: ${opened} of ${s.maxTradesDay}.`);
    if (s.maxLossDayR > 0 && r <= -s.maxLossDayR + 1e-9) out.push(`Daily loss stop is reached: ${rf(r)}. Stop trading for today.`);
    return out;
  };

  /* ---------- scope ---------- */
  function scopeAccounts() {
    return S.filters.acc === 'all' ? S.accounts.filter(a => !a.archived) : [S.accMap.get(S.filters.acc)].filter(Boolean);
  }
  function scopeCur() {
    const cs = [...new Set(scopeAccounts().map(a => a.currency || 'USD'))];
    return cs.length === 1 ? cs[0] : 'USD';
  }
  TJ.scopeCur = scopeCur;
  function scoped() {
    const f = S.filters, off = S.settings.tzOffset;
    const rng = C.periodRange(f.period, f.from, f.to, Date.now(), off);
    return S.all.filter(x => {
      const t = x.t;
      if (f.acc !== 'all' && t.accountId !== f.acc) return false;
      const time = t.status === 'closed' ? t.exitTime : t.entryTime;
      if (rng && (time == null || time < rng.from || time >= rng.to)) return false;
      if (f.asset && t.symbol !== f.asset) return false;
      if (f.setup && t.setupId !== f.setup) return false;
      if (f.session && C.sessionOf(t.entryTime, S.settings) !== f.session) return false;
      if (f.dir && t.dir !== f.dir) return false;
      return true;
    });
  }
  TJ.scoped = scoped;
  const nameOf = (list, id) => { const x = list.find(i => i.id === id); return x ? x.name : ''; };
  TJ.setupName = id => nameOf(S.settings.setups, id) || '—';
  TJ.errorName = id => (id ? nameOf(S.settings.errors, id) || 'Unknown' : 'No error');
  TJ.itemsFor = accId => S.all.filter(x => x.t.accountId === accId);
  TJ.adjsFor = accId => S.adjusts.filter(j => j.accountId === accId);

  /* ---------- toasts and modals ---------- */
  function toast(msg, undo) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span>${esc(msg)}</span>`;
    if (undo) {
      const b = document.createElement('button');
      b.textContent = 'Undo';
      b.onclick = () => { el.remove(); undo(); };
      el.appendChild(b);
    }
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), undo ? 8000 : 4000);
  }
  TJ.toast = toast;
  TJ.modal = function (html, opts) {
    opts = opts || {};
    const wrap = document.createElement('div');
    wrap.className = 'mback';
    wrap.innerHTML = `<div class="modal${opts.wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    const opener = document.activeElement;
    $('#modals').appendChild(wrap);
    const h2 = wrap.querySelector('h2');
    wrap.firstChild.setAttribute('aria-label', h2 ? h2.textContent : 'Dialog');
    wrap.addEventListener('keydown', e => {
      if (e.key !== 'Tab') return;
      const fs = [...wrap.querySelectorAll('input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled]),a[href]')].filter(x => x.offsetParent !== null);
      if (!fs.length) return;
      const first = fs[0], last = fs[fs.length - 1];
      if (!wrap.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    const api = { el: wrap.firstChild, wrap, close() { const was = wrap.isConnected; wrap.remove(); if (opts.onClose) opts.onClose(); if (was && opener && opener.isConnected && !$('#modals').children.length && opener.focus) { try { opener.focus(); } catch (e) { /* ignore */ } } } };
    wrap._api = api;
    if (opts.onMount) opts.onMount(api);
    const f = wrap.querySelector('input:not([type=hidden]):not([type=radio]),select,textarea,button.primary');
    if (f && !opts.noFocus) f.focus();
    return api;
  };
  TJ.closeTop = async function () {
    const all = document.querySelectorAll('#modals .mback');
    if (!all.length) return;
    const api = all[all.length - 1]._api;
    if (api.dirty && !(await TJ.confirm({ title: 'Discard what you entered?', text: 'The form has changes that are not saved.', ok: 'Discard', danger: true }))) return;
    api.close();
  };
  TJ.confirm = function (o) {
    return new Promise(res => {
      let done = false;
      const fin = v => { if (done) return; done = true; res(v); };
      const m = TJ.modal(`<div class="mh"><h2>${esc(o.title)}</h2></div><p style="margin:0">${esc(o.text || '')}</p>
        <div class="mf"><button class="btn" data-cf="0">Cancel</button><button class="btn ${o.danger ? 'danger' : 'primary'}" data-cf="1">${esc(o.ok || 'Confirm')}</button></div>`,
        { onClose: () => fin(false) });
      m.el.addEventListener('click', e => { const b = e.target.closest('[data-cf]'); if (!b) return; fin(b.dataset.cf === '1'); m.close(); });
    });
  };

  /* ---------- icons ---------- */
  const ICON = {
    dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12l4-4 4 4 5-6 5 6"/><path d="M3 20h18"/></svg>',
    analytics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    journal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M9 9h6M9 13h6"/></svg>',
    accounts: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
    setups: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15l5-4 4 3 4-5 5 5"/><circle cx="8" cy="9" r="1.2"/></svg>',
    notes: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/></svg>',
    resources: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg>',
    bt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L5 19a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 19l-5-10V3"/><path d="M7.5 15h9"/></svg>',
    prefs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>'
  };
  const ROUTES = [['dash', 'Dashboard'], ['analytics', 'Analytics'], ['journal', 'Journal'], ['accounts', 'Accounts'], ['setups', 'Setups'], ['notes', 'Notes'], ['resources', 'Resources'], ['prefs', 'Settings']];
  const modeSw = cls => `<div class="modesw ${cls || ''}" role="group" aria-label="Mode"><button data-act="nav" data-r="dash" aria-pressed="${S.route !== 'bt'}">Live</button><button data-act="nav" data-r="bt" aria-pressed="${S.route === 'bt'}">Backtest</button></div>`;
  TJ.modeSw = modeSw;
  function navBtns() {
    if (S.route === 'bt') return [['bt', 'Backtest'], ['prefs', 'Settings']].map(([r, l]) => `<button class="navb" data-act="nav" data-r="${r}"${S.route === r ? ' aria-current="page"' : ''}>${ICON[r]}<span>${l}</span></button>`);
    return ROUTES.map(([r, l]) => `<button class="navb" data-act="nav" data-r="${r}"${S.route === r ? ' aria-current="page"' : ''}>${ICON[r]}<span>${l}</span></button>`);
  }

  /* ---------- chrome ---------- */
  function renderNav() {
    const b = navBtns();
    const bt = S.route === 'bt';
    $('#nav').innerHTML = `<div class="brand">Traiderka<small>${bt ? 'Backtest' : 'Forex'}</small></div>${modeSw('desk')}${b.join('')}<div class="grow"></div>`;
    const fab = '<button class="fab" data-act="new-trade" aria-label="Add trade">+</button>';
    $('#tabbar').innerHTML = bt ? b[0] + fab + b[1] : b[0] + b[1] + fab + b[2] + `<button class="navb" data-act="more-menu" aria-haspopup="dialog">${ICON.prefs}<span>More</span></button>`;
  }
  const PERIODS = [['all', 'All time'], ['day', 'Today'], ['week', 'This week'], ['month', 'This month'], ['quarter', 'This quarter'], ['year', 'This year'], ['custom', 'Custom']];
  function renderBar() {
    if (S.route === 'bt') { $('#bar').innerHTML = modeSw('mob-only') + `<span class="sp"></span><button class="btn primary desk" data-act="new-trade">Add trade</button>`; $('#bar').classList.remove('hide'); return; }
    const f = S.filters;
    const act = S.accounts.filter(a => !a.archived), arch = S.accounts.filter(a => a.archived);
    const o = (v, l, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;
    const syms = [...new Set(S.trades.map(t => t.symbol))].sort();
    const n = [f.asset, f.setup, f.session, f.dir].filter(Boolean).length;
    let h = modeSw('mob-only') + `<select id="f-acc" data-f="acc" aria-label="Account">${o('all', 'All accounts', f.acc)}${act.map(a => o(a.id, a.name, f.acc)).join('')}${arch.length ? `<optgroup label="Archived">${arch.map(a => o(a.id, a.name, f.acc)).join('')}</optgroup>` : ''}</select>`;
    h += `<select id="f-period" data-f="period" aria-label="Period">${PERIODS.map(p => o(p[0], p[1], f.period)).join('')}</select>`;
    if (f.period === 'custom') h += `<input type="date" id="f-from" data-f="from" value="${esc(f.from)}" aria-label="From"><input type="date" id="f-to" data-f="to" value="${esc(f.to)}" aria-label="To">`;
    h += `<button class="btn" data-act="toggle-more" aria-expanded="${S.moreOpen}">Filters${n ? ' (' + n + ')' : ''}</button><span class="sp"></span><button class="btn mob-only" data-act="nav" data-r="prefs">Settings</button><button class="btn primary desk" data-act="new-trade">+ Trade</button>`;
    if (S.moreOpen) {
      h += `<div id="morefil"><select id="f-asset" data-f="asset" aria-label="Asset">${o('', 'Any asset', f.asset)}${syms.map(s => o(s, s, f.asset)).join('')}</select>
        <select id="f-setup" data-f="setup" aria-label="Setup">${o('', 'Any setup', f.setup)}${S.settings.setups.map(s => o(s.id, s.name, f.setup)).join('')}</select>
        <select id="f-session" data-f="session" aria-label="Session">${o('', 'Any session', f.session)}${S.settings.sessions.concat([{ name: 'Off-hours' }]).map(s => o(s.name, s.name, f.session)).join('')}</select>
        <select id="f-dir" data-f="dir" aria-label="Direction">${o('', 'Long and short', f.dir)}${o('long', 'Long', f.dir)}${o('short', 'Short', f.dir)}</select>
        <button class="btn ghost" data-act="reset-filters">Reset</button></div>`;
    }
    $('#bar').innerHTML = h;
    $('#bar').classList.toggle('hide', S.route === 'prefs' || S.route === 'accounts' || S.route === 'setups' || S.route === 'notes' || S.route === 'resources');
  }
  function applyTheme() {
    const t = S.settings.theme, light = t === 'light' || (t === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches);
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');
    try { localStorage.setItem('traiderka-theme', t); } catch (e) { /* storage blocked */ }
  }
  function renderBanner() {
    let h = '';
    if (!S.db) h = '<div class="banner bad">Browser storage is unavailable here (private mode or blocked), so nothing you enter will be saved. Open the journal in a normal browser window.</div>';
    else if (!S.loaded) h = '<div class="banner">Connecting to your data. Entries are paused until it loads.</div>';
    else if (S.cacheOnly) h = '<div class="banner">Could not reach storage. You see saved copies only, and settings are locked. Reload the page to retry.</div>';
    if (S.loaded && S.filters.acc === 'all' && S.route !== 'bt') {
      const cs = [...new Set(S.accounts.filter(a => !a.archived).map(a => a.currency || 'USD'))];
      if (cs.length > 1) {
        h += `<div class="banner">Your accounts use different currencies (${cs.map(esc).join(', ')}). In All accounts the amounts are added without conversion, so totals may not match. Pick one account for exact figures.</div>`;
      }
    }
    if (S.loaded && S.badDocs) h += `<div class="banner bad">${S.badDocs} damaged record${S.badDocs === 1 ? ' is' : 's are'} hidden because ${S.badDocs === 1 ? 'it has' : 'they have'} invalid values. Your other data is fine. <button class="btn sm" data-act="purge-bad">Remove ${S.badDocs === 1 ? 'it' : 'them'}</button></div>`;
    if (S.loaded && S.route !== 'bt' && S.route !== 'prefs' && S.all.length && backupDue()) h += `<div class="banner">Back up your data. ${backupAgeText()} Your data lives only in this browser. <button class="btn sm" data-act="backup-now">Export now</button> <button class="btn sm" data-act="backup-later">Remind me in ${BACKUP_SNOOZE} days</button></div>`;
    $('#banner').innerHTML = h;
  }

  /* ---------- dashboard ---------- */
  const STATUS_TXT = { ok: 'Normal', warn: 'Attention', bad: 'Problem', muted: 'Low data' };
  const arrow = t => (t > 0 ? '↑' : t < 0 ? '↓' : '→');
  const META = {
    exp: {
      label: 'Expectancy, last 20',
      val: d => rf(d.e20),
      sub: d => (d.e50 == null ? 'Last 50: needs 50 trades' : `Last 50: ${rf(d.e50)} ${arrow(d.trend)}`),
      rule: t => `Average R per trade. Normal at ${rf(t.exp.ok)} or more, attention from ${rf(t.exp.warn)}, problem below. It shows whether you have an edge right now.`
    },
    dd: {
      label: 'Drawdown',
      val: d => (d.cur >= 0.05 ? '−' : '') + d.cur.toFixed(1) + 'R',
      sub: d => `Max −${d.max.toFixed(1)}R, longest underwater ${d.longestMs ? fdur(d.longestMs) : '0m'}`,
      rule: t => `Current distance from your equity peak in R. Normal up to ${t.ddR.ok}R, attention up to ${t.ddR.warn}R, problem above.`
    },
    streak: {
      label: 'Current streak',
      val: d => (d.cur ? d.cur + (d.curType > 0 ? (d.cur === 1 ? ' win' : ' wins') : (d.cur === 1 ? ' loss' : ' losses')) : '—'),
      sub: d => `Max loss streak ${d.maxLoss}, max win streak ${d.maxWin}`,
      rule: t => `Only losing streaks are graded. Normal up to ${t.lossStreak.ok} in a row, attention up to ${t.lossStreak.warn}, problem above.`
    },
    noErr: {
      label: 'Trades without error',
      val: d => pc(d.pct),
      sub: d => `${d.clean} of ${d.n} trades`,
      rule: t => `Share of closed trades with no error tag. Normal at ${t.noErr.ok}% or more, attention from ${t.noErr.warn}%.`
    },
    weeks: {
      label: 'Winning weeks',
      val: d => (d.weeks ? `${d.wins} of ${d.weeks}` : '—'),
      sub: d => (d.pct == null ? 'Needs 4 weeks with trades' : `${d.pct.toFixed(0)}% of recent weeks closed in profit`),
      rule: t => `Weeks closed in profit among the last ${S.settings.winWeeksN} weeks with trades. Normal at ${t.winWeeks.ok}% or more, attention from ${t.winWeeks.warn}%.`
    }
  };
  function scopeLabel() {
    const f = S.filters;
    const a = f.acc === 'all' ? 'All accounts' : (S.accMap.get(f.acc) || {}).name || 'Account';
    const p = (PERIODS.find(x => x[0] === f.period) || [0, ''])[1];
    return `${a}, ${p.toLowerCase()}`;
  }
  const HERO = { stable: 'Stable', attention: 'Attention', unstable: 'Unstable', nodata: 'Not enough data' };
  function emptyStart() {
    return `<section class="card"><div class="empty"><b>Start with an account</b>Add a Prop or Broker account, then the assets you trade on it. Then log your first trade.<div style="margin-top:14px"><button class="btn primary" data-act="new-account">Add account</button></div></div></section>`;
  }
  function dashView() {
    if (!S.accounts.length) return emptyStart();
    const items = scoped();
    const st = C.stability(items, S.settings, Date.now());
    S.stab = st;
    const min = S.settings.minSample, th = S.settings.th, cur = scopeCur();
    const live = st.items.filter(i => !i.muted && (i.status === 'warn' || i.status === 'bad'));
    let reason;
    if (st.overall === 'nodata') reason = `${st.n} of ${min} closed trades. The verdict turns on at ${min}.`;
    else if (!live.length) reason = 'Every indicator is inside your limits.';
    else reason = live.slice(0, 2).map(i => META[i.id].label).join(' and ') + (live.length > 2 ? ` and ${live.length - 2} more` : '');
    let h = `<section class="verdict ${st.overall}"><div class="kicker">Am I stable?</div><h1>${HERO[st.overall]}</h1><p>${esc(reason)}</p></section>`;
    // three numbers
    const offH = S.settings.tzOffset, todayKey = C.dayKeyLocal(Date.now(), offH);
    const todays = items.filter(x => x.t.status === 'closed' && C.dayKeyLocal(x.t.exitTime, offH) === todayKey);
    const todayR = todays.reduce((s0, x) => s0 + (x.c.R || 0), 0);
    const propsIn = scopeAccounts().filter(a => a.type === 'prop' && !a.archived);
    let lim = null;
    propsIn.forEach(a => {
      const ps = C.propState(a, TJ.itemsFor(a.id), S.settings, Date.now(), TJ.adjsFor(a.id));
      const dp = ps.dLim > 0 ? ps.dLeft / ps.dLim * 100 : 100, tp = ps.tLim > 0 ? ps.tLeft / ps.tLim * 100 : 100;
      const v = Math.min(dp, tp), lvl = [ps.dLvl, ps.tLvl].includes('breach') ? 'bad' : [ps.dLvl, ps.tLvl].includes('danger') ? 'bad' : [ps.dLvl, ps.tLvl].includes('warn') ? 'warn' : '';
      if (!lim || v < lim.v) lim = { v, lvl, sub: (dp <= tp ? 'of the daily limit' : 'of the total limit') + (propsIn.length > 1 ? ', ' + a.name : '') };
    });
    const stk = (st.items.find(i => i.id === 'streak') || {}).data || {};
    const pts0 = st.list.length ? C.curve(st.list, 'R') : [], dd0 = pts0.length ? C.ddInfo(pts0, Date.now()) : null;
    const big = (lb, v, sub, cls) => `<div class="stat"><span class="lb">${lb}</span><span class="v num ${cls || ''}">${v}</span><span class="sub">${esc(sub)}</span></div>`;
    const stats = {
      today: () => big('Today', todays.length ? rf(todayR) : '—', todays.length ? `${todays.length} closed trade${todays.length === 1 ? '' : 's'}` : 'No closed trades', sgn(todayR)),
      limit: () => lim ? big('Prop limit left', Math.max(0, Math.min(100, Math.floor(lim.v + 1e-9))) + '%', lim.sub, lim.lvl) : big('Drawdown', dd0 ? (dd0.cur >= 0.05 ? '−' : '') + dd0.cur.toFixed(1) + 'R' : '—', 'from the equity peak', dd0 && dd0.cur >= 3 ? 'warn' : ''),
      streak: () => big('Streak', stk.cur ? String(stk.cur) : '—', stk.cur ? (stk.curType > 0 ? 'wins in a row' : 'losses in a row') : 'No streak', stk.cur && stk.curType < 0 && stk.cur >= 2 ? 'bad' : ''),
      drawdown: () => big('Drawdown', dd0 ? (dd0.cur >= 0.05 ? '−' : '') + dd0.cur.toFixed(1) + 'R' : '—', 'from the equity peak', dd0 && dd0.cur >= 3 ? 'warn' : ''),
      wr20: () => { const last = st.list.slice(-20), w = last.filter(x => x.c.net > 0).length, l = last.filter(x => x.c.net < 0).length; return big('Win rate', w + l ? Math.round(w / (w + l) * 100) + '%' : '—', last.length ? `last ${last.length} trades, breakeven not counted` : 'No closed trades', ''); },
      week: () => { const lp = C.localParts(Date.now(), offH), mid = Date.UTC(lp.y, lp.m - 1, lp.d) - offH * 3600000, dow = new Date(Date.UTC(lp.y, lp.m - 1, lp.d)).getUTCDay(), ws = mid - ((dow + 6) % 7) * 86400000; const wk = items.filter(x => x.t.status === 'closed' && x.t.exitTime >= ws), r = wk.reduce((s0, x) => s0 + (x.c.R || 0), 0); return big('This week', wk.length ? rf(r) : '—', wk.length ? `${wk.length} closed trade${wk.length === 1 ? '' : 's'}` : 'No closed trades', sgn(r)); }
    };
    h += '<section class="trio">' + S.settings.heroStats.map(k => stats[k]()).join('') + '</section>';
    const dr = TJ.dayRules();
    if (dr.length) h += '<section class="rules">' + dr.map(m => `<div class="rule">${esc(m)}</div>`).join('') + '</section>';
    let detail = '';
    detail += '<section><div class="tiles">' + st.items.map(i => {
      const m = META[i.id], open = S.openTile === i.id;
      const sub = i.muted ? (i.need ? `Low data: needs ${i.need} more ${i.needUnit || 'trades'}` : 'Low data') : m.sub(i.data);
      return `<button class="tile ${i.status}" data-act="tile" data-id="${i.id}" aria-expanded="${open}"><span class="lb"><span>${esc(m.label)}</span><span class="pill ${i.status === 'muted' ? '' : i.status}">${STATUS_TXT[i.status]}</span></span><span class="v num">${esc(m.val(i.data))}</span><span class="sub">${esc(sub)}</span>${open ? `<span class="det">${esc(m.rule(th))}</span>` : ''}</button>`;
    }).join('') + '</div></section>';
    if (TJ.cardsHtml) detail += TJ.cardsHtml(st.list);
    // equity
    const k = S.curveKey;
    let eqHead = '';
    if (st.list.length) {
      const pts = C.curve(st.list, k === 'R' ? 'R' : 'net'), dd = C.ddInfo(pts, Date.now()), last = pts[pts.length - 1];
      const f = v => (k === 'R' ? rf(v) : money(v, cur));
      eqHead = `<div class="mut">Total <b class="num ${sgn(last.v)}">${f(last.v)}</b> · now ${k === 'R' ? (dd.cur >= 0.05 ? '−' : '') + dd.cur.toFixed(1) + 'R' : money(-dd.cur, cur)} from peak · worst ${k === 'R' ? (dd.maxDD >= 0.05 ? '−' : '') + dd.maxDD.toFixed(1) + 'R' : money(-dd.maxDD, cur)}</div>`;
    }
    h += `<section class="card"><div class="hd"><h2>Equity curve</h2><div class="seg" role="group" aria-label="Curve unit"><button data-act="curve" data-k="R" aria-pressed="${k === 'R'}">R</button><button data-act="curve" data-k="$" aria-pressed="${k !== 'R'}">${esc(SYM[cur] || cur)}</button></div></div>${eqHead}${st.list.length ? '<div class="chart" id="eq"></div><div class="legend"><span><i style="background:var(--acc)"></i>Equity</span><span><i style="background:var(--mut)"></i>Previous peak</span><span><i style="background:var(--bad);opacity:.5"></i>Drawdown</span></div>' : '<div class="empty"><b>No closed trades in this view</b>The curve appears after your first closed trade.</div>'}</section>`;
    // prop
    const props = scopeAccounts().filter(a => a.type === 'prop' && !a.archived);
    if (props.length) detail += `<section class="card"><div class="hd"><h2>Prop control</h2></div><div class="grid ${props.length > 1 ? 'g2' : ''}">${props.map(a => propPanel(a, true)).join('')}</div></section>`;
    // open trades
    const open = items.filter(x => x.t.status === 'open').sort((a, b) => b.t.entryTime - a.t.entryTime);
    if (open.length) h += `<section class="card"><div class="hd"><h2>Open trades</h2><span class="mut num">${open.length}</span></div><div class="list">${open.map(x => openRow(x)).join('')}</div></section>`;
    h += `<button class="morebtn" data-act="dash-more" aria-expanded="${S.dashMore ? 'true' : 'false'}"><span>Details</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button><div class="fold${S.dashMore ? ' open' : ''}"><div class="fold-in">${detail}<div style="text-align:center"><a href="#" data-act="status-rule" class="lnk">How the status is set</a></div></div></div>`;
    return h;
  }
  function openRow(x) {
    const t = x.t, a = S.accMap.get(t.accountId) || {};
    return `<div class="orow"><div class="ot"><b>${esc(t.symbol)}</b><span class="dir ${t.dir === 'long' ? 'long' : 'short'}">${t.dir === 'long' ? 'Long' : 'Short'}</span><span class="mut">${esc(a.name || '')}</span></div><div class="btns"><button class="btn sm" data-act="open-trade" data-id="${esc(t.id)}">Open</button><button class="btn sm primary" data-act="close-trade" data-id="${esc(t.id)}">Close</button></div></div>`;
  }

  /* ---------- prop panel ---------- */
  function propPanel(acc, compact) {
    const ps = C.propState(acc, TJ.itemsFor(acc.id), S.settings, Date.now(), TJ.adjsFor(acc.id));
    const cur = acc.currency || 'USD';
    const lvlTxt = { ok: 'Within limits', warn: 'Limit warning', danger: 'Limit danger', breach: 'Limit breached' };
    const worst = [ps.dLvl, ps.tLvl].includes('breach') ? 'breach' : [ps.dLvl, ps.tLvl].includes('danger') ? 'danger' : [ps.dLvl, ps.tLvl].includes('warn') ? 'warn' : 'ok';
    const bar = (pct, l) => `<div class="bar ${l}" role="progressbar" aria-valuenow="${Math.min(100, Math.round(pct))}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.min(100, Math.max(0, pct)).toFixed(1)}%"></span></div>`;
    const left = n => (n == null ? '' : ` · about ${n} trade${n === 1 ? '' : 's'} at your average risk`);
    const reset = ps.nextReset - Date.now();
    let msg = '';
    if (ps.dLvl === 'breach') msg = 'Daily limit reached. Stop trading for today.';
    else if (ps.tLvl === 'breach') msg = 'Total limit reached. The account is out.';
    else if (ps.dLvl === 'danger' || ps.tLvl === 'danger') msg = `${ps.dLvl === 'danger' ? 'Daily' : 'Total'} loss is above ${S.settings.warn2}% of its limit.`;
    else if (ps.dLvl === 'warn' || ps.tLvl === 'warn') msg = `${ps.dLvl === 'warn' ? 'Daily' : 'Total'} loss is above ${S.settings.warn1}% of its limit.`;
    let h = `<div class="limit" style="gap:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><b>${esc(acc.name)}</b><span class="pill ${worst}">${lvlTxt[worst]}</span></div>`;
    if (msg) h += `<div class="${worst === 'warn' ? 'banner' : 'banner bad'}">${esc(msg)}</div>`;
    h += `<div class="limit"><div class="row"><span>Payout target (${acc.limUnit === 'money' ? money(ps.target, cur, false) : '+' + +(+(acc.payoutPct || 2)).toFixed(4) + '%'})</span><span class="num">${money(ps.pnl, cur)} of ${money(ps.target, cur, false)} · ${ps.progress.toFixed(0)}%</span></div>${bar(ps.progress, 'goal')}</div>`;
    h += `<div class="limit"><div class="row"><span>Daily loss</span><span class="num">${money(-ps.dLoss, cur, false).replace('−', '')} of ${money(ps.dLim, cur, false)} · ${ps.dPct.toFixed(0)}%</span></div>${bar(ps.dPct, ps.dLvl)}<div class="hint">Left ${money(Math.max(0, ps.dLeft), cur, false)} (${(Math.max(0, ps.dLeft) / ps.size * 100).toFixed(2)}%)${left(ps.dTrades)}. Resets in ${fdur(reset)}.</div></div>`;
    h += `<div class="limit"><div class="row"><span>Total loss</span><span class="num">${money(-ps.tLoss, cur, false).replace('−', '')} of ${money(ps.tLim, cur, false)} · ${ps.tPct.toFixed(0)}%</span></div>${bar(ps.tPct, ps.tLvl)}<div class="hint">Left ${money(Math.max(0, ps.tLeft), cur, false)} (${(Math.max(0, ps.tLeft) / ps.size * 100).toFixed(2)}%)${left(ps.tTrades)}.</div></div>`;
    h += `<div class="hint">Open risk to SL: <span class="num">${money(ps.openRisk, cur, false)}</span> (${ps.openRiskPct.toFixed(2)}% of start balance), ${ps.openCount} open. Not counted in drawdown.</div>`;
    if (!compact) {
      h += `<div><b>Violations and goals</b>${ps.events.length ? '<div class="list" style="margin-top:8px">' + ps.events.map(e => `<div class="item"><span>${e.type === 'daily' ? 'Daily limit breached' : e.type === 'total' ? 'Total limit breached' : 'Payout target reached'}</span><span class="num mut">${esc(fdt(e.time))} · ${money(e.value, cur)}</span></div>`).join('') + '</div>' : '<div class="hint" style="margin-top:6px">None so far.</div>'}</div>`;
    }
    return h + '</div>';
  }
  TJ.propPanel = propPanel;

  /* ---------- equity chart ---------- */
  function niceTicks(lo, hi, n) {
    const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    const step = (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag, out = [];
    for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return { ticks: out, step };
  }
  function drawLines(host, o) {
    const n = o.series[0].vals.length;
    const W = Math.max(300, host.clientWidth || 600), Hh = W < 520 ? 210 : 260, m = { l: 50, r: 14, t: 14, b: 26 };
    const all = [].concat(...o.series.map(x => x.vals), o.shade ? o.shade.peak : []);
    let lo = o.fit ? Math.min(...all) : Math.min(0, ...all), hi = o.fit ? Math.max(...all) : Math.max(0, ...all);
    if (hi - lo < 1e-9) hi = lo + 1;
    const padv = (hi - lo) * 0.08; if (lo < 0 || o.fit) lo -= padv; hi += padv;
    const x = i => m.l + (n === 1 ? 0 : (i / (n - 1)) * (W - m.l - m.r));
    const y = v => m.t + (1 - (v - lo) / (hi - lo)) * (Hh - m.t - m.b);
    const { ticks, step } = niceTicks(lo, hi, 4);
    const path = vals => vals.map((v, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1)).join('');
    const id = o.id || 'ch';
    let g = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(o.label || 'Chart')}">`;
    ticks.forEach(v => { g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)" stroke-width="${v === 0 ? 1.4 : 0.6}"/><text x="${m.l - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--mut)" font-family="var(--f-num)">${o.tick(v, step)}</text>`; });
    if (o.shade) g += `<path d="${path(o.shade.peak)}${o.shade.vals.map((v, i) => i).reverse().map(i => 'L' + x(i).toFixed(1) + ' ' + y(o.shade.vals[i]).toFixed(1)).join('')}Z" fill="var(--bad)" opacity=".2"/><path d="${path(o.shade.peak)}" fill="none" stroke="var(--mut)" stroke-width="1" stroke-dasharray="4 3"/>`;
    o.series.forEach(sr => { g += `<path d="${path(sr.vals)}" fill="none" stroke="${sr.color}" stroke-width="${sr.w || 2}"${sr.dash ? ' stroke-dasharray="' + sr.dash + '"' : ''} stroke-linejoin="round"/><circle cx="${x(n - 1).toFixed(1)}" cy="${y(sr.vals[n - 1]).toFixed(1)}" r="4" fill="${sr.color}"/>`; });
    const d0 = n > 1 ? fdt(o.times[o.fit ? 0 : 1]).split(',')[0] : '', d1 = n > 1 ? fdt(o.times[n - 1]).split(',')[0] : '';
    g += `<text x="${m.l}" y="${Hh - 6}" font-size="11" fill="var(--mut)">${esc(d0)}</text><text x="${W - m.r}" y="${Hh - 6}" font-size="11" text-anchor="end" fill="var(--mut)">${esc(d1)}</text>`;
    g += `<line id="${id}-g" x1="0" x2="0" y1="${m.t}" y2="${Hh - m.b}" stroke="var(--mut)" stroke-width="1" opacity="0"/><circle id="${id}-d" r="4.5" fill="var(--s1)" stroke="var(--acc)" stroke-width="2" opacity="0"/><rect id="${id}-o" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${Hh - m.t - m.b}" fill="transparent"/></svg><div class="tip hide" id="${id}-t"></div>`;
    host.innerHTML = g;
    const ov = $('#' + id + '-o'), gl = $('#' + id + '-g'), dot = $('#' + id + '-d'), tip = $('#' + id + '-t');
    const move = e => {
      const r = ov.getBoundingClientRect(), frac = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      const i = Math.round(frac * (n - 1)), px_ = x(i), py = y(o.series[0].vals[i]);
      gl.setAttribute('x1', px_); gl.setAttribute('x2', px_); gl.setAttribute('opacity', 1);
      dot.setAttribute('cx', px_); dot.setAttribute('cy', py); dot.setAttribute('opacity', 1);
      tip.textContent = (i === 0 ? 'Start' : `#${i} · ${fdt(o.times[i]).split(',')[0]}`) + ' · ' + o.series.map(sr => (o.series.length > 1 ? sr.name + ' ' : '') + o.fmt(sr.vals[i])).join(' · ');
      tip.classList.remove('hide');
      tip.style.left = Math.min(Math.max(px_ / W * host.clientWidth, 90), host.clientWidth - 90) + 'px';
      tip.style.top = (py / Hh * host.querySelector('svg').clientHeight) + 'px';
    };
    ov.addEventListener('pointermove', move); ov.addEventListener('pointerdown', move);
    ov.addEventListener('pointerleave', () => { gl.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); tip.classList.add('hide'); });
  }
  TJ.drawLines = drawLines;
  function drawEquity() {
    const host = $('#eq');
    if (!host || !S.stab || !S.stab.list.length) return;
    const k = S.curveKey === 'R' ? 'R' : 'net', cur = scopeCur(), pts = C.curve(S.stab.list, k);
    drawLines(host, {
      id: 'eq', label: 'Equity curve', series: [{ name: 'Equity', vals: pts.map(p => p.v), color: 'var(--acc)' }], shade: { peak: pts.map(p => p.peak), vals: pts.map(p => p.v) },
      times: pts.map(p => p.time), fmt: v => (k === 'R' ? rf(v) : money(v, cur)),
      tick: (v, step) => (k === 'R' ? v.toFixed(step < 1 ? 1 : 0) + 'R' : Math.abs(v) >= 1000 ? (v / 1000).toFixed(step < 1000 ? 1 : 0) + 'k' : v.toFixed(0))
    });
  }

  /* ---------- journal ---------- */
  const isMobile = () => window.matchMedia('(max-width:820px)').matches;
  function links(t) {
    const L = t.links || {};
    return [['h1', '1h'], ['m15', '15m'], ['m5', '5m/3m']].map(([k, l]) => (typeof L[k] === 'string' && /^https:\/\//i.test(L[k]) ? `<a class="lnk" href="${esc(L[k])}" target="_blank" rel="noopener noreferrer">${l}</a>` : `<span class="lnk off">${l}</span>`)).join('');
  }
  TJ.links = links;
  function journalRows() {
    const q = S.jr.q.trim().toLowerCase();
    let items = scoped();
    if (q) items = items.filter(x => [x.t.symbol, (S.accMap.get(x.t.accountId) || {}).name, TJ.setupName(x.t.setupId), x.t.status === 'closed' ? TJ.errorName(x.t.errorId) : '', x.t.dir].join(' ').toLowerCase().includes(q));
    const k = S.jr.sortK, d = S.jr.sortD;
    const val = x => ({
      time: x.t.status === 'closed' ? x.t.exitTime : x.t.entryTime,
      account: ((S.accMap.get(x.t.accountId) || {}).name || '').toLowerCase(),
      asset: x.t.symbol, net: x.c.net == null ? -Infinity : x.c.net, R: x.c.R == null ? -Infinity : x.c.R
    }[k]);
    return items.slice().sort((a, b) => { const A = val(a), B = val(b); return (A < B ? -1 : A > B ? 1 : 0) * d; });
  }
  function journalView() {
    if (!S.accounts.length) return emptyStart();
    const rows = journalRows(), mob = isMobile();
    const sel = S.jr.sel;
    const ids = new Set(rows.map(r => r.t.id));
    [...sel].forEach(id => { if (!ids.has(id)) sel.delete(id); });
    let h = `<section class="card"><div class="hd"><h2>Trade journal</h2><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="mut num">${rows.length} trade${rows.length === 1 ? '' : 's'}</span><input id="jq" type="search" placeholder="Search asset, setup, error" value="${esc(S.jr.q)}" aria-label="Search trades" data-act-input="jq">${sel.size ? `<button class="btn danger" data-act="bulk-del">Delete ${sel.size}</button>` : ''}</div></div>`;
    if (!rows.length) return h + '<div class="empty"><b>No trades match</b>Change the filters or add a trade with + Trade.</div></section>';
    if (mob) {
      h += '<div class="list">' + rows.map(x => {
        const t = x.t, a = S.accMap.get(t.accountId) || {}, cur = a.currency || 'USD', closed = t.status === 'closed';
        return `<div class="tcard" role="button" tabindex="0" data-act="open-trade" data-id="${esc(t.id)}"><div class="l0">${esc(fday(closed ? t.exitTime : t.entryTime))}${t.setupId ? ' · ' + esc(TJ.setupName(t.setupId)) : ''}${closed ? '' : ' <span class="pill acc">Open</span>'}${t.slMoves && t.slMoves.length ? ' <span class="pill bad">SL moved</span>' : ''}${TJ.riskPill(x)}</div><div class="l1"><span><b>${esc(t.symbol)}</b> <span class="dir ${t.dir === 'long' ? 'long' : 'short'}">${t.dir === 'long' ? 'Long' : 'Short'}</span> <span class="mut">${esc(a.name || '')}</span></span><span class="num ${sgn(x.c.net)}"><b>${closed ? money(x.c.net, cur) : '—'}</b> ${closed ? rf(x.c.R) : ''}</span></div></div>`;
      }).join('') + '</div></section>';
      return h;
    }
    const th = (k, l, cls) => `<th class="${cls || ''}" data-act="sort" data-k="${k}" aria-sort="${S.jr.sortK === k ? (S.jr.sortD > 0 ? 'ascending' : 'descending') : 'none'}">${l}${S.jr.sortK === k ? (S.jr.sortD > 0 ? ' ↑' : ' ↓') : ''}</th>`;
    h += `<div class="tblw"><table><thead><tr><th class="nosort"><input type="checkbox" data-act="sel-all" aria-label="Select all"${sel.size && sel.size === rows.length ? ' checked' : ''}></th>${th('time', 'Date')}<th class="nosort">Setup</th>${th('asset', 'Asset')}<th class="nosort">Direction</th>${th('account', 'Broker')}${th('net', 'Result', 'r')}${th('R', 'R', 'r')}</tr></thead><tbody>`;
    h += rows.map(x => {
      const t = x.t, a = S.accMap.get(t.accountId) || {}, cur = a.currency || 'USD', closed = t.status === 'closed';
      return `<tr data-act="open-trade" data-id="${esc(t.id)}" tabindex="0"><td><input type="checkbox" data-act="sel-row" data-id="${esc(t.id)}" aria-label="Select trade"${sel.has(t.id) ? ' checked' : ''}></td><td>${esc(fday(closed ? t.exitTime : t.entryTime))}${closed ? '' : ' <span class="pill acc">Open</span>'}</td><td>${esc(t.setupId ? TJ.setupName(t.setupId) : '')}</td><td><b>${esc(t.symbol)}</b>${t.slMoves && t.slMoves.length ? ' <span class="pill bad">SL moved</span>' : ''}${TJ.riskPill(x)}</td><td><span class="dir ${t.dir === 'long' ? 'long' : 'short'}">${t.dir === 'long' ? 'Long' : 'Short'}</span></td><td>${esc(a.name || '')}</td><td class="r num ${sgn(x.c.net)}">${closed ? money(x.c.net, cur) : '—'}</td><td class="r num ${sgn(x.c.R)}">${closed ? rf(x.c.R) : '—'}</td></tr>`;
    }).join('');
    return h + '</tbody></table></div></section>';
  }

  /* ---------- accounts ---------- */
  /* Balance = start + corrections + closed trades. Prop corrections also count in drawdown (see propState). */
  function accAdjSum(a) { return C.sum(TJ.adjsFor(a.id).map(j => j.amount)); }
  function accBalance(a, done) { return a.size + accAdjSum(a) + C.sum(done.map(x => x.c.net)); }
  TJ.accBalance = accBalance;
  function accPoints(a, done) {
    const ev = done.filter(x => x.t.exitTime != null).map(x => ({ time: x.t.exitTime, v: x.c.net })).concat(S.adjusts.filter(j => j.accountId === a.id).map(j => ({ time: j.time, v: j.amount }))).sort((p, q) => p.time - q.time);
    if (!ev.length) return [];
    const pts = [{ time: Math.min(a.createdAt > 9.46e11 ? a.createdAt : ev[0].time, ev[0].time), v: a.size }];
    let b = a.size;
    ev.forEach(e => { b += e.v; pts.push({ time: e.time, v: Math.round(b * 100) / 100 }); });
    return pts;
  }
  function drawAccCurves() {
    S.accounts.forEach(a => {
      const host = document.getElementById('eqa-' + a.id);
      if (!host) return;
      const done = TJ.itemsFor(a.id).filter(x => x.t.status === 'closed' && x.c.net != null), pts = accPoints(a, done), cur = a.currency || 'USD';
      if (pts.length < 2) return;
      drawLines(host, {
        id: 'eqa-' + a.id, fit: true, label: 'Balance curve, ' + a.name, series: [{ name: 'Balance', vals: pts.map(p => p.v), color: 'var(--acc)' }],
        times: pts.map(p => p.time), fmt: v => money(v, cur, false),
        tick: v => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(Math.abs(v) % 1000 === 0 ? 0 : 1) + 'k' : v.toFixed(0))
      });
    });
  }
  function accountsView() {
    const list = S.accounts.filter(a => S.showArchived || !a.archived);
    let h = `<section class="card"><div class="hd"><h2>Accounts</h2><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="mut" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-act="show-arch"${S.showArchived ? ' checked' : ''}> Show archived</label><button class="btn mob-only" data-act="nav" data-r="prefs">Settings</button><button class="btn primary" data-act="new-account">Add account</button></div></div>`;
    if (!list.length) h += '<div class="empty"><b>No accounts yet</b>Add a Prop or Broker account to start.</div>';
    h += '</section>';
    list.forEach(a => {
      const items = TJ.itemsFor(a.id), done = items.filter(x => x.t.status === 'closed' && x.c.net != null), cur = a.currency || 'USD';
      const bal = accBalance(a, done), adj = accAdjSum(a);
      const na = S.assets.filter(s => s.accountId === a.id && !s.archived).length;
      const lim = p => (a.limUnit === 'money' ? money(a.size * p / 100, cur, false) : +(+p).toFixed(4) + '%');
      const riskLine = `<div class="mut num">Risk limit per trade ${+TJ.riskLimit(a).toFixed(2)}%${a.riskPct > 0 ? '' : ' (default from Settings)'}</div>`;
      const propLine = a.type === 'prop' ? `<div class="mut num">Daily limit ${lim(a.dailyPct)} · total limit ${lim(a.totalPct)} · profit target ${lim(a.payoutPct || 2)}</div>` : '';
      const adjLine = adj ? ` · corrections ${money(adj, cur)}` : '';
      let extra = '';
      if (a.type === 'prop' && !a.archived) extra = propPanel(a, false);
      else if (a.type === 'broker') extra = accPoints(a, done).length >= 2 ? `<div class="chart" id="eqa-${esc(a.id)}"></div>` : '<div class="hint" style="margin-top:10px">The balance curve starts with the first closed trade or balance correction.</div>';
      h += `<section class="card"><div class="hd"><div><h2>${esc(a.name)} <span class="pill ${a.type === 'prop' ? 'acc' : ''}">${a.type === 'prop' ? 'Prop' : 'Broker'}</span>${a.archived ? ' <span class="pill">Archived</span>' : ''}</h2><div class="mut num">Start ${money(a.size, cur, false)}${adjLine} · balance ${money(bal, cur, false)} · ${done.length} closed · ${items.length - done.length} open · ${na} asset${na === 1 ? '' : 's'}</div>${propLine}${riskLine}</div><div style="display:flex;gap:6px;flex-wrap:wrap">${!a.archived ? `<button class="btn sm" data-act="adj-open" data-id="${esc(a.id)}">Correct balance</button>` : ''}<button class="btn sm" data-act="assets" data-id="${esc(a.id)}">Assets and costs</button><button class="btn sm" data-act="edit-account" data-id="${esc(a.id)}">Edit</button><button class="btn sm" data-act="archive-account" data-id="${esc(a.id)}">${a.archived ? 'Restore' : 'Archive'}</button><button class="btn sm danger" data-act="delete-account" data-id="${esc(a.id)}">Delete</button></div></div>${extra}</section>`;
    });
    return h;
  }

  /* ---------- settings ---------- */
  function numIn(path, v, step, w) { return `<input class="num" type="number" step="${step || 'any'}" data-pref="${path}" value="${esc(v)}" style="width:${w || 90}px" aria-label="${esc(path)}">`; }
  function listEditor(kind, arr, title) {
    return `<section class="card"><div class="hd"><h2>${title}</h2></div><div class="list">${arr.map(s => `<div class="item"><input data-pref-name="${kind}:${esc(s.id)}" value="${esc(s.name)}" aria-label="Name" style="flex:1;min-width:140px"><button class="btn sm" data-act="${kind}-arch" data-id="${esc(s.id)}">${s.archived ? 'Restore' : 'Archive'}</button></div>${kind === 'setup' ? `<textarea data-pref-note="${esc(s.id)}" rows="3" maxlength="3000" aria-label="How to trade ${esc(s.name)}" placeholder="How to trade this setup: conditions, entry, stop, target, when to skip" style="width:100%;margin:2px 0 10px">${esc(s.notes || '')}</textarea>` : ''}`).join('')}</div><div style="display:flex;gap:8px;margin-top:10px"><input id="new-${kind}" placeholder="New name" style="flex:1" aria-label="New name"><button class="btn primary" data-act="${kind}-add">Add</button></div>${arr.some(s => s.archived) ? '<div class="hint" style="margin-top:6px">Archived items stay on old trades and disappear from new forms.</div>' : ''}</section>`;
  }
  const hm = h => { h = ((h % 24) + 24) % 24; const x = Math.floor(h), m = Math.round((h - x) * 60); return String(x).padStart(2, '0') + ':' + String(m).padStart(2, '0'); };
  const TZNAME = { 'Asia/Tokyo': 'Tokyo', 'Europe/London': 'London', 'America/New_York': 'New York', 'Europe/Berlin': 'Berlin', UTC: 'UTC' };
  function sessionsCard(s) {
    const now = Date.now(), off = s.tzOffset, uo = x => x + off;
    const ut = (hour, tzOff) => hm(uo(hour - tzOff / 60));
    const label = m => 'UTC' + (m >= 0 ? '+' : '-') + Math.floor(Math.abs(m) / 60) + (Math.abs(m) % 60 ? ':' + String(Math.abs(m) % 60).padStart(2, '0') : '');
    const date = (ms, tz) => new Date(ms).toLocaleDateString('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' });
    const rows = s.sessions.map((x, i) => {
      const cur = C.offsetMin(now, x.tz), nx = C.nextDst(x.tz, now);
      const mine = `${ut(x.start, cur)} to ${ut(x.end, cur)}`;
      const after = nx ? ` After ${date(nx.ms, x.tz)} it moves to ${ut(x.start, nx.to)} to ${ut(x.end, nx.to)}.` : ' This market has no daylight saving time.';
      return `<div class="item" style="flex-direction:column;align-items:stretch;gap:4px"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input data-pref-sess="${i}:name" maxlength="40" value="${esc(x.name)}" style="width:130px" aria-label="Session name"><span class="mut">${esc(TZNAME[x.tz] || x.tz)} time, from</span>${numIn('', x.start, 0.5, 70).replace('data-pref=""', `data-pref-sess="${i}:start"`).replace('aria-label=""', 'aria-label="Session start hour"')}<span class="mut">to</span>${numIn('', x.end, 0.5, 70).replace('data-pref=""', `data-pref-sess="${i}:end"`).replace('aria-label=""', 'aria-label="Session end hour"')}</div><div class="hint">Now ${label(cur)}: ${mine} in your time.${after}</div></div>`;
    }).join('');
    return `<section class="card"><div class="hd"><h2>Sessions and daylight saving time</h2></div>
      <div class="list">${rows}</div>
      <details class="how"><summary>How it works</summary>
      <div class="hint" style="margin-top:8px;line-height:1.6">
      Sessions follow the clock of their own market, not yours: London 08:00 to 17:00 London time, New York 08:00 to 17:00 New York time, Tokyo 09:00 to 18:00 Tokyo time. Your time zone (UTC${off >= 0 ? '+' : ''}${off}) is fixed, so these hours move in your time when a market changes its clocks.<br>
      <b>Dates.</b> The US moves its clocks forward on the second Sunday of March at 02:00 and back on the first Sunday of November at 02:00. The UK and Europe move forward on the last Sunday of March at 01:00 UTC and back on the last Sunday of October at 01:00 UTC. Tokyo has no daylight saving time.<br>
      <b>What changes for you.</b> For about three weeks in March and one week from late October to early November, London and New York are 4 hours apart instead of 5, so the London to New York overlap starts and ends one hour earlier or later in your time.<br>
      <b>No manual update.</b> The dates come from the time zone database of your browser, the same data your phone and computer use, so new rules reach the app with browser updates. Each trade is placed in a session by its own date, so old trades in summer and winter are both correct.<br>
      <b>Which session a trade gets.</b> When two sessions are open, the one that opened most recently wins, so 14:00 London time is New York (it opened at 08:00 New York time). Outside all sessions the trade is Off-hours.<br>
      <b>Other daylight saving rules in the app.</b> Swap nights roll at 17:00 New York time, and the prop daily limit resets at midnight Berlin time. Both follow daylight saving time automatically.
      </div></details></section>`;
  }
  const PTABS = [['general', 'General'], ['dashboard', 'Dashboard'], ['discipline', 'Discipline'], ['sessions', 'Sessions'], ['tags', 'Error tags'], ['data', 'Data']];
  const HERO_LABEL = { today: 'Today, R', limit: 'Prop limit left', streak: 'Streak', drawdown: 'Drawdown', wr20: 'Win rate, last 20', week: 'This week, R' };
  const PRESET_TXT = { relaxed: 'Fewer warnings. For a first month of data or a wide plan.', balanced: 'The default. A normal day trader.', strict: 'Early warnings. For a strict plan and a prop challenge.' };
  function seg(items, cur, act, key) { return `<div class="seg" role="group">${items.map(([v, l]) => `<button data-act="${act}" data-v="${esc(v)}" aria-pressed="${cur === v}"${key ? ` data-key="${key}"` : ''}>${esc(l)}</button>`).join('')}</div>`; }
  function prefsView() {
    const s = S.settings, th = s.th, tab = PTABS.some(p => p[0] === S.prefTab) ? S.prefTab : 'general';
    const anim = S._pt !== tab; S._pt = tab;
    const trow = (id, label, unit) => `<tr><td>${label}</td><td>${numIn('th.' + id + '.ok', th[id].ok, 'any', 80)}</td><td>${numIn('th.' + id + '.warn', th[id].warn, 'any', 80)}</td><td class="mut">${unit}</td></tr>`;
    const field = (id, label, input, hint) => `<div class="field"><label for="${id}">${label}</label>${input}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
    const num = (id, key, v, extra) => `<input id="${id}" class="num" type="number" step="${extra && extra.step || 'any'}" data-pref="${key}" value="${esc(v)}">`;
    let body = '';
    if (tab === 'general') {
      body = `<div class="pset"><div class="prow"><div><b>Theme</b><div class="hint">Light, dark, or the same as your device.</div></div>${seg([['light', 'Light'], ['dark', 'Dark'], ['auto', 'Device']], s.theme, 'theme')}</div>
        <div class="prow"><div><b>Intro and tour</b><div class="hint">Watch the welcome presentation and the button tour again.</div></div><button class="btn" data-act="replay-intro">Replay</button></div>
        <div class="prow"><div><b>Setups</b><div class="hint">Notes, links and example photos of your ideal setups.</div></div><button class="btn" data-act="nav" data-r="setups">Open</button></div>
        <div class="prow"><div><b>Notes</b><div class="hint">Topics with your rules and observations.</div></div><button class="btn" data-act="nav" data-r="notes">Open</button></div>
        <div class="prow"><div><b>Resources</b><div class="hint">Your saved links.</div></div><button class="btn" data-act="nav" data-r="resources">Open</button></div>
        <div class="prow"><div><b>Your time zone</b><div class="hint">Hours from UTC, for example 5 for Kazakhstan. Times in the journal and the day rules follow it.</div></div>${num('p-tz', 'tzOffset', s.tzOffset, { step: 0.5 })}</div>
        <div class="prow"><div><b>About</b><div class="hint">Traiderka version ${esc(TJ.VERSION)}. Not financial advice. Provided as is, without warranty.</div></div><a class="btn" href="https://github.com/taimas8marrrat/Traiderka/blob/main/CHANGELOG.md" target="_blank" rel="noopener noreferrer">What changed</a></div></div>`;
    } else if (tab === 'dashboard') {
      const opts = k => Object.keys(HERO_LABEL).map(o => `<option value="${o}"${o === s.heroStats[k] ? ' selected' : ''}>${HERO_LABEL[o]}</option>`).join('');
      body = `<div class="pset"><div class="prow col"><div><b>Three numbers on the first screen</b><div class="hint">Pick what you want to see first. A number you choose twice swaps places.</div></div><div class="trio-pick">${[0, 1, 2].map(k => `<select data-pref-hero="${k}" aria-label="Number ${k + 1}">${opts(k)}</select>`).join('')}</div></div>
        <div class="prow"><div><b>Default risk for a new trade</b><div class="hint">Percent of the account. The form fills it in, and you can change it for a single trade.</div></div>${num('p-risk', 'defaultRisk', s.defaultRisk)}</div></div>`;
    } else if (tab === 'discipline') {
      const cur = C.thName(th);
      body = `<div class="pset"><div class="prow col"><div><b>Daily rules</b><div class="hint">Your own stop for the day. When a rule is hit, the dashboard and the new-trade form show a warning. 0 turns a rule off.</div></div>
          <div class="two">${field('p-mt', 'Most trades per day', num('p-mt', 'maxTradesDay', s.maxTradesDay, { step: 1 }))}${field('p-ml', 'Loss stop per day, R', num('p-ml', 'maxLossDayR', s.maxLossDayR))}</div></div>
        <div class="prow col"><div><b>How strict is the verdict</b><div class="hint">${cur === 'custom' ? 'You changed the numbers by hand.' : esc(PRESET_TXT[cur])}</div></div>${seg([['relaxed', 'Relaxed'], ['balanced', 'Balanced'], ['strict', 'Strict']].concat(cur === 'custom' ? [['custom', 'Custom']] : []), cur, 'preset')}</div></div>
        <details class="more"${S.fineOpen ? ' open' : ''}><summary>Fine tune the numbers</summary><div style="margin-top:10px">
          <div class="tblw"><table><thead><tr><th class="nosort">Indicator</th><th class="nosort">Normal</th><th class="nosort">Attention</th><th class="nosort">Unit</th></tr></thead><tbody>${trow('exp', 'Expectancy, last 20', 'R, at least')}${trow('ddR', 'Drawdown', 'R, at most')}${trow('lossStreak', 'Losing streak', 'trades, at most')}${trow('noErr', 'Trades without error', '%, at least')}${trow('winWeeks', 'Winning weeks', '%, at least')}</tbody></table></div>
          <div class="hint" style="margin:8px 0 14px">Beyond the Attention value an indicator is a Problem. Two problems make the verdict Unstable, one problem or any Attention makes it Attention.</div>
          <div class="form">${field('p-min', 'Trades before a statistic counts', num('p-min', 'minSample', s.minSample, { step: 1 }), 'Below this, numbers are dimmed.')}${field('p-bm', 'Trades per group', num('p-bm', 'bucketMin', s.bucketMin, { step: 1 }), 'Smaller groups never feed advice.')}${field('p-ww', 'Weeks in winning weeks', num('p-ww', 'winWeeksN', s.winWeeksN, { step: 1 }))}${field('p-el', 'Main leak from, R lost', num('p-el', 'errLossR', s.errLossR))}
          ${field('p-w1', 'Prop warning, yellow, % of limit', num('p-w1', 'warn1', s.warn1, { step: 1 }))}${field('p-w2', 'Prop warning, red, % of limit', num('p-w2', 'warn2', s.warn2, { step: 1 }))}</div></div></details>`;
    } else if (tab === 'sessions') body = sessionsCard(s);
    else if (tab === 'tags') body = listEditor('error', s.errors, 'Error tags') + '<div class="hint" style="margin-top:8px">Setups, with notes, links and photos, live on the Setups screen.</div><div style="margin-top:8px"><button class="btn" data-act="nav" data-r="setups">Open Setups</button></div>';
    else body = `<div class="pset"><div class="prow col"><div><b>Backup and move data</b><div class="hint">Your data stays in this browser on this device and is not sent anywhere. Your phone and computer do not sync: export here and import there. Keep a backup file. JSON is the full backup, CSV keeps trades only.</div></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="export-json">Export all (JSON)</button><button class="btn" data-act="export-csv">Export trades (CSV)</button><button class="btn" data-act="import">Import JSON or CSV</button></div></div><div class="prow col"><div><b>Delete all data</b><div class="hint">Removes every account, trade, setup and setting from this browser. This cannot be undone, so export a backup first.</div></div><div><button class="btn danger" data-act="wipe-all">Delete all data</button></div></div></div>`;
    return `<section class="prefs"><div class="ptabs" role="tablist" aria-label="Settings sections">${PTABS.map(([k, l]) => `<button role="tab" aria-selected="${k === tab}" data-act="ptab" data-k="${k}">${l}</button>`).join('')}</div><div class="pbody${anim ? ' pin' : ''}">${body}</div></section>`;
  }
  const VIEWS = { dash: dashView, journal: journalView, accounts: accountsView, prefs: prefsView };
  TJ.drawAccCurves = drawAccCurves;
  TJ.VIEWS = VIEWS;
  function render() {
    if (!S.booted) return;
    const ae = document.activeElement;
    let keep = null;
    if (ae && ae.id && $('#app').contains(ae) && /INPUT|SELECT|TEXTAREA/.test(ae.tagName)) keep = { id: ae.id, s: ae.selectionStart, e: ae.selectionEnd };
    applyTheme(); document.documentElement.setAttribute('data-mode', S.route === 'bt' ? 'bt' : 'live'); renderNav(); renderBar(); renderBanner();
    if (S._seen !== S.route) { S._seen = S.route; const vv = $('#view'); vv.classList.remove('enter'); void vv.offsetWidth; vv.classList.add('enter'); }
    try { $('#view').innerHTML = (Object.prototype.hasOwnProperty.call(VIEWS, S.route) ? VIEWS[S.route] : dashView)(); }
    catch (e) { $('#view').innerHTML = '<div class="banner bad">This screen failed to draw. Reload the page. If it repeats, export your data in Settings.</div>'; if (window.console) console.error(e); }
    { const v = $('#view'); if (!v.querySelector('h1')) { const r = ROUTES.find(x => x[0] === S.route); const h1 = document.createElement('h1'); h1.className = 'sr-only'; h1.textContent = S.route === 'bt' ? 'Backtest' : r ? r[1] : 'Traiderka'; v.insertBefore(h1, v.firstChild); }
      v.querySelectorAll('.prow').forEach(row => { const b = row.querySelector('b'); row.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([aria-label]),select:not([aria-label])').forEach(i => { if (b && !(i.labels && i.labels.length)) i.setAttribute('aria-label', b.textContent); }); }); }
    if (S.route === 'dash') drawEquity();
    if (S.route === 'accounts') drawAccCurves();
    if (TJ.afterRender) TJ.afterRender();
    if (keep) {
      const el = document.getElementById(keep.id);
      if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.e); } catch (_) { /* not a text input */ } }
    }
  }
  TJ.render = render;
  let lastDay = null;
  setInterval(() => {
    const day = new Date().toISOString().slice(0, 16);
    if (lastDay === null) { lastDay = day; return; }
    if (day === lastDay) return;
    lastDay = day;
    const m = document.getElementById('modals');
    const a = document.activeElement;
    if ((m && m.children.length) || (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
    render();
  }, 60000);
  window.addEventListener('resize', () => { clearTimeout(TJ._rt); TJ._rt = setTimeout(() => { if (S.route === 'journal' || S.route === 'analytics') render(); else if (S.route === 'accounts') drawAccCurves(); else drawEquity(); }, 150); });

  /* ---------- events ---------- */
  /* Backup reminder: shown when there are trades and no export for BACKUP_DAYS days. Times are kept per device. */
  TJ.VERSION = '1.0.0';
  const BACKUP_DAYS = 30, BACKUP_SNOOZE = 7, DAY = 864e5;
  const lsGet = k => { try { return +localStorage.getItem(k) || 0; } catch (e) { return 0; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } };
  TJ.markBackup = () => { lsSet('traiderka-lastbackup', Date.now()); };
  function backupBase() { let b = lsGet('traiderka-lastbackup'); if (!b) { b = lsGet('traiderka-since'); if (!b) { b = Date.now(); lsSet('traiderka-since', b); } } return b; }
  function backupDue() { const now = Date.now(); return now - backupBase() >= BACKUP_DAYS * DAY && now >= lsGet('traiderka-snooze'); }
  function backupAgeText() { const d = Math.floor((Date.now() - backupBase()) / DAY); return lsGet('traiderka-lastbackup') ? `Last export was ${d} days ago.` : `No export yet, and you started ${d} days ago.`; }

  const A = TJ.act;
  A['backup-now'] = () => { S.prefTab = 'data'; location.hash = 'prefs'; };
  A['backup-later'] = () => { lsSet('traiderka-snooze', Date.now() + BACKUP_SNOOZE * DAY); render(); };
  A.ptab = el => { S.prefTab = el.dataset.k; render(); };
  A.theme = el => { TJ.saveSettings(s => { s.theme = el.dataset.v; }); };
  A.preset = el => { if (el.dataset.v === 'custom') return; TJ.saveSettings(s => { s.th = C.thPreset(el.dataset.v); }); };
  A.nav = el => { location.hash = el.dataset.r; };
  A['more-menu'] = () => {
    const items = [['accounts', 'Accounts'], ['setups', 'Setups'], ['notes', 'Notes'], ['resources', 'Resources'], ['prefs', 'Settings']];
    TJ.modal(`<div class="mh"><h2>More</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div><div class="list">${items.map(([r, l]) => `<button class="navb moreb" data-act="more-go" data-r="${r}">${ICON[r]}<span>${l}</span></button>`).join('')}</div>`);
  };
  A['more-go'] = el => { TJ.closeTop(); location.hash = el.dataset.r; };
  A['toggle-more'] = () => { S.moreOpen = !S.moreOpen; render(); };
  A['reset-filters'] = () => { Object.assign(S.filters, { asset: '', setup: '', session: '', dir: '' }); render(); };
  A.tile = el => { S.openTile = S.openTile === el.dataset.id ? null : el.dataset.id; render(); };
  A['dash-more'] = el => { S.dashMore = !S.dashMore; const f = document.querySelector('.fold'); if (f) f.classList.toggle('open', S.dashMore); el.setAttribute('aria-expanded', S.dashMore ? 'true' : 'false'); };
  A.curve = el => { S.curveKey = el.dataset.k; render(); };
  A.sort = el => { const k = el.dataset.k; if (S.jr.sortK === k) S.jr.sortD *= -1; else { S.jr.sortK = k; S.jr.sortD = k === 'account' || k === 'asset' ? 1 : -1; } render(); };
  A['sel-row'] = el => { el.checked ? S.jr.sel.add(el.dataset.id) : S.jr.sel.delete(el.dataset.id); render(); };
  A['sel-all'] = el => { const rows = journalRows(); if (el.checked) rows.forEach(r => S.jr.sel.add(r.t.id)); else S.jr.sel.clear(); render(); };
  A['show-arch'] = el => { S.showArchived = el.checked; render(); };
  A['status-rule'] = () => {
    TJ.modal(`<div class="mh"><h2>How the status is set</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div>
      <p style="margin:0">Each of the 7 indicators is Normal, Attention or Problem, using the thresholds in Settings. Indicators with too few trades are dimmed and do not count.</p>
      <ul style="margin:0;padding-left:18px"><li><b>Unstable</b>: two or more indicators in Problem.</li><li><b>Attention</b>: one Problem, or any Attention.</li><li><b>Stable</b>: all counted indicators Normal.</li><li><b>Not enough data</b>: fewer than ${S.settings.minSample} closed trades.</li></ul>
      <p class="hint" style="margin:0">There is no hidden score. The reasons are listed under the status.</p>`);
  };
  A['close-modal'] = () => TJ.closeTop();
  A['delete-account'] = async el => {
    const a = S.accMap.get(el.dataset.id);
    if (!a || !TJ.loadedGuard()) return;
    const ids = [...S.docs.values()].filter(d => d.id === a.id || d.accountId === a.id).map(d => d.id);
    const nt = [...S.docs.values()].filter(d => d.kind === 'trade' && d.accountId === a.id).length;
    if (!(await TJ.confirm({ title: `Delete ${a.name}?`, text: `The account, its ${nt} trade${nt === 1 ? '' : 's'}, assets and balance corrections will be deleted for good. Archive keeps them instead. Export a backup first if you may need them.`, ok: 'Delete', danger: true }))) return;
    if (S.filters.acc === a.id) S.filters.acc = 'all';
    await TJ.del(ids);
    toast('Account deleted');
  };
  A['wipe-all'] = async () => {
    if (!TJ.loadedGuard()) return;
    if (!(await TJ.confirm({ title: 'Delete all data?', text: 'Every account, trade, setup, note, resource, backtest and setting in this browser will be deleted. Export a backup first.', ok: 'Continue', danger: true }))) return;
    if (!(await TJ.confirm({ title: 'Are you sure?', text: 'This cannot be undone.', ok: 'Delete everything', danger: true }))) return;
    try { await S.db.clearAll(); if (window.TJIntro) window.TJIntro.reset(); location.reload(); }
    catch (e) { toast('Could not delete the data. The browser storage may be blocked.'); }
  };
  A['purge-bad'] = async () => {
    const ids = (S.badIds || []).slice();
    if (!ids.length || !TJ.loadedGuard()) return;
    if (!(await TJ.confirm({ title: 'Remove damaged records?', text: `${ids.length} record${ids.length === 1 ? '' : 's'} with invalid values will be deleted for good. Export your data first if you want to keep a copy.`, ok: 'Remove' }))) return;
    await TJ.del(ids);
    toast('Damaged records removed');
  };
  function loadedGuard() {
    if (!S.db) { toast('Storage is unavailable, so entries cannot be saved.'); return false; }
    if (!S.loaded) { toast('Still loading your data. Try again in a moment.'); return false; }
    if (S.cacheOnly) { toast('Could not reach storage, so new entries are paused. Reload the page to retry.'); return false; }
    return true;
  }
  TJ.loadedGuard = loadedGuard;

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.tagName === 'A' && a.dataset.act === 'status-rule') e.preventDefault();
    if (a.matches('tr, .tcard') && e.target.closest('a, input, button')) { if (!e.target.closest('input')) return; }
    if (a.matches('input[type=checkbox]') ) { /* handled on change */ return; }
    const fn = A[a.dataset.act];
    if (fn) fn(a, e);
  });
  document.addEventListener('toggle', e => { if (e.target && e.target.matches && e.target.matches('details.more') && e.target.closest('#view')) S.fineOpen = e.target.open; }, true);
  document.addEventListener('change', e => {
    const el = e.target;
    if (el.matches('input[type=checkbox][data-act]')) { const fn = A[el.dataset.act]; if (fn) fn(el, e); return; }
    if (el.dataset.f) {
      S.filters[el.dataset.f] = el.value;
      if ((el.dataset.f === 'from' || el.dataset.f === 'to') && S.filters.from && S.filters.to && S.filters.from > S.filters.to) toast('The start date is after the end date, so no trades match.');
      if (el.dataset.f === 'period' && el.value === 'custom' && !S.filters.from) { const off = S.settings.tzOffset; S.filters.to = C.dayKeyLocal(Date.now(), off); S.filters.from = C.dayKeyLocal(Date.now() - 30 * 86400000, off); }
      render(); return;
    }
    if (el.dataset.pref !== undefined && el.dataset.pref !== '') {
      const v = C.num(el.value), pk = el.dataset.pref;
      const badRange = (pk === 'tzOffset' && (v < -12 || v > 14)) || (pk === 'errLossR' && v < 0.5) || ((pk === 'warn1' || pk === 'warn2') && (v < 1 || v > 100)) || (pk === 'warn1' && v >= S.settings.warn2) || (pk === 'warn2' && v <= S.settings.warn1) || (pk === 'defaultRisk' && (v < 0.01 || v > 10)) || (pk === 'maxTradesDay' && (v < 0 || v > 100 || !Number.isInteger(v))) || (pk === 'maxLossDayR' && (v < 0 || v > 100));
      if (v != null && badRange) { toast(pk === 'tzOffset' ? 'Time zone must be between -12 and 14.' : pk === 'errLossR' ? 'Enter 0.5 or more.' : pk === 'defaultRisk' ? 'Risk must be between 0.01 and 10 percent.' : pk === 'maxTradesDay' ? 'Enter a whole number from 0 to 100.' : pk === 'maxLossDayR' ? 'Enter a number from 0 to 100.' : 'Warning levels must be 1 to 100, the red one above the yellow one.'); render(); return; }
      const thm = /^th\.(\w+)\.(ok|warn)$/.exec(pk);
      if (thm && v != null) {
        const th = S.settings.th[thm[1]], hi = ['exp', 'noErr', 'winWeeks', 'wrMargin'].indexOf(thm[1]) >= 0;
        const ok = thm[2] === 'ok' ? v : th.ok, wn = thm[2] === 'warn' ? v : th.warn;
        if (hi ? ok < wn : ok > wn) { toast(hi ? 'Normal must be above Attention for this indicator.' : 'Normal must be below Attention for this indicator.'); render(); return; }
      }
      if (v == null || ((el.dataset.pref === 'minSample' || el.dataset.pref === 'bucketMin') && v < 3) || (el.dataset.pref === 'minSample' && v < 5) || (el.dataset.pref === 'winWeeksN' && v < 4)) { toast(pk === 'minSample' ? 'Enter a whole number, 5 or more.' : pk === 'bucketMin' ? 'Enter a whole number, 3 or more.' : pk === 'winWeeksN' ? 'Enter a whole number, 4 or more.' : 'Enter a valid number.'); render(); return; }
      const p = el.dataset.pref.split('.');
      TJ.saveSettings(s => { let o = s; for (let i = 0; i < p.length - 1; i++) o = o[p[i]]; o[p[p.length - 1]] = v; });
      return;
    }
    if (el.dataset.prefSess) {
      const [i, k] = el.dataset.prefSess.split(':');
      let v = k === 'name' ? el.value.trim().slice(0, 40) : C.num(el.value);
      if (v == null || v === '' || (k !== 'name' && (v < 0 || v > 24))) { toast('Enter a valid value.'); render(); return; }
      TJ.saveSettings(s => { s.sessions[+i][k] = v; });
      return;
    }
    if (el.dataset.prefHero !== undefined) {
      const k = +el.dataset.prefHero, v = el.value;
      TJ.saveSettings(s => { const j = s.heroStats.indexOf(v); if (j >= 0 && j !== k) s.heroStats[j] = s.heroStats[k]; s.heroStats[k] = v; });
      return;
    }
    if (el.dataset.prefTheme) { const v = el.value; TJ.saveSettings(s => { s.theme = v; }); return; }
    if (el.dataset.prefNote) {
      const id = el.dataset.prefNote, v = el.value.trim().slice(0, 3000);
      TJ.saveSettings(s => { const x = s.setups.find(i => i.id === id); if (x) x.notes = v; });
      return;
    }
    if (el.dataset.prefName) {
      const [kind, id] = el.dataset.prefName.split(':'), name = el.value.trim();
      if (!name) { toast('A name cannot be empty.'); render(); return; }
      const LL = kind === 'setup' ? S.settings.setups : S.settings.errors;
      if (LL.some(i => i.id !== id && i.name.toLowerCase() === name.toLowerCase())) { toast('This name already exists.'); render(); return; }
      TJ.saveSettings(s => { const L = kind === 'setup' ? s.setups : s.errors; const x = L.find(i => i.id === id); if (x) x.name = name; });
    }
  });
  document.addEventListener('input', e => {
    if (e.target.id === 'jq') { S.jr.q = e.target.value; render(); }
  });
  ['setup', 'error'].forEach(kind => {
    A[kind + '-arch'] = el => TJ.saveSettings(s => { const x = (kind === 'setup' ? s.setups : s.errors).find(i => i.id === el.dataset.id); if (x) x.archived = !x.archived; });
    A[kind + '-add'] = () => {
      const inp = $('#new-' + kind), name = inp.value.trim();
      if (!name) { toast('Type a name first.'); return; }
      if ((kind === 'setup' ? S.settings.setups : S.settings.errors).some(i => i.name.toLowerCase() === name.toLowerCase())) { toast('This name already exists.'); return; }
      if (name.length > 80) { toast('Use 80 characters or fewer.'); return; }
      TJ.saveSettings(s => (kind === 'setup' ? s.setups : s.errors).push({ id: TJ.uid8(kind === 'setup' ? 'su' : 'er'), name, archived: false }));
    };
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') TJ.closeTop();
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('div.tcard[data-act=open-trade]')) { e.preventDefault(); TJ.tradeDetail(e.target.dataset.id); }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-act=open-trade]')) { e.preventDefault(); TJ.tradeDetail(e.target.dataset.id); }
    if (e.key === 'Enter' && e.target.id && /^new-(setup|error)$/.test(e.target.id)) A[e.target.id.slice(4) + '-add']();
  });
  // swipe left on a mobile journal card to delete (with undo)
  let sx = null, sy = null, sc = null;
  document.addEventListener('touchstart', e => { sc = e.target.closest('.tcard'); if (sc) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; } }, { passive: true });
  document.addEventListener('touchend', async e => {
    if (!sc) return;
    const dx = e.changedTouches[0].clientX - sx, dy = Math.abs(e.changedTouches[0].clientY - sy), id = sc.dataset.id;
    sc = null;
    if (dx < -90 && dy < 40 && id) {
      const removed = await TJ.del([id]);
      toast('Trade deleted', () => TJ.restore(removed));
    }
  });
  const route = () => {
    const parts = (location.hash || '').replace('#', '').split('/'), r = parts[0];
    S.route = VIEWS[r] ? r : 'dash';
    const okId = v => /^[A-Za-z0-9_-]{1,80}$/.test(v || '');
    S.btAcc = S.route === 'bt' && parts[1] === 'a' && okId(parts[2]) ? parts[2] : null;
    S.btSess = S.route === 'bt' && parts[1] === 's' && okId(parts[2]) ? parts[2] : null;
    S.btPage = S.route === 'bt' && ['sessions', 'accounts', 'free'].includes(parts[1]) ? parts[1] : null;
    render();
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', route);
  TJ.route = route;
})();
