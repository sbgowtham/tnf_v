/* =====================================================================
   SQL Arcade scene kit: reusable choreographies built on engine.js
     Kit.pipeline  rows ride a belt through stations (filter / transform),
                   optional sort rack, LIMIT, or a single summary row
     Kit.groups    rows drop into bins, each bin becomes one row (HAVING)
     Kit.lineup    rows line up in window order (optionally per partition),
                   get annotated one by one, then deliver or collapse
     Kit.pairs     join choreography: INNER / LEFT / RIGHT / FULL
   Each returns a level object {draw, under, over, play} for SQLGAME.init.
   ===================================================================== */
(function(){
'use strict';
const SRC = {x:20, y:36, w:186, h:476};
const RES = {x:848, y:190, w:140, h:230};
const BELT = 300;
const Kit = window.Kit = {SRC, RES, BELT};

function srcSlot(n, i){
  const cols = n > 6 ? 2 : 1, rows = Math.ceil(n/cols), dy = Math.min(84, (SRC.h - 50)/rows);
  return [cols === 1 ? SRC.x + SRC.w/2 : SRC.x + 50 + (i % 2)*88, SRC.y + 44 + Math.floor(i/cols)*dy];
}
function spawnTok(S, cfg, r, i, n, extra){
  const [x, y] = srcSlot(n, i);
  return S.spawn(Object.assign({kind:'tok', data:r, v:{}, idx:i, x, y, z:2, spd:cfg.spd || 220, color:cfg.color,
    w:cfg.w || 40, h:cfg.h || 28, label:cfg.tokLabel ? cfg.tokLabel(r) : '', labelY:cfg.labelY || 26}, extra || {}));
}
function frame(c, S, cfg){
  S.panel(c, SRC.x, SRC.y, SRC.w, SRC.h, {title:cfg.srcTitle || cfg.table, color:cfg.color, sub:cfg.srcSub || 'FROM'});
  S.panel(c, RES.x, RES.y, RES.w, RES.h, {title:'RESULT', color:'#3bff9e'});
}
function phase(c, S, y=18){ if(S.store.phase) S.pill(c, S.store.phase, 527, y, {bg:'rgba(5,7,14,.92)', color:'#ffcc33', size:11}); }
/* deliver rows one at a time so result order always matches the choreography */
function emitChips(S, ctl, items, color){
  items.forEach(it => { const h = {};
    ctl.do(S.T.cl(() => { h.c = S.chip(it.text || it.vals.map(S.fmt).join(' · '), it.x, it.y, RES.x + RES.w/2, RES.y + 110, it.vals, it.color || color); }),
           S.T.wt(.2), S.T.un(() => h.c.delivered)); });
}
Kit.emitChips = emitChips;

/* ------------------------------------------------------------------ pipeline */
const stationXs = n => ({1:[540], 2:[420, 660], 3:[360, 540, 720], 4:[330, 470, 610, 750]})[n];
Kit.pipeline = cfg => {
  const xs = stationXs(cfg.stations.length);
  const filters = cfg.stations.some(s => s.filter);
  const RACK = {x:286, y:360, w:530, h:80};
  return {
    draw(c, S){
      frame(c, S, cfg);
      if(filters) S.lot(c, 286, 456, 530, 70, cfg.rejectLabel || 'FILTERED OUT by WHERE', '#ff3b4e');
      if(cfg.sort || cfg.summary) S.lot(c, RACK.x, RACK.y, RACK.w, RACK.h, cfg.rackLabel || (cfg.summary ? 'COUNTED' : 'ORDER BY rack · waits for every row'), '#22d3ee');
      if(cfg.panel) S.panel(c, cfg.panel.x, cfg.panel.y, cfg.panel.w, cfg.panel.h, {title:cfg.panel.title, color:cfg.panel.color || cfg.color});
      if(cfg.draw) cfg.draw(c, S);
    },
    under(c, S, t){ S.belt(c, SRC.x + SRC.w + 6, RES.x, BELT, 52, t, 60, cfg.beltColor || '#2a3150'); },
    over(c, S, t){
      cfg.stations.forEach((stn, k) => {
        const x = xs[k], st = S.store['s' + k], on = st && S.time - st.t < .7;
        c.save(); c.fillStyle = '#0d1222'; c.strokeStyle = on ? (st.ok ? '#3bff9e' : '#ff3b4e') : (stn.color || cfg.color); c.lineWidth = 2;
        S.rr(c, x - 68, BELT - 142, 136, 78, 10); c.fill(); c.stroke();
        S.text(c, stn.title, x, BELT - 122, {size:13, font:'Anton', weight:'400', color:on ? (st.ok ? '#3bff9e' : '#ff3b4e') : (stn.color || cfg.color)});
        String(stn.sub || '').split('\n').forEach((l, i) => S.text(c, l, x, BELT - 100 + i*13, {size:9, color:'#8a93b8', weight:'400'}));
        c.fillStyle = on ? (st.ok ? '#3bff9e' : '#ff3b4e') : '#2a3150'; c.fillRect(x - 3, BELT - 64, 6, 26);
        c.restore();
        if(on && st.show) S.pill(c, st.show, x, BELT - 150, {bg:st.ok ? '#3bff9e' : '#ff3b4e', color:'#05070e', size:10});
      });
      if(cfg.panel && cfg.panel.lines) cfg.panel.lines(S).forEach((l, i) => {
        const P = cfg.panel, txt = typeof l === 'string' ? l : l.text, hot = typeof l === 'object' && l.hot;
        const col = typeof l === 'object' && l.color ? l.color : hot ? '#3bff9e' : '#cfe6ff';
        S.text(c, txt, P.x + (P.align === 'left' ? 16 : P.w/2), P.y + 30 + i*(P.lh || 18), {size:P.size || 11, color:col, align:P.align || 'center'});
      });
      if(cfg.over) cfg.over(c, S, t);
      phase(c, S);
    },
    play(S){
      const rows = cfg.rows ? cfg.rows(S) : S.rows(cfg.table), n = rows.length, st = S.store;
      const toks = rows.map((r, i) => spawnTok(S, cfg, r, i, n));
      let rej = 0, finished = 0; const rack = [];
      const ctl = S.ctrl().do(S.T.wt(.3));
      if(cfg.start) cfg.start(S, toks);
      toks.forEach(e => ctl.do(S.T.cl(() => { e.z = 4; e.do(S.T.hop(SRC.x + SRC.w + 34, BELT, 50, .5), S.T.cl(() => visit(e, 0))); }), S.T.wt(cfg.gap || 1.35)));
      function visit(e, k){
        if(k >= cfg.stations.length) return done(e);
        const stn = cfg.stations[k];
        e.do(S.T.mv(xs[k], BELT), S.T.wt(.15), S.T.cl(() => {
          const res = stn.act(e.data, e, S) || {};
          const ok = res.ok !== false;
          st['s' + k] = {t:S.time, ok, show:res.show};
          if(res.tag !== undefined) e.tag = res.tag === null ? null : {text:res.tag, bg:res.tagBg || stn.color || cfg.color, color:'#05070e', size:10};
          if(res.label !== undefined) e.label = res.label;
          if(res.say) S.bubble(e, res.say, ok ? (res.color || '#3bff9e') : '#ff3b4e', 1, ok);
          e.passed = ok;
        }), S.T.wt(stn.wait || .55), S.T.cl(() => {
          if(e.passed) visit(e, k + 1);
          else { const j = rej++; finished++; S.reject(e, 330 + (j % 7)*68, 496, 40, .35); }
        }));
      }
      function done(e){
        if(!cfg.sort && !cfg.summary){ finished++; return S.deliver(e, cfg.out(e.data, e), RES.x + 44, BELT); }
        const j = rack.length; rack.push(e);
        e.do(S.T.hop(RACK.x + 44 + j*62, RACK.y + 46, 50, .5), S.T.sc(.8, .2), S.T.cl(() => { finished++; e.racked = true; }));
      }
      if(cfg.sort || cfg.summary){
        S.after(() => finished === n && rack.every(e => e.racked), () => {
          const c2 = S.ctrl().do(S.T.wt(.4));
          if(cfg.summary){
            c2.do(S.T.cl(() => { st.phase = cfg.summaryPhase || 'every row counted → ONE summary row'; rack.forEach(e => e.do(S.T.fd(.3, .4))); }), S.T.wt(.5));
            emitChips(S, c2, cfg.summary(S, rack, toks).map(vals => ({vals, x:RACK.x + RACK.w/2, y:RACK.y + 40})), cfg.chipColor || '#3bff9e');
          } else {
            const order = rack.slice().sort((a, b) => cfg.sort(a.data, b.data, a, b));
            c2.do(S.T.cl(() => { st.phase = cfg.sortPhase || 'sorted: release in order'; order.forEach((e, k) => { e.tag = {text:'#' + (k + 1), bg:'#22d3ee', color:'#05070e', size:10}; }); }), S.T.wt(.7));
            order.forEach((e, k) => {
              if(cfg.limit !== undefined && k >= cfg.limit){ c2.do(S.T.cl(() => { S.bubble(e, 'LIMIT reached', '#ff3b4e', .8, false); e.do(S.T.fd(.2, .4), S.T.cl(S.done)); }), S.T.wt(.3)); return; }
              c2.do(S.T.cl(() => { e.do(S.T.sc(1, .15), S.T.hop(RES.x - 20, BELT, 50, .45)); S.deliver(e, cfg.out(e.data, e), RES.x + 44, BELT); }), S.T.wt(.3), S.T.un(() => e.delivered));
            });
          }
          c2.do(S.T.cl(() => { st.queued = true; }));
        });
        S.finishWhen(() => st.queued && toks.every(e => e.finished || (cfg.summary && e.racked)));
      } else S.finishWhen(() => toks.every(e => e.finished));
    }
  };
};

/* ------------------------------------------------------------------ groups */
Kit.groups = cfg => {
  let BINS = null;
  const layout = keys => {
    const m = keys.length, cols = m <= 3 ? m : Math.ceil(m/2), rowsN = m <= 3 ? 1 : 2;
    const bw = Math.min(190, 540/cols - 16), bh = rowsN === 1 ? 230 : 180;
    return keys.map((k, i) => ({key:k, x:290 + (i % cols)*(540/cols) + (540/cols - bw)/2, y:rowsN === 1 ? 140 : 48 + Math.floor(i/cols)*212, w:bw, h:bh, members:[]}));
  };
  return {
    draw(c, S){
      frame(c, S, cfg);
      BINS = layout(cfg.keys(S));
      BINS.forEach(b => { c.fillStyle = 'rgba(255,255,255,.03)'; c.strokeStyle = cfg.binColor ? cfg.binColor(b.key) : cfg.color; c.lineWidth = 2;
        S.rr(c, b.x, b.y, b.w, b.h, 10); c.fill(); c.stroke();
        S.text(c, cfg.binTitle ? cfg.binTitle(b.key) : String(b.key), b.x + b.w/2, b.y + 16, {size:12, font:'Anton', weight:'400', color:cfg.binColor ? cfg.binColor(b.key) : cfg.color}); });
      if(cfg.caption) S.text(c, cfg.caption, 560, 528, {size:11, color:cfg.color});
      if(cfg.draw) cfg.draw(c, S);
    },
    over(c, S){
      if(!BINS) return;
      BINS.forEach(b => {
        const txt = cfg.binText ? cfg.binText(b.key, b.members.map(e => e.data).filter(Boolean), b.members) : 'COUNT ' + b.members.length;
        if(txt){ const hot = S.flashing('bin' + b.key, .35);
          String(txt).split('\n').forEach((l, i) => S.pill(c, l, b.x + b.w/2, b.y + b.h - 18 - (String(txt).split('\n').length - 1 - i)*20, {bg:hot ? '#3bff9e' : 'rgba(5,7,14,.9)', color:hot ? '#05070e' : '#fff', size:10})); }
        if(b.verdict){ c.save(); c.translate(b.x + b.w/2, b.y + b.h/2); c.rotate(-.2); c.strokeStyle = b.verdict === 'pass' ? '#3bff9e' : '#ff3b4e'; c.lineWidth = 3;
          S.rr(c, -54, -16, 108, 32, 6); c.stroke(); S.text(c, b.verdict === 'pass' ? (cfg.passText || 'KEEP ✔') : (cfg.failText || 'HAVING ✖'), 0, 0, {size:13, font:'Anton', weight:'400', color:c.strokeStyle}); c.restore(); }
        if(b.dim){ c.fillStyle = 'rgba(5,7,14,.55)'; S.rr(c, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 10); c.fill(); }
        if(b.rank) S.pill(c, '#' + b.rank, b.x + 14, b.y + 14, {bg:'#22d3ee', color:'#05070e', size:10});
      });
      if(cfg.over) cfg.over(c, S);
      phase(c, S);
    },
    play(S){
      const st = S.store;
      const items = cfg.items ? cfg.items(S) : S.rows(cfg.table).map(r => ({r, key:cfg.key(r)}));
      const n = items.length;
      const toks = items.map((it, i) => spawnTok(S, cfg, it.r, i, n, {gkey:it.key}));
      const binOf = k => BINS.find(b => b.key === k);
      const ctl = S.ctrl().do(S.T.wt(.3));
      st.phase = cfg.phase1 || 'every row drops into its group';
      toks.forEach(e => ctl.do(S.T.cl(() => {
        const b = binOf(e.gkey);
        if(!b){ e.z = 4; S.bubble(e, cfg.noBinSay || 'no group → dropped', '#ff3b4e', 1, false); e.do(S.T.hop(SRC.x + SRC.w + 40, 470, 40, .5), S.T.fd(.3, .3), S.T.cl(S.done)); return; }
        const k = b.members.length; b.members.push(e); e.z = 4;
        const per = Math.max(2, Math.floor((b.w - 20)/46)), gx = b.x + 34 + (k % per)*Math.min(46, (b.w - 40)/Math.max(1, per - 1)), gy = b.y + 52 + Math.floor(k/per)*42;
        e.do(S.T.hop(gx, gy, 90, .65), S.T.sc(cfg.inBinScale || .85, .15), S.T.cl(() => { S.flash('bin' + b.key); if(cfg.onDrop) cfg.onDrop(e, b, S); }), S.T.cl(S.done));
      }), S.T.wt(cfg.gap || .7)));
      ctl.do(S.T.un(() => toks.every(e => e.finished)), S.T.wt(.4), S.T.cl(() => {
        if(cfg.ghosts) BINS.forEach(b => { if(b.members.length) return; const g = cfg.ghosts(b.key); if(!g) return;
          const gt = S.spawn({kind:'ghost', x:b.x + b.w/2, y:b.y + 70, alpha:0, z:4, label:g.label || 'NULL row', labelY:26});
          gt.do(S.T.fd(1, .3)); b.members.push(gt); b.ghost = true; S.flash('bin' + b.key); });
      }), S.T.wt(cfg.ghosts ? .9 : .1), S.T.cl(() => {
        st.phase = cfg.phase2 || 'one row per group';
        const res = [];
        BINS.forEach(b => {
          const real = b.members.filter(e => e.kind !== 'ghost').map(e => e.data);
          const r = cfg.agg(b.key, real, {ghost:!!b.ghost, members:b.members});
          if(r === null) return;
          if(r.ok === false){ ctl.do(S.T.cl(() => { b.verdict = 'fail'; b.dim = true; }), S.T.wt(.6)); return; }
          if(cfg.having) ctl.do(S.T.cl(() => { b.verdict = 'pass'; }), S.T.wt(.4));
          res.push({vals:r.vals, b, x:b.x + b.w/2, y:b.y + 30});
        });
        if(cfg.sortOut){ res.sort((a, c) => cfg.sortOut(a.vals, c.vals)); ctl.do(S.T.cl(() => { st.phase = cfg.sortPhase || 'ORDER BY'; res.forEach((it, k) => it.b.rank = k + 1); }), S.T.wt(.6)); }
        const keep = cfg.limit !== undefined ? res.slice(0, cfg.limit) : res;
        if(cfg.limit !== undefined) res.slice(cfg.limit).forEach(it => ctl.do(S.T.cl(() => { it.b.verdict = 'fail'; it.b.dim = true; }), S.T.wt(.4)));
        emitChips(S, ctl, keep, cfg.chipColor || cfg.color);
        ctl.do(S.T.cl(() => { st.queued = true; }));
      }));
      S.finishWhen(() => st.queued);
    }
  };
};

/* ------------------------------------------------------------------ lineup */
Kit.lineup = cfg => {
  let lanes = null;
  const build = S => {
    const rows = cfg.rows ? cfg.rows(S) : S.rows(cfg.table);
    const keys = cfg.part ? [...new Set(rows.map(cfg.part))].sort() : [null];
    const ys = {1:[300], 2:[200, 380], 3:[150, 290, 430]}[keys.length];
    const L = keys.map((k, i) => ({key:k, y:ys[i], rows:rows.filter(r => !cfg.part || cfg.part(r) === k).sort(cfg.order)}));
    const maxN = Math.max(...L.map(l => l.rows.length));
    const dx = Math.min(cfg.dx || 74, 520/Math.max(1, maxN - 1 || 1));
    L.forEach(l => l.x = i => 290 + i*dx);
    return {rows, L, dx};
  };
  return {
    draw(c, S){
      frame(c, S, cfg);
      lanes = build(S);
      lanes.L.forEach(l => {
        c.fillStyle = 'rgba(255,255,255,.03)'; S.rr(c, 252, l.y - 44, 576, 88, 10); c.fill();
        c.strokeStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(262, l.y + 26); c.lineTo(818, l.y + 26); c.stroke();
        if(l.key !== null) S.pill(c, (cfg.partLabel || '') + l.key, 300, l.y - 54, {bg:cfg.laneColor ? cfg.laneColor(l.key) : cfg.color, color:'#05070e', size:10});
      });
      if(cfg.caption) S.text(c, cfg.caption, 540, 526, {size:11, color:cfg.color});
      if(cfg.draw) cfg.draw(c, S);
    },
    over(c, S){
      const st = S.store;
      (st.links || []).forEach(l => { const y = l.a.y - 40; c.save(); c.strokeStyle = l.color || '#fbbf24'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(l.a.x + 8, y + 10); c.quadraticCurveTo((l.a.x + l.b.x)/2, y - 18, l.b.x - 8, y + 10); c.stroke(); c.restore();
        if(l.text) S.pill(c, l.text, (l.a.x + l.b.x)/2, y - 12, {bg:l.color || '#fbbf24', color:'#05070e', size:9}); });
      (st.brackets || []).forEach(b => { const x0 = b.from.x - 26, x1 = b.to.x + 26, y = b.from.y + 40;
        c.save(); c.strokeStyle = b.color; c.lineWidth = 3; c.beginPath(); c.moveTo(x0, y - 8); c.lineTo(x0, y); c.lineTo(x1, y); c.lineTo(x1, y - 8); c.stroke(); c.restore();
        if(b.text) S.pill(c, b.text, (x0 + x1)/2, y + 12, {bg:b.color, color:'#05070e', size:10}); });
      if(cfg.over) cfg.over(c, S);
      phase(c, S);
    },
    play(S){
      const st = S.store, {rows, L} = lanes;
      const toks = rows.map((r, i) => spawnTok(S, cfg, r, i, rows.length));
      const tokOf = r => toks[rows.indexOf(r)];
      const ctl = S.ctrl().do(S.T.wt(.3));
      st.phase = cfg.phase1 || 'ORDER BY: rows line up in window order';
      st.links = []; st.brackets = [];
      const seq = []; L.forEach(l => l.rows.forEach((r, i) => seq.push({l, r, i})));
      seq.forEach(({l, r, i}) => ctl.do(S.T.cl(() => { const e = tokOf(r); e.z = 4; e.lane = l; e.pos = i; e.do(S.T.hop(l.x(i), l.y, 70, .55), S.T.cl(() => { e.placed = true; })); }), S.T.wt(cfg.gap1 || .32)));
      ctl.do(S.T.un(() => toks.every(e => e.placed)), S.T.wt(.4), S.T.cl(() => { st.phase = cfg.phase2 || 'each row looks at its window'; }));
      const all = seq.map(s => s.r);
      seq.forEach(({l, r, i}) => ctl.do(S.T.cl(() => {
        const e = tokOf(r), res = cfg.annotate({r, i, list:l.rows, lane:l.key, all, S, e}) || {};
        e.val = res.vals; e.keep = res.keep !== false; e.res = res;
        if(res.tag !== undefined) e.tag = {text:res.tag, bg:res.tagBg || cfg.color, color:'#05070e', size:10};
        if(res.say) S.bubble(e, res.say, res.sayColor || (e.keep ? '#3bff9e' : '#ff3b4e'), .9, true);
        if(cfg.link && i > 0){ const lt = cfg.link({r, i, list:l.rows, prev:l.rows[i - 1]}); if(lt !== null) st.links.push({a:tokOf(l.rows[i - 1]), b:e, text:lt}); }
        if(res.flash) S.flash(res.flash);
      }), S.T.wt(cfg.gap2 || .5)));
      ctl.do(S.T.wt(.4), S.T.cl(() => {
        st.phase = cfg.phase3 || (cfg.collapse ? 'collapse each island into one row' : cfg.final ? 'summarise into one row' : 'SELECT the rows');
        if(cfg.final){
          seq.forEach(s => { const e = tokOf(s.r); if(!e.keep) ctl.do(S.T.cl(() => e.do(S.T.fd(.2, .35))), S.T.wt(.08)); });
          emitChips(S, ctl, cfg.final(S, seq.map(s => tokOf(s.r))).map(vals => ({vals, x:540, y:300})), cfg.chipColor || cfg.color);
        } else if(cfg.collapse){
          const groups = [];
          seq.forEach(s => { const e = tokOf(s.r), k = cfg.collapse.key(e); const g = groups[groups.length - 1]; if(g && g.key === k && g.lane === s.l) g.toks.push(e); else groups.push({key:k, lane:s.l, toks:[e]}); });
          const pick = cfg.collapse.pick ? cfg.collapse.pick(groups) : groups;
          groups.forEach((g, i) => ctl.do(S.T.cl(() => st.brackets.push({from:g.toks[0], to:g.toks[g.toks.length - 1], color:['#3bff9e','#22e4ff','#ff2e88','#ffcc33'][i % 4], text:cfg.collapse.text ? cfg.collapse.text(g) : ''})), S.T.wt(.5)));
          ctl.do(S.T.wt(.3), S.T.cl(() => { if(cfg.collapse.pickPhase) st.phase = cfg.collapse.pickPhase; }), S.T.wt(.4));
          emitChips(S, ctl, pick.map(g => ({vals:cfg.collapse.agg(g), x:(g.toks[0].x + g.toks[g.toks.length - 1].x)/2, y:g.toks[0].y + 52})), cfg.chipColor || cfg.color);
        } else {
          seq.forEach(s => { const e = tokOf(s.r); if(!e.keep) ctl.do(S.T.cl(() => e.do(S.T.fd(.2, .35))), S.T.wt(.1)); });
          const items = seq.map(s => tokOf(s.r)).filter(e => e.keep).map(e => ({vals:e.val, x:e.x, y:e.y - 30}));
          if(cfg.sortOut){ items.sort((a, b) => cfg.sortOut(a.vals, b.vals)); ctl.do(S.T.cl(() => { st.phase = cfg.sortPhase || 'ORDER BY'; }), S.T.wt(.4)); }
          emitChips(S, ctl, items, cfg.chipColor || cfg.color);
        }
        ctl.do(S.T.cl(() => { st.queued = true; }));
      }));
      S.finishWhen(() => st.queued);
    }
  };
};

/* ------------------------------------------------------------------ pairs (joins) */
Kit.pairs = cfg => {
  const RP = {x:600, y:36, w:200, h:476};
  const MID = {x:400, y:280};
  const slot = (n, i, P) => [P.x + P.w/2, P.y + 50 + i*Math.min(84, (P.h - 60)/n)];
  return {
    draw(c, S){
      S.panel(c, SRC.x, SRC.y, SRC.w, SRC.h, {title:cfg.left.title, color:cfg.left.color, sub:cfg.mode === 'right' ? 'left table' : 'drives the join'});
      S.panel(c, RP.x, RP.y, RP.w, RP.h, {title:cfg.right.title, color:cfg.right.color, sub:cfg.mode === 'right' ? 'drives the join' : 'right table'});
      S.panel(c, RES.x, RES.y, RES.w, RES.h, {title:'RESULT', color:'#3bff9e'});
      c.fillStyle = '#0d1222'; c.strokeStyle = '#22d3ee'; c.lineWidth = 2; S.rr(c, MID.x - 90, MID.y - 70, 180, 140, 12); c.fill(); c.stroke();
      S.text(c, cfg.joinName, MID.x, MID.y - 52, {size:14, font:'Anton', weight:'400', color:'#22d3ee'});
      S.text(c, cfg.on, MID.x, MID.y + 56, {size:10, color:'#8a93b8', weight:'400'});
      if(cfg.draw) cfg.draw(c, S);
    },
    over(c, S){
      (S.store.lines || []).forEach(l => { if(S.time - l.t > 1.2) return; c.save(); c.globalAlpha = 1 - (S.time - l.t)/1.2; c.strokeStyle = l.ok ? '#3bff9e' : '#ff3b4e'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(MID.x + 30, MID.y); c.lineTo(l.x - 30, l.y); c.stroke(); c.restore(); });
      phase(c, S);
    },
    play(S){
      const st = S.store, L = S.rows(cfg.left.table), R = S.rows(cfg.right.table);
      const lt = L.map((r, i) => { const [x, y] = slot(L.length, i, SRC); return S.spawn({kind:'tok', side:'L', data:r, x, y, z:3, spd:240, label:cfg.left.label(r), labelY:26}); });
      const rt = R.map((r, i) => { const [x, y] = slot(R.length, i, RP); return S.spawn({kind:'tok', side:'R', data:r, x, y, z:3, spd:240, label:cfg.right.label(r), labelY:26}); });
      st.lines = [];
      const driveRight = cfg.mode === 'right';
      const drivers = driveRight ? rt : lt, others = driveRight ? lt : rt;
      const matched = new Set();
      const ctl = S.ctrl().do(S.T.wt(.3));
      st.phase = (driveRight ? cfg.right.title : cfg.left.title) + ' rows look for partners';
      drivers.forEach(d => {
        const home = [d.x, d.y];
        ctl.do(S.T.cl(() => { d.z = 5; d.do(S.T.mv(MID.x, MID.y)); }), S.T.un(() => d.tasks.length === 0), S.T.wt(.1));
        const hits = others.filter(o => driveRight ? cfg.match(o.data, d.data) : cfg.match(d.data, o.data));
        others.forEach(o => ctl.do(S.T.cl(() => { const ok = hits.includes(o); st.lines.push({x:o.x, y:o.y, ok, t:S.time}); if(ok){ S.bubble(o, 'match ✔', '#3bff9e', .6); matched.add(o); } }), S.T.wt(.12)));
        ctl.do(S.T.cl(() => {
          if(cfg.mode === 'anti'){ S.bubble(d, hits.length ? (cfg.antiHitSay || 'has a match → dropped') : (cfg.antiMissSay || 'no match → kept ✔'), hits.length ? '#ff3b4e' : '#3bff9e', .9, !hits.length); }
          else if(!hits.length){
            if(cfg.mode === 'inner'){ S.bubble(d, 'no match → dropped', '#ff3b4e', .9, false); }
            else S.bubble(d, 'no match → kept with NULLs', '#a78bfa', .9, false);
          }
        }), S.T.wt(.3));
        const vals = cfg.mode === 'anti' ? (hits.length ? [] : [cfg.out(d.data, null)])
                   : hits.length ? hits.map(o => driveRight ? cfg.out(o.data, d.data) : cfg.out(d.data, o.data))
                                 : (cfg.mode === 'inner' ? [] : [driveRight ? cfg.out(null, d.data) : cfg.out(d.data, null)]);
        emitChips(S, ctl, vals.map(v => ({vals:v, x:MID.x, y:MID.y, color:hits.length ? '#3bff9e' : '#a78bfa'})));
        ctl.do(S.T.cl(() => { d.do(S.T.mv(...home), S.T.fd(.35, .3)); }), S.T.wt(.2));
      });
      if(cfg.mode === 'full'){
        ctl.do(S.T.cl(() => { st.phase = 'FULL OUTER: unmatched right rows join in with NULLs'; }), S.T.wt(.4));
        rt.forEach(o => ctl.do(S.T.cl(() => { if(!matched.has(o)) S.bubble(o, 'never matched → kept', '#a78bfa', 1, false); }), S.T.wt(.05)));
        ctl.do(S.T.cl(() => { const extra = rt.filter(o => !matched.has(o)).map(o => ({vals:cfg.out(null, o.data), x:o.x, y:o.y, color:'#a78bfa'})); const c2 = S.ctrl(); emitChips(S, c2, extra); c2.do(S.T.cl(() => { st.queued = true; })); }));
      } else ctl.do(S.T.cl(() => { st.queued = true; }));
      S.finishWhen(() => st.queued);
    }
  };
};
})();

