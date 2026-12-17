/* Traiderka: intro presentation, theme picker and guided tour.
   Shown on first launch (no data yet) and after "Delete all data". Replay from Settings. */
(function () {
  'use strict';
  const KEY = 'traiderka-intro';
  const TJ = window.TJ;
  const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } } };
  const reduce = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = () => window.innerWidth <= 820;

  const LOGO = '<svg width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true"><rect x="1" y="1" width="20" height="20" rx="6" stroke="#3b82f6" stroke-width="2"/><path d="M6 14l3.5-4 3 2.5L16 7" stroke="#3b82f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ARROW = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>';
  const X = '<svg width="12" height="12" viewBox="0 0 12 12" stroke="#f87171" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg>';
  const CHK = '<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#3b82f6" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5l3.2 3L14 5.5"/></svg>';
  const y = t => `<span class="y">${CHK}${t}</span>`, m = t => `<span class="m">${t}</span>`, n = '<span class="n" aria-label="No">—</span>';

  const CHAOS = 'M0 250 L30 180 L55 290 L80 140 L110 300 L140 120 L165 270 L190 200 L220 330 L250 150 L280 260 L310 110 L335 300 L365 190 L390 280 L420 130 L450 310 L480 170 L510 240 L540 160';
  const EQ = 'M0 300 L40 290 L70 296 L105 270 L140 276 L175 248 L205 254 L240 220 L270 228 L305 196 L335 204 L370 168 L400 176 L435 140 L465 148 L500 110 L540 86';

  const sheetRows = [['A Date', 'B Pair', 'C Entry', 'D Exit', 'E P/L', 'F R'], ['12.03', 'EURUSD', '1.0842', '1.0871', '+290', '2.1'], ['12.03', 'GBPUSD', '1.2710', '1.2688', '=E3*F3', '#REF!'], ['13.03', 'XAUUSD', '2034.1', '?', '#VALUE!', '?'], ['14.03', 'USDJPY', '148.20', '148.62', '+420', ''], ['14.03', 'EURUSD', '1.0866', '1.0850', '-160', '=D6/']];
  const bad = v => /^[#=?]/.test(v);

  const win = (title, body) => `<div class="win"><div class="wt">${title}</div><div class="wb">${body}</div></div>`;
  const fl = (l, v, st) => `<div${st ? ` style="${st}"` : ''}><div class="lb">${l}</div><div class="fl">${v}</div></div>`;
  const minis = () => win('Dashboard', '<div class="lb">Am I stable?</div><div class="vb acc">Stable</div><svg viewBox="0 0 140 60" style="width:100%;height:60px;margin-top:auto" fill="none" aria-hidden="true"><path d="M0 52 L20 48 L35 50 L55 38 L70 41 L90 28 L105 31 L125 16 L140 10" stroke-width="2"/></svg>')
    + win('New trade', fl('Pair', 'EURUSD') + `<div style="display:flex;gap:6px">${fl('Entry', '1.0842', 'flex:1')}${fl('Stop', '1.0822', 'flex:1')}</div>` + fl('Risk', '1%') + '<div class="sv accb">Save trade</div>')
    + win('Analytics', '<div class="kv"><div>Win rate<b>58%</b></div><div>Expectancy<b>+0.42R</b></div></div><div class="bs">' + [[45, .5], [70, .7], [35, .45], [90, 1], [60, .6], [78, .8]].map(([h, o]) => `<i class="accb" style="height:${h}%;opacity:${o}"></i>`).join('') + '</div>');

  const SLIDES = [
    () => `<div class="ix-slide row2"><div>
        <p class="k a">Forex trading journal</p>
        <h1 class="a d1">Your trading has a pattern.<span class="dim">Most journals hide it.</span></h1>
        <p class="lead a d2">One clear answer: are you trading your system?</p></div>
      <svg class="eq" viewBox="0 0 540 380" fill="none" aria-hidden="true">
        <path d="M0 360H540" stroke="#22232a"/><path d="M0 240H540" stroke="#16171c"/><path d="M0 120H540" stroke="#16171c"/>
        <path class="ch" d="${CHAOS}" stroke="#3a3b45" stroke-width="1.5" stroke-linejoin="round"/>
        <path class="ar" d="${EQ} L540 360 L0 360Z" fill="rgba(59,130,246,.10)"/>
        <path class="ln" d="${EQ}" stroke="#3b82f6" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
        <g class="pt"><circle cx="540" cy="86" r="14" fill="rgba(59,130,246,.25)"/><circle cx="540" cy="86" r="6" fill="#3b82f6"/></g>
        <text x="420" y="60" fill="#fff" font-size="22" font-weight="700" font-family="Inter, sans-serif">+17.3R</text></svg></div>`,
    () => `<div class="ix-slide"><div class="hd"><p class="k a">The usual way</p><h2 class="a d1">Spreadsheets were never built for trading.</h2></div>
      <div class="row2"><div class="sheet p d2"><div class="bar3"><i></i><i></i><i></i><span style="margin-left:8px">trading_journal_FINAL_v7.xlsx</span></div>
        ${sheetRows.map((r, i) => `<div class="r${i ? '' : ' h'}">${r.map(v => `<span${i && bad(v) ? ' class="x"' : ''}>${v || '&nbsp;'}</span>`).join('')}</div>`).join('')}</div>
      <div class="pains">${[['Formulas break', 'One sort and it’s #REF!'], ['Everything by hand', 'Risk, R and limits'], ['No limit warnings', 'Prop rules go unchecked'], ['Notion can’t count', 'No drawdown, no stats']].map(([t, d], i) => `<div class="pain a d${i + 3}"><div class="ic">${X}</div><div><b>${t}</b><span>${d}</span></div></div>`).join('')}</div></div></div>`,
    () => `<div class="ix-slide"><div class="hd"><p class="k a">Side by side</p><h2 class="a d1">Traiderka vs Excel vs Notion.</h2></div>
      <div class="a d2" style="overflow-x:auto"><table class="cmp"><thead><tr><th scope="col" style="width:34%">Feature</th><th scope="col" class="us" style="width:24%">Traiderka</th><th scope="col" style="width:21%">Excel</th><th scope="col" style="width:21%">Notion</th></tr></thead><tbody>
      ${[['Auto R and stats', y('Auto'), m('Formulas'), n], ['Prop drawdown', y('Live'), m('Manual'), n], ['Stability verdict', y('Built in'), n, n], ['Backtest mode', y('1 click'), m('New sheet'), m('New database')], ['Private, offline', y('On device'), y('Local file'), n], ['Device sync', m('Export'), m('Cloud'), y('Yes')], ['Setup time', y('1 min'), m('Hours'), m('Templates')]].map(r => `<tr><th scope="row">${r[0]}</th><td class="us">${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}
      </tbody></table></div></div>`,
    () => `<div class="ix-slide"><div class="hd"><p class="k a">Why Traiderka</p><h2 class="a d1">Built around one question.</h2></div>
      <div class="bento">
        <div class="bx tall p d2"><div style="font-size:15px;color:#a1a1ab">Am I stable?</div><div class="big">Stable</div><p>One verdict from your recent trades.</p>
          <div class="bars" aria-hidden="true">${[[40, .35], [64, .45], [30, .3], [80, .6], [56, .5], [96, .75], [72, .65], [110, .9], [124, 1]].map(([h, o], i) => `<i style="height:${h}px;opacity:${o};animation-delay:${(0.6 + i * 0.06).toFixed(2)}s"></i>`).join('')}</div></div>
        <div class="bx p d3"><b>Prop limit guard</b><p>Daily and total, on every trade.</p><div class="meter"><div class="t"><span>Daily limit left</span><span>72%</span></div><div class="tr"><i></i></div></div></div>
        <div class="bx p d4"><b>Live and Backtest</b><p>Tests apart from real money.</p><div class="mini-sw"><span>Live</span><span class="on">Backtest</span></div></div>
        <div class="bx wide p d5"><div class="lock"><svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="#3b82f6" stroke-width="2" aria-hidden="true"><rect x="6" y="12" width="16" height="11" rx="3"/><path d="M9.5 12V9a4.5 4.5 0 019 0v3"/></svg></div><div><b>Private by design</b><p>No sign-up. Data stays on your device.</p></div></div>
      </div></div>`,
    () => `<div class="ix-slide"><p class="k warnk a">Honest limits</p><h2 class="a d1">What Traiderka doesn’t do yet.</h2><p class="lead a d2" style="margin-top:14px">Better to know now.</p>
      <div class="lim">
        <div class="lc p d3"><svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="4" y="7" width="15" height="11" rx="2"/><rect x="21" y="11" width="7" height="13" rx="2"/><path d="M8 24h8M4 4l24 24"/></svg><b>No cloud sync</b><p>Phone and computer don’t sync. Use Export and Import.</p></div>
        <div class="lc p d4"><svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 5l7 7-14 14H6v-7z"/><path d="M17 8l7 7"/></svg><b>Manual entry</b><p>No broker import. You log each trade yourself.</p></div>
      </div><p class="tip a d6">Back up in <span>Settings › Data › Export all</span>.</p></div>`,
    () => `<div class="ix-slide tag"><div class="brandk">Traiderka</div>
      <h2>${['Trade', 'the', 'plan.'].map((w, i) => `<span style="animation-delay:${(0.3 + i * 0.15).toFixed(2)}s">${w}</span>`).join(' ')}<br>${['Track', 'the', 'truth.'].map((w, i) => `<span class="bl" style="animation-delay:${(1 + i * 0.15).toFixed(2)}s">${w}</span>`).join(' ')}</h2>
      <div class="ix-rule" aria-hidden="true"></div><p>System. Discipline. Accuracy.</p></div>`,
    () => `<div class="ix-slide"><div class="hd"><p class="k a">Make it yours</p><h2 class="a d1">Choose your look.</h2><p class="lead a d2" style="margin-top:14px">Change it any time in Settings.</p></div>
      <div class="themes">${[['dark', 'Dark', 'Easy on the eyes at night'], ['light', 'Light', 'Crisp in daylight']].map(([k, l, d], i) => `<button type="button" class="tcd th-${k} p d${i + 3}" data-ix-theme="${k}" aria-pressed="${pick === k}"><div class="tt"><b>${l}</b><span>${pick === k ? 'Selected' : d}</span></div><div class="wins">${minis()}</div></button>`).join('')}</div></div>`
  ];
  const NEXT = ['See why', 'Next', 'Next', 'Next', 'Next', 'Choose your look', 'Start the tour'];

  let root = null, idx = 0, pick = 'dark', busy = false;

  function open() {
    if (root) return;
    const cur = document.documentElement.getAttribute('data-theme');
    pick = cur === 'light' ? 'light' : 'dark';
    idx = 0;
    root = document.createElement('div');
    root.id = 'intro';
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Welcome to Traiderka');
    root.innerHTML = `<div class="ix-glow" aria-hidden="true"></div>
      <div class="ix-top"><div class="ix-logo">${LOGO}Traiderka</div><button type="button" class="ix-skip" data-ix="skip">Skip intro</button></div>
      <div class="ix-stage" aria-live="polite"></div>
      <div class="ix-foot"><div class="ix-dots" aria-hidden="true">${SLIDES.map(() => '<i></i>').join('')}</div>
        <div class="ix-nav"><button type="button" class="ix-back" data-ix="back">Back</button><button type="button" class="ix-next" data-ix="next"></button></div></div>`;
    document.body.appendChild(root);
    document.body.style.overflow = 'hidden';
    root.addEventListener('click', onClick);
    let sx = null, sy = 0;
    root.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    root.addEventListener('touchend', e => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('keydown', onKey);
    draw(false);
    root.querySelector('.ix-next').focus();
  }
  function draw(animateOut) {
    const stage = root.querySelector('.ix-stage');
    const paint = () => {
      stage.classList.remove('out');
      stage.innerHTML = SLIDES[idx]();
      stage.scrollTop = 0;
      root.querySelectorAll('.ix-dots i').forEach((d, i) => d.classList.toggle('on', i === idx));
      root.querySelector('.ix-back').hidden = idx === 0;
      root.querySelector('.ix-next').innerHTML = NEXT[idx] + ' ' + ARROW;
      root.querySelector('.ix-skip').style.visibility = idx === SLIDES.length - 1 ? 'hidden' : '';
      busy = false;
    };
    if (animateOut && !reduce()) { busy = true; stage.classList.add('out'); setTimeout(paint, 260); } else paint();
  }
  function go(d) {
    if (busy) return;
    const to = idx + d;
    if (to < 0) return;
    if (to >= SLIDES.length) { finishIntro(true); return; }
    idx = to; draw(true);
  }
  function setTheme(k) {
    pick = k;
    if (TJ && TJ.saveSettings && TJ.S && TJ.S.db) TJ.saveSettings(s => { s.theme = k; });
    else document.documentElement.setAttribute('data-theme', k);
    root.querySelectorAll('[data-ix-theme]').forEach(b => {
      const on = b.dataset.ixTheme === k;
      b.setAttribute('aria-pressed', String(on));
      b.querySelector('.tt span').textContent = on ? 'Selected' : (b.dataset.ixTheme === 'dark' ? 'Easy on the eyes at night' : 'Crisp in daylight');
    });
  }
  function onClick(e) {
    const t = e.target.closest('[data-ix],[data-ix-theme]');
    if (!t) return;
    if (t.dataset.ixTheme) return setTheme(t.dataset.ixTheme);
    const a = t.dataset.ix;
    if (a === 'next') go(1);
    else if (a === 'back') go(-1);
    else if (a === 'skip') { idx = SLIDES.length - 1; draw(true); }
  }
  function onKey(e) {
    if (root) {
      if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'Escape') { idx = SLIDES.length - 1; draw(true); }
    } else if (tour) {
      if (e.key === 'ArrowRight' || e.key === 'Enter') step(1);
      else if (e.key === 'ArrowLeft') step(-1);
      else if (e.key === 'Escape') endTour();
    }
  }
  function finishIntro(startTour) {
    ls.set(KEY, 'done');
    // keep the chosen theme even if storage was not ready during the intro
    if (TJ && TJ.S && TJ.S.settings && TJ.S.settings.theme !== pick && TJ.saveSettings && TJ.S.db) TJ.saveSettings(s => { s.theme = pick; });
    root.remove(); root = null;
    document.body.style.overflow = '';
    if (startTour) runTour(); else document.removeEventListener('keydown', onKey);
  }

  /* ---------- tour: spotlight on the real buttons ---------- */
  const STEPS_DESK = [
    ['#nav .modesw', 'Live or Backtest', 'Real trades or backtests. Never mixed.'],
    ['#bar .btn.primary.desk', 'Log a trade', 'R, profit and drawdown are calculated for you.'],
    ['.verdict, #view > section', 'Am I stable?', 'Stable, Attention or Unstable, with the reason.'],
    [['#f-acc', '#f-period', '#bar [data-act=toggle-more]'], 'Filters', 'Account and period. All numbers follow.'],
    ['#nav [data-r=analytics]', 'Analytics', 'Win rate, expectancy, best sessions.'],
    ['#nav [data-r=journal]', 'Journal', 'Every trade, with notes and screenshots.'],
    ['#nav [data-r=accounts]', 'Accounts', 'Prop and broker limits in one place.'],
    ['#nav [data-r=setups]', 'Setups', 'Your ideal setups, with rules and photos.'],
    ['#nav [data-r=notes]', 'Notes', 'Topics with your rules and lessons.'],
    ['#nav [data-r=prefs]', 'Settings', 'Theme, risk and backups. Export often.']
  ];
  const STEPS_PHONE = [
    ['#bar .modesw', 'Live or Backtest', 'Real trades or backtests. Never mixed.'],
    ['#tabbar .fab', 'Log a trade', 'R, profit and drawdown are calculated for you.'],
    ['.verdict, #view > section', 'Am I stable?', 'Stable, Attention or Unstable, with the reason.'],
    [['#f-acc', '#f-period', '#bar [data-act=toggle-more]'], 'Filters', 'Account and period. All numbers follow.'],
    ['#tabbar [data-r=analytics]', 'Analytics', 'Win rate, expectancy, best sessions.'],
    ['#tabbar [data-r=journal]', 'Journal', 'Every trade, with notes and screenshots.'],
    ['#tabbar [data-act=more-menu]', 'More', 'Accounts, Setups, Notes and Resources.'],
    ['#bar [data-r=prefs]', 'Settings', 'Theme, risk and backups. Export often.']
  ];
  let tour = null;
  const visible = el => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  function rectOf(sel) {
    const els = (Array.isArray(sel) ? sel : [sel]).map(s => [...document.querySelectorAll(s)].find(visible)).filter(Boolean);
    if (!els.length) return null;
    if (els.length === 1 && els[0].getBoundingClientRect().top > window.innerHeight - 40) els[0].scrollIntoView({ block: 'center' });
    const rs = els.map(e => e.getBoundingClientRect());
    const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top)), r2 = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
    const p = 6;
    return { x: l - p, y: t - p, w: r2 - l + p * 2, h: Math.min(b - t, window.innerHeight * 0.5) + p * 2 };
  }
  function runTour() {
    if (TJ && TJ.S && TJ.S.route !== 'dash') { location.hash = 'dash'; }
    const list = (phone() ? STEPS_PHONE : STEPS_DESK);
    tour = { list, i: 0, el: document.createElement('div') };
    tour.el.id = 'ixtour';
    tour.el.innerHTML = '<div class="spot" aria-hidden="true"></div><div class="tipc" role="dialog" aria-label="Tour"><div class="st"></div><b></b><p></p><div class="bt"><button type="button" class="btn ghost sm" data-t="skip">Skip tour</button><div><button type="button" class="btn sm" data-t="back">Back</button><button type="button" class="btn primary sm" data-t="next">Next</button></div></div></div>';
    document.body.appendChild(tour.el);
    tour.el.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; const a = b.dataset.t; if (a === 'next') step(1); else if (a === 'back') step(-1); else if (a === 'skip') endTour(); else if (a === 'acc') { endTour(true); if (TJ.act['new-account']) TJ.act['new-account'](); } else if (a === 'close') endTour(true); });
    tour.onResize = () => place();
    window.addEventListener('resize', tour.onResize);
    setTimeout(() => step(0), 120);
  }
  function step(d) {
    if (!tour) return;
    let i = tour.i + d;
    if (i < 0) i = 0;
    while (i < tour.list.length && !rectOf(tour.list[i][0])) i += d < 0 ? -1 : 1;
    if (i < 0) i = 0;
    if (i >= tour.list.length) return endTour();
    tour.i = i;
    const [, t, txt] = tour.list[i];
    const tip = tour.el.querySelector('.tipc');
    tip.querySelector('.st').textContent = `Step ${i + 1} of ${tour.list.length}`;
    const noVerdict = t === 'Am I stable?' && !document.querySelector('.verdict');
    tip.querySelector('b').textContent = noVerdict ? 'Your dashboard' : t;
    tip.querySelector('p').textContent = noVerdict ? 'Your verdict shows here after the first trades.' : txt;
    tip.querySelector('[data-t=next]').textContent = i === tour.list.length - 1 ? 'Finish' : 'Next';
    tip.querySelector('[data-t=back]').disabled = i === 0;
    place();
    tip.querySelector('[data-t=next]').focus({ preventScroll: true });
  }
  function place() {
    if (!tour || !tour.list[tour.i]) return;
    const r = rectOf(tour.list[tour.i][0]);
    if (!r) return;
    const spot = tour.el.querySelector('.spot'), tip = tour.el.querySelector('.tipc');
    Object.assign(spot.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    const W = window.innerWidth, H = window.innerHeight, tw = tip.offsetWidth, th = tip.offsetHeight, g = 14;
    let x, yy;
    if (r.x + r.w + g + tw < W - 12 && r.w < W * 0.5) { x = r.x + r.w + g; yy = r.y; }
    else if (r.y + r.h + g + th < H - 12) { x = r.x + r.w / 2 - tw / 2; yy = r.y + r.h + g; }
    else { x = r.x + r.w / 2 - tw / 2; yy = r.y - g - th; }
    x = Math.max(12, Math.min(x, W - tw - 12)); yy = Math.max(12, Math.min(yy, H - th - 12));
    tip.style.left = x + 'px'; tip.style.top = yy + 'px';
  }
  function endTour(silent) {
    if (!tour) return;
    if (silent) {
      window.removeEventListener('resize', tour.onResize);
      document.removeEventListener('keydown', onKey);
      tour.el.remove(); tour = null; return;
    }
    tour.el.innerHTML = '<div class="done"><div class="bx2" role="dialog" aria-label="Done"><div class="ok"><svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 13.5l4.5 4.5L20 8"/></svg></div><b>You’re all set.</b><p>Add an account and log your first trade.</p><div class="bt"><button type="button" class="btn" data-t="close">Later</button><button type="button" class="btn primary" data-t="acc">Add account</button></div></div></div>';
    tour.list = [];
    const b = tour.el.querySelector('[data-t=acc]'); if (b) b.focus();
  }

  function maybeStart() {
    const S = TJ && TJ.S;
    if (!S || !S.db || !S.loaded) return;
    if (ls.get(KEY) === 'done') return;
    if (S.accounts.length || S.all.length || (S.btrades && S.btrades.length)) { ls.set(KEY, 'done'); return; }
    open();
  }
  window.TJIntro = { open, maybeStart, reset: () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } } };
  if (TJ && TJ.act) TJ.act['replay-intro'] = () => open();
})();
