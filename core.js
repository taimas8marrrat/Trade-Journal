/* Traiderka core: pure calculation functions, no DOM, no storage. */
(function (root) {
  'use strict';
  const H = 3600000, DAY = 86400000;
  const pad = n => String(n).padStart(2, '0');
  const sum = a => a.reduce((s, x) => s + x, 0);
  const mean = a => (a.length ? sum(a) / a.length : null);
  const std = a => {
    if (a.length < 2) return null;
    const m = mean(a);
    return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1));
  };

  /* Strict number parser. Accepts 1234, 1234.5, 1234,5, -2,5, 1 234,5, 1,234.56, 1.234,56, 1,234,567.
     Rejects letters, %, fractions and ambiguous input such as "100,000" (thousands or decimals?), returning null. */
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    let s = String(v).replace(/[\s\u00a0\u202f]/g, '').replace(/[\u2212\u2013]/g, '-');
    if (!s) return null;
    const hasC = s.indexOf(',') >= 0, hasD = s.indexOf('.') >= 0;
    if (hasC && hasD) {
      const dec = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.', th = dec === ',' ? '.' : ',';
      const re = new RegExp('^[+-]?\\d{1,3}(?:\\' + th + '\\d{3})+(?:\\' + dec + '\\d+)?$');
      if (!re.test(s)) return null;
      s = s.split(th).join('').replace(dec, '.');
    } else if (hasC) {
      if (/^[+-]?\d{1,3}(?:,\d{3}){2,}$/.test(s)) s = s.replace(/,/g, '');
      else if (/^[+-]?0*[1-9]\d{0,2},\d{3}$/.test(s)) return null;
      else if (/^[+-]?\d*,\d+$/.test(s)) s = s.replace(',', '.');
      else return null;
    } else if (hasD && /^[+-]?\d{1,3}(?:\.\d{3}){2,}$/.test(s)) {
      s = s.replace(/\./g, '');
    }
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(s)) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }

  /* ---------- time ---------- */
  function localParts(ms, offH) {
    const d = new Date(ms + offH * H);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), wd: d.getUTCDay() };
  }
  function toInput(ms, offH) {
    const p = localParts(ms, offH);
    return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`;
  }
  function fromInput(str, offH) {
    const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(str || '');
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), c = new Date(ms);
    if (c.getUTCFullYear() !== +m[1] || c.getUTCMonth() !== +m[2] - 1 || c.getUTCDate() !== +m[3] || +m[4] > 23 || +m[5] > 59) return null;
    return ms - offH * H;
  }
  function dayKeyLocal(ms, offH) {
    const p = localParts(ms, offH);
    return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
  }
  function weekKey(ms, offH) {
    const p = localParts(ms, offH);
    const dow = (p.wd + 6) % 7;
    return Date.UTC(p.y, p.m - 1, p.d - dow);
  }
  function parseDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return null;
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3]), c = new Date(ms);
    return c.getUTCFullYear() === +m[1] && c.getUTCMonth() === +m[2] - 1 && c.getUTCDate() === +m[3] ? ms : null;
  }

  const dtfCache = {};
  function dtf(tz) {
    return dtfCache[tz] || (dtfCache[tz] = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }));
  }
  function tzParts(ms, tz) {
    const o = {};
    dtf(tz).formatToParts(new Date(ms)).forEach(p => { if (p.type !== 'literal') o[p.type] = +p.value; });
    return o;
  }
  function tzOffsetMs(ms, tz) {
    const p = tzParts(ms, tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
  }
  function zonedToUtc(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    let r = guess - tzOffsetMs(guess, tz);
    const o2 = tzOffsetMs(r, tz);
    if (guess - o2 !== r) r = guess - o2;
    return r;
  }
  function tzDayKey(ms, tz) {
    const p = tzParts(ms, tz);
    return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
  }

  /* Swap nights: rollover at 17:00 New York, Mon-Fri. Wednesday rollover counts 3. */
  function swapNights(entryMs, exitMs, tripleDay) {
    if (tripleDay === undefined || tripleDay === null) tripleDay = 3;
    if (!(exitMs > entryMs)) return 0;
    const tz = 'America/New_York';
    const a = tzParts(entryMs, tz), b = tzParts(exitMs, tz);
    let cur = Date.UTC(a.year, a.month - 1, a.day) - DAY;
    const end = Date.UTC(b.year, b.month - 1, b.day) + DAY;
    let n = 0;
    for (; cur <= end; cur += DAY) {
      const c = new Date(cur), wd = c.getUTCDay();
      if (wd === 0 || wd === 6) continue;
      const t = zonedToUtc(c.getUTCFullYear(), c.getUTCMonth() + 1, c.getUTCDate(), 17, 0, tz);
      if (t > entryMs && t <= exitMs) n += wd === tripleDay ? 3 : 1;
    }
    return n;
  }

  /* ---------- settings ---------- */
  const DEFAULT_SETTINGS = {
    tzOffset: 5,
    theme: 'light',
    defaultRisk: 0.5,
    maxTradesDay: 0,
    maxLossDayR: 0,
    heroStats: ['today', 'limit', 'streak'],
    minSample: 20,
    winWeeksN: 8,
    warn1: 70,
    warn2: 90,
    bucketMin: 10,
    errLossR: 3,
    th: {
      exp: { ok: 0.1, warn: 0 },
      riskCv: { ok: 0.25, warn: 0.5 },
      ddR: { ok: 3, warn: 6 },
      lossStreak: { ok: 2, warn: 4 },
      noErr: { ok: 80, warn: 60 },
      winWeeks: { ok: 60, warn: 40 },
      wrMargin: { ok: 5, warn: 0 }
    },
    sessionsV: 2,
    sessions: [
      { name: 'Asia', tz: 'Asia/Tokyo', start: 9, end: 18 },
      { name: 'London', tz: 'Europe/London', start: 8, end: 17 },
      { name: 'New York', tz: 'America/New_York', start: 8, end: 17 }
    ],
    setups: [
      { id: 'su1', name: 'Breakout', notes: '', links: [], archived: false },
      { id: 'su2', name: 'Pullback', notes: '', links: [], archived: false },
      { id: 'su3', name: 'Reversal', notes: '', links: [], archived: false }
    ],
    errors: [
      { id: 'er1', name: 'Moved SL', archived: false },
      { id: 'er2', name: 'Early exit', archived: false },
      { id: 'er3', name: 'Revenge trade', archived: false },
      { id: 'er4', name: 'Oversized lot', archived: false },
      { id: 'er5', name: 'FOMO entry', archived: false },
      { id: 'er6', name: 'Broke the plan', archived: false }
    ]
  };
  const fin = v => typeof v === 'number' && isFinite(v);
  const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
  const CURRENCIES = ['USD', 'EUR', 'GBP'];
  const ADJ_TYPES = ['deposit', 'withdrawal', 'fee', 'fix'];
  const HERO_OPTS = ['today', 'limit', 'streak', 'drawdown', 'wr20', 'week'];
  const TH_PRESETS = {
    relaxed: { exp: { ok: 0, warn: -0.1 }, riskCv: { ok: 0.4, warn: 0.8 }, ddR: { ok: 5, warn: 10 }, lossStreak: { ok: 3, warn: 6 }, noErr: { ok: 70, warn: 50 }, winWeeks: { ok: 50, warn: 30 }, wrMargin: { ok: 2, warn: -3 } },
    balanced: null,
    strict: { exp: { ok: 0.2, warn: 0.1 }, riskCv: { ok: 0.15, warn: 0.3 }, ddR: { ok: 2, warn: 4 }, lossStreak: { ok: 2, warn: 3 }, noErr: { ok: 90, warn: 75 }, winWeeks: { ok: 70, warn: 50 }, wrMargin: { ok: 8, warn: 3 } }
  };
  function thPreset(name) { return JSON.parse(JSON.stringify(TH_PRESETS[name] || DEFAULT_SETTINGS.th)); }
  function thName(th) { for (const k of Object.keys(TH_PRESETS)) if (JSON.stringify(thPreset(k)) === JSON.stringify(th)) return k; return 'custom'; }
  const SESSION_TZS = ['Asia/Tokyo', 'Europe/London', 'America/New_York', 'Europe/Berlin', 'UTC'];
  const RESET_TZS = ['Europe/Berlin', 'UTC', 'America/New_York', 'Etc/GMT-5'];
  const T_MIN = 9.46e11, T_MAX = 4.1e12;
  const optNum = (v, lo, hi) => v === undefined || v === null || (fin(v) && v >= lo && v <= hi);
  const optStr = (v, max) => v === undefined || v === null || (typeof v === 'string' && v.length <= max);
  /* Strict check of one stored record. Records that fail are never drawn, so a bad file cannot break the app. */
  function validateDoc(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.id !== 'string' || !ID_RE.test(d.id) || d.id.indexOf('__') === 0) return false;
    if (d.kind === 'settings') return d.id === 'settings';
    if (d.kind === 'setupimg') return d.id !== 'settings' && typeof d.setupId === 'string' && d.setupId.length <= 80 && typeof d.data === 'string' && d.data.indexOf('data:image/jpeg;base64,') === 0 && d.data.length <= 800000 && /^[A-Za-z0-9+/=,:;a-z-]*$/.test(d.data) && optNum(d.createdAt, 0, T_MAX);
    if (d.id === 'settings') return false;
    if (d.kind === 'account') {
      return typeof d.name === 'string' && d.name.length > 0 && d.name.length <= 120 && fin(d.size) && d.size > 0 && d.size < 1e12 &&
        (d.type === 'prop' || d.type === 'broker') && (d.currency === undefined || CURRENCIES.indexOf(d.currency) >= 0) &&
        (d.type !== 'prop' || (fin(d.dailyPct) && d.dailyPct > 0 && d.dailyPct <= 100 && fin(d.totalPct) && d.totalPct > 0 && d.totalPct <= 100)) &&
        (d.resetTz === undefined || RESET_TZS.indexOf(d.resetTz) >= 0) && optNum(d.createdAt, 0, T_MAX) &&
        optNum(d.payoutPct, 0.01, 100) && (d.limUnit === undefined || d.limUnit === 'pct' || d.limUnit === 'money') && optNum(d.riskPct, 0.01, 100);
    }
    if (d.kind === 'btest') {
      const ds = v => v === undefined || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
      return typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 80 &&
        (d.setupId === undefined || (typeof d.setupId === 'string' && d.setupId.length <= 80)) &&
        (d.symbol === undefined || (typeof d.symbol === 'string' && d.symbol.length <= 40)) && ds(d.from) && ds(d.to) &&
        fin(d.startBalance) && d.startBalance > 0 && d.startBalance <= 1e12 && fin(d.riskPct) && d.riskPct >= 0.01 && d.riskPct <= 100 &&
        (d.currency === undefined || CURRENCIES.indexOf(d.currency) >= 0) && (d.notes === undefined || (typeof d.notes === 'string' && d.notes.length <= 1000)) &&
        (d.accountId === undefined || (typeof d.accountId === 'string' && d.accountId.length <= 80)) &&
        (d.sessionId === undefined || (typeof d.sessionId === 'string' && d.sessionId.length <= 80)) &&
        (d.archived === undefined || typeof d.archived === 'boolean') && optNum(d.createdAt, 0, T_MAX);
    }
    if (d.kind === 'bsess') {
      const ds = v => v === undefined || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)), tx = (v, n) => v === undefined || (typeof v === 'string' && v.length <= n);
      return typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 80 && optNum(d.riskPct, 0.01, 100) && optNum(d.maxDDR, 0.01, 1e6) && optNum(d.targetR, 0.01, 1e6) &&
        ds(d.deadline) && ds(d.from) && ds(d.to) && tx(d.assets, 200) && tx(d.tfs, 100) && tx(d.notes, 1000) &&
        (d.archived === undefined || typeof d.archived === 'boolean') && optNum(d.createdAt, 0, T_MAX);
    }
    if (d.kind === 'bacc') {
      return typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= 80 && fin(d.startBalance) && d.startBalance > 0 && d.startBalance <= 1e12 &&
        fin(d.riskPct) && d.riskPct >= 0.01 && d.riskPct <= 100 && (d.currency === undefined || CURRENCIES.indexOf(d.currency) >= 0) &&
        (d.archived === undefined || typeof d.archived === 'boolean') && optNum(d.createdAt, 0, T_MAX);
    }
    if (d.kind === 'btrade') {
      const id80 = v => v === undefined || (typeof v === 'string' && v.length <= 80);
      return id80(d.testId) && id80(d.sessionId) && id80(d.accountId) && (d.dir === 'long' || d.dir === 'short') && fin(d.r) && Math.abs(d.r) <= 1000 &&
        optNum(d.time, 0, T_MAX) && (d.symbol === undefined || (typeof d.symbol === 'string' && d.symbol.length <= 40)) &&
        optNum(d.entry, 1e-9, 1e9) && optNum(d.sl, 1e-9, 1e9) && optNum(d.exit, 1e-9, 1e9) &&
        (d.note === undefined || (typeof d.note === 'string' && d.note.length <= 200)) && optNum(d.createdAt, 0, T_MAX);
    }
    if (d.kind === 'adjust') {
      return typeof d.accountId === 'string' && d.accountId.length <= 80 && fin(d.amount) && d.amount !== 0 && Math.abs(d.amount) < 1e12 &&
        fin(d.time) && d.time >= 0 && d.time <= T_MAX && (d.note === undefined || (typeof d.note === 'string' && d.note.length <= 200)) &&
        (d.type === undefined || ADJ_TYPES.indexOf(d.type) >= 0);
    }
    if (d.kind === 'topicimg') return typeof d.topicId === 'string' && d.topicId.length <= 80 && typeof d.data === 'string' && d.data.indexOf('data:image/jpeg;base64,') === 0 && d.data.length <= 800000 && /^[A-Za-z0-9+/=,:;a-z-]*$/.test(d.data) && optNum(d.createdAt, 0, T_MAX);
    if (d.kind === 'topic') {
      const ids = (v, n) => v === undefined || (Array.isArray(v) && v.length <= n && v.every(x => typeof x === 'string' && x.length <= 80));
      return typeof d.title === 'string' && d.title.trim().length > 0 && d.title.length <= 120 && (d.desc === undefined || (typeof d.desc === 'string' && d.desc.length <= 5000)) &&
        (d.entries === undefined || (Array.isArray(d.entries) && d.entries.length <= 500 && d.entries.every(e => e && typeof e.id === 'string' && e.id.length <= 80 && typeof e.text === 'string' && e.text.length <= 2000 && fin(e.t) && e.t >= 0 && e.t <= T_MAX))) &&
        ids(d.setupIds, 50) && (d.pinned === undefined || typeof d.pinned === 'boolean') && (d.archived === undefined || typeof d.archived === 'boolean') && optNum(d.createdAt, 0, T_MAX) && optNum(d.updatedAt, 0, T_MAX);
    }
    if (d.kind === 'resource') {
      return typeof d.title === 'string' && d.title.length > 0 && d.title.length <= 120 && typeof d.url === 'string' && d.url.length <= 500 && /^https:\/\/\S+$/i.test(d.url) &&
        (d.pinned === undefined || typeof d.pinned === 'boolean') && (d.archived === undefined || typeof d.archived === 'boolean') && optNum(d.createdAt, 0, T_MAX);
    }
    if (d.kind === 'asset') {
      return typeof d.symbol === 'string' && d.symbol.length > 0 && d.symbol.length <= 40 && typeof d.accountId === 'string' &&
        fin(d.pipSize) && d.pipSize > 0 && d.pipSize < 1e9 && fin(d.pipValue) && d.pipValue > 0 && d.pipValue < 1e9 &&
        optNum(d.commission, 0, 1e6) && optNum(d.swapLong, -1e6, 1e6) && optNum(d.swapShort, -1e6, 1e6) && optNum(d.tripleDay, -1, 6);
    }
    if (d.kind === 'trade') {
      if (typeof d.accountId !== 'string' || typeof d.symbol !== 'string' || d.symbol.length > 40) return false;
      if (d.dir !== 'long' && d.dir !== 'short') return false;
      if (!(fin(d.entry) && d.entry > 0 && d.entry < 1e9 && fin(d.sl) && d.sl > 0 && d.sl < 1e9)) return false;
      if (!(fin(d.lot) && d.lot > 0 && d.lot <= 1e4 && fin(d.pipSize) && d.pipSize > 0 && d.pipSize < 1e9 && fin(d.pipValue) && d.pipValue > 0 && d.pipValue < 1e9)) return false;
      if (!(d.tp === undefined || d.tp === null || (fin(d.tp) && d.tp > 0 && d.tp < 1e9))) return false;
      if (!(fin(d.entryTime) && d.entryTime >= T_MIN && d.entryTime <= T_MAX)) return false;
      if (d.status !== 'open' && d.status !== 'closed') return false;
      if (d.status === 'closed' && !(fin(d.exit) && d.exit > 0 && d.exit < 1e9 && fin(d.exitTime) && d.exitTime >= d.entryTime && d.exitTime <= T_MAX)) return false;
      if (!optNum(d.commission, 0, 1e7) || !optNum(d.swap, -1e7, 1e7) || !optNum(d.netOverride, -1e9, 1e9) || !optNum(d.createdAt, 0, T_MAX)) return false;
      if (!optStr(d.setupId, 80) || !optStr(d.errorId, 80) || !optStr(d.assetId, 80)) return false;
      if (d.topicIds !== undefined && !(Array.isArray(d.topicIds) && d.topicIds.length <= 20 && d.topicIds.every(x => typeof x === 'string' && x.length <= 80))) return false;
      if (d.links !== undefined && d.links !== null) {
        if (typeof d.links !== 'object' || Array.isArray(d.links)) return false;
        for (const k of Object.keys(d.links)) if (!optStr(d.links[k], 500)) return false;
      }
      if (d.slMoves !== undefined && d.slMoves !== null) {
        if (!Array.isArray(d.slMoves) || d.slMoves.length > 50) return false;
        for (const m of d.slMoves) if (!m || !fin(m.from) || !fin(m.to) || !fin(m.t)) return false;
      }
      return true;
    }
    return false;
  }
  function cleanList(list, def, withNotes) {
    if (!Array.isArray(list)) return def;
    const out = [], seen = new Set();
    for (const x of list) {
      if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !ID_RE.test(x.id) || seen.has(x.id) || typeof x.name !== 'string' || !x.name.trim()) continue;
      seen.add(x.id);
      const o = { id: x.id, name: x.name.trim().slice(0, 80), archived: x.archived === true };
      if (withNotes) {
        o.notes = typeof x.notes === 'string' ? x.notes.slice(0, 3000) : '';
        o.links = Array.isArray(x.links) ? x.links.filter(l => l && typeof l.url === 'string' && /^https:\/\//i.test(l.url) && l.url.length <= 500).slice(0, 10).map(l => ({ url: l.url, label: typeof l.label === 'string' ? l.label.slice(0, 80) : '' })) : [];
      }
      out.push(o);
    }
    return out.length || !list.length ? out : def;
  }
  function mergeSettings(saved) {
    const d = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    if (!saved || typeof saved !== 'object') return d;
    const num = (k, lo, hi) => { if (fin(saved[k]) && saved[k] >= lo && saved[k] <= hi) d[k] = saved[k]; };
    num('tzOffset', -12, 14); num('minSample', 5, 1000); num('winWeeksN', 4, 104); num('warn1', 1, 100); num('warn2', 1, 100);
    num('bucketMin', 3, 1000); num('errLossR', 0.5, 1000); num('defaultRisk', 0.01, 10); num('maxTradesDay', 0, 100); num('maxLossDayR', 0, 100);
    for (const k of Object.keys(d)) {
      if (['tzOffset', 'minSample', 'winWeeksN', 'warn1', 'warn2', 'bucketMin', 'errLossR', 'defaultRisk', 'maxTradesDay', 'maxLossDayR', 'heroStats', 'th', 'setups', 'errors', 'sessions', 'sessionsV', 'theme'].indexOf(k) >= 0) continue;
      if (saved[k] !== undefined && saved[k] !== null && typeof saved[k] === typeof d[k]) d[k] = saved[k];
    }
    if (Array.isArray(saved.heroStats) && saved.heroStats.length === 3 && saved.heroStats.every(x => HERO_OPTS.indexOf(x) >= 0)) d.heroStats = saved.heroStats.slice();
    if (saved.theme === 'light' || saved.theme === 'dark' || saved.theme === 'auto') d.theme = saved.theme;
    if (saved.th && typeof saved.th === 'object') {
      for (const t of Object.keys(d.th)) {
        const v = saved.th[t];
        if (v && typeof v === 'object' && fin(v.ok) && fin(v.warn)) d.th[t] = { ok: v.ok, warn: v.warn };
      }
    }
    d.setups = cleanList(saved.setups, d.setups, true);
    d.errors = cleanList(saved.errors, d.errors, false);
    if (saved.sessionsV === 2 && Array.isArray(saved.sessions)) {
      const ss = saved.sessions.filter(x => x && typeof x.name === 'string' && x.name.length <= 40 && typeof x.tz === 'string' && SESSION_TZS.indexOf(x.tz) >= 0 && fin(x.start) && x.start >= 0 && x.start <= 24 && fin(x.end) && x.end >= 0 && x.end <= 24).map(x => ({ name: x.name, tz: x.tz, start: x.start, end: x.end }));
      if (ss.length === saved.sessions.length && ss.length) d.sessions = ss;
    }
    return d;
  }

  /* Offset of a time zone from UTC at a moment, in minutes (follows daylight saving time). */
  function offsetMin(ms, tz) { return Math.round(tzOffsetMs(ms, tz) / 60000); }
  /* Next daylight-saving change of a zone after a moment: { ms, from, to } in minutes, or null. */
  function nextDst(tz, fromMs) {
    const STEP = 6 * 3600000, base = offsetMin(fromMs, tz);
    for (let t = fromMs; t < fromMs + 400 * 86400000; t += STEP) {
      if (offsetMin(t + STEP, tz) !== base) {
        let lo = t, hi = t + STEP;
        while (hi - lo > 60000) { const mid = Math.floor((lo + hi) / 2); if (offsetMin(mid, tz) === base) lo = mid; else hi = mid; }
        const ms = Math.round(hi / 60000) * 60000; return { ms, from: base, to: offsetMin(ms + 60000, tz) };
      }
    }
    return null;
  }
  /* Session of a moment. Sessions run on the clock of their own market, so they follow its daylight saving time.
     When several are open, the one that opened most recently wins. Outside all of them: Off-hours. */
  function sessionOf(ms, S) {
    let best = null, bestAge = 1e9;
    for (const s of S.sessions) {
      let h;
      if (s.tz) { const p = tzParts(ms, s.tz); h = (p.hour % 24) + p.minute / 60; }
      else { const p = localParts(ms, S.tzOffset); h = p.h + p.mi / 60; }
      const a = s.start, b = s.end;
      const inn = a < b ? (h >= a && h < b) : (a > b ? (h >= a || h < b) : false);
      if (!inn) continue;
      const age = (h - a + 24) % 24;
      if (age < bestAge) { bestAge = age; best = s.name; }
    }
    return best || 'Off-hours';
  }

  function periodRange(p, from, to, nowMs, off) {
    if (!p || p === 'all') return null;
    const lp = localParts(nowMs, off);
    const mid = Date.UTC(lp.y, lp.m - 1, lp.d) - off * H;
    if (p === 'day') return { from: mid, to: mid + DAY };
    if (p === 'week') { const s = mid - ((lp.wd + 6) % 7) * DAY; return { from: s, to: s + 7 * DAY }; }
    if (p === 'month') return { from: Date.UTC(lp.y, lp.m - 1, 1) - off * H, to: Date.UTC(lp.y, lp.m, 1) - off * H };
    if (p === 'quarter') { const q = Math.floor((lp.m - 1) / 3) * 3; return { from: Date.UTC(lp.y, q, 1) - off * H, to: Date.UTC(lp.y, q + 3, 1) - off * H }; }
    if (p === 'year') return { from: Date.UTC(lp.y, 0, 1) - off * H, to: Date.UTC(lp.y + 1, 0, 1) - off * H };
    if (p === 'custom') {
      const f = parseDate(from), t = parseDate(to);
      return { from: f != null ? f - off * H : -Infinity, to: t != null ? t - off * H + DAY : Infinity };
    }
    return null;
  }

  /* ---------- single trade ---------- */
  function calcTrade(t, acc) {
    const o = {};
    const dirS = t.dir === 'long' ? 1 : -1;
    const slDist = Math.abs(t.entry - t.sl);
    const ps = t.pipSize, pv = t.pipValue;
    const r6 = v => Math.round(v * 1e6) / 1e6;
    o.slPips = ps ? r6(slDist / ps) : null;
    o.risk = ps && pv ? o.slPips * pv * t.lot : null;
    o.riskPct = o.risk != null && acc && acc.size ? (o.risk / acc.size) * 100 : null;
    o.rrPlan = t.tp != null && slDist > 0 ? Math.abs(t.tp - t.entry) / slDist : null;
    o.net = null; o.gross = null; o.R = null; o.rrFact = null; o.pips = null; o.durMin = null;
    if (t.status === 'closed' && t.exit != null) {
      o.pips = ps ? r6((dirS * (t.exit - t.entry)) / ps) : null;
      o.gross = ps && pv ? o.pips * pv * t.lot : null;
      if (t.netOverride != null) o.net = t.netOverride;
      else if (o.gross != null) o.net = o.gross - (t.commission || 0) - (t.swap || 0);
      if (o.net != null && Math.abs(o.net) < 0.005) o.net = 0;
      o.R = o.net != null && o.risk > 0 ? o.net / o.risk : null;
      o.rrFact = slDist > 0 ? (dirS * (t.exit - t.entry)) / slDist : null;
      o.durMin = t.exitTime != null && t.entryTime != null ? (t.exitTime - t.entryTime) / 60000 : null;
    }
    return o;
  }
  const byExit = (a, b) => (a.t.exitTime - b.t.exitTime) || String(a.t.id).localeCompare(String(b.t.id));
  const isDone = x => x.t.status === 'closed' && x.c.net != null && x.c.R != null && x.t.exitTime != null;

  /* ---------- curves ---------- */
  function curve(list, key) {
    const pts = [{ i: 0, v: 0, peak: 0, time: list.length ? (list[0].t.entryTime || list[0].t.exitTime) : null }];
    let v = 0, peak = 0;
    list.forEach((x, i) => {
      v += x.c[key];
      if (v > peak) peak = v;
      pts.push({ i: i + 1, v, peak, time: x.t.exitTime });
    });
    return pts;
  }
  function ddInfo(pts, nowMs) {
    let peak = 0, peakT = pts[0].time, maxDD = 0, longest = 0, under = false;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p.v >= peak) {
        if (under) longest = Math.max(longest, p.time - peakT);
        under = false; peak = p.v; peakT = p.time;
      } else {
        under = true;
        maxDD = Math.max(maxDD, peak - p.v);
      }
    }
    const last = pts[pts.length - 1];
    const cur = Math.max(0, last.peak - last.v);
    let curUnderMs = 0;
    if (under) { curUnderMs = nowMs - peakT; longest = Math.max(longest, curUnderMs); }
    return { maxDD, cur, longestMs: longest, curUnderMs };
  }
  function streaks(list) {
    const seq = list.filter(x => x.c.net !== 0).map(x => (x.c.net > 0 ? 1 : -1));
    let cur = 0, curType = 0, maxLoss = 0, maxWin = 0, run = 0, runT = 0;
    for (const s of seq) {
      if (s === runT) run++; else { runT = s; run = 1; }
      if (s < 0) maxLoss = Math.max(maxLoss, run); else maxWin = Math.max(maxWin, run);
    }
    if (seq.length) { cur = run; curType = runT; }
    return { cur, curType, maxLoss, maxWin };
  }
  function winWeeks(list, n, off) {
    const m = new Map();
    list.forEach(x => { const k = weekKey(x.t.exitTime, off); m.set(k, (m.get(k) || 0) + x.c.net); });
    const keys = [...m.keys()].sort((a, b) => b - a).slice(0, n);
    const wins = keys.filter(k => m.get(k) > 0).length;
    return { weeks: keys.length, wins, pct: keys.length ? (wins / keys.length) * 100 : null };
  }

  /* ---------- stability ---------- */
  function rank(v, ok, warn, higherBetter) {
    const e = 1e-9;
    if (higherBetter) return v >= ok - e ? 'ok' : v >= warn - e ? 'warn' : 'bad';
    return v <= ok + e ? 'ok' : v <= warn + e ? 'warn' : 'bad';
  }
  function stability(allItems, S, nowMs) {
    const list = allItems.filter(isDone).sort(byExit);
    const n = list.length, min = S.minSample, th = S.th;
    const items = [];
    const need = Math.max(0, min - n);
    const mk = (id, status, data, muted) => items.push({ id, status: muted ? 'muted' : status, rawStatus: status, muted: !!muted, need: muted ? need : 0, data });

    // 1. Expectancy
    const rs = list.map(x => x.c.R);
    const e20 = mean(rs.slice(-20)), e50 = n >= 50 ? mean(rs.slice(-50)) : null;
    const trend = e50 == null ? 0 : (e20 > e50 + 0.05 ? 1 : e20 < e50 - 0.05 ? -1 : 0);
    mk('exp', e20 == null ? 'ok' : rank(e20, th.exp.ok, th.exp.warn, true), { e20, e50, trend, n20: Math.min(20, n) }, n < min);

    // 3. Equity and drawdown (R)
    const cR = curve(list, 'R'), dd = ddInfo(cR, nowMs);
    mk('dd', rank(dd.cur, th.ddR.ok, th.ddR.warn, false), { cur: dd.cur, max: dd.maxDD, longestMs: dd.longestMs, total: cR[cR.length - 1].v }, n < min);

    // 4. Streaks (facts, not statistics: never muted by sample size)
    const st = streaks(list);
    const curLoss = st.curType < 0 ? st.cur : 0;
    mk('streak', n === 0 ? 'ok' : rank(curLoss, th.lossStreak.ok, th.lossStreak.warn, false), { cur: st.cur, curType: st.curType, maxLoss: st.maxLoss, maxWin: st.maxWin }, n === 0);

    // 5. Share of trades without error
    const clean = list.filter(x => !x.t.errorId && !(x.t.slMoves && x.t.slMoves.length)).length;
    const cleanPct = n ? (clean / n) * 100 : null;
    mk('noErr', cleanPct == null ? 'ok' : rank(cleanPct, th.noErr.ok, th.noErr.warn, true), { pct: cleanPct, clean, n }, n < min);

    // 6. Win weeks
    const ww = winWeeks(list, S.winWeeksN, S.tzOffset);
    const wwMuted = ww.weeks < 4;
    items.push({ id: 'weeks', status: wwMuted ? 'muted' : rank(ww.pct, th.winWeeks.ok, th.winWeeks.warn, true), rawStatus: wwMuted ? 'ok' : rank(ww.pct, th.winWeeks.ok, th.winWeeks.warn, true), muted: wwMuted, need: wwMuted ? 4 - ww.weeks : 0, needUnit: 'weeks', data: ww });

    const live = items.filter(i => !i.muted);
    const bad = live.filter(i => i.status === 'bad').length;
    const warn = live.filter(i => i.status === 'warn').length;
    let overall;
    if (n < min) overall = 'nodata';
    else if (bad >= 2) overall = 'unstable';
    else if (bad === 1 || warn >= 1) overall = 'attention';
    else overall = 'stable';
    return { n, need, overall, items, curveR: cR, dd, list };
  }

  /* ---------- backtest ---------- */
  /* R of a simulated trade from prices: distance to the exit over the distance to the stop. */
  function btR(dir, entry, sl, exit) {
    if (![entry, sl, exit].every(v => typeof v === 'number' && isFinite(v) && v > 0)) return null;
    const d = Math.abs(entry - sl);
    if (!(d > 0)) return null;
    return Math.round((dir === 'short' ? -1 : 1) * (exit - entry) / d * 1e4) / 1e4;
  }
  const BT_MIN = 30, BT_GOOD = 100;
  /* rs: results in R, in time order. The verdict asks: is the average result above zero beyond luck (95% lower bound)? */
  function btStats(rs) {
    const n = rs.length, wins = rs.filter(r => r > 0), loss = rs.filter(r => r < 0);
    const tot = rs.reduce((a, b) => a + b, 0), exp = n ? tot / n : null;
    const gw = wins.reduce((a, b) => a + b, 0), gl = -loss.reduce((a, b) => a + b, 0);
    const sd = n > 1 ? Math.sqrt(rs.reduce((a, r) => a + (r - exp) * (r - exp), 0) / (n - 1)) : null;
    const lo = sd == null ? null : exp - 1.96 * sd / Math.sqrt(n);
    let v = 0, peak = 0, peakIdx = 0, maxDD = 0, curDD = 0, run = 0, runT = 0, maxLoss = 0, maxWin = 0, ddFrom = 0, ddTo = 0;
    const curve = [0];
    rs.forEach((r, i) => {
      v += r; curve.push(v);
      if (v > peak) { peak = v; peakIdx = i + 1; }
      curDD = peak - v;
      if (curDD > maxDD + 1e-12) { maxDD = curDD; ddFrom = peakIdx; ddTo = i + 1; }
      if (r !== 0) { const s = r > 0 ? 1 : -1; if (s === runT) run++; else { runT = s; run = 1; } if (s < 0) maxLoss = Math.max(maxLoss, run); else maxWin = Math.max(maxWin, run); }
    });
    let ddRecover = null;
    if (maxDD > 0) for (let j = ddTo + 1; j < curve.length; j++) if (curve[j] >= curve[ddFrom] - 1e-9) { ddRecover = j; break; }
    const avgWin = wins.length ? gw / wins.length : null, avgLoss = loss.length ? gl / loss.length : null;
    let verdict = 'early';
    if (n >= BT_MIN) verdict = exp <= 0 ? 'noedge' : lo > 0 ? 'edge' : 'unproven';
    return {
      n, wins: wins.length, losses: loss.length, be: n - wins.length - loss.length, total: tot, exp, lo, sd,
      wr: wins.length + loss.length ? wins.length / (wins.length + loss.length) * 100 : null,
      pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : null, avgWin, avgLoss, payoff: avgWin != null && avgLoss ? avgWin / avgLoss : null,
      maxDD, curDD, ddFrom, ddTo, ddRecover, maxLoss, maxWin, curve, verdict, min: BT_MIN, good: BT_GOOD
    };
  }

  /* ---------- prop control ---------- */
  function lvl(pct, S) { return pct >= 100 ? 'breach' : pct >= S.warn2 ? 'danger' : pct >= S.warn1 ? 'warn' : 'ok'; }
  /* Risk check against the account limit. Never blocks a trade, only grades it.
     warn: above the limit; bad: above 1.5x the limit. vsAvg: 2x or more of the average of earlier trades (needs 3). */
  const RISK_BAD = 1.5, RISK_AVG = 2, RISK_AVG_MIN = 3;
  function riskCheck(riskPct, limit, prevPcts) {
    const o = { lvl: 'ok', limit, ratio: null, avg: null, avgN: 0, avgRatio: null, overLimit: false, overAvg: false };
    if (riskPct == null || !(riskPct > 0)) return o;
    const rp = Math.round(riskPct * 100) / 100;
    if (limit > 0) {
      o.ratio = riskPct / limit;
      if (rp > limit) { o.overLimit = true; o.lvl = rp > Math.round(limit * RISK_BAD * 100) / 100 ? 'bad' : 'warn'; }
    }
    const prev = (prevPcts || []).filter(v => v > 0);
    if (prev.length >= RISK_AVG_MIN) {
      o.avg = mean(prev); o.avgN = prev.length; o.avgRatio = riskPct / o.avg;
      if (o.avgRatio >= RISK_AVG) { o.overAvg = true; if (o.lvl === 'ok') o.lvl = 'warn'; }
    }
    return o;
  }

  function propState(acc, items, S, nowMs, adjs) {
    adjs = (adjs || []).filter(j => fin(j.amount) && fin(j.time)).slice().sort((p, q) => p.time - q.time);
    const tz = acc.resetTz || 'Europe/Berlin';
    const size = acc.size;
    const dLim = (size * acc.dailyPct) / 100, tLim = (size * acc.totalPct) / 100;
    const target = (size * (acc.payoutPct || 2)) / 100;
    const done = items.filter(x => x.t.status === 'closed' && x.c.net != null && x.t.exitTime != null).sort(byExit);
    const open = items.filter(x => x.t.status === 'open');
    const pnl = sum(done.map(x => x.c.net)) + sum(adjs.map(j => j.amount));
    const bal = size + pnl;
    const today = tzDayKey(nowMs, tz);
    const dayNet = sum(done.filter(x => tzDayKey(x.t.exitTime, tz) === today).map(x => x.c.net)) + sum(adjs.filter(j => tzDayKey(j.time, tz) === today).map(j => j.amount));
    const dLoss = Math.max(0, -dayNet), tLoss = Math.max(0, size - bal);
    const dPct = dLim > 0 ? (dLoss / dLim) * 100 : 0, tPct = tLim > 0 ? (tLoss / tLim) * 100 : 0;
    const dLeft = dLim - dLoss, tLeft = tLim - tLoss;
    const risks = done.slice(-20).map(x => x.c.risk).filter(v => v > 0);
    const avgRisk = risks.length ? mean(risks) : null;
    const left = v => (avgRisk ? Math.max(0, Math.floor(v / avgRisk + 1e-9)) : null);
    const lp = tzParts(nowMs, tz);
    const nextReset = zonedToUtc(lp.year, lp.month, lp.day + 1, 0, 0, tz);
    const openRisk = sum(open.map(x => x.c.risk || 0));
    // history replay
    const events = [];
    let b = size, curDay = null, dayAcc = 0, dayFlag = false, totalFlag = false, goalFlag = false;
    const flow = done.map(x => ({ time: x.t.exitTime, v: x.c.net })).concat(adjs.map(j => ({ time: j.time, v: j.amount }))).sort((p, q) => p.time - q.time);
    for (const e of flow) {
      const k = tzDayKey(e.time, tz);
      if (k !== curDay) { curDay = k; dayAcc = 0; dayFlag = false; }
      dayAcc += e.v; b += e.v;
      if (!dayFlag && dLim > 0 && dayAcc <= -dLim) { dayFlag = true; events.push({ type: 'daily', time: e.time, value: dayAcc }); }
      if (!totalFlag && tLim > 0 && size - b >= tLim) { totalFlag = true; events.push({ type: 'total', time: e.time, value: b - size }); }
      if (!goalFlag && b - size >= target) { goalFlag = true; events.push({ type: 'goal', time: e.time, value: b - size }); }
    }
    return {
      size, bal, pnl, dLim, tLim, target,
      dLoss, dPct, dLeft, dLvl: lvl(dPct, S), tLoss, tPct, tLeft, tLvl: lvl(tPct, S),
      progress: target > 0 ? Math.max(0, (pnl / target) * 100) : 0,
      avgRisk, dTrades: left(dLeft), tTrades: left(tLeft),
      nextReset, openRisk, openRiskPct: size ? (openRisk / size) * 100 : 0, openCount: open.length,
      events: events.reverse(), closedCount: done.length
    };
  }


  /* ---------- analytics (stage 2) ---------- */
  const val = (x, mode) => (mode === 'gross' ? x.c.gross : x.c.net);
  const rv = (x, mode) => { const v = val(x, mode); return v != null && x.c.risk > 0 ? v / x.c.risk : null; };
  function summary(list, mode) {
    const rows = list.filter(x => val(x, mode) != null && x.c.risk > 0).map(x => ({ x, v: val(x, mode), r: val(x, mode) / x.c.risk }));
    const wins = rows.filter(o => o.v > 0), loss = rows.filter(o => o.v < 0);
    const gw = sum(wins.map(o => o.v)), gl = -sum(loss.map(o => o.v));
    const dec = wins.length + loss.length;
    const plans = rows.map(o => o.x.c.rrPlan).filter(v => v != null), facts = rows.map(o => o.x.c.rrFact).filter(v => v != null);
    const avgWin = wins.length ? mean(wins.map(o => o.v)) : null, avgLoss = loss.length ? mean(loss.map(o => o.v)) : null;
    return {
      n: rows.length, wins: wins.length, losses: loss.length, wr: dec ? (wins.length / dec) * 100 : null,
      avgWin, avgLoss, ratio: avgWin != null && avgLoss != null ? avgWin / Math.abs(avgLoss) : null,
      total: sum(rows.map(o => o.v)), totalR: sum(rows.map(o => o.r)), expR: rows.length ? mean(rows.map(o => o.r)) : null,
      pf: gl > 0 ? gw / gl : gw > 0 ? Infinity : null, rrPlan: plans.length ? mean(plans) : null, rrFact: facts.length ? mean(facts) : null,
      avgLot: rows.length ? mean(rows.map(o => o.x.t.lot)) : null
    };
  }
  function groupBy(list, keyFn) {
    const m = new Map();
    list.forEach(x => { const k = keyFn(x); if (k == null || k === '') return; if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
    return m;
  }
  function periodTable(list, off, mode) {
    const lp = x => localParts(x.t.exitTime, off);
    const agg = keyFn => [...groupBy(list, keyFn).entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, a]) => ({ k, n: a.length, v: sum(a.map(x => val(x, mode))), r: sum(a.map(x => rv(x, mode) || 0)), lot: mean(a.map(x => x.t.lot)) }));
    const months = agg(x => { const p = lp(x); return p.y + '-' + pad(p.m); });
    const quarters = agg(x => { const p = lp(x); return p.y + '-Q' + (Math.floor((p.m - 1) / 3) + 1); });
    const years = agg(x => String(lp(x).y));
    const avg = a => (a.length ? { count: a.length, n: mean(a.map(o => o.n)), v: mean(a.map(o => o.v)), r: mean(a.map(o => o.r)), lot: mean(a.map(o => o.lot)) } : null);
    const sorted = months.slice().sort((a, b) => a.v - b.v);
    return { months, quarters, years, avgM: avg(months), avgQ: avg(quarters), avgY: avg(years), best: sorted.length ? sorted[sorted.length - 1] : null, worst: sorted.length ? sorted[0] : null };
  }
  function histogram(list, w, lo, hi) {
    const nb = Math.round((hi - lo) / w), bins = [];
    for (let i = 0; i < nb; i++) bins.push({ from: lo + i * w, to: lo + (i + 1) * w, n: 0 });
    list.forEach(x => { if (x.c.R == null) return; let i = Math.floor((x.c.R - lo) / w); i = Math.max(0, Math.min(nb - 1, i)); bins[i].n++; });
    return bins;
  }
  function errorCost(list) {
    const m = groupBy(list.filter(x => x.t.errorId), x => x.t.errorId);
    const rows = [...m.entries()].map(([id, a]) => ({ id, n: a.length, sumR: sum(a.map(x => x.c.R)), sumMoney: sum(a.map(x => x.c.net)), avgR: mean(a.map(x => x.c.R)) })).sort((a, b) => a.sumR - b.sumR);
    let v = 0, c = 0;
    const real = [0], clean = [0];
    list.forEach(x => { v += x.c.R; if (!x.t.errorId) c += x.c.R; real.push(v); clean.push(c); });
    const errTrades = list.filter(x => x.t.errorId);
    return { rows, real, clean, errN: errTrades.length, errR: sum(errTrades.map(x => x.c.R)) };
  }
  function rrRealized(list) {
    const winners = list.filter(x => x.c.net > 0 && x.t.tp != null && x.c.rrPlan > 0 && x.c.rrFact != null);
    const early = winners.filter(x => x.c.rrFact < x.c.rrPlan * 0.95);
    const losers = list.filter(x => x.c.net < 0 && x.c.rrFact != null);
    const worse = losers.filter(x => x.c.rrFact < -1.1), cut = losers.filter(x => x.c.rrFact > -0.9);
    const pct = (a, b) => (b ? (a / b) * 100 : null);
    return { winners: winners.length, early: early.length, earlyPct: pct(early.length, winners.length), missedR: sum(early.map(x => x.c.rrPlan - x.c.rrFact)), losers: losers.length, worse: worse.length, worsePct: pct(worse.length, losers.length), cut: cut.length, cutPct: pct(cut.length, losers.length) };
  }
  function durations(list) {
    const w = list.filter(x => x.c.net > 0 && x.c.durMin != null).map(x => x.c.durMin), l = list.filter(x => x.c.net < 0 && x.c.durMin != null).map(x => x.c.durMin);
    return { win: w.length ? mean(w) : null, loss: l.length ? mean(l) : null, nWin: w.length, nLoss: l.length };
  }
  function afterLosses(list, k, mode) {
    const byExit = list.slice().sort(byExit_);
    const exits = byExit.map(x => x.t.exitTime);
    const after = [], rest = [];
    list.forEach(x => {
      let lo = 0, hi = exits.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (exits[mid] <= x.t.entryTime) lo = mid + 1; else hi = mid; }
      let run = 0;
      for (let i = lo - 1; i >= 0 && byExit[i].c.net < 0; i--) run++;
      (run >= k ? after : rest).push(x);
    });
    return { after: summary(after, mode), rest: summary(rest, mode) };
  }
  function byExit_(a, b) { return (a.t.exitTime - b.t.exitTime) || String(a.t.id).localeCompare(String(b.t.id)); }
  function overtrading(list, off, mode) {
    const days = [...groupBy(list, x => dayKeyLocal(x.t.entryTime, off)).values()].map(a => ({ n: a.length, r: sum(a.map(x => rv(x, mode) || 0)) }));
    const labels = ['1', '2', '3', '4', '5+'];
    return labels.map((l, i) => {
      const d = days.filter(o => (i === 4 ? o.n >= 5 : o.n === i + 1));
      return { label: l, days: d.length, avgR: d.length ? mean(d.map(o => o.r)) : null, green: d.length ? (d.filter(o => o.r > 0).length / d.length) * 100 : null };
    });
  }
  function hourStats(list, off, mode) {
    const g = groupBy(list, x => localParts(x.t.entryTime, off).h), out = [];
    for (let h = 0; h < 24; h++) { const s = summary(g.get(h) || [], mode); out.push({ h, n: s.n, wr: s.wr, exp: s.expR }); }
    return out;
  }
  function heat(list, rowFn, colFn, mode) {
    const rows = groupBy(list, rowFn), out = new Map();
    for (const [r, a] of rows) {
      const cols = groupBy(a, colFn), m = new Map();
      for (const [c, b] of cols) { const s = summary(b, mode); m.set(c, { n: s.n, exp: s.expR }); }
      out.set(r, m);
    }
    return out;
  }
  function buildCards(list, S, setupName, errorName, mode) {
    const min = S.minSample, bmin = S.bucketMin, all = summary(list, mode);
    const strengthen = [], fix = [];
    const grp = (fn, nmin) => [...groupBy(list, fn).entries()].map(([k, a]) => ({ k, s: summary(a, mode) })).filter(o => o.s.n >= nmin);
    // setups
    const setups = grp(x => x.t.setupId, min);
    setups.filter(o => o.s.expR < 0).forEach(o => fix.push({ prio: 1, score: -o.s.expR, tab: 'setups', title: 'Stop or review', text: `Setup "${setupName(o.k)}" loses ${Math.abs(o.s.expR).toFixed(2)}R per trade over ${o.s.n} trades.` }));
    const bestSetup = setups.filter(o => o.s.expR > 0).sort((a, b) => b.s.expR - a.s.expR)[0];
    if (bestSetup) strengthen.push({ prio: 1, score: bestSetup.s.expR, tab: 'setups', title: 'Keep trading this setup', text: `"${setupName(bestSetup.k)}" earns +${bestSetup.s.expR.toFixed(2)}R per trade over ${bestSetup.s.n} trades.` });
    // errors
    const ec = errorCost(list);
    ec.rows.filter(r => r.sumR <= -S.errLossR).slice(0, 2).forEach((r, i) => fix.push({ prio: 2, score: -r.sumR, tab: 'errors', title: i ? 'Second leak' : 'Main leak', text: `"${errorName(r.id)}" cost ${Math.abs(r.sumR).toFixed(1)}R over ${r.n} trades.` }));
    // sessions
    const sess = grp(x => sessionOf(x.t.entryTime, S), bmin).filter(o => o.s.expR > 0 && (all.expR == null || o.s.expR > all.expR));
    const bs = sess.sort((a, b) => b.s.expR - a.s.expR)[0];
    if (bs) strengthen.push({ prio: 2, score: bs.s.expR, tab: 'time', title: 'Concentrate trading here', text: `${bs.k} session: +${bs.s.expR.toFixed(2)}R per trade over ${bs.s.n} trades.` });
    // assets
    const assets = grp(x => x.t.symbol, bmin);
    const strong = assets.filter(o => o.s.expR > 0 && all.wr != null && o.s.wr > all.wr).sort((a, b) => b.s.expR - a.s.expR)[0];
    if (strong) strengthen.push({ prio: 3, score: strong.s.expR, tab: 'assets', title: 'Strong instrument', text: `${strong.k}: win rate ${strong.s.wr.toFixed(0)}% and +${strong.s.expR.toFixed(2)}R per trade over ${strong.s.n} trades.` });
    const weak = assets.filter(o => o.s.expR < 0).sort((a, b) => a.s.expR - b.s.expR)[0];
    if (weak) fix.push({ prio: 4, score: -weak.s.expR, tab: 'assets', title: 'Weak instrument', text: `${weak.k} loses ${Math.abs(weak.s.expR).toFixed(2)}R per trade over ${weak.s.n} trades.` });
    // after losses
    const al = afterLosses(list, 2, mode);
    if (al.after.n >= Math.max(5, Math.floor(bmin / 2)) && al.after.expR < 0 && (al.rest.expR == null || al.after.expR < al.rest.expR)) fix.push({ prio: 3, score: -al.after.expR, tab: 'errors', title: 'Stop after 2 losses', text: `The next trade after 2 losses in a row averages ${al.after.expR.toFixed(2)}R over ${al.after.n} trades.` });
    const sortF = (a, b) => a.prio - b.prio || b.score - a.score;
    return { strengthen: strengthen.sort(sortF).slice(0, 3), fix: fix.sort(sortF).slice(0, 3) };
  }

  const api = {
    num, sum, mean, std, localParts, toInput, fromInput, dayKeyLocal, weekKey, parseDate, tzParts, zonedToUtc, tzDayKey, swapNights, validateDoc, offsetMin, nextDst, thPreset, thName, btStats, btR, CURRENCIES,
    DEFAULT_SETTINGS, mergeSettings, sessionOf, periodRange, calcTrade, byExit, isDone, curve, ddInfo, streaks, winWeeks,
    stability, propState, lvl, riskCheck, ADJ_TYPES,
    val, rv, summary, groupBy, periodTable, histogram, errorCost, rrRealized, durations, afterLosses, overtrading, hourStats, heat, buildCards
  };
  root.TJCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
