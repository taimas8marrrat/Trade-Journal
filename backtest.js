/* Trade Journal: Backtest. Simulated trades live in sessions (folders with conditions), on virtual accounts, or on their own.
   Nothing here reads or changes live accounts or trades. */
(function () {
  'use strict';
  const TJ = window.TJ, C = TJ.C, S = TJ.S, A = TJ.act, esc = TJ.esc, toast = TJ.toast;
  const { money, rf, sgn } = TJ;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const MAX_TRADES = 5000, SHOW = 60;
  const off = () => S.settings.tzOffset;
  const num = v => { const s = String(v == null ? '' : v).trim().replace(',', '.'); if (s === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return null; const x = +s; return isFinite(x) ? x : null; };
  const dayStr = ms => { const p = C.localParts(ms, off()); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
  const dayFmt = ms => { if (ms == null) return '—'; const p = C.localParts(ms, off()); return `${p.d} ${MON[p.m - 1]} ${p.y}`; };
  const dayToMs = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], 12) - off() * 3600000; return dayStr(ms) === s ? ms : null; };
  const shortDay = s => { const ms = dayToMs(s); if (ms == null) return ''; const p = C.localParts(ms, off()); return `${p.d} ${MON[p.m - 1]}`; };
  const pfFmt = v => (v == null ? '—' : v === Infinity ? '∞' : v.toFixed(2));
  const rr = v => (v == null ? '—' : rf(v));
  const VCLS = { edge: 'stable', unproven: 'attention', noedge: 'unstable', early: 'nodata' };
  const VWORD = { edge: 'Edge', unproven: 'Unproven', noedge: 'No edge', early: 'Too early' };
  const key = x => (x.time != null ? x.time : x.createdAt || 0);
  const ddText = s => (s.maxDD > 0 ? (s.ddTo - s.ddFrom <= 1 ? `trade ${s.ddTo}` : `trades ${s.ddFrom + 1} to ${s.ddTo}`) + (s.ddRecover != null ? `, recovered at trade ${s.ddRecover}` : ', not recovered yet') : 'no drawdown');
  const sessOf = id => (S.bsess || []).find(x => x.id === id) || null;
  const accOf = id => (S.baccs || []).find(a => a.id === id) || null;
  const stOf = tr => C.btStats(tr.map(x => x.r));
  const sEnd = x => x.to || x.deadline || '';

  /* Every trade with its effective session, account and pair. Trades made in the old "test" layout inherit those from their test. */
  let memo = null;
  function allTr() {
    if (memo && memo.a === S.btrades && memo.b === S.btests) return memo.v;
    const tm = new Map((S.btests || []).map(t => [t.id, t]));
    const v = (S.btrades || []).map(x => {
      const t = x.testId ? tm.get(x.testId) : null;
      return Object.assign({}, x, { sid: x.sessionId !== undefined ? x.sessionId : (t && t.sessionId) || '', aid: x.accountId !== undefined ? x.accountId : (t && t.accountId) || '', pair: x.symbol || (t && t.symbol) || '' });
    }).sort((a, b) => key(a) - key(b) || (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id)));
    memo = { a: S.btrades, b: S.btests, v };
    return v;
  }
  const sessTr = id => allTr().filter(x => x.sid === id);
  const accTr = id => allTr().filter(x => x.aid === id);
  const freeTr = () => allTr().filter(x => !sessOf(x.sid));
  const scopeTr = () => (S.btSess ? sessTr(S.btSess) : S.btPage === 'free' ? freeTr() : allTr());

  /* ----- shared blocks ----- */
  const ribbon = () => '<div class="btribbon"><b>Backtest</b> Simulated trades, separate from live.</div>';
  const big = (lb, v, sb, cls) => `<div class="stat"><span class="lb">${lb}</span><span class="v num ${cls || ''}">${v}</span><span class="sub">${esc(sb)}</span></div>`;
  const head = (s, kicker) => `<section class="verdict ${VCLS[s.verdict]}"><div class="kicker">${esc(kicker)}</div><h1>${VWORD[s.verdict]}</h1><div class="mut">${s.n} trade${s.n === 1 ? '' : 's'}${s.n < s.min ? `, ${s.min} needed for a verdict` : ''}</div></section>`;
  const trio = s => '<section class="trio">' + big('Expectancy', s.n ? rr(s.exp) : '—', 'R per trade', sgn(s.exp)) + big('Profit factor', pfFmt(s.pf), 'win / loss', s.pf == null ? '' : s.pf >= 1.3 ? 'pos' : s.pf < 1 ? 'neg' : '') + big('Max drawdown', s.n ? (s.maxDD >= 0.05 ? '−' : '') + s.maxDD.toFixed(1) + 'R' : '—', s.n ? ddText(s) : 'peak to trough', s.n && s.maxDD >= 10 ? 'warn' : '') + '</section>';
  const back = (to, label, btns) => `<div class="bthead"><button class="btn ghost sm" data-act="bt-go" data-to="${to}">&larr; ${label}</button><div class="btbtns">${btns || ''}</div></div>`;
  const chartCard = (s, id) => (s.n >= 2 ? `<section class="card chartcard"><div class="chart" id="${id}"></div></section>` : '');

  function groupRows(trades, keyFn, order) {
    const m = new Map();
    trades.forEach(t => { const k = keyFn(t); if (k == null) return; if (!m.has(k)) m.set(k, []); m.get(k).push(t.r); });
    const keys = order ? order.filter(k => m.has(k)) : [...m.keys()].sort();
    return keys.map(k => { const rs = m.get(k), s = C.btStats(rs); return { k, n: rs.length, wr: s.wr, exp: s.exp, tot: s.total }; });
  }
  function table(title, rows) {
    if (rows.length < 1) return '';
    return `<h3 class="sh">${esc(title)}</h3><div class="tblw"><table><thead><tr><th class="nosort">${esc(title.replace('By ', ''))}</th><th class="nosort">Trades</th><th class="nosort">Win rate</th><th class="nosort">Expectancy</th><th class="nosort">Total</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.k)}</td><td class="num">${r.n}</td><td class="num">${r.wr == null ? '—' : r.wr.toFixed(0) + '%'}</td><td class="num ${sgn(r.exp)}">${rr(r.exp)}</td><td class="num ${sgn(r.tot)}">${rr(r.tot)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function details(tr, s) {
    let h = `<button class="morebtn" data-act="bt-more" aria-expanded="${!!S.btMore}"><span>Details</span><i></i></button><div class="fold${S.btMore ? ' open' : ''}"><div class="fi">`;
    if (s.n) {
      const tile = (lb, v, sb) => `<div class="tile static"><span class="lb">${lb}</span><span class="v num">${v}</span><span class="sub">${esc(sb || '')}</span></div>`;
      h += `<div class="tiles bt-tiles">${tile('Trades', s.n, `${s.wins} win${s.wins === 1 ? '' : 's'}, ${s.losses} loss${s.losses === 1 ? '' : 'es'}, ${s.be} breakeven`)}${tile('Win rate', s.wr == null ? '—' : s.wr.toFixed(0) + '%', 'breakeven not counted')}${tile('Average win / loss', `${s.avgWin == null ? '—' : rf(s.avgWin)} / ${s.avgLoss == null ? '—' : '−' + s.avgLoss.toFixed(2) + 'R'}`, s.payoff == null ? '' : `payoff ${s.payoff.toFixed(2)}`)}${tile('Total', rr(s.total), '')}${tile('Longest losing streak', s.maxLoss, `longest winning ${s.maxWin}`)}${tile('Likely range of the average', s.sd == null ? '—' : `${rf(s.lo)} to ${rf(s.exp + (s.exp - s.lo))}`, '95% range')}</div>`;
      h += table('By pair', groupRows(tr, x => x.pair || null));
      h += table('By direction', groupRows(tr, x => (x.dir === 'long' ? 'Long' : 'Short'), ['Long', 'Short']));
      h += table('By weekday', groupRows(tr, x => (x.time == null ? null : DOW[(new Date(Date.UTC(...(p => [p.y, p.m - 1, p.d])(C.localParts(x.time, off())))).getUTCDay() + 6) % 7]), DOW));
    } else h += '<div class="mut">Appears after the first trade.</div>';
    return h + '</div></div>';
  }
  /* list of trades with a running total, newest first */
  function tradesCard(tr, o) {
    const cum = []; let c0 = 0; tr.forEach(x => { c0 += x.r; cum.push(Math.round(c0 * 1e4) / 1e4); });
    const idx = tr.map((x, i) => i).reverse(), shown = S.btAll ? idx : idx.slice(0, SHOW);
    let h = `<section class="card"><div class="hd"><h2>${esc(o.title)} <span class="mut">${tr.length}</span></h2><div class="btbtns">${o.btns || ''}<button class="btn primary sm" data-act="bt-add"${o.data || ''}>Add trade</button></div></div>`;
    if (!tr.length) return h + '<div class="empty"><b>No trades</b></div></section>';
    h += '<div class="tblw"><table class="bt-tbl"><thead><tr><th class="nosort">Date</th><th class="nosort">Pair</th><th class="nosort">Side</th><th class="nosort r">R</th><th class="nosort r">Total</th></tr></thead><tbody>';
    shown.forEach(i => {
      const x = tr[i], tag = o.tags ? [o.tags !== 'acc' && sessOf(x.sid) ? sessOf(x.sid).name : '', o.tags !== 'sess' && accOf(x.aid) ? accOf(x.aid).name : ''].filter(Boolean).join(' · ') : '';
      h += `<tr data-act="bt-edit-trade" data-id="${esc(x.id)}" tabindex="0"><td class="nw">${x.time != null ? esc(dayFmt(x.time)) : '<span class="mut">No date</span>'}</td><td>${esc(x.pair || '—')}${tag ? `<div class="mut">${esc(tag)}</div>` : ''}</td><td><span class="dir ${x.dir}">${x.dir === 'long' ? 'Long' : 'Short'}</span></td><td class="num r ${sgn(x.r)}">${rf(x.r)}</td><td class="num r ${sgn(cum[i])}">${rf(cum[i])}</td></tr>`;
    });
    h += '</tbody></table></div>';
    if (tr.length > SHOW) h += `<div style="margin-top:10px"><button class="btn sm" data-act="bt-showall">${S.btAll ? 'Show latest ' + SHOW : 'Show all ' + tr.length}</button></div>`;
    return h + '</section>';
  }
  A['bt-more'] = () => { S.btMore = !S.btMore; const f = document.querySelector('.fold'), b = document.querySelector('.morebtn'); if (f && b) { f.classList.toggle('open', S.btMore); b.setAttribute('aria-expanded', String(S.btMore)); } };
  A['bt-showall'] = () => { S.btAll = !S.btAll; TJ.render(); };
  A['bt-go'] = el => { const t = el.dataset.to; location.hash = t === 'main' ? 'bt' : 'bt/' + t; };

  /* ----- main page: header with all results, two folders, the loose trades ----- */
  function listView() {
    const all = allTr(), s = stOf(all), free = freeTr();
    const ns = (S.bsess || []).filter(x => !x.archived).length, na = (S.baccs || []).filter(x => !x.archived).length;
    let h = ribbon() + head(s, 'All backtest trades') + trio(s);
    h += `<div class="bt2"><button class="btc s" data-act="bt-go" data-to="sessions"><span class="nm">Sessions</span><span class="v num">${ns}</span></button><button class="btc a" data-act="bt-go" data-to="accounts"><span class="nm">Accounts</span><span class="v num">${na}</span></button></div>`;
    h += tradesCard(free, { title: 'Trades', tags: true, btns: `<button class="btn sm" data-act="bt-go" data-to="free">Analytics</button><button class="btn sm" data-act="bt-import">Import</button><button class="btn sm" data-act="bt-export">Export</button>` });
    return h;
  }
  function freeView() {
    const tr = freeTr(), s = stOf(tr);
    return ribbon() + back('main', 'Backtest') + head(s, 'Trades outside sessions') + trio(s) + chartCard(s, 'btchart') + details(tr, s);
  }

  /* ----- compare chart: curves by trade number, the deepest drawdown of each in red ----- */
  const PAL = ['#7c3aed', '#0d9488', '#d97706', '#db2777', '#2563eb', '#65a30d'];
  function niceStep(range) { const raw = range / 5, p = Math.pow(10, Math.floor(Math.log10(raw || 1))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function compareChart(items) {
    const st = items.map(x => x.st);
    const W = 860, H = 320, L = 46, R = 18, T = 16, B = 42, maxN = Math.max(1, ...st.map(x => x.n));
    let lo = 0, hi = 0; st.forEach(x => x.curve.forEach(v => { lo = Math.min(lo, v); hi = Math.max(hi, v); }));
    if (hi - lo < 1) hi = lo + 1;
    const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
    const X = i => L + (i / maxN) * (W - L - R), Y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const step = niceStep(hi - lo);
    let g = '';
    for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="${Math.abs(v) < 1e-9 ? 'g0' : 'g'}"/><text x="${L - 6}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end" class="ax">${(+v.toFixed(2))}R</text>`;
    const xs = Math.max(1, Math.round(maxN / 5));
    for (let i = 0; i <= maxN; i += xs) g += `<text x="${X(i).toFixed(1)}" y="${H - 20}" text-anchor="middle" class="ax">${i}</text>`;
    g += `<text x="${(L + W - R) / 2}" y="${H - 2}" text-anchor="middle" class="ax">trade number</text>`;
    let lines = '', marks = '';
    st.forEach((x, k) => {
      lines += `<polyline points="${x.curve.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="${PAL[k]}" stroke-width="2" stroke-linejoin="round"/>`;
      if (x.maxDD > 0) {
        const seg = x.curve.slice(x.ddFrom, x.ddTo + 1).map((v, i) => `${X(x.ddFrom + i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
        marks += `<polyline points="${seg}" fill="none" stroke="var(--bad)" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".45"/><circle cx="${X(x.ddTo).toFixed(1)}" cy="${Y(x.curve[x.ddTo]).toFixed(1)}" r="4" fill="var(--bad)"/><text x="${Math.min(W - R - 4, X(x.ddTo) + 8).toFixed(1)}" y="${(Y(x.curve[x.ddTo]) + 14).toFixed(1)}" class="dd">−${x.maxDD.toFixed(1)}R</text>`;
      }
    });
    return `<div class="cmpchart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Comparison of curves in R. The deepest drawdown of each is marked in red.">${g}${lines}${marks}</svg></div>`;
  }
  function liveStats() {
    const rs = (S.all || []).filter(x => x.t.status === 'closed' && x.c.R != null && isFinite(x.c.R)).sort((a, b) => a.t.exitTime - b.t.exitTime).map(x => x.c.R);
    return C.btStats(rs);
  }
  function compareHtml(items) {
    let h = `<section class="card"><div class="hd"><h2>Compare</h2><label class="mut" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-act="bt-live-toggle"${S.btLive ? ' checked' : ''}> With live trades</label></div>`;
    if (items.length < 2) return h + '<div class="mut">Two sessions, or one with live trades.</div></section>';
    h += compareChart(items) + `<div class="legend">${items.map((x, k) => `<span><i class="sw" style="background:${PAL[k]}"></i>${esc(x.name)}</span>`).join('')}<span class="mut"><i class="sw bad"></i>deepest drawdown</span></div>`;
    h += '<div class="tblw"><table class="bt-tbl"><thead><tr><th class="nosort">Session</th><th class="nosort">Trades</th><th class="nosort">Total</th><th class="nosort">Expectancy</th><th class="nosort">PF</th><th class="nosort">Max drawdown</th><th class="nosort">Where</th></tr></thead><tbody>';
    items.forEach((r, k) => { const x = r.st; h += `<tr${r.id ? ` data-act="bt-sess-open" data-id="${esc(r.id)}" tabindex="0"` : ''}><td><i class="sw" style="background:${PAL[k]}"></i> <b>${esc(r.name)}</b></td><td class="num">${x.n}</td><td class="num ${sgn(x.total)}">${x.n ? rr(x.total) : '—'}</td><td class="num ${sgn(x.exp)}">${x.n ? rr(x.exp) : '—'}</td><td class="num">${pfFmt(x.pf)}</td><td class="num">${x.n ? (x.maxDD >= 0.05 ? '−' : '') + x.maxDD.toFixed(1) + 'R' : '—'}</td><td class="mut">${x.n ? esc(ddText(x)) : '—'}</td></tr>`; });
    return h + '</tbody></table></div></section>';
  }
  A['bt-live-toggle'] = () => { S.btLive = !S.btLive; TJ.render(); };

  /* ----- sessions ----- */
  function sessionsView() {
    const list = (S.bsess || []).slice().sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
    const card = x => { const s = stOf(sessTr(x.id)), per = [x.from ? shortDay(x.from) : '', sEnd(x) ? shortDay(sEnd(x)) : ''].filter(Boolean).join(' – ');
      return `<button class="sc ses${x.archived ? ' arch' : ''}" data-act="bt-sess-open" data-id="${esc(x.id)}"><span class="nm">${esc(x.name)}${x.archived ? ' <span class="pill">Archived</span>' : ''}</span><span class="v num ${sgn(s.exp)}">${s.n ? rr(s.exp) : '—'}</span><span class="mut">${s.n} trades · ${VWORD[s.verdict]}</span>${per ? `<span class="mut">${esc(per)}</span>` : ''}</button>`; };
    let h = ribbon() + back('main', 'Backtest', '<button class="btn primary sm" data-act="bt-sess-new">New session</button>');
    h += `<section class="card"><div class="hd"><h2>Sessions <span class="mut">${list.length}</span></h2></div>`;
    h += list.length ? `<div class="sgrid">${list.map(card).join('')}</div>` : '<div class="empty"><b>No sessions</b></div>';
    h += '</section>';
    const items = list.filter(x => !x.archived).map(x => ({ id: x.id, name: x.name, st: stOf(sessTr(x.id)) })).filter(x => x.st.n);
    if (S.btLive) { const ls = liveStats(); if (ls.n) items.push({ id: '', name: 'Live trading', st: ls }); }
    S._btCmp = items.slice(0, PAL.length);
    if (list.length) h += compareHtml(S._btCmp);
    return h;
  }
  A['bt-sess-open'] = el => { location.hash = 'bt/s/' + el.dataset.id; };
  A['bt-sess-archive'] = el => { const x = S.docs.get(el.dataset.id); if (x) TJ.put(Object.assign({}, x, { archived: !x.archived })); };
  const daysLeft = d => { const ms = dayToMs(d); return ms == null ? null : Math.ceil((ms - Date.now()) / 86400000); };
  function sessView() {
    const ss = sessOf(S.btSess);
    if (!ss) return ribbon() + back('sessions', 'Sessions') + '<section class="card"><div class="empty"><b>This session was not found</b>It may have been deleted on another device.</div></section>';
    const tr = sessTr(ss.id), s = stOf(tr);
    const per = [ss.from ? shortDay(ss.from) : '', sEnd(ss) ? shortDay(sEnd(ss)) : ''].filter(Boolean).join(' – ');
    const cond = [per ? ['Period', per] : null, ss.assets ? ['Assets', ss.assets] : null, ss.tfs ? ['Timeframes', ss.tfs] : null, ss.riskPct != null ? ['Risk', +ss.riskPct.toFixed(4) + '%'] : null].filter(Boolean);
    let h = ribbon() + back('sessions', 'Sessions', `<button class="btn sm" data-act="bt-sess-edit" data-id="${esc(ss.id)}">Edit</button><button class="btn sm" data-act="bt-sess-archive" data-id="${esc(ss.id)}">${ss.archived ? 'Restore' : 'Archive'}</button>`);
    h += head(s, ss.name + (ss.archived ? ' (archived)' : ''));
    if (cond.length) h += `<div class="condrow">${cond.map(([k, v]) => `<span><i>${esc(k)}</i> ${esc(v)}</span>`).join('')}</div>`;
    const bars = [];
    if (ss.targetR != null) { const p = Math.max(0, s.total) / ss.targetR * 100; bars.push(`<div class="cb"><div class="cbh"><span>Target</span><b class="num">${rr(s.total)} of +${ss.targetR}R</b></div><div class="prog"><i style="width:${Math.min(100, p).toFixed(0)}%"></i></div></div>`); }
    if (ss.maxDDR != null) { const p = s.maxDD / ss.maxDDR * 100; bars.push(`<div class="cb"><div class="cbh"><span>Drawdown limit</span><b class="num ${p >= 100 ? 'neg' : ''}">${s.maxDD >= 0.05 ? "−" : ""}${s.maxDD.toFixed(1)}R of −${ss.maxDDR}R</b></div><div class="prog ${p >= 100 ? 'bad' : p >= 70 ? 'warn' : ''}"><i style="width:${Math.min(100, p).toFixed(0)}%"></i></div>${p >= 100 ? '<div class="neg">Limit exceeded.</div>' : ''}</div>`); }
    if (sEnd(ss)) { const d = daysLeft(sEnd(ss)), st0 = ss.from ? daysLeft(ss.from) : null; bars.push(`<div class="cb"><div class="cbh"><span>End</span><b class="num ${d != null && d < 0 ? 'neg' : ''}">${d == null ? '' : d < 0 ? 'ended ' + (-d) + ' d ago' : d === 0 ? 'today' : d + ' days left'}${st0 != null && st0 > 0 ? ', starts in ' + st0 + ' d' : ''}</b></div></div>`); }
    if (bars.length) h += `<section class="card cbs">${bars.join('')}</section>`;
    h += trio(s) + chartCard(s, 'btchart');
    h += tradesCard(tr, { title: 'Trades', tags: 'acc', data: ` data-sess="${esc(ss.id)}"`, btns: `<button class="btn sm" data-act="bt-import" data-sess="${esc(ss.id)}">Import</button><button class="btn sm" data-act="bt-export" data-sess="${esc(ss.id)}">Export</button>` });
    return h + details(tr, s);
  }
  async function relink(field, id, to) {
    const docs = allTr().filter(x => (field === 'sessionId' ? x.sid : x.aid) === id).map(x => S.docs.get(x.id)).filter(Boolean);
    const prev = docs.map(d => Object.assign({}, d));
    for (const d of docs) await TJ.put(Object.assign({}, d, { [field]: to }));
    return prev;
  }
  function sessForm(x) {
    if (!TJ.loadedGuard()) return;
    const d = x || { name: '', assets: '', tfs: '', notes: '' };
    const nv = v => (v == null ? '' : esc(String(v)));
    const m = TJ.modal(`<div class="mh"><h2>${x ? 'Edit session' : 'New session'}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="form f6"><div class="field full"><label for="bs-name">Name</label><input id="bs-name" maxlength="80" autocomplete="off" value="${esc(d.name)}" placeholder="GER40 and GBP, Long check, Trend"></div>
      <div class="field c3"><label for="bs-from">Start</label><input id="bs-from" type="date" value="${esc(d.from || '')}"></div>
      <div class="field c3"><label for="bs-to">End</label><input id="bs-to" type="date" value="${esc(sEnd(d))}"></div>
      <div class="field c3"><label for="bs-assets">Assets</label><input id="bs-assets" maxlength="200" autocomplete="off" value="${esc(d.assets || '')}" placeholder="GER40, GBPUSD"></div>
      <div class="field c3"><label for="bs-tfs">Timeframes</label><input id="bs-tfs" maxlength="100" autocomplete="off" value="${esc(d.tfs || '')}" placeholder="M15, H1"></div>
      <div class="field c2"><label for="bs-risk">Risk, %</label><input id="bs-risk" class="num" inputmode="decimal" autocomplete="off" value="${nv(d.riskPct)}" placeholder="1"></div>
      <div class="field c2"><label for="bs-dd">Drawdown, R</label><input id="bs-dd" class="num" inputmode="decimal" autocomplete="off" value="${nv(d.maxDDR)}" placeholder="10"></div>
      <div class="field c2"><label for="bs-tg">Target, R</label><input id="bs-tg" class="num" inputmode="decimal" autocomplete="off" value="${nv(d.targetR)}" placeholder="20"></div>
      <div class="field full"><label for="bs-notes">Notes</label><input id="bs-notes" maxlength="1000" autocomplete="off" value="${esc(d.notes || '')}"></div>
      <div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div class="mf">${x ? '<button class="btn danger" id="bs-del">Delete</button>' : ''}<span class="grow"></span><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="bs-save">${x ? 'Save' : 'Create'}</button></div>`);
    const g = id => m.el.querySelector('#' + id), err = t => { const b = g('f-err'); b.textContent = t; b.classList.toggle('hide', !t); };
    m.el.addEventListener('input', () => { m.dirty = true; err(''); });
    m.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); g('bs-save').click(); } });
    if (x) g('bs-del').addEventListener('click', async () => {
      const n = sessTr(x.id).length;
      if (!(await TJ.confirm({ title: 'Delete this session?', text: `The session is deleted. Its ${n} trade${n === 1 ? '' : 's'} stay in the list without a session. You can undo for a few seconds.`, ok: 'Delete', danger: true }))) return;
      m.close(); location.hash = 'bt/sessions';
      const prev = await relink('sessionId', x.id, '');
      const removed = await TJ.del([x.id]);
      toast('Session deleted', async () => { await TJ.restore(removed); for (const p of prev) await TJ.put(p); });
    });
    g('bs-save').addEventListener('click', async () => {
      if (m._busy) return;
      const name = g('bs-name').value.trim(), opt = (id, lo, hi, lb) => { const v = g(id).value.trim(); if (v === '') return { v: undefined }; const n = num(v); return n == null || n < lo || n > hi ? { e: lb + ' must be a number from ' + lo + ' to ' + hi + '.' } : { v: n }; };
      const rk = opt('bs-risk', 0.01, 100, 'Risk'), dd = opt('bs-dd', 0.01, 1e6, 'Drawdown'), tg = opt('bs-tg', 0.01, 1e6, 'Target');
      if (!name) return err('Enter a name.');
      if ((S.bsess || []).some(y => y.id !== (x && x.id) && y.name.toLowerCase() === name.toLowerCase())) return err('A session with this name already exists.');
      const bad = rk.e || dd.e || tg.e; if (bad) return err(bad);
      const from = g('bs-from').value, to = g('bs-to').value;
      if (from && dayToMs(from) == null) return err('The start date is not valid.');
      if (to && dayToMs(to) == null) return err('The end date is not valid.');
      if (from && to && from > to) return err('The end must not be before the start.');
      let base = x; if (x) { base = S.docs.get(x.id); if (!base) return err('This session was deleted on another device.'); }
      m._busy = true;
      const doc = Object.assign({}, base || {}, { kind: 'bsess', id: x ? x.id : TJ.uid8('bs_'), name: name.slice(0, 80), assets: g('bs-assets').value.trim().slice(0, 200), tfs: g('bs-tfs').value.trim().slice(0, 100), from, to, deadline: '', notes: g('bs-notes').value.slice(0, 1000), archived: x ? !!base.archived : false, createdAt: x ? base.createdAt : Date.now() });
      ['riskPct', 'maxDDR', 'targetR'].forEach((k, i) => { const v = [rk, dd, tg][i].v; if (v === undefined) delete doc[k]; else doc[k] = Math.round(v * 1e4) / 1e4; });
      const ok = await TJ.put(doc);
      m._busy = false;
      if (ok) { m.close(); if (!x) location.hash = 'bt/s/' + doc.id; }
    });
    g('bs-name').focus();
  }
  A['bt-sess-new'] = () => sessForm(null);
  A['bt-sess-edit'] = el => { const x = sessOf(el.dataset.id); if (x) sessForm(x); };

  /* ----- virtual accounts ----- */
  function accStats(a) {
    const tr = accTr(a.id), rm = a.startBalance * a.riskPct / 100;
    const pts = [{ time: tr[0] ? key(tr[0]) : Date.now(), v: a.startBalance }];
    let b = a.startBalance, peak = b, dd = 0, ddPct = 0;
    tr.forEach(e => { b += e.r * rm; b = Math.round(b * 100) / 100; pts.push({ time: key(e), v: b }); peak = Math.max(peak, b); dd = Math.max(dd, peak - b); ddPct = Math.max(ddPct, peak > 0 ? (peak - b) / peak * 100 : 0); });
    return { tr, n: tr.length, bal: b, ret: (b - a.startBalance) / a.startBalance * 100, dd, ddPct, pts, rm, st: stOf(tr) };
  }
  function accountsView() {
    const list = (S.baccs || []).slice().sort((a, b) => (a.archived ? 1 : 0) - (b.archived ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
    const card = a => { const k = accStats(a); return `<button class="sc acc${a.archived ? ' arch' : ''}" data-act="bt-acc-open" data-id="${esc(a.id)}"><span class="nm">${esc(a.name)}${a.archived ? ' <span class="pill">Archived</span>' : ''}</span><span class="v num">${money(k.bal, a.currency || 'USD', false)}</span><span class="mut num ${sgn(k.ret)}">${k.ret >= 0 ? '+' : '−'}${Math.abs(k.ret).toFixed(1)}% · DD ${k.ddPct >= 0.05 ? '−' : ''}${k.ddPct.toFixed(1)}%</span><span class="mut">${k.n} trades · ${k.n ? rr(k.st.exp) + ' avg' : '—'}</span></button>`; };
    let h = ribbon() + back('main', 'Backtest', '<button class="btn primary sm" data-act="bt-acc-new">New account</button>');
    h += `<section class="card"><div class="hd"><h2>Accounts <span class="mut">${list.length}</span></h2></div>`;
    h += list.length ? `<div class="sgrid">${list.map(card).join('')}</div>` : '<div class="empty"><b>No accounts</b></div>';
    return h + '</section>';
  }
  A['bt-acc-open'] = el => { location.hash = 'bt/a/' + el.dataset.id; };
  A['bt-acc-archive'] = el => { const a = S.docs.get(el.dataset.id); if (a) TJ.put(Object.assign({}, a, { archived: !a.archived })); };
  function accView() {
    const a = accOf(S.btAcc);
    if (!a) return ribbon() + back('accounts', 'Accounts') + '<section class="card"><div class="empty"><b>This account was not found</b>It may have been deleted on another device.</div></section>';
    const k = accStats(a), c = a.currency || 'USD';
    let h = ribbon() + back('accounts', 'Accounts', `<button class="btn sm" data-act="bt-acc-edit" data-id="${esc(a.id)}">Edit</button><button class="btn sm" data-act="bt-acc-archive" data-id="${esc(a.id)}">${a.archived ? 'Restore' : 'Archive'}</button>`);
    h += `<section class="trio">${big('Balance', money(k.bal, c, false), `from ${money(a.startBalance, c, false)}`, sgn(k.bal - a.startBalance))}${big('Return', `${k.ret >= 0 ? '+' : '−'}${Math.abs(k.ret).toFixed(1)}%`, money(k.bal - a.startBalance, c), sgn(k.ret))}${big('Max drawdown', k.n ? `−${k.ddPct.toFixed(1)}%` : '—', k.n ? money(k.dd, c, false) : 'peak to trough', k.ddPct >= 10 ? 'warn' : '')}</section>`;
    h += `<div class="condrow"><span><i>Account</i> ${esc(a.name)}${a.archived ? ' (archived)' : ''}</span><span><i>Risk</i> ${+a.riskPct.toFixed(4)}% = ${money(k.rm, c, false)}</span><span><i>Expectancy</i> ${k.n ? rr(k.st.exp) : '—'}</span><span><i>Win rate</i> ${k.st.wr == null ? '—' : k.st.wr.toFixed(0) + '%'}</span></div>`;
    h += k.pts.length >= 2 ? '<section class="card chartcard"><div class="chart" id="btacc"></div></section>' : '';
    return h + tradesCard(k.tr, { title: 'Trades', tags: 'sess', data: ` data-acc="${esc(a.id)}"` });
  }
  function accForm(a) {
    if (!TJ.loadedGuard()) return;
    const d = a || { name: '', startBalance: 10000, riskPct: 1, currency: 'USD' };
    const sel = (v, c) => `<option value="${esc(v)}"${c ? ' selected' : ''}>${esc(v)}</option>`;
    const m = TJ.modal(`<div class="mh"><h2>${a ? 'Edit account' : 'New account'}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="form f6"><div class="field full"><label for="ba-name">Name</label><input id="ba-name" maxlength="80" autocomplete="off" value="${esc(d.name)}" placeholder="Challenge 100k"></div>
      <div class="field c2"><label for="ba-bal">Balance</label><input id="ba-bal" class="num" inputmode="decimal" autocomplete="off" value="${esc(String(d.startBalance))}"></div>
      <div class="field c2"><label for="ba-risk">Risk, %</label><input id="ba-risk" class="num" inputmode="decimal" autocomplete="off" value="${esc(String(d.riskPct))}"></div>
      <div class="field c2"><label for="ba-cur">Currency</label><select id="ba-cur">${C.CURRENCIES.map(x => sel(x, x === (d.currency || 'USD'))).join('')}</select></div>
      <div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div class="mf">${a ? '<button class="btn danger" id="ba-del">Delete</button>' : ''}<span class="grow"></span><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="ba-save">${a ? 'Save' : 'Create'}</button></div>`);
    const g = id => m.el.querySelector('#' + id), err = x => { const b = g('f-err'); b.textContent = x; b.classList.toggle('hide', !x); };
    m.el.addEventListener('input', () => { m.dirty = true; err(''); });
    m.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); g('ba-save').click(); } });
    if (a) g('ba-del').addEventListener('click', async () => {
      const n = accTr(a.id).length;
      if (!(await TJ.confirm({ title: 'Delete this account?', text: `The account is deleted. Its ${n} trade${n === 1 ? '' : 's'} stay, measured in R only. You can undo for a few seconds.`, ok: 'Delete', danger: true }))) return;
      m.close(); location.hash = 'bt/accounts';
      const prev = await relink('accountId', a.id, '');
      const removed = await TJ.del([a.id]);
      toast('Account deleted', async () => { await TJ.restore(removed); for (const p of prev) await TJ.put(p); });
    });
    g('ba-save').addEventListener('click', async () => {
      if (m._busy) return;
      const name = g('ba-name').value.trim(), bal = num(g('ba-bal').value), risk = num(g('ba-risk').value);
      if (!name) return err('Enter a name.');
      if ((S.baccs || []).some(x => x.id !== (a && a.id) && x.name.toLowerCase() === name.toLowerCase())) return err('An account with this name already exists.');
      if (bal == null || bal <= 0 || bal > 1e12) return err('Balance must be above zero.');
      if (risk == null || risk < 0.01 || risk > 100) return err('Risk must be between 0.01 and 100 percent.');
      let base = a;
      if (a) { base = S.docs.get(a.id); if (!base) return err('This account was deleted on another device.'); }
      m._busy = true;
      const doc = Object.assign({}, base || {}, { kind: 'bacc', id: a ? a.id : TJ.uid8('ba_'), name: name.slice(0, 80), startBalance: bal, riskPct: Math.round(risk * 1e4) / 1e4, currency: g('ba-cur').value, archived: a ? !!base.archived : false, createdAt: a ? base.createdAt : Date.now() });
      const ok = await TJ.put(doc);
      m._busy = false;
      if (ok) { m.close(); if (!a) location.hash = 'bt/a/' + doc.id; }
    });
    g('ba-name').focus();
  }
  A['bt-acc-new'] = () => accForm(null);
  A['bt-acc-edit'] = el => { const a = accOf(el.dataset.id); if (a) accForm(a); };

  /* ----- routing and charts ----- */
  TJ.VIEWS.bt = () => (S.btSess ? sessView() : S.btAcc ? accView() : S.btPage === 'sessions' ? sessionsView() : S.btPage === 'accounts' ? accountsView() : S.btPage === 'free' ? freeView() : listView());
  const prevAfter = TJ.afterRender;
  TJ.afterRender = function () {
    if (prevAfter) prevAfter();
    if (S.route !== 'bt') return;
    if (S.btAcc) {
      const a = accOf(S.btAcc), hostA = document.getElementById('btacc');
      if (!a || !hostA) return;
      const k = accStats(a);
      if (k.pts.length < 2) return;
      TJ.drawLines(hostA, { id: 'bta', fit: true, label: 'Simulated balance, ' + a.name, series: [{ name: 'Balance', vals: k.pts.map(p => p.v), color: 'var(--acc)' }], times: k.pts.map(p => p.time), fmt: v => money(v, a.currency || 'USD', false), tick: v => (Math.abs(v) >= 1000 ? (v / 1000).toFixed(Math.abs(v) % 1000 === 0 ? 0 : 1) + 'k' : v.toFixed(0)) });
      return;
    }
    const host = document.getElementById('btchart');
    if (!host) return;
    const tr = scopeTr(), s = stOf(tr), pts = s.curve;
    if (tr.length < 2) return;
    let pk = 0; const peaks = pts.map(v => (pk = Math.max(pk, v)));
    TJ.drawLines(host, { id: 'btc', label: 'Simulated results in R', series: [{ name: 'R', vals: pts, color: 'var(--acc)' }], shade: { peak: peaks, vals: pts }, times: pts.map((_, i) => (i === 0 ? key(tr[0]) : key(tr[i - 1]))), fmt: v => rf(v), tick: (v, step) => v.toFixed(step < 1 ? 1 : 0) + 'R' });
  };

  /* ----- trade form ----- */
  let lastSym = '', lastDir = 'long', lastDay = '';
  function tradeForm(tr, preset) {
    if (!TJ.loadedGuard()) return;
    preset = preset || {};
    if (!tr && (S.btrades || []).length >= MAX_TRADES) { toast('The maximum is ' + MAX_TRADES + ' simulated trades.'); return; }
    const eff = tr ? allTr().find(x => x.id === tr.id) || {} : {};
    const a = tr ? Object.assign({}, tr, { pair: eff.pair, sid: eff.sid, aid: eff.aid }) : { dir: lastDir, r: '', time: dayToMs(lastDay || dayStr(Date.now())), pair: lastSym, note: '', sid: preset.sid || '', aid: preset.aid || '' };
    const sesList = (S.bsess || []).filter(x => !x.archived || x.id === a.sid), accList = (S.baccs || []).filter(x => !x.archived || x.id === a.aid);
    const opt = (v, l, c) => `<option value="${esc(v)}"${c ? ' selected' : ''}>${esc(l)}</option>`;
    const chips = [[-1, '-1R'], [0, 'BE'], [1, '+1R'], [2, '+2R'], [3, '+3R']];
    const links = (sesList.length || accList.length)
      ? `${sesList.length ? `<div class="field ${accList.length ? 'c3' : 'full'}"><label for="bt-sess">Session</label><select id="bt-sess">${opt('', 'None', !sessOf(a.sid))}${sesList.map(x => opt(x.id, x.name, x.id === a.sid)).join('')}</select></div>` : ''}${accList.length ? `<div class="field ${sesList.length ? 'c3' : 'full'}"><label for="bt-acc">Account</label><select id="bt-acc">${opt('', 'None', !accOf(a.aid))}${accList.map(x => opt(x.id, x.name, x.id === a.aid)).join('')}</select></div>` : ''}` : '';
    const m = TJ.modal(`<div class="mh"><h2>${tr ? 'Edit trade' : 'New trade'}</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
      <div class="form f6"><div class="field full"><div class="lb">Direction</div><div class="seg" id="bt-dir" role="group"><button type="button" data-d="long" aria-pressed="${a.dir === 'long'}">Long</button><button type="button" data-d="short" aria-pressed="${a.dir === 'short'}">Short</button></div></div>
      <div class="field full"><label for="bt-r">Result in R</label><div class="chips" id="bt-chips">${chips.map(([v, l]) => `<button type="button" class="chip" data-r="${v}">${l}</button>`).join('')}</div><input id="bt-r" class="num" inputmode="decimal" autocomplete="off" value="${a.r === '' ? '' : esc(String(a.r))}" placeholder="2.4 or -1"></div>
      <div class="field c3"><label for="bt-sym">Pair</label><input id="bt-sym" maxlength="40" autocomplete="off" value="${esc(a.pair || '')}"></div>
      <div class="field c3"><label for="bt-date">Date</label><input id="bt-date" type="date" value="${a.time != null ? dayStr(a.time) : ''}"></div>
      ${links}
      <div class="field full"><label for="bt-note">Note</label><input id="bt-note" maxlength="200" autocomplete="off" value="${esc(a.note || '')}"></div>
      <details class="more full"${tr && tr.entry != null ? ' open' : ''}><summary>Calculate from prices</summary><div class="form f6" style="margin-top:10px"><div class="field c2"><label for="bt-en">Entry</label><input id="bt-en" class="num" inputmode="decimal" autocomplete="off" value="${a.entry != null ? esc(String(a.entry)) : ''}"></div><div class="field c2"><label for="bt-sl">Stop loss</label><input id="bt-sl" class="num" inputmode="decimal" autocomplete="off" value="${a.sl != null ? esc(String(a.sl)) : ''}"></div><div class="field c2"><label for="bt-ex">Exit</label><input id="bt-ex" class="num" inputmode="decimal" autocomplete="off" value="${a.exit != null ? esc(String(a.exit)) : ''}"></div><div class="hint full" id="bt-calc"></div></div></details>
      <div class="errbox full hide" id="f-err" role="alert"></div><div class="hint full saved" id="bt-saved" aria-live="polite"></div></div>
      <div class="mf">${tr ? '<button class="btn danger" id="bt-del">Delete</button>' : ''}<span class="grow"></span>${tr ? '' : '<button class="btn" id="bt-next">Save and next</button>'}<button class="btn primary" id="bt-save">Save</button></div>`);
    const g = id => m.el.querySelector('#' + id), err = x => { const b = g('f-err'); b.textContent = x; b.classList.toggle('hide', !x); };
    let dir = a.dir;
    m.el.addEventListener('input', () => { m.dirty = true; });
    g('bt-dir').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; dir = b.dataset.d; m.el.querySelectorAll('#bt-dir [data-d]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.d === dir))); m.dirty = true; calc(); });
    function calc() {
      const r = C.btR(dir, num(g('bt-en').value), num(g('bt-sl').value), num(g('bt-ex').value));
      g('bt-calc').textContent = r == null ? '' : 'Result: ' + rf(r);
      return r;
    }
    ['bt-en', 'bt-sl', 'bt-ex'].forEach(id => g(id).addEventListener('input', () => { const r = calc(); if (r != null) g('bt-r').value = String(r); }));
    g('bt-chips').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (!b) return; g('bt-r').value = b.dataset.r; m.dirty = true; g('bt-r').focus(); });
    calc();
    function read() {
      const r = num(g('bt-r').value);
      if (r == null || Math.abs(r) > 1000) { err('Enter the result in R, for example 2 or -1.'); return null; }
      const d = g('bt-date').value, time = d ? dayToMs(d) : null;
      if (d && time == null) { err('This date is not valid.'); return null; }
      const en = num(g('bt-en').value), sl = num(g('bt-sl').value), ex = num(g('bt-ex').value);
      if ([en, sl, ex].some(v => v != null && !(v > 0 && v < 1e9))) { err('Prices must be above zero and below 1,000,000,000.'); return null; }
      const o = { dir, r: Math.round(r * 1e4) / 1e4, symbol: g('bt-sym').value.trim().slice(0, 40), note: g('bt-note').value.trim().slice(0, 200), sessionId: g('bt-sess') ? g('bt-sess').value : a.sid || '', accountId: g('bt-acc') ? g('bt-acc').value : a.aid || '' };
      if (time != null) o.time = time;
      if (en != null && sl != null && ex != null && C.btR(dir, en, sl, ex) != null) { o.entry = en; o.sl = sl; o.exit = ex; }
      return o;
    }
    async function save(next) {
      if (m._busy) return;
      const o = read();
      if (!o) return;
      err('');
      let base = null;
      if (tr) { base = S.docs.get(tr.id); if (!base) return err('This trade was deleted on another device.'); }
      m._busy = true;
      const doc = Object.assign({}, base || {}, { kind: 'btrade', id: tr ? tr.id : TJ.uid8('bx_'), createdAt: tr ? base.createdAt : Date.now() }, o);
      if (tr) ['time', 'entry', 'sl', 'exit'].forEach(k => { if (o[k] == null) delete doc[k]; });
      const ok = await TJ.put(doc);
      m._busy = false;
      if (!ok) return;
      lastDir = dir; lastSym = o.symbol; lastDay = g('bt-date').value;
      if (next && !tr) {
        g('bt-saved').textContent = 'Saved ' + rf(o.r) + '.';
        g('bt-r').value = ''; ['bt-en', 'bt-sl', 'bt-ex', 'bt-note'].forEach(id => { g(id).value = ''; }); g('bt-calc').textContent = ''; m.dirty = false; g('bt-r').focus();
      } else m.close();
    }
    g('bt-save').addEventListener('click', () => save(false));
    if (!tr) g('bt-next').addEventListener('click', () => save(true));
    m.el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save(false); } });
    if (tr) g('bt-del').addEventListener('click', async () => {
      if (!(await TJ.confirm({ title: 'Delete this trade?', text: 'You can undo for a few seconds.', ok: 'Delete', danger: true }))) return;
      m.close();
      const removed = await TJ.del([tr.id]);
      toast('Trade deleted', () => TJ.restore(removed));
    });
    g('bt-r').focus();
  }
  A['bt-add'] = el => tradeForm(null, { sid: el.dataset.sess || '', aid: el.dataset.acc || '' });
  A['bt-edit-trade'] = el => { const x = S.docs.get(el.dataset.id); if (x && x.kind === 'btrade') tradeForm(x); };
  const prevNew = A['new-trade'];
  A['new-trade'] = (el, e) => {
    if (S.route !== 'bt') return prevNew && prevNew(el, e);
    tradeForm(null, { sid: S.btSess || '', aid: S.btAcc || '' });
  };

  /* ----- CSV ----- */
  const scopeOf = el => (el && el.dataset && el.dataset.sess ? { sid: el.dataset.sess } : el && el.dataset && el.dataset.acc ? { aid: el.dataset.acc } : {});
  A['bt-export'] = el => {
    const sc = scopeOf(el), name = sc.sid ? (sessOf(sc.sid) || {}).name : sc.aid ? (accOf(sc.aid) || {}).name : 'all';
    const tr = sc.sid ? sessTr(sc.sid) : sc.aid ? accTr(sc.aid) : freeTr();
    const q = TJ.csvCell, rows = tr.map(x => [x.time != null ? dayStr(x.time) : '', q(x.pair, true), x.dir, x.r, x.entry != null ? x.entry : '', x.sl != null ? x.sl : '', x.exit != null ? x.exit : '', q(x.note, true)].join(','));
    TJ.exportModal('Export ' + (sc.sid || sc.aid ? name : 'trades'), ['date,pair,direction,r,entry,sl,exit,note'].concat(rows).join('\n'), 'backtest-' + String(name || 'trades').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 40) + '.csv');
  };
  function parseDate(s) {
    s = String(s || '').trim();
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s), y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(s))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return null;
    return dayToMs(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  function csvToTrades(text, sc) {
    const rows = TJ.parseCsv(text.replace(/^﻿/, ''));
    if (rows.length < 2) return { error: 'No rows found. The first line must name the columns.' };
    const head0 = rows[0].map(h => h.trim().toLowerCase());
    const col = (...names) => { for (const n of names) { const i = head0.indexOf(n); if (i >= 0) return i; } return -1; };
    const iD = col('date', 'time', 'opened'), iS = col('pair', 'symbol', 'asset'), iDir = col('direction', 'dir', 'side', 'type'), iR = col('r', 'result_r', 'result', 'rr'), iE = col('entry'), iSl = col('sl', 'stop', 'stop loss'), iX = col('exit', 'close'), iN = col('note', 'notes', 'comment');
    if (iDir < 0) return { error: 'Column "direction" is missing (long or short).' };
    if (iR < 0 && (iE < 0 || iSl < 0 || iX < 0)) return { error: 'Add a column "r", or the three columns entry, sl and exit.' };
    const unq = v => String(v || '').replace(/^'(?=[=+\-@\t\r])/, '').trim();
    const docs = [], skipped = [];
    rows.slice(1).forEach((r, i) => {
      const g = k => (k < 0 ? '' : (r[k] || '').trim());
      const dv = g(iDir).toLowerCase(), dir = /^(long|buy|l|b)$/.test(dv) ? 'long' : /^(short|sell|s)$/.test(dv) ? 'short' : null;
      if (!dir) { skipped.push(`row ${i + 2}: direction "${dv}"`); return; }
      const en = num(g(iE)), sl = num(g(iSl)), ex = num(g(iX));
      let rv = iR >= 0 ? num(g(iR)) : null;
      const rp = C.btR(dir, en, sl, ex);
      if (rv == null) rv = rp;
      if (rv == null || Math.abs(rv) > 1000) { skipped.push(`row ${i + 2}: no valid result`); return; }
      const d = { kind: 'btrade', id: TJ.uid8('bx_') + i.toString(36), sessionId: sc.sid || '', accountId: sc.aid || '', dir, r: Math.round(rv * 1e4) / 1e4, createdAt: Date.now() + i };
      const tm = g(iD) ? parseDate(g(iD)) : null;
      if (tm != null) d.time = tm;
      const sym = unq(g(iS)).slice(0, 40); if (sym) d.symbol = sym;
      const nt = unq(g(iN)).slice(0, 200); if (nt) d.note = nt;
      if (rp != null) { d.entry = en; d.sl = sl; d.exit = ex; }
      if (!C.validateDoc(d)) { skipped.push(`row ${i + 2}: invalid values`); return; }
      docs.push(d);
    });
    return { docs, skipped };
  }
  A['bt-import'] = el => {
    if (!TJ.loadedGuard()) return;
    const sc = scopeOf(el), where = sc.sid ? 'this session' : sc.aid ? 'this account' : 'the trade list';
    const m = TJ.modal(`<div class="mh"><h2>Import trades</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div>
      <div class="hint">Into ${where}. Columns: date, pair, direction, r, optional entry, sl, exit, note. Up to 2000 rows.</div>
      <div class="form"><div class="field full"><label for="bi-file">CSV file</label><input id="bi-file" type="file" accept=".csv,text/csv,text/plain"></div>
      <div class="field full"><label for="bi-text">Or paste the table</label><textarea id="bi-text" rows="5" placeholder="date,pair,direction,r&#10;2024-03-18,EURUSD,long,2.1"></textarea></div>
      <div class="errbox full hide" id="f-err" role="alert"></div></div>
      <div class="mf"><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" id="bi-go">Import</button></div>`);
    const g = id => m.el.querySelector('#' + id), err = x => { const b = g('f-err'); b.textContent = x; b.classList.toggle('hide', !x); };
    g('bi-file').addEventListener('change', async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 3e6) { err('The file is over 3 MB.'); return; }
      try { g('bi-text').value = await f.text(); err(''); } catch (_) { err('Could not read the file.'); }
    });
    g('bi-go').addEventListener('click', async () => {
      if (m._busy) return;
      const res = csvToTrades(g('bi-text').value, sc);
      if (res.error) return err(res.error);
      if (!res.docs.length) return err('Nothing to import. ' + res.skipped.slice(0, 3).join('; '));
      if (res.docs.length > 2000) return err('Too many rows. Import up to 2000 at a time.');
      if ((S.btrades || []).length + res.docs.length > MAX_TRADES) return err('Up to ' + MAX_TRADES + ' simulated trades in total.');
      const msg = `${res.docs.length} trade${res.docs.length === 1 ? '' : 's'} will be added to ${where}.` + (res.skipped.length ? ` ${res.skipped.length} row${res.skipped.length === 1 ? '' : 's'} skipped: ${res.skipped.slice(0, 3).join('; ')}.` : '');
      if (!(await TJ.confirm({ title: 'Import trades?', text: msg, ok: 'Import' }))) return;
      m._busy = true; g('bi-go').disabled = true;
      let done = 0;
      for (let i = 0; i < res.docs.length; i += 25) {
        const oks = await Promise.all(res.docs.slice(i, i + 25).map(d => TJ.put(d)));
        done += oks.filter(Boolean).length;
        if (oks.some(x => !x)) { m._busy = false; g('bi-go').disabled = false; err(`Stopped: ${done} of ${res.docs.length} saved. Check the connection, then import the rest.`); return; }
      }
      m.close();
      toast(`${done} trades imported`);
    });
  };
  TJ.btTradeForm = tradeForm;
})();
