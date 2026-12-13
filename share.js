/* Trade Journal: shareable trade image (1920x1080, black background). */
(function () {
  'use strict';
  const TJ = window.TJ, C = TJ.C, S = TJ.S, esc = TJ.esc, A = TJ.act, { px, toast } = TJ;
  const W = 1920, H = 1080, M = 80, BLUE = '#3b82f6', RED = '#ef4444', FONT = '"Inter","Segoe UI",Helvetica,Arial,sans-serif';

  function metrics(t, curPrice) {
    const acc = S.accMap.get(t.accountId) || {};
    let x = null;
    if (t.status === 'closed') x = C.calcTrade(t, acc);
    else if (curPrice != null) x = C.calcTrade(Object.assign({}, t, { status: 'closed', exit: curPrice, exitTime: Date.now(), commission: 0, swap: 0, netOverride: null }), acc);
    const plan = C.calcTrade(Object.assign({}, t, { status: 'open' }), acc);
    return {
      R: x && x.R != null ? x.R : null,
      pct: x && x.net != null && acc.size > 0 ? (x.net / acc.size) * 100 : null,
      rr: plan.rrPlan
    };
  }
  const dec = t => { const ps = t.pipSize || 0.0001; return ps >= 1 ? 1 : Math.round(-Math.log10(ps)) + 1; };
  const sg = (v, d, suf) => (v == null ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d) + suf);

  function layout(levels) {
    const top = 270, bot = 960, gap = 120;
    const ps = levels.map(l => l.p), hi = Math.max(...ps), lo = Math.min(...ps);
    const ys = levels.map(l => top + (hi === lo ? 0 : (hi - l.p) / (hi - lo)) * (bot - top));
    const order = levels.map((l, i) => i).sort((a, b) => ys[a] - ys[b]);
    for (let k = 1; k < order.length; k++) if (ys[order[k]] - ys[order[k - 1]] < gap) ys[order[k]] = ys[order[k - 1]] + gap;
    const over = ys[order[order.length - 1]] - bot;
    if (over > 0) order.forEach(i => { ys[i] -= over; });
    return ys;
  }

  function fit(g, text, weight, px0, maxW) { let p = px0; for (; p > 40; p -= 4) { g.font = `${weight} ${p}px ${FONT}`; if (g.measureText(text).width <= maxW) break; } return p; }
  function draw(cv, t, curPrice) {
    const g = cv.getContext('2d'), mt = metrics(t, curPrice), long = t.dir === 'long';
    cv.width = W; cv.height = H;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.textBaseline = 'alphabetic';
    // header
    g.fillStyle = '#fff'; g.font = `700 92px ${FONT}`; g.textAlign = 'left';
    g.fillText(t.symbol, M, M + 84);
    const sw = g.measureText(t.symbol).width, tag = long ? 'LONG' : 'SHORT';
    g.font = `700 38px ${FONT}`;
    const tw = g.measureText(tag).width;
    g.strokeStyle = '#fff'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(M + sw + 36, M + 28, tw + 44, 66, 12); g.stroke();
    g.fillText(tag, M + sw + 58, M + 76);
    g.font = `500 36px ${FONT}`; g.textAlign = 'right';
    g.fillText(TJ.fdt(t.entryTime), W - M, M + 76);
    // ladder
    const LX = M, RX = 1180;
    const levels = [{ k: 'ENTRY', p: t.entry, c: '#fff' }, { k: 'SL', p: t.sl, c: RED }];
    if (t.tp != null) levels.push({ k: 'TP', p: t.tp, c: BLUE });
    const ys = layout(levels), yOf = k => ys[levels.findIndex(l => l.k === k)];
    const ye = yOf('ENTRY');
    g.fillStyle = 'rgba(239,68,68,0.14)'; g.fillRect(LX, Math.min(ye, yOf('SL')), RX - LX, Math.abs(yOf('SL') - ye));
    if (t.tp != null) { g.fillStyle = 'rgba(59,130,246,0.14)'; g.fillRect(LX, Math.min(ye, yOf('TP')), RX - LX, Math.abs(yOf('TP') - ye)); }
    levels.forEach((l, i) => {
      const y = ys[i];
      g.strokeStyle = l.c; g.lineWidth = 5; g.beginPath(); g.moveTo(LX, y); g.lineTo(RX, y); g.stroke();
      g.fillStyle = l.c; g.font = `700 54px ${FONT}`;
      g.textAlign = 'left'; g.fillText(l.k, LX + 28, y - 20);
      g.textAlign = 'right'; g.fillText(l.p.toFixed(dec(t)), RX - 28, y - 20);
    });
    // divider
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(1260, 250); g.lineTo(1260, 980); g.stroke();
    // right panel
    const PX = 1320;
    g.fillStyle = '#fff'; g.textAlign = 'left';
    g.font = `600 38px ${FONT}`; g.fillText('NET PNL', PX, 300);
    { const v = sg(mt.R, 2, 'R'); fit(g, v, 700, 150, 520); g.fillText(v, PX, 450); }
    g.font = `600 56px ${FONT}`; g.fillText(sg(mt.pct, 2, '%'), PX, 530);
    g.font = `600 38px ${FONT}`; g.fillText('RR', PX, 700);
    { const v = mt.rr == null ? '—' : '1 : ' + mt.rr.toFixed(2); fit(g, v, 700, 130, 520); g.fillText(v, PX, 830); }
  }

  TJ.shareImage = function (id) {
    const t = S.docs.get(id);
    if (!t) return;
    const open = t.status !== 'closed';
    const m = TJ.modal(`<div class="mh"><h2>Trade image, ${esc(t.symbol)}</h2><button class="btn ghost sm" data-act="close-modal">Close</button></div>
      <div class="hint" style="margin-bottom:8px">1920 x 1080. Shows entry, take profit, stop loss, Net PnL in R and percent of the account, and the planned RR. No money amounts.</div>
      ${open ? '<div class="form"><div class="field"><label for="si-cur">Current price (for Net PnL of an open trade)</label><input id="si-cur" class="num" inputmode="decimal" autocomplete="off" placeholder="Leave empty to show a dash"></div></div>' : ''}
      <img id="si-img" alt="Trade image preview" style="width:100%;height:auto;display:block;border:1px solid var(--line,#333);border-radius:8px;margin-top:8px;background:#000">
      <div class="mf"><button class="btn" data-act="close-modal">Close</button><button class="btn primary" id="si-save">Save PNG</button></div>`, { wide: true });
    const cv = document.createElement('canvas');
    const img = m.el.querySelector('#si-img');
    const cur = () => { const i = m.el.querySelector('#si-cur'); return i && i.value.trim() !== '' ? C.num(i.value) : null; };
    const redraw = () => { draw(cv, t, open ? cur() : null); img.src = cv.toDataURL('image/png'); };
    redraw();
    const ci = m.el.querySelector('#si-cur');
    if (ci) ci.addEventListener('input', redraw);
    m.el.querySelector('#si-save').addEventListener('click', () => {
      if (!TJ.downloads) { toast('Saving is unavailable here. Press and hold the image to save it.'); return; }
      cv.toBlob(async b => {
        if (!b) { toast('Could not build the image.'); return; }
        try { await TJ.downloads.save({ filename: `${t.symbol}-${C.dayKeyLocal(t.entryTime, S.settings.tzOffset)}.png`, data: b }); toast('Image saved'); }
        catch (e) { if (!e || e.code !== 'declined') toast('Could not save the image.'); }
      }, 'image/png');
    });
  };
})();