/* ------------------------------------------------------------------ shelf (DML · views · transactions) */
(function(){
const Kit = window.Kit;
const STMT = {x:660, y:40, w:176, h:200};
Kit.shelf = cfg => {
  const tables = cfg.tables;                       // [{name, title, y, rows (optional override)}]
  const rowY = (t, k) => t.y + 40 + k*(cfg.rowH || 38);
  return {
    draw(c, S){
      tables.forEach(t => S.panel(c, 200, t.y, 444, t.h, {title:t.title || t.name, color:t.color || cfg.color}));
      S.panel(c, STMT.x, STMT.y, STMT.w, STMT.h, {title:'RUNNING', color:cfg.color});
      S.lot(c, STMT.x, 300, STMT.w, 96, cfg.binLabel || 'DELETED / UNDONE', '#ff3b4e');
      S.panel(c, Kit.RES.x, Kit.RES.y, Kit.RES.w, Kit.RES.h, {title:'RESULT', color:'#3bff9e'});
      if(cfg.draw) cfg.draw(c, S);
    },
    over(c, S){
      const st = S.store;
      if(st.stmt) String(st.stmt).split('\n').forEach((l, i) => S.text(c, l, STMT.x + STMT.w/2, STMT.y + 34 + i*17, {size:10, color:i ? '#cfe6ff' : '#fbbf24'}));
      if(st.scanY !== undefined){ c.save(); c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.shadowColor = '#fbbf24'; c.shadowBlur = 12; S.rr(c, 214, st.scanY - 18, 416, 36, 8); c.stroke(); c.restore(); }
      if(st.badge) S.pill(c, st.badge.text, 422, 24, {bg:st.badge.color, color:'#05070e', size:11});
      if(st.phase) S.pill(c, st.phase, 422, st.badge ? 528 : 24, {bg:'rgba(5,7,14,.92)', color:'#ffcc33', size:11});
    },
    play(S){
      const st = S.store, ents = {};
      tables.forEach(t => { ents[t.name] = S.rows(t.name).map((r, k) => S.spawn({kind:'srow', table:t.name, tcolor:t.color || cfg.color, data:Object.assign({}, r), x:422, y:rowY(t, k), z:2, spd:260})); });
      const live = name => ents[name].filter(e => !e.dead);
      const compact = name => { const t = tables.find(x => x.name === name); live(name).forEach((e, k) => e.do(S.T.mv(422, rowY(t, k)))); };
      const snaps = {};
      const ctl = S.ctrl().do(S.T.wt(.4));
      let binK = 0;
      cfg.steps.forEach(step => {
        ctl.do(S.T.cl(() => { st.stmt = step.stmt; st.phase = step.phase || ''; if(step.badge) st.badge = step.badge; }), S.T.wt(step.pause || .6));
        if(step.type === 'scan'){
          ctl.do(S.T.cl(() => {
            const list = live(step.table);
            list.forEach(e => ctl.do(S.T.cl(() => {
              st.scanY = e.y;
              const r = step.each(e.data, S, e) || {};
              if(r.say) S.bubble(e, r.say, r.color || (r.hit ? '#3bff9e' : '#5b6280'), .8, !!r.hit);
              if(r.set){ Object.assign(e.data, r.set); S.flash('row' + e.id); }
              if(r.del){ e.dead = true; const k = binK++; e.do(S.T.wt(.25), S.T.mv(STMT.x + STMT.w/2, 340 + (k % 3)*16, 320), S.T.sc(.45, .2), S.T.fd(.3, .2)); }
            }), S.T.wt(step.gap || .5)));
            ctl.do(S.T.cl(() => { st.scanY = undefined; compact(step.table); }), S.T.wt(.5));
          }));
        } else if(step.type === 'insert'){
          ctl.do(S.T.cl(() => step.rows.forEach((r, i) => {
            const t = tables.find(x => x.name === step.table), k = live(step.table).length;
            const e = S.spawn({kind:'srow', table:step.table, tcolor:t.color || cfg.color, data:Object.assign({}, r), x:422, y:560, z:3, spd:300, isNew:true, alpha:0});
            ents[step.table].push(e); e.do(S.T.wt(i*.4), S.T.fd(1, .2), S.T.mv(422, rowY(t, k)), S.T.cl(() => S.bubble(e, 'INSERTED', '#3bff9e', .8)));
          })), S.T.wt(1.2));
        } else if(step.type === 'snapshot'){
          ctl.do(S.T.cl(() => { snaps[step.name] = Object.fromEntries(Object.keys(ents).map(n => [n, ents[n].map(e => ({e, data:Object.assign({}, e.data), dead:!!e.dead}))])); }));
        } else if(step.type === 'restore'){
          ctl.do(S.T.cl(() => { const snap = snaps[step.name];
            Object.keys(ents).forEach(n => { ents[n].forEach(e => { const s = snap[n].find(x => x.e === e);
              if(!s){ e.dead = true; e.do(S.T.fd(0, .3)); return; }
              const changed = JSON.stringify(s.data) !== JSON.stringify(e.data);
              e.data = Object.assign({}, s.data); e.dead = s.dead; if(changed){ S.flash('row' + e.id); S.bubble(e, 'restored ↺', '#a78bfa', .9, false); } }); compact(n); }); }), S.T.wt(.8));
        } else if(step.type === 'custom'){
          ctl.do(S.T.cl(() => step.run(S, ents, ctl)), S.T.wt(step.wait || .5));
        }
      });
      ctl.do(S.T.wt(.3), S.T.cl(() => {
        st.stmt = cfg.read.stmt; st.phase = cfg.read.phase || 'read it back';
        const liveData = Object.fromEntries(Object.keys(ents).map(n => [n, live(n)]));
        const outs = cfg.read.rows(liveData, S);
        if(cfg.read.reorder){ const t = tables.find(x => x.name === cfg.read.reorder); outs.forEach((o, k) => o.e && o.e.do(S.T.mv(422, rowY(t, k)))); ctl.do(S.T.wt(.9)); }
        ctl.do(S.T.cl(() => { const c2 = S.ctrl(); Kit.emitChips(S, c2, outs.map(o => ({vals:o.vals, x:o.e ? o.e.x + 150 : 422, y:o.e ? o.e.y : 300})), cfg.chipColor || cfg.color); c2.do(S.T.cl(() => { st.queued = true; })); }));
      }));
      S.finishWhen(() => st.queued);
    }
  };
};
Kit.drawRow = (c, e, S, text, right) => {
  const w = 400, h = 32;
  c.fillStyle = e.dead ? '#3a1018' : '#111830'; S.rr(c, -w/2, -h/2, w, h, 6); c.fill();
  c.strokeStyle = S.flashing('row' + e.id, .6) ? '#3bff9e' : e.isNew ? '#22d3ee' : '#2b3558'; c.lineWidth = 2; c.stroke();
  c.fillStyle = e.tcolor; c.fillRect(-w/2 + 6, -h/2 + 6, 6, h - 12);
  S.text(c, text, -w/2 + 22, 0, {size:12, color:'#fff', align:'left'});
  if(right !== undefined) S.pill(c, String(right), w/2 - 40, 0, {bg:right === 'NULL' ? '#a78bfa' : '#2a3150', size:10});
  return true;
};
})();
