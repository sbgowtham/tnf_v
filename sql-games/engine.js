/* =====================================================================
   SQL Arcade engine
   - Renders the game page shell (HUD, level tabs, SQL box, stage, tables)
   - Entity engine: every row-token owns a task queue
       move · wait · fade · scale · hop · call · until
     Invisible controller entities hold sync points.
   - Static scene layer is pre-drawn offscreen once per level.
   - Every finished level is checked against the answer that real SQLite
     produced at build time; a playground runs real SQLite (sql.js) too.
   ===================================================================== */
(function(){
'use strict';
const W = 1000, H = 540;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const store = {
  get(k, d){ try{ const v = localStorage.getItem('sqlarcade:'+k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('sqlarcade:'+k, JSON.stringify(v)); }catch(e){} }
};
const DIFFS = ['easy','medium','hard'];
const REWARD = {easy:100, medium:150, hard:250};

/* ---------------- SQL highlighting ---------------- */
const KW = new Set(('SELECT FROM WHERE AND OR NOT IN IS NULL BETWEEN LIKE ORDER BY GROUP HAVING LIMIT OFFSET JOIN LEFT INNER OUTER ON AS DESC ASC DISTINCT '+
  'UNION ALL INTERSECT EXCEPT CASE WHEN THEN ELSE END WITH OVER PARTITION ROWS RANGE PRECEDING FOLLOWING CURRENT ROW EXISTS').split(' '));
const FN = new Set('COUNT SUM AVG MIN MAX COALESCE ROUND ROW_NUMBER RANK DENSE_RANK LAG LEAD NTILE IFNULL NULLIF LENGTH UPPER LOWER'.split(' '));
function highlight(src){
  let out = '', m; const re = /(--[^\n]*)|('[^']*'?)|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z_0-9]*)|(\s+)|(.)/g;
  while((m = re.exec(src))){
    if(m[1]) out += `<span class="cm">${esc(m[1])}</span>`;
    else if(m[2]) out += `<span class="s">${esc(m[2])}</span>`;
    else if(m[3]) out += `<span class="n">${m[3]}</span>`;
    else if(m[4]){ const u = m[4].toUpperCase(); out += KW.has(u) ? `<span class="k">${m[4]}</span>` : FN.has(u) ? `<span class="f">${m[4]}</span>` : `<span class="id">${m[4]}</span>`; }
    else if(m[5]) out += m[5];
    else out += `<span class="p">${esc(m[6])}</span>`;
  }
  return out;
}
function fmt(v){
  if(v === null || v === undefined) return 'NULL';
  if(typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v*10000)/10000);
  return String(v);
}
function cellHTML(v){
  const cls = v === null || v === undefined ? 'nul' : typeof v === 'number' ? 'num' : '';
  return `<td class="${cls}">${esc(fmt(v))}</td>`;
}
function sameVal(a, b){
  if(a === null || a === undefined) return b === null || b === undefined;
  if(typeof a === 'number' && typeof b === 'number') return Math.abs(a-b) < 1e-6;
  return String(a) === String(b);
}
function sameRows(got, want, ordered){
  if(got.length !== want.length) return false;
  const eq = (r, s) => r.length === s.length && r.every((v,i) => sameVal(v, s[i]));
  if(ordered) return got.every((r,i) => eq(r, want[i]));
  const pool = want.slice();
  for(const r of got){ const i = pool.findIndex(s => eq(r, s)); if(i < 0) return false; pool.splice(i,1); }
  return true;
}

/* ---------------- entity engine ---------------- */
const T = {
  mv:(x, y, spd) => ({type:'move', x, y, spd}),
  wt:t => ({type:'wait', t}),
  fd:(to, dur=.4) => ({type:'fade', to, dur, el:0, from:null}),
  sc:(to, dur=.3) => ({type:'scale', to, dur, el:0, from:null}),
  hop:(x, y, h=60, dur=.6) => ({type:'hop', x, y, h, dur, el:0, fx:null, fy:null}),
  cl:fn => ({type:'call', fn}),
  un:cond => ({type:'until', cond}),
};
const world = { ents:[], time:0, speed:1, active:false, runId:0 };
let spawnSeq = 0;
function spawn(p){
  const e = Object.assign({id:++spawnSeq, x:0, y:0, angle:0, target:0, alpha:1, scale:1, z:0, kind:'token', w:40, h:24, spd:200,
    color:'#fff', label:'', tasks:[], bubble:null, finished:false, steer:false, data:null}, p);
  e.do = (...ts) => { e.tasks.push(...ts); return e; };
  world.ents.push(e);
  return e;
}
function stepEntity(e, dt){
  let budget = dt, guard = 0, moved = false;
  while(e.tasks.length && guard++ < 60){
    const t = e.tasks[0];
    if(t.type === 'move'){
      const dx = t.x-e.x, dy = t.y-e.y, d = Math.hypot(dx, dy), sp = t.spd || e.spd;
      if(d > .01){ e.target = Math.atan2(dy, dx); moved = true; }
      if(budget <= 0) break;
      if(sp*budget >= d){ e.x = t.x; e.y = t.y; budget -= d/sp; e.tasks.shift(); continue; }
      e.x += dx/d*sp*budget; e.y += dy/d*sp*budget; budget = 0; break;
    } else if(t.type === 'wait'){
      if(budget <= 0) break;
      t.t -= budget;
      if(t.t <= 0){ budget = -t.t; e.tasks.shift(); continue; }
      budget = 0; break;
    } else if(t.type === 'fade' || t.type === 'scale'){
      const key = t.type === 'fade' ? 'alpha' : 'scale';
      if(t.from === null) t.from = e[key];
      if(budget <= 0) break;
      t.el += budget; const k = Math.min(1, t.el/t.dur);
      e[key] = t.from + (t.to-t.from)*k;
      if(k >= 1){ budget = t.el-t.dur; e.tasks.shift(); continue; }
      budget = 0; break;
    } else if(t.type === 'hop'){
      if(t.fx === null){ t.fx = e.x; t.fy = e.y; }
      if(budget <= 0) break;
      t.el += budget; const k = Math.min(1, t.el/t.dur);
      e.x = t.fx + (t.x-t.fx)*k; e.y = t.fy + (t.y-t.fy)*k - Math.sin(k*Math.PI)*t.h;
      if(k >= 1){ budget = t.el-t.dur; e.tasks.shift(); continue; }
      budget = 0; break;
    } else if(t.type === 'call'){
      e.tasks.shift(); t.fn(e); continue;
    } else if(t.type === 'until'){
      if(t.cond(e)){ e.tasks.shift(); continue; }
      break;
    }
  }
  if(e.steer){
    let da = e.target - e.angle; while(da > Math.PI) da -= 2*Math.PI; while(da < -Math.PI) da += 2*Math.PI;
    e.angle += da*Math.min(1, dt*(moved ? 12 : 6));
  }
  if(e.bubble){ e.bubble.t -= dt; if(e.bubble.t <= 0) e.bubble = null; }
}

/* ---------------- drawing helpers ---------------- */
function rr(c, x, y, w, h, r){ c.beginPath(); if(c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); }
function text(c, s, x, y, o={}){
  const {size=12, font='JetBrains Mono', color='#fff', align='center', weight='700', base='middle'} = o;
  c.font = `${weight} ${size}px "${font}", ui-monospace, monospace`; c.fillStyle = color; c.textAlign = align; c.textBaseline = base; c.fillText(s, x, y);
}
function pill(c, s, x, y, {bg='rgba(5,7,14,.82)', color='#fff', size=10, pad=8}={}){
  c.font = `700 ${size}px "JetBrains Mono", monospace`; const w = c.measureText(s).width + pad;
  c.fillStyle = bg; rr(c, x-w/2, y-size*.75, w, size*1.5, size*.75); c.fill();
  text(c, s, x, y, {size, color});
  return w;
}
function panel(c, x, y, w, h, {title='', color='#ff2e88', sub='', fill='#0c1124'}={}){
  c.save();
  c.fillStyle = fill; c.strokeStyle = color; c.lineWidth = 2; rr(c, x, y, w, h, 10); c.fill(); c.stroke();
  c.shadowColor = color; c.shadowBlur = 14; c.lineWidth = 1; rr(c, x+5, y+5, w-10, h-10, 7); c.stroke(); c.shadowBlur = 0;
  if(title){
    c.font = '400 15px Anton, Impact, sans-serif'; const tw = Math.max(80, c.measureText(title).width + 24);
    c.fillStyle = color; rr(c, x+w/2-tw/2, y-14, tw, 26, 5); c.fill();
    text(c, title, x+w/2, y-1, {size:15, font:'Anton', weight:'400', color:'#05070e'});
  }
  if(sub) text(c, sub, x+w/2, y+h+14, {size:10, color, weight:'400'});
  c.restore();
}
function lot(c, x, y, w, h, label, color){
  c.save(); c.fillStyle = 'rgba(255,255,255,.025)'; c.strokeStyle = color; c.setLineDash([6,5]); c.lineWidth = 1.5;
  rr(c, x, y, w, h, 8); c.fill(); c.stroke(); c.setLineDash([]);
  if(label) text(c, label, x+10, y+13, {size:10, color, align:'left'});
  c.restore();
}
function road(c, pts, width=40, dash=true){
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); pts.forEach((p,i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]));
  c.strokeStyle = '#161c30'; c.lineWidth = width+6; c.stroke();
  c.strokeStyle = '#1d2540'; c.lineWidth = width; c.stroke();
  if(dash){ c.strokeStyle = 'rgba(255,204,51,.3)'; c.lineWidth = 2; c.setLineDash([12,11]); c.stroke(); c.setLineDash([]); }
  c.restore();
}
function belt(c, x1, x2, y, h, t, speed=60, color='#2a3150'){
  c.save(); c.fillStyle = '#111628'; rr(c, x1, y-h/2, x2-x1, h, h/2); c.fill();
  c.strokeStyle = color; c.lineWidth = 2; c.stroke();
  c.beginPath(); rr(c, x1+3, y-h/2+3, x2-x1-6, h-6, h/2-3); c.clip();
  c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 3;
  const off = (t*speed) % 24;
  for(let x = x1-24+off; x < x2+24; x += 24){ c.beginPath(); c.moveTo(x, y-h/2); c.lineTo(x+10, y+h/2); c.stroke(); }
  c.restore();
}
function backdrop(c, tint='#0a0f1e'){
  c.fillStyle = '#070a14'; c.fillRect(0, 0, W, H);
  c.fillStyle = tint;
  for(let gx = 0; gx < W; gx += 50) for(let gy = 0; gy < H; gy += 50){ if(((gx*7 + gy*13)/50) % 3 < 1) c.fillRect(gx+6, gy+6, 38, 38); }
  c.strokeStyle = 'rgba(34,228,255,.045)'; c.lineWidth = 1;
  for(let gx = 0; gx <= W; gx += 50){ c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke(); }
  for(let gy = 0; gy <= H; gy += 50){ c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
}
function resultBox(c, x, y, w, h, title='RESULT'){
  panel(c, x, y, w, h, {title, color:'#3bff9e'});
  text(c, '▣', x+w/2, y+h/2, {size:40, color:'rgba(59,255,158,.18)'});
}

/* ---------------- game state ---------------- */
let GAME = null, DATA = null, META = null, L = null, scene = null;
const state = { level:0, rows:[], cols:[], coins:0, progress:[false,false,false], predicted:null };
let cv, cx, layer, lx, dpr = 1;

function tableRows(name){
  const t = DATA.tables.find(t => t.name === name);
  return t.rows.map(r => Object.fromEntries(t.cols.map((c,i) => [c, r[i]])));
}

/* ---------- S: the API every game scene uses ---------- */
const S = {
  W, H, T, text, pill, panel, lot, road, belt, backdrop, resultBox, rr, fmt,
  get time(){ return world.time; },
  get ents(){ return world.ents; },
  store:{},
  spawn,
  rows: tableRows,
  ctrl(){ return spawn({kind:'ctrl'}); },
  after(cond, fn){ return spawn({kind:'ctrl'}).do(T.un(cond), T.cl(fn)); },
  sequence(items, gap, fn){ const c = spawn({kind:'ctrl'}); items.forEach((it,i) => c.do(T.cl(() => fn(it, i)), T.wt(gap))); return c; },
  bubble(e, text, color='#22e4ff', t=1.1, dark=true){ e.bubble = {text, color, t, dark}; },
  addRow(vals){ addRow(vals); },
  done(e){ e.finished = true; },
  finishWhen(cond){
    const run = world.runId;
    spawn({kind:'ctrl'}).do(T.un(cond), T.wt(.5), T.cl(() => { if(run === world.runId) complete(); }));
  },
  deliver(e, vals, x, y){
    e.do(T.mv(x, y), T.cl(() => { addRow(vals); e.delivered = true; e.label = ''; e.tag = null; }), T.sc(.4, .3), T.fd(0, .2), T.cl(S.done));
    return e;
  },
  reject(e, x, y, h=50, keep=.4){
    e.do(T.hop(x, y, h, .55), T.cl(() => { e.label = ''; e.tag = null; }), T.sc(.8, .2), T.fd(keep, .3), T.cl(S.done));
    return e;
  },
  chip(text, x, y, tx, ty, vals, bg='#3bff9e'){
    const ch = spawn({kind:'chip', text, x, y, z:8, spd:420, alpha:0, bg});
    ch.do(T.fd(1, .15), T.mv(tx, ty), T.cl(() => { if(vals) addRow(vals); ch.delivered = true; }), T.sc(.5, .2), T.fd(0, .15), T.cl(S.done));
    return ch;
  },
  flash(key){ S.store['flash_'+key] = world.time; },
  flashing(key, dur=.45){ const t = S.store['flash_'+key]; return t !== undefined && world.time - t < dur; },
};

/* ---------------- page shell ---------------- */
function shell(){
  const games = window.SQL_ARCADE_GAMES || [];
  const idx = games.findIndex(g => g.slug === META.slug);
  const prev = games[idx-1], next = games[idx+1];
  document.documentElement.style.setProperty('--accent', META.accent);
  document.documentElement.style.setProperty('--accent2', DATA.accent2 || '#22e4ff');
  const lessonEl = document.getElementById('lesson');
  const lessonHTML = lessonEl ? lessonEl.outerHTML : '';
  document.body.innerHTML = `
<header class="topbar">
  <a class="brand" href="./">SQL<span>·</span>ARCADE</a>
  <div class="crumbs"><a href="/">TableNotFound</a> / <a href="./">SQL Arcade</a> / Game ${String(META.n).padStart(2,'0')}</div>
  <div class="hud"><div class="pips" id="pips" title="Levels cleared"></div><div class="coins" id="coins">🪙 0</div><a class="soc" href="https://www.linkedin.com/in/sbgowtham/" target="_blank" rel="noopener" title="Gowtham on LinkedIn" aria-label="LinkedIn: sbgowtham"><span class="ic">in</span><span class="hn">sbgowtham</span></a><a class="soc" href="https://x.com/gowthamdata" target="_blank" rel="noopener" title="Gowtham on X" aria-label="X: @gowthamdata"><span class="ic">𝕏</span><span class="hn">@gowthamdata</span></a></div>
</header>
<main class="wrap">
  <section class="ghead">
    <div class="gicon" aria-hidden="true">${META.icon}</div>
    <div><div class="kicker">Game ${String(META.n).padStart(2,'0')} · ${esc(META.concept)}</div><h1>${esc(META.title)}</h1><p>${DATA.intro}</p></div>
  </section>
  <div class="levels" id="levels" role="tablist"></div>
  <div class="brief"><span class="tag" id="btag">EASY</span><p id="btext"></p></div>
  <div class="sqlbox" id="sqlbox" aria-live="polite" title="Click to skip typing"></div>
  <div class="stagebar">
    <div class="status" id="status">STANDBY</div>
    <div class="controls">
      <button class="ctl" id="replay" type="button">↻ REPLAY</button>
      <button class="ctl spd on" data-s="1" type="button">1x</button>
      <button class="ctl spd" data-s="2" type="button">2x</button>
      <button class="ctl spd" data-s="4" type="button">4x</button>
    </div>
  </div>
  <div class="stage">
    <canvas id="stage" width="${W}" height="${H}" aria-label="Animated scene running the SQL query"></canvas>
    <div class="predict" id="predict"><div class="pcard">
      <h3>Call it before it runs</h3><p>How many rows will this query return? Right guess = +50 🪙</p>
      <div class="pchoices" id="pchoices"></div>
      <button class="pskip" id="pskip" type="button">just run it ▶</button>
    </div></div>
    <div class="banner" id="banner"><div class="big" id="bannerBig">LEVEL CLEARED</div><div class="small" id="bannerSmall"></div></div>
    <div class="toast" id="toast"></div>
  </div>
  <div class="below">
    <div class="card"><div class="card-head"><span>▣ RESULT</span><span class="v" id="verify">0 rows</span></div>
      <div class="tbl"><table id="result"><thead></thead><tbody></tbody></table></div></div>
    <div class="src" id="src"></div>
  </div>
  <div class="learn" id="learn"></div>
  <div class="card play">
    <div class="card-head"><span>⌨ SQLITE PLAYGROUND</span><span class="v">real SQLite, running in your browser</span></div>
    <textarea id="pg" spellcheck="false" aria-label="SQL editor"></textarea>
    <div class="bar"><button class="btn" id="pgRun" type="button">Run ▶</button><button class="btn ghost" id="pgReset" type="button">Reset</button><span class="msg" id="pgMsg">Tweak the level's query and run it against the same tables.</span></div>
    <div class="tbl"><table id="pgOut"></table></div>
  </div>
  ${lessonHTML}
  <nav class="gnav">
    ${prev ? `<a href="${prev.slug}.html"><small>← GAME ${String(prev.n).padStart(2,'0')}</small>${esc(prev.title)}</a>` : '<a href="./"><small>← BACK</small>All games</a>'}
    ${next ? `<a href="${next.slug}.html" style="text-align:right"><small>GAME ${String(next.n).padStart(2,'0')} →</small>${esc(next.title)}</a>` : '<a href="./" style="text-align:right"><small>FINISHED? →</small>All games</a>'}
  </nav>
</main>
<footer><div class="follow">Made by <b>Gowtham</b> · follow for daily SQL &amp; data engineering: <a href="https://www.linkedin.com/in/sbgowtham/" target="_blank" rel="noopener">LinkedIn · sbgowtham</a> · <a href="https://x.com/gowthamdata" target="_blank" rel="noopener">X · @gowthamdata</a></div>Part of <a href="/">TableNotFound</a>, the free in-browser SQL practice site. Every result on this page is checked against real SQLite.</footer>`;
}

function renderLevels(){
  $('#levels').innerHTML = DATA.levels.map((lv, i) => `<button class="lvl ${lv.diff} ${state.progress[i] ? 'cleared' : ''} ${i === state.level ? 'active' : ''}" role="tab" type="button" data-i="${i}">
    <span class="d">${lv.diff.toUpperCase()}</span><span class="t">${esc(lv.title)}</span><span class="s">${state.progress[i] ? '★ CLEARED' : '☆ +'+REWARD[lv.diff]}</span></button>`).join('');
  document.querySelectorAll('.lvl').forEach(b => b.addEventListener('click', () => runLevel(+b.dataset.i)));
  $('#pips').innerHTML = state.progress.map(p => `<div class="pip ${p ? 'on' : ''}"></div>`).join('');
}
function renderSources(){
  const names = L.tables || DATA.tables.map(t => t.name);
  $('#src').innerHTML = names.map(n => {
    const t = DATA.tables.find(t => t.name === n);
    return `<div class="card"><div class="card-head"><span>▣ ${esc(t.name)}</span><span class="v">${t.rows.length} rows</span></div>
      <div class="tbl"><table><thead><tr>${t.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${t.rows.map(r => '<tr>'+r.map(cellHTML).join('')+'</tr>').join('')}</tbody></table></div></div>`;
  }).join('');
}
function renderLearn(){
  const tips = L.tips || DATA.tips || [];
  const colors = ['var(--easy)','var(--medium)','var(--hard)'];
  $('#learn').innerHTML = tips.map((t, i) => `<div class="tip" style="--c:${colors[i%3]}"><h4>${esc(t[0])}</h4><p>${t[1]}</p></div>`).join('');
}
function setCoins(n, bump){
  state.coins = n; store.set('coins', n);
  const el = $('#coins'); el.textContent = '🪙 ' + n.toLocaleString();
  if(bump){ el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
}
function toast(msg, color='#fff'){
  const t = $('#toast'); t.textContent = msg; t.style.color = color; t.classList.add('show');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ---------------- result table ---------------- */
function resetTable(){
  state.rows = []; state.cols = L.cols;
  $('#result thead').innerHTML = '<tr>' + L.cols.map(c => `<th>${esc(c)}</th>`).join('') + '</tr>';
  $('#result tbody').innerHTML = `<tr class="empty"><td colspan="${L.cols.length}">waiting for rows…</td></tr>`;
  const v = $('#verify'); v.textContent = '0 rows'; v.className = 'v';
}
function addRow(vals){
  state.rows.push(vals);
  const tb = $('#result tbody'); if(state.rows.length === 1) tb.innerHTML = '';
  const tr = document.createElement('tr'); tr.className = 'flash'; tr.innerHTML = vals.map(cellHTML).join('');
  tb.appendChild(tr);
  $('#verify').textContent = state.rows.length + (state.rows.length === 1 ? ' row' : ' rows');
}

/* ---------------- level flow ---------------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
let skipTyping = false;
async function runLevel(i, {predict=true}={}){
  const run = ++world.runId;
  state.level = i; L = DATA.levels[i];
  renderLevels(); renderSources(); renderLearn();
  $('#btag').textContent = L.diff.toUpperCase(); $('#btag').style.setProperty('--c', `var(--${L.diff})`);
  $('#btext').innerHTML = L.brief;
  $('#banner').classList.remove('show'); $('#predict').classList.remove('show');
  $('#pg').value = L.sql; $('#pgOut').innerHTML = ''; $('#pgMsg').textContent = 'Tweak the level\'s query and run it against the same tables.'; $('#pgMsg').className = 'msg';
  resetTable();
  buildLevel(i);
  setStatus('TYPING QUERY…');
  const box = $('#sqlbox'); skipTyping = false;
  for(let k = 0; k <= L.sql.length; k++){
    if(run !== world.runId) return;
    if(skipTyping || SQLGAME.fast) break;
    box.innerHTML = highlight(L.sql.slice(0, k)) + '<span class="caret"></span>';
    await sleep((L.sql[k-1] === '\n' ? 80 : 20) / world.speed);
  }
  box.innerHTML = highlight(L.sql);
  if(run !== world.runId) return;
  if(predict && !SQLGAME.autoPredict){
    const ok = await askPredict(run);
    if(run !== world.runId) return;
    state.predicted = ok;
  } else state.predicted = null;
  setStatus('▶ RUNNING · ' + L.diff.toUpperCase());
  world.active = true;
}
function buildLevel(i){
  world.ents = []; world.time = 0; world.active = false; S.store = {};
  layer.width = W*dpr; layer.height = H*dpr; lx.setTransform(dpr,0,0,dpr,0,0);
  scene = GAME.levels[i];
  (GAME.backdrop || backdrop)(lx, S, i);
  if(scene.draw) scene.draw(lx, S);       // static layer
  scene.play(S);                         // spawns entities + choreography (frozen until active)
}
function askPredict(run){
  return new Promise(resolve => {
    const n = L.answer.length;
    const decoys = [n+1, n-1, n+2, n-2, n+3].filter(v => v >= 0 && v !== n).slice(0, 2);
    const choices = [n, ...decoys].sort((a,b) => a-b);
    $('#pchoices').innerHTML = choices.map(c => `<button class="pchoice" type="button" data-v="${c}">${c}</button>`).join('');
    $('#predict').classList.add('show');
    const finish = v => {
      $('#predict').classList.remove('show');
      if(run !== world.runId) return resolve(null);
      if(v === null) return resolve(null);
      if(v === n){ toast(`✔ Nailed it: ${n} row${n===1?'':'s'}. +50 🪙`, '#3bff9e'); setCoins(state.coins+50, true); resolve(true); }
      else { toast(`✖ You said ${v}. Watch where the rows go…`, '#ff5f7a'); resolve(false); }
    };
    document.querySelectorAll('.pchoice').forEach(b => b.onclick = () => finish(+b.dataset.v));
    $('#pskip').onclick = () => finish(null);
  });
}
function complete(){
  const ok = sameRows(state.rows, L.answer, L.ordered);
  if(!ok) console.error('Result mismatch', {level:state.level, got:state.rows, want:L.answer});
  const v = $('#verify'); v.textContent = `${state.rows.length} rows · ${ok ? '✔ matches SQLite' : '✖ mismatch'}`; v.className = 'v ' + (ok ? 'ok' : 'bad');
  window.__lastRun = {level:state.level, sql:L.sql, rows:state.rows.slice(), cols:L.cols.slice(), ok, ordered:!!L.ordered};
  setStatus(`✔ DONE · ${state.rows.length} ROW${state.rows.length === 1 ? '' : 'S'}`);
  const first = !state.progress[state.level];
  $('#bannerBig').textContent = state.level === 2 ? 'GAME CLEARED' : 'LEVEL CLEARED';
  $('#bannerSmall').innerHTML = first ? `+${REWARD[L.diff]} 🪙 <b>${L.diff.toUpperCase()} ★</b>` : `${state.rows.length} rows · <b>replay</b>`;
  const b = $('#banner'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  if(first){
    state.progress[state.level] = true; store.set('prog:'+META.slug, state.progress);
    setCoins(state.coins + REWARD[L.diff], true); renderLevels();
  }
}
function setStatus(s){ $('#status').textContent = s; }

/* ---------------- main loop ---------------- */
let last = performance.now(), visible = true;
function loop(now){
  const raw = Math.min(.05, (now-last)/1000); last = now;
  if(world.active){
    const dt = raw*world.speed; world.time += dt;
    const n = Math.max(1, Math.ceil(dt/.025)), h = dt/n;
    for(let s = 0; s < n; s++) for(const e of world.ents.slice()) stepEntity(e, h);
  }
  if(visible) draw();
  requestAnimationFrame(loop);
}
function draw(){
  cx.setTransform(dpr,0,0,dpr,0,0);
  cx.drawImage(layer, 0, 0, W, H);
  if(scene && scene.under) scene.under(cx, S, world.time);
  const list = world.ents.filter(e => e.kind !== 'ctrl' && e.alpha > .01).sort((a,b) => a.z - b.z);
  for(const e of list) drawEnt(e);
  if(scene && scene.over) scene.over(cx, S, world.time);
}
function drawEnt(e){
  const c = cx;
  c.save(); c.translate(e.x, e.y); c.globalAlpha = Math.max(0, Math.min(1, e.alpha));
  c.save(); if(e.steer) c.rotate(e.angle); if(e.scale !== 1) c.scale(e.scale, e.scale);
  const drawn = GAME.drawEntity ? GAME.drawEntity(c, e, S) : false;
  if(!drawn){
    if(e.kind === 'chip') pill(c, e.text, 0, 0, {bg:e.bg || '#3bff9e', color:e.fg || '#05070e', size:e.size || 12, pad:16});
    else if(e.kind === 'card'){
      c.fillStyle = e.fill || '#0b1122'; c.strokeStyle = e.color; c.lineWidth = 2; rr(c, -e.w/2, -e.h/2, e.w, e.h, 7); c.fill(); c.stroke();
      c.fillStyle = e.color; rr(c, -e.w/2, -e.h/2, 7, e.h, [7, 0, 0, 7]); c.fill();
      text(c, e.text, 3, 0, {size:e.size || 11, color:e.fg || '#fff'});
    }
    else { c.fillStyle = e.color; rr(c, -e.w/2, -e.h/2, e.w, e.h, 6); c.fill(); }
  }
  c.restore();
  if(e.label){
    const ly = e.labelY !== undefined ? e.labelY : (e.h/2 + 11)*e.scale;
    pill(c, e.label, 0, ly, {color:e.labelColor || '#fff', size:e.labelSize || 10});
  }
  if(e.tag){ pill(c, e.tag.text, e.tag.x || 0, e.tag.y !== undefined ? e.tag.y : -(e.h/2 + 10)*e.scale, {bg:e.tag.bg || '#ffcc33', color:e.tag.color || '#05070e', size:e.tag.size || 10}); }
  if(e.bubble){
    const b = e.bubble; c.font = '700 11px "JetBrains Mono", monospace'; const tw = c.measureText(b.text).width + 14;
    const by = -(e.h/2)*e.scale - (e.tag ? 40 : 26);
    c.fillStyle = b.color; rr(c, -tw/2, by-11, tw, 22, 6); c.fill();
    c.beginPath(); c.moveTo(-5, by+11); c.lineTo(5, by+11); c.lineTo(0, by+17); c.fill();
    text(c, b.text, 0, by, {size:11, color:b.dark ? '#05070e' : '#fff'});
  }
  c.restore();
}

/* ---------------- playground (sql.js) ---------------- */
let sqlReady = null;
function loadSql(){
  if(!sqlReady) sqlReady = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'sql-wasm.js';
    s.onload = () => window.initSqlJs({locateFile: f => f}).then(res).catch(rej);
    s.onerror = () => rej(new Error('could not load sql-wasm.js'));
    document.head.appendChild(s);
  });
  return sqlReady.then(SQL => {
      const db = new SQL.Database();
      for(const t of DATA.tables){
        const types = t.cols.map((_, i) => {
          const vals = t.rows.map(r => r[i]).filter(v => v !== null);
          if(vals.length && vals.every(v => typeof v === 'number')) return vals.every(Number.isInteger) ? 'INTEGER' : 'REAL';
          return 'TEXT';
        });
        db.run(t.ddl || `CREATE TABLE ${t.name} (${t.cols.map((c,i) => `${c} ${types[i]}`).join(', ')})`);
        const st = db.prepare(`INSERT INTO ${t.name} VALUES (${t.cols.map(() => '?').join(',')})`);
        t.rows.forEach(r => st.run(r)); st.free();
      }
      return db;
  });
}
async function runPlayground(){
  const msg = $('#pgMsg'); msg.className = 'msg'; msg.textContent = 'Loading SQLite…';
  try{
    const db = await loadSql();
    const t0 = performance.now();
    const res = db.exec($('#pg').value); const ver = db.exec('select sqlite_version()')[0].values[0][0]; db.close();
    const ms = (performance.now()-t0).toFixed(1);
    if(!res.length){ $('#pgOut').innerHTML = ''; msg.textContent = `OK · no rows returned (${ms} ms)`; return; }
    const r = res[res.length-1];
    $('#pgOut').innerHTML = '<thead><tr>' + r.columns.map(c => `<th>${esc(c)}</th>`).join('') + '</tr></thead><tbody>' +
      r.values.map(row => '<tr>' + row.map(cellHTML).join('') + '</tr>').join('') + '</tbody>';
    msg.textContent = `${r.values.length} row${r.values.length === 1 ? '' : 's'} · ${ms} ms · SQLite ${ver} · fresh tables each run`;
  }catch(err){ msg.className = 'msg err'; msg.textContent = '✖ ' + (err.message || err); }
}

/* ---------------- boot ---------------- */
function init(game){
  GAME = game;
  DATA = JSON.parse(document.getElementById('game-data').textContent);
  META = (window.SQL_ARCADE_GAMES || []).find(g => g.slug === game.slug) || {n:0, slug:game.slug, title:DATA.title, concept:'', accent:'#ff2e88', icon:'🎮'};
  shell();
  state.progress = store.get('prog:'+META.slug, [false,false,false]);
  setCoins(store.get('coins', 0), false);
  cv = $('#stage'); dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W*dpr; cv.height = H*dpr; cx = cv.getContext('2d');
  layer = document.createElement('canvas'); lx = layer.getContext('2d');
  L = DATA.levels[0];
  renderLevels(); renderSources(); renderLearn(); resetTable(); buildLevel(0);
  $('#btext').innerHTML = L.brief;
  $('#sqlbox').innerHTML = '<span class="cm">-- scroll down to start level 1</span><span class="caret"></span>';
  $('#sqlbox').addEventListener('click', () => { skipTyping = true; });
  $('#replay').addEventListener('click', () => runLevel(state.level, {predict:false}));
  document.querySelectorAll('.spd').forEach(b => b.addEventListener('click', () => {
    world.speed = +b.dataset.s; document.querySelectorAll('.spd').forEach(x => x.classList.toggle('on', x === b)); }));
  $('#pgRun').addEventListener('click', runPlayground);
  $('#pgReset').addEventListener('click', () => { $('#pg').value = L.sql; $('#pgOut').innerHTML = ''; });
  $('#pg').addEventListener('keydown', e => { if((e.metaKey || e.ctrlKey) && e.key === 'Enter') runPlayground(); });
  let started = false;
  const io = new IntersectionObserver(es => es.forEach(en => { visible = en.isIntersecting;
    if(en.isIntersecting && !started){ started = true; runLevel(0); } }), {threshold:.3});
  io.observe(cv);
  requestAnimationFrame(loop);
}

const SQLGAME = window.SQLGAME = {
  init, runLevel, world, state, S, highlight, sameRows, autoPredict:false, fast:false,
  setSpeed(s){ world.speed = s; },
  get level(){ return L; },
};
})();
