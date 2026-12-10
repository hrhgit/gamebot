// 静湖的玩法：通过 /api 玩 world 里的引擎。走进一处地方就到了那里；走近人和东西就能打交道；
// 局面（谁在哪、拿着什么、雨停没停、月亮出没出来）决定纸片立在哪、光怎么打。
// 每一次选择按顺序记在 localStorage 里，刷新后可以接着玩（从开局记录重放），也能导出。
const LOG_KEY = 'lake-papercraft-log-v1';
const NEAR = 4.8;            // 走到这么近就能和人或东西打交道
const $ = (id) => document.getElementById(id);
const api = (body) => fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

export function startGame(S) {
  const { H, PLACES, ACTORS } = S;
  let state = null, view = null, log = [], busy = false, startRec = null, lastLoc = null, deniedAt = {}, walkTo = null, ended = false;

  // ---- 回话：一条窄纸条，最新的在最下面 ----------------------------------------------------------------------
  const story = $('story');
  function say(text, cls = '') {
    if (!text) return;
    const p = document.createElement('p'); p.className = cls; p.textContent = text; story.appendChild(p);
    while (story.children.length > 7) story.firstChild.remove();
    [...story.children].forEach((el, i, all) => { el.style.opacity = String(Math.max(0.35, 1 - (all.length - 1 - i) * 0.14)); });
    story.classList.add('on');
  }
  function sayResult(r, label) {
    if (r.saidText) say(`你：${r.saidText}`, 'me');
    else if (label && !r.text) say(label, 'me');
    if (r.text) say(r.text);
    for (const q of r.replies || []) say(`${q.name}：${q.text}`, 'them');
    for (const v of r.voices || []) say(typeof v === 'string' ? v : (v.text ?? ''), 'voice');
  }

  // ---- 局面 → 纸上的世界 ---------------------------------------------------------------------------------------
  function applyWorld() {
    const v = view.audit.view, facts = new Set(v.facts || []);
    for (const id of Object.keys(ACTORS)) {          // 人物拿着的东西摆在那人所在的地方（脚边）；自己拿着的放进包里
      const who = v.holders?.[id];
      const at = who === 'player' ? null : who ? v.places?.[who] ?? null : v.places?.[id] ?? null;
      S.showActor(id, holds(SHOWN[id], v) ? at : null);
    }
    S.setWeather(facts.has('moon_rise') ? 'moon' : facts.has('rain_stopped') ? 'clear' : 'rain', !facts.has('rain_stopped'));
    const bag = Object.entries(v.holders || {}).filter(([, who]) => who === 'player').map(([id]) => nameOf(id));
    $('bag').textContent = bag.length ? `随身：${bag.join('、')}` : '';
    const here = v.places?.player, P = PLACES[here];
    $('where').textContent = P ? P.name : here ? `（${nameOf(here)}）` : '';
    $('stage').textContent = view.position?.stage?.name ?? '';
    // 局面把人挪到了别处（比如一个选择让你跟着走过去）：把主角放到那里
    if (P && here !== lastLoc && lastLoc !== null && !inPlace(here)) S.place(P.x + 1.2, P.z + 1.6);
    lastLoc = here;
    if (view.position?.ending && !ended) { ended = true; showEnding(view.position.ending); }
  }
  const NAMES = {};
  let SHOWN = {};   // 内容里的 shown_when：条件不成立的东西不立在场上
  fetch('/names.json').then((r) => r.json()).then((n) => { SHOWN = n.$shown ?? {}; delete n.$shown; Object.assign(NAMES, n); if (view) applyWorld(); }).catch(() => {});
  function holds(c, v) {
    if (!c) return true;
    if (c.and) return c.and.every((x) => holds(x, v));
    if (c.or) return c.or.some((x) => holds(x, v));
    if (c.not) return !holds(c.not, v);
    if (c.fact) return (v.facts || []).includes(c.fact);
    if (c.knows) return ((c.kind === 'thing' ? v.knownThings : v.knownNames) || []).includes(c.knows);
    return true;   // 认不出的条件：照常摆着
  }
  function nameOf(id) { return NAMES[id] ?? id.replace(/^(char|item|loc):/, ''); }
  function learnNames() {
    for (const c of view.choices) {
      const m = c.id.match(/^(?:go|open):((?:char|item|loc):\w+)$/); if (!m) continue;
      const l = c.label.replace(/^(和|去找|去|查看|走到|看看)/, '').replace(/(打交道|跟前)$/, '');
      if (!NAMES[m[1]]) NAMES[m[1]] = l;
    }
  }
  const heroAt = () => S.hero();
  const inPlace = (loc) => { const P = PLACES[loc], h = heroAt(); return P && h && Math.hypot(h.x - P.x, h.z - P.z) < P.r; };
  const actorSpot = (id) => { const A = ACTORS[id]; return A && A.shown ? A.slots[A.shown] : null; };

  // ---- 面板：菜单（和人打交道时）和身边能做的事 ---------------------------------------------------------------
  const menu = $('menu'), near = $('near');
  function button(c, onClick) {
    const b = document.createElement('button'); b.textContent = c.label;
    if (c.disabled) { b.disabled = true; if (c.reason) { const s = document.createElement('small'); s.textContent = c.reason; b.appendChild(s); } }
    b.onclick = onClick; return b;
  }
  function render() {
    learnNames(); applyWorld();
    menu.innerHTML = ''; near.innerHTML = '';
    const here = view.audit.view.places?.player;
    if (view.mode === 'menu') {
      const t = document.createElement('h3'); t.textContent = view.audit.menu?.title ?? menuTitle; menu.appendChild(t);
      for (const c of view.choices) menu.appendChild(button(c, () => choose(c.id, c.label, c.id === 'back')));
      menu.classList.add('on'); near.classList.remove('on');
      return;
    }
    menu.classList.remove('on');
    if (!PLACES[here]) {   // 离开了静湖：这块纸上没有那里，只能照着字走
      const t = document.createElement('h3'); t.textContent = `你离开静湖，到了${nameOf(here)}。这块纸只做了静湖，往回走或重新开始都行。`; menu.appendChild(t);
      for (const c of view.choices) menu.appendChild(button(c, () => choose(c.id, c.label)));
      menu.classList.add('on'); return;
    }
    refreshNear();
  }
  let nearKey = '';
  function refreshNear() {
    if (!view || view.mode !== 'walk' || busy || !PLACES[view.audit.view.places?.player]) return;
    const h = heroAt(), items = [];
    for (const c of view.choices) {
      const m = c.id.match(/^(go|open):((?:char|item|loc):\w+)$/);
      if (!m) { items.push(c); continue; }                                  // 不是走动也不是打交道：这里能做的事
      const [, verb, id] = m;
      if (id.startsWith('loc:')) { if (verb === 'open') items.push(c); continue; }   // 地方本身（看看四周）
      const spot = actorSpot(id);
      if (verb === 'open' && spot && h && Math.hypot(h.x - spot.x, h.z - spot.z) < NEAR) items.push(c);
    }
    const key = items.map((c) => c.id + (c.disabled ? '!' : '')).join('|');
    if (key === nearKey) return; nearKey = key;
    near.innerHTML = '';
    for (const c of items) near.appendChild(button(c, () => { menuTitle = c.label; choose(c.id, c.label, c.id.startsWith('open:')); }));
    near.classList.toggle('on', items.length > 0);
  }
  let menuTitle = '';

  // ---- 选择 ---------------------------------------------------------------------------------------------------
  async function choose(id, label = '', quiet = false) {
    if (busy) return; busy = true; document.body.classList.add('busy');
    try {
      const r = await api({ op: 'choose', state, choice: id });
      if (r.error) { say(`（${r.error}）`, 'note'); return; }
      state = r.state; log.push(r.outcome ? { choice: id, outcome: r.outcome } : { choice: id }); save();
      const menuOnly = id === 'back' || id === 'talk' || id.startsWith('open:');   // 只是开关菜单，不算说了一句话
      sayResult(r, quiet || menuOnly ? '' : label);
      await look();
    } finally { busy = false; document.body.classList.remove('busy'); nearKey = ''; render(); }
  }
  async function look() { view = await api({ op: 'choices', state }); if (view.error) throw new Error(view.error); }
  const save = () => localStorage.setItem(LOG_KEY, JSON.stringify(log));

  // ---- 走：点地面走过去，点人或东西走到跟前再打交道；走进一处地方就到了那里 ------------------------------------
  const canvas = H.renderer.domElement;
  let press = null;
  addEventListener('pointerdown', (e) => { if (e.target !== canvas) return; e.stopImmediatePropagation(); press = { x: e.clientX, y: e.clientY }; }, true);
  addEventListener('pointerup', (e) => {
    if (!press) return; e.stopImmediatePropagation();
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y); press = null;
    if (moved > 8 || view?.mode === 'menu') return;
    const rect = canvas.getBoundingClientRect(), sx = ((e.clientX - rect.left) / rect.width) * 2 - 1, sy = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const hit = pickActor(e.clientX - rect.left, e.clientY - rect.top, rect);
    if (hit) {                                     // 站到它跟前：前、左、右里空着的、离自己近的那个位置
      const h = heroAt(), { x, z } = hit.spot;
      const spots = [[x, z + 1.8], [x - 1.8, z + 0.7], [x + 1.8, z + 0.7], [x - 1.4, z + 1.6], [x + 1.4, z + 1.6]].filter(([a, b]) => free(a, b));
      spots.sort((a, b) => Math.hypot(a[0] - h.x, a[1] - h.z) - Math.hypot(b[0] - h.x, b[1] - h.z));
      const [tx, tz] = spots[0] ?? [x, z + 1.8];
      walkTo = goTo(tx, tz, hit.id); return;
    }
    const p = H.groundAt(sx, sy); if (p) walkTo = goTo(p.x, p.z);
  }, true);
  addEventListener('keydown', (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code)) { walkTo = null; S.steer(null); } });
  const _v = new H.THREE.Vector3();
  function pickActor(px, py, rect) {
    let best = null;
    for (const [id, A] of Object.entries(ACTORS)) {
      const s = A.shown && A.slots[A.shown]; if (!s) continue;
      // 点中人或东西：离它从脚到头那一竖条够近（东西矮，人高）
      const top = new H.THREE.Box3().setFromObject(s.h.group).max.y || 1.2;
      _v.set(s.x, 0, s.z).project(H.camera); const ax = (_v.x + 1) / 2 * rect.width, ay = (1 - _v.y) / 2 * rect.height;
      _v.set(s.x, top, s.z).project(H.camera); const bx = (_v.x + 1) / 2 * rect.width, by = (1 - _v.y) / 2 * rect.height;
      const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(ax + dx * t - px, ay + dy * t - py);
      if (d < 34 && (!best || d < best.d)) best = { id, spot: s, d };
    }
    return best;
  }
  // 寻路：在走得到的范围里铺一张网格，A* 找一条绕开石头、屋子和水的路，再把能直走的拐点拉直
  const G = 0.6, AREA = S.walkArea, GW = Math.ceil((AREA.x1 - AREA.x0) / G) + 1, GH = Math.ceil((AREA.z1 - AREA.z0) / G) + 1;
  const free = (x, z) => { const s = H.walk.surface(x, z); return !!s && !H.walk.why(x, z, s.y); };
  let grid = null;
  const cellFree = (i, j) => { grid ??= new Int8Array(GW * GH).fill(-1); const k = j * GW + i; if (grid[k] < 0) grid[k] = free(AREA.x0 + i * G, AREA.z0 + j * G) ? 1 : 0; return grid[k] === 1; };
  const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25); for (let k = 1; k <= n; k++) if (!free(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  function findPath(fx, fz, tx, tz) {
    const ci = (x) => Math.max(0, Math.min(GW - 1, Math.round((x - AREA.x0) / G))), cj = (z) => Math.max(0, Math.min(GH - 1, Math.round((z - AREA.z0) / G)));
    let [ei, ej] = [ci(tx), cj(tz)];
    if (!cellFree(ei, ej)) {                       // 点在石头或水上：走到离它最近的空地
      let best = null;
      for (let r = 1; r < 12 && !best; r++) for (let di = -r; di <= r; di++) for (let dj = -r; dj <= r; dj++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = ei + di, j = ej + dj;
        if (i >= 0 && j >= 0 && i < GW && j < GH && cellFree(i, j)) { const d = Math.hypot(di, dj); if (!best || d < best[2]) best = [i, j, d]; }
      }
      if (!best) return null; [ei, ej] = best; tx = AREA.x0 + ei * G; tz = AREA.z0 + ej * G;
    }
    const si = ci(fx), sj = cj(fz), start = sj * GW + si, end = ej * GW + ei;
    const g = new Float32Array(GW * GH).fill(Infinity), from = new Int32Array(GW * GH).fill(-1), open = [[0, start]];
    g[start] = 0;
    while (open.length) {
      let m = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[m][0]) m = k;
      const [, cur] = open.splice(m, 1)[0]; if (cur === end) break;
      const i = cur % GW, j = (cur - i) / GW;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= GW || nj >= GH || !cellFree(ni, nj)) continue;
        if (di && dj && (!cellFree(i + di, j) || !cellFree(i, j + dj))) continue;
        const n = nj * GW + ni, ng = g[cur] + Math.hypot(di, dj);
        if (ng < g[n]) { g[n] = ng; from[n] = cur; open.push([ng + Math.hypot(ni - ei, nj - ej), n]); }
      }
    }
    if (from[end] < 0 && end !== start) return null;
    const pts = [[tx, tz]];
    for (let c = from[end]; c >= 0 && c !== start; c = from[c]) pts.unshift([AREA.x0 + (c % GW) * G, AREA.z0 + Math.floor(c / GW) * G]);
    const out = []; let ax = fx, az = fz, k = 0;   // 拉直：能直走到的最远拐点
    while (k < pts.length) { let far = k; for (let q = pts.length - 1; q > k; q--) if (clear(ax, az, pts[q][0], pts[q][1])) { far = q; break; } out.push(pts[far]); [ax, az] = pts[far]; k = far + 1; }
    return out;
  }
  function goTo(x, z, then = null) {
    const h = heroAt(); const pts = h && findPath(h.x, h.z, x, z);
    if (!pts) { if (then) openWhenNear(then); return null; }
    return { pts, then, stuck: 0, last: null };
  }
  H.onStep((t, dt) => {
    const h = heroAt(); if (!h) return;
    if (walkTo) {
      const [wx, wz] = walkTo.pts[0], dx = wx - h.x, dz = wz - h.z, d = Math.hypot(dx, dz);
      if (walkTo.last) walkTo.stuck = Math.hypot(h.x - walkTo.last[0], h.z - walkTo.last[1]) < dt * 0.6 ? walkTo.stuck + dt : 0;
      walkTo.last = [h.x, h.z];
      if (walkTo.pts.length > 1 && d < 0.9) { walkTo.pts.shift(); walkTo.stuck = 0; }
      else if (d < 0.7 || walkTo.stuck > 0.8) {
        const then = walkTo.then; walkTo = null; S.steer(null);
        if (then) setTimeout(() => openWhenNear(then), 60);
      } else S.steer(dx, dz);
    }
    zoneTick();
  });
  function openWhenNear(id, tries = 0) {
    if (busy) { if (tries < 20) setTimeout(() => openWhenNear(id, tries + 1), 150); return; }
    const c = view?.choices.find((x) => x.id === `open:${id}`);
    if (c && !c.disabled) { menuTitle = c.label; choose(c.id, c.label, true); }
    else if (c?.reason) say(c.reason, 'note');
  }
  // 走进一处地方：在引擎里也走过去
  let zoneWait = 0;
  function zoneTick() {
    if (!view || busy || view.mode !== 'walk' || (zoneWait -= 1) > 0) return;
    zoneWait = 8;
    refreshNear();
    const here = view.audit.view.places?.player;
    for (const [loc, P] of Object.entries(PLACES)) {
      if (loc === here || !inPlace(loc)) continue;
      const c = view.choices.find((x) => x.id === `go:${loc}`);
      if (!c) continue;
      if (c.disabled) { if ((deniedAt[loc] ?? 0) < performance.now() - 8000) { deniedAt[loc] = performance.now(); say(c.reason || `去不了${P.name}`, 'note'); } continue; }
      choose(c.id, c.label); return;
    }
    // 走到东边的出口：顺着出湖的那条路走出去（去的地方不在这块纸上）
    const h = heroAt(), E = S.EXIT;
    if (PLACES[here] && E && h && Math.hypot(h.x - E.x, h.z - E.z) < E.r) {
      const c = view.choices.find((x) => /^way_/.test(x.id));
      if (c && !c.disabled) choose(c.id, c.label);
      else if (c?.reason && (deniedAt.$exit ?? 0) < performance.now() - 8000) { deniedAt.$exit = performance.now(); say(c.reason, 'note'); }
    }
  }

  // ---- 纸条和记号：每处地方的名字挂在它的地标上（人在那里就淡下去，左上角已经写着）；出口挂“往渡口”；
  //      这里能打交道的人和东西头顶一个小记号，走到够近时变成琥珀色 ----------------------------------------------------
  const marks = document.createElement('div'); marks.id = 'tags'; document.body.appendChild(marks);
  const slip = (cls, text = '') => { const el = document.createElement('div'); el.className = cls; el.textContent = text; marks.appendChild(el); return el; };
  const TAGS = Object.entries(PLACES).map(([loc, P]) => ({ loc, at: P.tag ?? [P.x, 3, P.z], el: slip('tag', P.name) }));
  if (S.EXIT?.tag) TAGS.push({ loc: '$exit', at: S.EXIT.tag, el: slip('tag exit', S.EXIT.name) });
  const PIPS = Object.keys(ACTORS).map((id) => ({ id, el: slip('pip') }));
  const _t = new H.THREE.Vector3();
  const toScreen = (x, y, z, rect) => { _t.set(x, y, z).project(H.camera); return _t.z < 1 && Math.abs(_t.x) < 1.05 && Math.abs(_t.y) < 1.05 ? [(_t.x + 1) / 2 * rect.width, (1 - _t.y) / 2 * rect.height] : null; };
  const put = (el, p, rot) => { el.style.display = p ? '' : 'none'; if (p) el.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -100%) rotate(${rot}deg)`; };
  (function frame() {
    requestAnimationFrame(frame);
    const rect = canvas.getBoundingClientRect(), v = view?.audit.view, here = v?.places?.player, h = heroAt(), walking = view?.mode === 'walk';
    TAGS.forEach((T, i) => { put(T.el, view && PLACES[here] ? toScreen(...T.at, rect) : null, i % 2 ? 1.2 : -1.4); T.el.classList.toggle('here', T.loc === here); });
    for (const P of PIPS) {
      const s = actorSpot(P.id), hereToo = s && ACTORS[P.id].shown === here;   // 摆在你所在的这处地方
      put(P.el, hereToo && walking ? toScreen(s.x, s.top + 0.7, s.z, rect) : null, 45);
      P.el.classList.toggle('near', !!(s && h && Math.hypot(h.x - s.x, h.z - s.z) < NEAR));
    }
  })();

  // ---- 结局 -------------------------------------------------------------------------------------------------
  function showEnding(end) {
    const t = typeof end === 'string' ? end : end.name ?? end.id ?? JSON.stringify(end);
    $('endText').textContent = t;
    $('ending').classList.add('on');
  }

  // ---- 开局：重放进静湖的那段路，再重放存下来的操作 --------------------------------------------------------------
  async function boot(replay) {
    busy = true; ended = false; lastLoc = null; story.innerHTML = ''; $('ending').classList.remove('on');
    startRec = startRec || await fetch('/start.json').then((r) => r.json());
    let r = await api({ op: 'new', seed: startRec.seed ?? 1 }); state = r.state;
    for (const a of startRec.actions) { r = await api({ op: 'choose', state, ...a }); if (r.error) throw new Error(`开局记录走不通：${a.choice} ${r.error}`); state = r.state; }
    log = [];
    for (const a of replay) {
      const q = await api({ op: 'choose', state, ...a });
      if (q.error) { say(`（存下的操作在“${a.choice}”这一步走不通了，从这里接着）`, 'note'); break; }
      state = q.state; log.push(a);
    }
    save();
    await look();
    const here = view.audit.view.places?.player, P = PLACES[here];
    if (P && replay.length) S.place(P.x + 1.2, P.z + 1.6);
    lastLoc = here; busy = false; nearKey = ''; render();
    if (!replay.length) { say(startRec.why ?? ''); say('点地面走过去，点人或东西走到跟前；也可以用 WASD。', 'note'); }
    else say('接着上次的地方。', 'note');
  }
  const saved = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
  const gate = $('gate');
  if (saved.length) {
    gate.classList.add('on');
    $('resume').onclick = () => { gate.classList.remove('on'); boot(saved).catch(fail); };
    $('fresh').onclick = () => { gate.classList.remove('on'); boot([]).catch(fail); };
  } else boot([]).catch(fail);
  $('restart').onclick = () => { if (confirm('从石滩重新开始？存下的操作会清掉。')) { localStorage.removeItem(LOG_KEY); location.reload(); } };
  $('export').onclick = () => {
    const blob = new Blob([JSON.stringify({ start: 'records/starts/lake.json', actions: log }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'lake-actions.json'; a.click();
  };
  $('again').onclick = () => { localStorage.removeItem(LOG_KEY); location.reload(); };
  function fail(e) { console.error(e); say(`（出错了：${e.message}）`, 'note'); busy = false; }
  window.__lake = { get view() { return view; }, get log() { return log; }, choose, boot };
}
