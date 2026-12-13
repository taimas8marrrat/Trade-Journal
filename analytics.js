/* Trade Journal: Analytics screen (overview, assets, setups, time, errors) and dashboard advice cards. */
(function () {
  'use strict';
  const TJ = window.TJ, C = TJ.C, S = TJ.S, A = TJ.act, $ = TJ.$, esc = TJ.esc;
  const { money, rf, px } = TJ;
  S.atab = 'overview'; S.mode = 'net'; S.gs = {};
  const bmin = () => S.settings.bucketMin;
  const pf = v => (v == null ? '—' : v === Infinity ? '∞' : v.toFixed(2));
  const pct = (v, d) => (v == null ? '—' : v.toFixed(d == null ? 0 : d) + '%');
  const num2 = v => (v == null ? '—' : v.toFixed(2));
  const sgnCls = v => (v > 0 ? 'good' : v < 0 ? 'bad' : '');
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cur = () => TJ.scopeCur();
  const setupLabel = id => TJ.setupName(id);
  let LIST = [];

  const empty = (t, d) => `<div class="empty"><b>${esc(t)}</b>${esc(d || '')}</div>`;
  const sum = (list) => C.summary(list, S.mode);

  /* ---------- generic group table ---------- */
  const COLS = [['label', 'Name'], ['n', 'Trades'], ['wr', 'Win rate'], ['rrFact', 'Avg RR'], ['avgWin', 'Avg win'], ['avgLoss', 'Avg loss'], ['totalR', 'Total R'], ['total', 'Total'], ['expR', 'Expectancy'], ['pf', 'PF']];
  function groupTable(id, groups, o) {
    o = o || {};
    const rows = groups.map(g => ({ g, s: sum(g.list) }));
    const st = S.gs[id] || { k: o.sortK || 'n', d: -1 };
    const val = r => (st.k === 'label' ? r.g.label.toLowerCase() : r.s[st.k] == null ? -Infinity : r.s[st.k]);
    if (!o.keepOrder) rows.sort((a, b) => { const A_ = val(a), B_ = val(b); return (A_ < B_ ? -1 : A_ > B_ ? 1 : 0) * st.d; });
    const c = cur();
    const th = COLS.map(([k, l]) => o.static || o.keepOrder ? `<th class="nosort${k === 'label' ? '' : ' r'}">${k === 'label' ? esc(o.labelName || l) : l}</th>` : `<th class="${k === 'label' ? '' : 'r'}" data-act="gsort" data-t="${id}" data-k="${k}" aria-sort="${st.k === k ? (st.d > 0 ? 'ascending' : 'descending') : 'none'}">${k === 'label' ? esc(o.labelName || l) : l}${st.k === k ? (st.d > 0 ? ' ↑' : ' ↓') : ''}</th>`).join('');
    const body = rows.map(({ g, s }) => {
      const dim = s.n < bmin();
      return `<tr class="${dim ? 'dim' : ''}"${o.click ? ` data-act="${o.click}" data-key="${esc(g.key)}"` : ' style="cursor:default"'}><td><b>${esc(g.label)}</b>${dim ? ' <span class="pill">low data</span>' : ''}</td><td data-l="Trades" class="r num">${s.n}</td><td data-l="Win rate" class="r num">${pct(s.wr)}</td><td data-l="Avg RR" class="r num">${num2(s.rrFact)}</td><td data-l="Avg win" class="r num good">${s.avgWin == null ? '—' : money(s.avgWin, c)}</td><td data-l="Avg loss" class="r num bad">${s.avgLoss == null ? '—' : money(s.avgLoss, c)}</td><td data-l="Total R" class="r num ${sgnCls(s.totalR)}">${rf(s.totalR)}</td><td data-l="Total" class="r num ${sgnCls(s.total)}">${money(s.total, c)}</td><td data-l="Expectancy" class="r num ${sgnCls(s.expR)}">${rf(s.expR)}</td><td data-l="PF" class="r num">${pf(s.pf)}</td></tr>`;
    }).join('');
    const sortBar = o.static || o.keepOrder ? '' : `<div class="gsbar"><label>Sort by <select data-gs="${id}">${COLS.map(([k, l]) => `<option value="${k}"${st.k === k ? ' selected' : ''}>${k === 'label' ? esc(o.labelName || l) : l}</option>`).join('')}</select></label><button type="button" class="btn sm" data-act="gsort" data-t="${id}" data-k="${st.k}" aria-label="Reverse order">${st.d > 0 ? 'Asc ↑' : 'Desc ↓'}</button></div>`;
    return sortBar + `<div class="tblw"><table class="ct"><thead><tr>${th}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  document.addEventListener('change', e => { const el = e.target; if (el.matches && el.matches('select[data-gs]')) { const t = el.dataset.gs, k = el.value; S.gs[t] = { k, d: k === 'label' ? 1 : -1 }; TJ.render(); } });
  A.gsort = el => { const t = el.dataset.t, k = el.dataset.k, st = S.gs[t] || { k: 'n', d: -1 }; S.gs[t] = st.k === k ? { k, d: -st.d } : { k, d: k === 'label' ? 1 : -1 }; TJ.render(); };
  const groupsOf = (map, labelFn) => [...map.entries()].map(([k, list]) => ({ key: String(k), label: labelFn(k), list }));

  /* ---------- heatmap ---------- */
  function heatBg(v, max) {
    if (v == null) return '';
    const a = Math.min(1, Math.abs(v) / max) * 0.55 + 0.08;
    return v >= 0 ? `background:rgba(61,187,134,${a.toFixed(2)})` : `background:rgba(236,106,99,${a.toFixed(2)})`;
  }
  function heatTable(rowLabels, colLabels, cell) {
    let max = 0.5;
    rowLabels.forEach(r => colLabels.forEach(c => { const x = cell(r.key, c.key); if (x && x.exp != null) max = Math.max(max, Math.abs(x.exp)); }));
    return `<div class="tblw"><table class="heat"><thead><tr><th></th>${colLabels.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${rowLabels.map(r => `<tr><td class="rl"><b>${esc(r.label)}</b></td>${colLabels.map(c => {
      const x = cell(r.key, c.key);
      if (!x) return '<td></td>';
      const dim = x.n < bmin();
      return `<td style="${heatBg(x.exp, max)}${dim ? ';opacity:.5' : ''}" title="${x.n} trade${x.n === 1 ? '' : 's'}">${rf(x.exp).replace('R', '')}<small>${x.n}</small></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- tabs ---------- */
  function overview() {
    const s = sum(LIST), c = cur(), tbl = C.periodTable(LIST, S.settings.tzOffset, S.mode);
    const T = (l, v, sub, cls) => `<div class="tile static"><span class="lb"><span>${l}</span></span><span class="v num ${cls || ''}">${v}</span><span class="sub">${sub || ''}</span></div>`;
    let h = '<section><div class="tiles">' +
      T('Trades', s.n, `${s.wins} win${s.wins === 1 ? '' : 's'}, ${s.losses} loss${s.losses === 1 ? '' : 'es'}`) + T('Win rate', pct(s.wr), 'Breakeven trades ignored') +
      T('Expectancy', rf(s.expR), 'Average R per trade', sgnCls(s.expR)) + T('Profit factor', pf(s.pf), 'Gross profit / gross loss') +
      T('Avg RR', `${num2(s.rrPlan)} / ${num2(s.rrFact)}`, 'Plan / actual') + T('Avg win / loss', `${s.avgWin == null ? '—' : money(s.avgWin, c)} / ${s.avgLoss == null ? '—' : money(s.avgLoss, c)}`, `Ratio ${num2(s.ratio)}`) +
      T('Total result', money(s.total, c), rf(s.totalR), sgnCls(s.total)) + T('Avg lot', s.avgLot == null ? '—' : s.avgLot.toFixed(2), 'Per trade') + '</div></section>';
    const row = (k, o) => `<tr style="cursor:default"><td><b>${esc(k)}</b></td><td data-l="Trades" class="r num">${o.n}</td><td data-l="Result" class="r num ${sgnCls(o.v)}">${money(o.v, c)}</td><td data-l="R" class="r num ${sgnCls(o.r)}">${rf(o.r)}</td><td data-l="Avg lot" class="r num">${o.lot.toFixed(2)}</td></tr>`;
    const mname = k => { const [y, m] = k.split('-'); return MON[+m - 1] + ' ' + y; };
    h += `<section class="card"><div class="hd"><h2>Results by month</h2>${tbl.best ? `<span class="mut">Best ${esc(mname(tbl.best.k))} ${money(tbl.best.v, c)} · worst ${esc(mname(tbl.worst.k))} ${money(tbl.worst.v, c)}</span>` : ''}</div>${tbl.months.length ? `<div class="tblw"><table class="ct c4"><thead><tr><th class="nosort">Month</th><th class="nosort r">Trades</th><th class="nosort r">Result</th><th class="nosort r">R</th><th class="nosort r ">Avg lot</th></tr></thead><tbody>${tbl.months.slice().reverse().slice(0, 12).map(o => row(mname(o.k), o)).join('')}</tbody></table></div>` : empty('No closed trades in this view')}</section>`;
    const av = (l, o) => (o ? `<tr style="cursor:default"><td><b>${l}</b></td><td data-l="Periods" class="r num">${o.count}</td><td data-l="Avg result" class="r num ${sgnCls(o.v)}">${money(o.v, c)}</td><td data-l="Avg R" class="r num ${sgnCls(o.r)}">${rf(o.r)}</td><td data-l="Avg trades" class="r num">${o.n.toFixed(1)}</td><td data-l="Avg lot" class="r num">${o.lot.toFixed(2)}</td></tr>` : '');
    if (tbl.avgM) h += `<section class="card"><div class="hd"><h2>Averages per period</h2><span class="mut">The current period counts as it stands</span></div><div class="tblw"><table class="ct"><thead><tr><th class="nosort">Per</th><th class="nosort r">Periods</th><th class="nosort r">Avg result</th><th class="nosort r">Avg R</th><th class="nosort r ">Avg trades</th><th class="nosort r ">Avg lot</th></tr></thead><tbody>${av('Month', tbl.avgM)}${av('Quarter', tbl.avgQ)}${av('Year', tbl.avgY)}</tbody></table></div></section>`;
    // histogram
    const bins = C.histogram(LIST, 0.5, -3, 4), mx = Math.max(1, ...bins.map(b => b.n));
    const W = 640, H = 190, bw = W / bins.length;
    let g = `<svg class="bars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Histogram of trade results in R">`;
    bins.forEach((b, i) => {
      const hh = (b.n / mx) * (H - 44), x = i * bw, pos = b.from >= 0;
      const lab = i === 0 ? '≤' + b.to : i === bins.length - 1 ? '≥' + b.from : String(b.from);
      g += `<rect x="${(x + 3).toFixed(1)}" y="${(H - 26 - hh).toFixed(1)}" width="${(bw - 6).toFixed(1)}" height="${hh.toFixed(1)}" rx="3" fill="${pos ? 'var(--good)' : 'var(--bad)'}" opacity=".8"/>`;
      if (b.n) g += `<text x="${(x + bw / 2).toFixed(1)}" y="${(H - 30 - hh).toFixed(1)}" text-anchor="middle" font-size="11" fill="var(--tx)">${b.n}</text>`;
      g += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="var(--mut)">${lab}</text>`;
    });
    h += `<section class="card"><div class="hd"><h2>Distribution of results (R)</h2><span class="mut">Shape of wins and losses, tails folded into the end bars</span></div>${LIST.length ? g + '</svg>' : empty('No closed trades in this view')}</section>`;
    return h;
  }
  function assetsTab() {
    if (!LIST.length) return empty('No closed trades in this view');
    const groups = groupsOf(C.groupBy(LIST, x => x.t.symbol), k => k);
    return `<section class="card"><div class="hd"><h2>Assets</h2><span class="mut">Click an asset for its curve, setups and sessions</span></div>${groupTable('assets', groups, { click: 'asset-detail', labelName: 'Asset' })}</section>`;
  }
  function setupsTab() {
    if (!LIST.length) return empty('No closed trades in this view');
    const withSetup = LIST.filter(x => x.t.setupId);
    let h = `<section class="card"><div class="hd"><h2>Expectancy by setup</h2><span class="mut">Which setups to keep and which to drop</span></div>${withSetup.length ? groupTable('setups', groupsOf(C.groupBy(withSetup, x => x.t.setupId), setupLabel), { labelName: 'Setup', sortK: 'expR' }) : empty('No trades with a setup', 'Pick a setup when you add a trade.')}</section>`;
    if (withSetup.length) {
      const heat = C.heat(withSetup, x => x.t.setupId, x => x.t.symbol, S.mode);
      const cols = [...new Set(withSetup.map(x => x.t.symbol))].sort().map(k => ({ key: k, label: k }));
      const rows = [...heat.keys()].map(k => ({ key: k, label: setupLabel(k) }));
      h += `<section class="card"><div class="hd"><h2>Setup by asset</h2><span class="mut">Expectancy in R, trades count below. Dim cells have low data.</span></div>${heatTable(rows, cols, (r, c) => (heat.get(r) || new Map()).get(c))}</section>`;
    }
    return h;
  }
  function timeTab() {
    if (!LIST.length) return empty('No closed trades in this view');
    const off = S.settings.tzOffset, hs = C.hourStats(LIST, off, S.mode);
    const sessAt = h => C.sessionOf(Date.UTC(2026, 0, 5, h, 0) - off * 3600000, S.settings);
    const utcH = h => String(((h - off) % 24 + 24) % 24).padStart(2, '0');
    let band = '', i = 0;
    while (i < 24) { let j = i; const nm = sessAt(i); while (j < 24 && sessAt(j) === nm) j++; band += `<th colspan="${j - i}">${esc(nm)}</th>`; i = j; }
    const maxE = Math.max(0.5, ...hs.map(x => (x.exp == null ? 0 : Math.abs(x.exp))));
    const cellE = x => (x.n ? `<td style="${heatBg(x.exp, maxE)}${x.n < bmin() ? ';opacity:.5' : ''}" title="${x.n} trade${x.n === 1 ? '' : 's'}">${rf(x.exp).replace('R', '')}<small>${x.n}</small></td>` : '<td></td>');
    const cellW = x => (x.n && x.wr != null ? `<td style="${heatBg((x.wr - 50) / 50, 1)}${x.n < bmin() ? ';opacity:.5' : ''}" title="${x.n} trade${x.n === 1 ? '' : 's'}">${x.wr.toFixed(0)}%</td>` : '<td></td>');
    let h = `<section class="card"><div class="hd"><h2>Hours of the day</h2><span class="mut">By entry time. Top row your time (UTC${off >= 0 ? '+' : ''}${off}), second row UTC.</span></div><div class="tblw"><table class="heat"><thead><tr><th></th>${band}</tr><tr><th>Local</th>${hs.map(x => `<th>${String(x.h).padStart(2, '0')}</th>`).join('')}</tr><tr><th>UTC</th>${hs.map(x => `<th style="opacity:.6">${utcH(x.h)}</th>`).join('')}</tr></thead><tbody><tr><td class="rl"><b>Expectancy</b></td>${hs.map(cellE).join('')}</tr><tr><td class="rl"><b>Win rate</b></td>${hs.map(cellW).join('')}</tr></tbody></table></div></section>`;
    h += `<section class="card"><div class="hd"><h2>Sessions</h2></div>${groupTable('sessions', groupsOf(C.groupBy(LIST, x => C.sessionOf(x.t.entryTime, S.settings)), k => k), { labelName: 'Session', sortK: 'expR' })}</section>`;
    const dg = C.groupBy(LIST, x => (C.localParts(x.t.entryTime, off).wd + 6) % 7);
    h += `<section class="card"><div class="hd"><h2>Day of week</h2></div>${groupTable('dow', [...dg.entries()].sort((a, b) => a[0] - b[0]).map(([k, list]) => ({ key: String(k), label: DOW[k], list })), { labelName: 'Day', static: true, keepOrder: true })}</section>`;
    h += `<section class="card"><div class="hd"><h2>Long vs short</h2></div>${groupTable('dir', groupsOf(C.groupBy(LIST, x => x.t.dir), k => (k === 'long' ? 'Long' : 'Short')), { labelName: 'Direction', static: true, keepOrder: true })}</section>`;
    return h;
  }
  function errorsTab() {
    if (!LIST.length) return empty('No closed trades in this view');
    const c = cur(), ec = C.errorCost(LIST), rr = C.rrRealized(LIST), du = C.durations(LIST), al = C.afterLosses(LIST, 2, S.mode), ot = C.overtrading(LIST, S.settings.tzOffset, S.mode);
    let h = `<section class="card"><div class="hd"><h2>Cost of mistakes</h2><span class="mut">${ec.errN} trades with an error tag, ${rf(ec.errR)} in total</span></div>`;
    h += ec.errN ? `<div class="mut" style="margin-bottom:6px">Real result <b class="num ${sgnCls(ec.real[ec.real.length - 1])}">${rf(ec.real[ec.real.length - 1])}</b> against <b class="num good">${rf(ec.clean[ec.clean.length - 1])}</b> without the error trades.</div><div class="chart" id="errc"></div><div class="legend"><span><i style="background:var(--acc)"></i>Real equity</span><span><i style="background:var(--good)"></i>Without error trades</span></div>` : empty('No error tags yet', 'Choose an error when you close a trade. The gap between the two curves shows what mistakes cost.');
    if (ec.rows.length) h += `<div class="tblw" style="margin-top:12px"><table class="ct c4"><thead><tr><th class="nosort">Error</th><th class="nosort r">Trades</th><th class="nosort r">Total R</th><th class="nosort r">Total</th><th class="nosort r">Avg R</th></tr></thead><tbody>${ec.rows.map(r => `<tr style="cursor:default"><td><b>${esc(TJ.errorName(r.id))}</b></td><td data-l="Trades" class="r num">${r.n}</td><td data-l="Total R" class="r num ${sgnCls(r.sumR)}">${rf(r.sumR)}</td><td data-l="Total" class="r num ${sgnCls(r.sumMoney)}">${money(r.sumMoney, c)}</td><td data-l="Avg R" class="r num">${rf(r.avgR)}</td></tr>`).join('')}</tbody></table></div>`;
    h += '</section>';
    const T = (l, v, sub, cls) => `<div class="tile static"><span class="lb"><span>${l}</span></span><span class="v num ${cls || ''}">${v}</span><span class="sub">${sub}</span></div>`;
    h += `<section class="card"><div class="hd"><h2>Realized vs planned</h2><span class="mut">Price move against your stop and target, before costs</span></div><div class="tiles">` +
      T('Winners closed before TP', pct(rr.earlyPct), `${rr.early} of ${rr.winners} winners`, rr.earlyPct > 40 ? 'warn' : '') +
      T('Profit left on the table', rr.winners ? (rr.missedR >= 0.05 ? '−' : '') + rr.missedR.toFixed(1) + 'R' : '—', 'Planned RR minus actual on early exits') +
      T('Losers cut before SL', pct(rr.cutPct), `${rr.cut} of ${rr.losers} losers`) +
      T('Losers worse than SL', pct(rr.worsePct), `${rr.worse} of ${rr.losers} losers. Slippage or a stop not honored`, rr.worsePct > 10 ? 'bad' : '') +
      (() => { const mv = LIST.filter(x => x.t.slMoves && x.t.slMoves.length); return T('Stop moved', pct(mv.length / LIST.length * 100), `${mv.length} of ${LIST.length} trades, ${rf(mv.reduce((a, x) => a + (x.c.R || 0), 0))} in total`, mv.length ? 'warn' : ''); })() + '</div></section>';
    const fd = v => (v == null ? '—' : TJ.fdur(v * 60000));
    h += `<section class="card"><div class="hd"><h2>Time in trade</h2></div><div class="tiles">` + T('Average winner', fd(du.win), `${du.nWin} trades`) + T('Average loser', fd(du.loss), `${du.nLoss} trades`, du.win && du.loss && du.loss > du.win * 1.2 ? 'bad' : '') + '</div>' + (du.win && du.loss && du.loss > du.win * 1.2 ? '<div class="hint" style="margin-top:8px">Losers are held longer than winners. Cut losses faster.</div>' : '') + '</section>';
    const arow = (l, s) => `<tr style="cursor:default"><td><b>${l}</b></td><td data-l="Trades" class="r num">${s.n}</td><td data-l="Win rate" class="r num">${pct(s.wr)}</td><td data-l="Expectancy" class="r num ${sgnCls(s.expR)}">${rf(s.expR)}</td><td data-l="Total" class="r num ${sgnCls(s.total)}">${money(s.total, c)}</td></tr>`;
    h += `<section class="card"><div class="hd"><h2>After a losing streak</h2><span class="mut">Trades opened after 2 or more losses in a row</span></div><div class="tblw"><table class="ct c4"><thead><tr><th class="nosort">Group</th><th class="nosort r">Trades</th><th class="nosort r">Win rate</th><th class="nosort r">Expectancy</th><th class="nosort r">Total</th></tr></thead><tbody>${arow('After 2+ losses', al.after)}${arow('All other trades', al.rest)}</tbody></table></div></section>`;
    h += `<section class="card"><div class="hd"><h2>Overtrading</h2><span class="mut">Trades per day against the result of that day</span></div><div class="tblw"><table class="ct c4"><thead><tr><th class="nosort">Trades in a day</th><th class="nosort r">Days</th><th class="nosort r">Avg day result</th><th class="nosort r">Green days</th></tr></thead><tbody>${ot.map(o => `<tr class="${o.days && o.days < 3 ? 'dim' : ''}" style="cursor:default"><td><b>${o.label}</b></td><td data-l="Days" class="r num">${o.days}</td><td data-l="Avg day result" class="r num ${sgnCls(o.avgR)}">${rf(o.avgR)}</td><td data-l="Green days" class="r num">${pct(o.green)}</td></tr>`).join('')}</tbody></table></div></section>`;
    return h;
  }

  const TABS = [['overview', 'Overview'], ['assets', 'Assets'], ['setups', 'Setups'], ['time', 'Time'], ['errors', 'Errors']];
  function analyticsView() {
    if (!S.accounts.length) return `<section class="card"><div class="empty"><b>Start with an account</b>Analytics fills in after you close trades.</div></section>`;
    LIST = TJ.scoped().filter(C.isDone).sort(C.byExit);
    const body = { overview, assets: assetsTab, setups: setupsTab, time: timeTab, errors: errorsTab }[S.atab]();
    return `<section class="card"><div class="hd" style="margin:0"><div class="tabs" role="group" aria-label="Analytics section">${TABS.map(([k, l]) => `<button data-act="atab" data-k="${k}" aria-pressed="${S.atab === k}">${l}</button>`).join('')}</div><div class="seg" role="group" aria-label="Net or gross"><button data-act="mode" data-k="net" aria-pressed="${S.mode === 'net'}">Net</button><button data-act="mode" data-k="gross" aria-pressed="${S.mode === 'gross'}">Gross</button></div></div><div class="hint" style="margin-top:8px">${LIST.length} closed trades in this view. ${S.mode === 'net' ? 'Results are after commission and swap.' : 'Results are before commission and swap.'}</div></section>` + body;
  }
  TJ.VIEWS.analytics = analyticsView;
  A.atab = el => { S.atab = el.dataset.k; TJ.render(); };
  A.mode = el => { S.mode = el.dataset.k; TJ.render(); };

  TJ.afterRender = function () {
    if (S.route !== 'analytics' || S.atab !== 'errors') return;
    const host = $('#errc');
    if (!host || !LIST.length) return;
    const ec = C.errorCost(LIST);
    TJ.drawLines(host, { id: 'errc', label: 'Real equity against equity without error trades', series: [{ name: 'Real', vals: ec.real, color: 'var(--acc)' }, { name: 'Clean', vals: ec.clean, color: 'var(--good)' }], times: [null].concat(LIST.map(x => x.t.exitTime)), fmt: v => rf(v), tick: (v, st) => v.toFixed(st < 1 ? 1 : 0) + 'R' });
  };

  /* ---------- asset detail ---------- */
  A['asset-detail'] = el => {
    const sym = el.dataset.key, list = LIST.filter(x => x.t.symbol === sym);
    if (!list.length) return;
    const s = sum(list), c = cur(), pts = C.curve(list, 'R');
    const m = TJ.modal(`<div class="mh"><h2>${esc(sym)}</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div>
      <div class="mut">${s.n} trades · win rate ${pct(s.wr)} · expectancy <b class="num ${sgnCls(s.expR)}">${rf(s.expR)}</b> · total <b class="num ${sgnCls(s.total)}">${money(s.total, c)}</b> (${rf(s.totalR)})</div>
      <div class="chart" id="ad-eq"></div>
      <h3 style="font-size:14px">Setups</h3>${groupTable('ad-setups', groupsOf(C.groupBy(list.filter(x => x.t.setupId), x => x.t.setupId), setupLabel), { static: true, labelName: 'Setup' })}
      <h3 style="font-size:14px">Sessions</h3>${groupTable('ad-sess', groupsOf(C.groupBy(list, x => C.sessionOf(x.t.entryTime, S.settings)), k => k), { static: true, labelName: 'Session' })}`, { wide: true, noFocus: true });
    TJ.drawLines(m.el.querySelector('#ad-eq'), { id: 'ad', label: sym + ' equity in R', series: [{ name: sym, vals: pts.map(p => p.v), color: 'var(--acc)' }], times: pts.map(p => p.time), fmt: v => rf(v), tick: (v, st) => v.toFixed(st < 1 ? 1 : 0) + 'R' });
  };

  /* ---------- dashboard advice cards ---------- */
  TJ.cardsHtml = function (list) {
    const min = S.settings.minSample;
    const card = (c, cls) => `<div class="item cardi ${cls}"><div><b>${esc(c.title)}</b><div class="mut">${esc(c.text)}</div></div><button class="btn sm" data-act="goto-an" data-tab="${c.tab}">Details</button></div>`;
    let body;
    if (list.length < min) body = `<div class="empty">Advice cards turn on at ${min} closed trades (${list.length} now).</div>`;
    else {
      const cards = C.buildCards(list, S.settings, TJ.setupName, TJ.errorName, 'net');
      const col = (t, a, cls) => `<div class="card"><div class="hd"><h2>${t}</h2></div><div class="list">${a.length ? a.map(c => card(c, cls)).join('') : '<div class="hint">Nothing to flag from the data so far.</div>'}</div></div>`;
      return `<section class="grid g2">${col('What to strengthen', cards.strengthen, 'good')}${col('What to fix', cards.fix, 'bad')}</section>`;
    }
    return `<section class="card"><div class="hd"><h2>What to strengthen and what to fix</h2></div>${body}</section>`;
  };
  A['goto-an'] = el => { S.atab = el.dataset.tab; if (location.hash === '#analytics') TJ.render(); else location.hash = 'analytics'; };
})();
