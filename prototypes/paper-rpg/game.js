// 柳渡的玩法：通过 /api 玩 world 里的引擎。自由走动，走进一处地方就到了那里；走近人和东西按 E（或点它）打交道，
// 一张纸卡贴在那个人旁边，数字键选。说的话冒在说话人头顶，变化（钱、身体、东西、交情）从人身上飘起来。
// 每一次选择按顺序记在 localStorage 里，刷新后从开局重放接着玩，也能导出。
const LOG_KEY = 'liudu-paper-rpg-log-v1';
const NEAR = 3.6;            // 这么近就能打交道
const $ = (id) => document.getElementById(id);
const api = (body) => fetch('/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const ATTRS = [['strength', '力'], ['agility', '巧'], ['wits', '智'], ['charm', '魅']];

export function startGame(S) {
  const { H, PLACES, EXITS, ACTORS, HOME } = S;
  let state = null, view = null, log = [], busy = false, startRec = null, lastLoc = null, ended = false;
  let walkTo = null, deniedAt = {}, menuFor = null, menuTitle = '', focusIdx = 0, prevNums = null, prevHold = null, met = new Set();
  const NAMES = {}; let SHOWN = {};
  const namesReady = fetch('/names.json').then((r) => r.json()).then((n) => { SHOWN = n.$shown ?? {}; delete n.$shown; Object.assign(NAMES, n); }).catch(() => {});
  const nameOf = (id) => NAMES[id] ?? id.replace(/^(char|item|loc):/, '');
  const heroAt = () => S.hero();
  const dist = (a, x, z) => Math.hypot(a.x - x, a.z - z);

  // ---- 旁白和记录 ---------------------------------------------------------------------------------------------
  const caption = $('caption'), logBody = $('logBody');
  function note(text, cls = '') {
    if (!text) return;
    const p = document.createElement('p'); p.className = cls; p.textContent = text; caption.appendChild(p);
    while (caption.children.length > 2) caption.firstChild.remove();
    const ms = Math.min(9000, 2600 + text.length * 110);
    setTimeout(() => p.classList.add('fade'), ms); setTimeout(() => p.remove(), ms + 700);
    record(text, cls === 'note' ? 'note' : '');
  }
  function record(text, cls, who) {
    const p = document.createElement('p'); p.className = cls;
    if (who) { const b = document.createElement('b'); b.textContent = `${who}：`; p.appendChild(b); }
    p.appendChild(document.createTextNode(text)); logBody.appendChild(p);
    while (logBody.children.length > 200) logBody.firstChild.remove();
  }

  // ---- 场景里的纸条：地方名、人名、气泡、表情、变化 ------------------------------------------------------------
  const marks = $('marks'), canvas = H.renderer.domElement;
  const slip = (cls, text = '') => { const el = document.createElement('div'); el.className = cls; el.textContent = text; marks.appendChild(el); return el; };
  const SPOTS = [...Object.entries(PLACES).map(([loc, P]) => ({ loc, P, el: slip('spot', P.name) })), ...Object.entries(EXITS).map(([loc, P]) => ({ loc, P, el: slip('spot exit', P.name), exit: true }))];
  const TAGS = {};
  const tagFor = (id) => TAGS[id] ??= slip(id.startsWith('item:') ? 'name thing' : 'name');
  const floats = [];      // 跟着一个演员走的纸条：气泡、表情、变化
  function attach(el, id, lift = 0, ms = 3000) { const f = { el, id, lift, until: performance.now() + ms }; floats.push(f); return f; }
  function bubble(id, text, who = '', ms = null) {
    for (const f of floats) if (f.id === id && f.el.classList.contains('bubble')) f.until = Math.min(f.until, performance.now());
    const el = slip(id === 'hero' ? 'bubble me' : 'bubble');
    if (who) { const b = document.createElement('b'); b.textContent = who; el.appendChild(b); }
    el.appendChild(document.createTextNode(text));
    return attach(el, id, 0.5, ms ?? Math.min(9000, 2500 + text.length * 120));
  }
  function chip(id, text, gain) { const el = slip(`chip ${gain ? 'gain' : 'loss'}`, text); const n = floats.filter((f) => f.id === id && f.el.classList.contains('chip')).length; const f = attach(el, id, 0, 2600); f.side = n; return f; }   // 变化条挂在身侧，不和头顶的话叠
  function emote(id, up) { const el = slip(`emote ${up ? 'up' : 'down'}`, up ? '♥' : '✕'); attach(el, id, 0.1, 2400); }
  const _t = new H.THREE.Vector3();
  const toScreen = (x, y, z, rect) => { _t.set(x, y, z).project(H.camera); return _t.z < 1 && Math.abs(_t.x) < 1.1 && Math.abs(_t.y) < 1.1 ? [(_t.x + 1) / 2 * rect.width, (1 - _t.y) / 2 * rect.height] : null; };
  const put = (el, p, rot = 0) => { el.style.display = p ? '' : 'none'; if (p) el.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -100%) rotate(${rot}deg)`; };
  const headOf = (id) => { if (id === 'hero') { const h = heroAt(); return h && [h.x, 4.3, h.z]; } const A = ACTORS[id]; return A && A.h.group.visible ? [A.x, A.top + 0.25, A.z] : null; };

  // ---- 局面 → 纸上的世界 ---------------------------------------------------------------------------------------
  function holds(c, v) {
    if (!c) return true;
    if (c.and) return c.and.every((x) => holds(x, v));
    if (c.or) return c.or.some((x) => holds(x, v));
    if (c.not) return !holds(c.not, v);
    if (c.fact) return (v.facts || []).includes(c.fact);
    if (c.knows) return ((c.kind === 'thing' ? v.knownThings : v.knownNames) || []).includes(c.knows);
    return true;
  }
  // 一处地方里的空位：围着中心一圈，避开别人和走不到的地方
  const taken = new Map();
  function slotFor(id, loc) {
    const home = HOME[id];
    if (home && home[0] === loc) return { x: home[1], z: home[2] };
    const P = PLACES[loc]; if (!P) return null;
    const used = [...taken.entries()].filter(([k]) => k !== id).map(([, s]) => s);
    for (let ring = 0; ring < 4; ring++) for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2 + ring * 0.6 + 0.4, r = P.r * 0.55 + ring * 1.1, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r * 0.8;
      if (!walkable(x, z) || used.some((s) => Math.hypot(s.x - x, s.z - z) < 1.6)) continue;
      return { x, z };
    }
    return { x: P.x, z: P.z };
  }
  function applyWorld() {
    const v = view.audit.view, facts = new Set(v.facts || []);
    if (S.setFacts(facts)) grid = null;            // 门开了、绳子解了：走得到的地方变了
    const wantIds = new Set([...Object.keys(ACTORS), ...Object.keys(v.places || {}).filter((id) => /^(char|item):/.test(id) && PLACES[v.places[id]])]);
    for (const [id, who] of Object.entries(v.holders || {})) if (who !== 'player' && PLACES[v.places?.[who]]) wantIds.add(id);
    for (const id of wantIds) {
      const who = v.holders?.[id];
      const loc = who === 'player' ? null : who ? v.places?.[who] ?? null : v.places?.[id] ?? null;
      const show = loc && PLACES[loc] && holds(SHOWN[id], v);
      let spot = null;
      if (show) {
        if (who && who !== 'player') { const s = taken.get(who) ?? slotFor(who, loc); spot = s && { x: s.x + 0.9, z: s.z + 0.5 }; }     // 别人拿着的：摆在那人脚边
        else spot = taken.get(id) && ACTORS[id]?.loc === loc ? taken.get(id) : slotFor(id, loc);
      }
      if (spot) { taken.set(id, spot); } else taken.delete(id);
      S.showActor(id, spot);
      if (ACTORS[id]) ACTORS[id].loc = spot ? loc : null;
    }
    // 自己
    const n = v.numbers || {}, hp = n['health(player)'] ?? 10;
    $('hp').innerHTML = Array.from({ length: Math.max(10, hp) }, (_, i) => `<i class="${i < hp ? '' : 'gone'}"></i>`).join('');
    $('coins').textContent = `${n['coins(player)'] ?? 0} 文`;
    $('attrs').innerHTML = ATTRS.map(([k, t]) => `<span>${t}<b>${n[`${k}(player)`] ?? '–'}</b></span>`).join('');
    $('bag').innerHTML = Object.entries(v.holders || {}).filter(([, w]) => w === 'player').map(([id]) => `<span>${nameOf(id)}</span>`).join('');
    const here = v.places?.player, P = PLACES[here];
    $('place').textContent = P?.name ?? EXITS[here]?.name ?? nameOf(here ?? '');
    if (here !== lastLoc) { $('where').classList.remove('flash'); void $('where').offsetWidth; $('where').classList.add('flash'); }
    $('stage').textContent = view.position?.stage?.name ?? '';
    // 局面把人挪到了这张纸上的另一处地方：把主角放过去
    const h = heroAt();
    if (P && lastLoc !== null && here !== lastLoc && h && dist(h, P.x, P.z) > P.r + 0.5) S.place(P.x + 0.8, P.z + 1.4);
    // 走出了这张纸：那边只用一张卡说
    if (!P && here) showAway(here); else { $('away').classList.remove('on'); awayLoc = null; }
    lastLoc = here;
    if (view.position?.ending && !ended) { ended = true; showEnding(view.position.ending); }
  }
  // 变化：钱、身体、本事、东西、交情
  function showChanges() {
    const v = view.audit.view, n = v.numbers || {}, hold = v.holders || {};
    if (prevNums) {
      for (const [k, val] of Object.entries(n)) {
        const d = val - (prevNums[k] ?? 0); if (!d) continue;
        const m = k.match(/^(\w+)\((.+)\)$/); if (!m) continue;
        const [, what, who] = m;
        if (who === 'player') {
          const t = { coins: '文', health: '♥' }[what] ?? ATTRS.find(([a]) => a === what)?.[1];
          if (t) chip('hero', `${d > 0 ? '+' : ''}${d} ${t}`, d > 0);
        } else if (what === 'trust' && ACTORS[who]?.h.group.visible) { emote(who, d > 0); record(`${nameOf(who)}${d > 0 ? '对你多了一分信任' : '对你冷了一分'}`, 'note'); }
      }
      for (const [id, w] of Object.entries(hold)) if (w === 'player' && prevHold[id] !== 'player') { chip('hero', `+ ${nameOf(id)}`, true); record(`拿到了${nameOf(id)}`, 'note'); }
      for (const [id, w] of Object.entries(prevHold)) if (w === 'player' && hold[id] !== 'player') { chip('hero', `− ${nameOf(id)}`, false); record(`${nameOf(id)}给出去了`, 'note'); }
    }
    prevNums = { ...n }; prevHold = { ...hold };
  }

  // ---- 打交道的纸卡：贴在那个人旁边 -------------------------------------------------------------------------------
  const menu = $('menu'), hereBox = $('here');
  function render() {
    learnNames(); applyWorld();
    const away = $('away').classList.contains('on');
    if (away) { menu.classList.remove('on'); hereBox.classList.remove('on'); }
    else if (view.mode === 'menu') { drawMenu(); hereBox.classList.remove('on'); }
    else { menu.classList.remove('on'); menuFor = null; refreshHere(true); }
  }
  function drawMenu() {
    menu.innerHTML = '';
    const h3 = document.createElement('h3'); h3.textContent = menuTitle || (menuFor ? nameOf(menuFor) : '');
    menu.appendChild(h3);
    const ol = document.createElement('ol');
    const live = view.choices.filter((c) => c.kind !== 'cancel'), back = view.choices.filter((c) => c.kind === 'cancel');
    focusIdx = Math.max(0, Math.min(focusIdx, live.length - 1));
    live.forEach((c, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.innerHTML = `<kbd>${i + 1}</kbd><span class="t"></span>`; b.querySelector('.t').textContent = c.label;
      if (c.disabled) { b.disabled = true; if (c.reason) { const s = document.createElement('small'); s.textContent = c.reason; b.querySelector('.t').appendChild(s); } }
      if (c.outcomes?.length) { const o = document.createElement('div'); o.className = 'odds'; for (const x of c.outcomes) { const s = document.createElement('span'); s.textContent = x.label; o.appendChild(s); } b.querySelector('.t').appendChild(o); }
      if (i === focusIdx && !c.disabled) b.classList.add('focus');
      b.onclick = () => pick(c); li.appendChild(b); ol.appendChild(li);
    });
    for (const c of back) { const li = document.createElement('li'); li.className = 'back'; const b = document.createElement('button'); b.innerHTML = '<kbd>Esc</kbd><span class="t"></span>'; b.querySelector('.t').textContent = c.label === '取消' ? '走开' : c.label; b.onclick = () => leaveMenu(); li.appendChild(b); ol.appendChild(li); }
    menu.appendChild(ol);
    if (!menu.classList.contains('on')) { menu.classList.add('on'); }
    placeMenu();
  }
  function placeMenu() {
    if (!menu.classList.contains('on')) return;
    // 纸卡贴在那人身侧，顶边和头齐：头顶留给说的话
    const rect = canvas.getBoundingClientRect(), at = menuFor ? headOf(menuFor) : null, p = at && toScreen(at[0], at[1] - 0.25, at[2], rect);
    const w = menu.offsetWidth, hgt = menu.offsetHeight;
    // 放在离主角远的那一侧，不盖住自己；那一侧放不下才换边
    const hh = headOf('hero'), hp = hh && toScreen(hh[0], hh[1] * 0.5, hh[2], rect);
    let left = hp && p ? hp[0] > p[0] - 10 : false;
    if (p && !left && p[0] + 56 + w > rect.width - 16) left = true;
    if (p && left && p[0] - 56 - w < 16) left = false;
    let x = p ? (left ? p[0] - 56 - w : p[0] + 56) : rect.width / 2 - w / 2, y = p ? p[1] : rect.height - hgt - 90;
    x = Math.max(16, Math.min(rect.width - w - 16, x)); y = Math.max(70, Math.min(rect.height - hgt - 70, y));
    menu.style.left = `${x}px`; menu.style.top = `${y}px`;
  }
  const MENU_ONLY = (id) => id === 'back' || id === 'talk' || id === 'look' || id.startsWith('open:');
  function pick(c) { if (c.disabled || busy) return; choose(c.id, c.label); }
  async function leaveMenu() { for (let k = 0; k < 6 && view?.mode === 'menu'; k++) { const b = view.choices.find((c) => c.kind === 'cancel'); if (!b) break; await choose(b.id, '', true); } }
  // 这里能做的别的事（不是走动、也不是找人）
  let hereKey = '';
  function refreshHere(force = false) {
    if (!view || view.mode !== 'walk' || busy) return;
    const items = view.choices.filter((c) => !/^(go|open):(char|item|loc):/.test(c.id) || (c.id.startsWith('open:loc:')));
    const key = items.map((c) => c.id + (c.disabled ? '!' : '')).join('|');
    if (key === hereKey && !force) return; hereKey = key;
    hereBox.innerHTML = '';
    for (const c of items) { const b = document.createElement('button'); b.textContent = c.label; if (c.disabled) { b.disabled = true; if (c.reason) { const s = document.createElement('small'); s.textContent = c.reason; b.appendChild(s); } } b.onclick = () => choose(c.id, c.label); hereBox.appendChild(b); }
    hereBox.classList.toggle('on', items.length > 0);
  }
  function learnNames() {
    for (const c of view.choices) {
      const m = c.id.match(/^(?:go|open):((?:char|item|loc):\w+)$/); if (!m || NAMES[m[1]]) continue;
      NAMES[m[1]] = c.label.replace(/^(和|去找|去|往|查看|走到|看看)/, '').replace(/(打交道|跟前|去)$/, '');
    }
  }

  // ---- 选择 ---------------------------------------------------------------------------------------------------
  async function choose(id, label = '', quiet = false) {
    if (busy) return; busy = true; document.body.classList.add('busy');
    try {
      const r = await api({ op: 'choose', state, choice: id });
      if (r.error) { note(`（这一步没走通，可能内容正在改：${String(r.error).slice(0, 60)}）`, 'note'); return; }
      state = r.state; log.push(r.outcome ? { choice: id, outcome: r.outcome } : { choice: id }); save();
      // 你先说，对方隔一拍再答：你那句只停一会儿，不和回答叠在一起
      const answers = (r.replies || []).length > 0;
      awaySay = [r.text, ...(r.replies || []).map((q) => `${q.name ?? nameOf(q.by)}：${q.text}`)].filter(Boolean).join('\n') || awaySay;      if (r.saidText) { bubble('hero', r.saidText, '', answers ? 1500 + r.saidText.length * 25 : null); record(r.saidText, 'me', '你'); }
      else if (label && !quiet && !MENU_ONLY(id) && !r.text) record(label, 'me');
      for (const q of r.replies || []) {
        const who = q.by && ACTORS[q.by]?.h.group.visible ? q.by : menuFor;
        const say = () => (who ? bubble(who, q.text, q.name ?? nameOf(q.by)) : note(`${q.name}：${q.text}`));
        if (r.saidText) setTimeout(say, 1100); else say();
        record(q.text, 'them', q.name ?? nameOf(q.by));
      }
      if (r.text) { if (menuFor && !r.replies?.length && id === 'look') bubble(menuFor, r.text); else note(r.text); if (!(menuFor && id === 'look')) {} }
      for (const v of r.voices || []) note(typeof v === 'string' ? v : (v.text ?? ''));
      await look();
      showChanges();
      met.add(menuFor);
    } catch (e) { note(`（没连上：${e.message}）`, 'note'); }
    finally { busy = false; document.body.classList.remove('busy'); render(); }
  }
  async function look() { view = await api({ op: 'choices', state }); if (view.error) throw new Error(view.error); }
  const save = () => localStorage.setItem(LOG_KEY, JSON.stringify(log));
  // 打交道：人在别处（还没算走到那里）先在引擎里走过去，再打开
  async function interact(id) {
    if (busy || !view || view.mode !== 'walk') return;
    let c = view.choices.find((x) => x.id === `open:${id}`);
    if (!c) {
      const loc = ACTORS[id]?.loc, g = loc && view.choices.find((x) => x.id === `go:${loc}`);
      if (g && !g.disabled) { await choose(g.id, g.label, true); c = view.choices.find((x) => x.id === `open:${id}`); }
    }
    if (!c) { const gg = view.choices.find((x) => x.id === `go:${id}`); if (gg?.disabled && gg.reason) note(gg.reason, 'note'); return; }
    if (c.disabled) { note(c.reason || '现在不行。', 'note'); return; }
    menuFor = id; menuTitle = nameOf(id); met.add(id); focusIdx = 0;
    await choose(c.id, c.label, true);
    if (view.mode === 'menu') menuFor = id; else menuFor = null;
  }

  // ---- 走：WASD、点地面走过去、点人走到跟前再打交道；走进一处地方就到了那里 ------------------------------------------
  let press = null;
  addEventListener('pointerdown', (e) => { if (e.target !== canvas) return; e.stopImmediatePropagation(); press = { x: e.clientX, y: e.clientY }; }, true);
  addEventListener('pointerup', (e) => {
    if (!press) return; e.stopImmediatePropagation();
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y); press = null;
    if (moved > 8 || busy) return;
    if (view?.mode === 'menu') { leaveMenu(); return; }
    const rect = canvas.getBoundingClientRect(), sx = ((e.clientX - rect.left) / rect.width) * 2 - 1, sy = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const hit = pickActor(e.clientX - rect.left, e.clientY - rect.top, rect);
    if (hit) {
      const h = heroAt(), A = ACTORS[hit];
      if (h && dist(h, A.x, A.z) < NEAR) { interact(hit); return; }
      const spots = [[A.x, A.z + 1.7], [A.x - 1.6, A.z + 0.8], [A.x + 1.6, A.z + 0.8], [A.x, A.z - 1.6]].filter(([a, b]) => walkable(a, b));
      spots.sort((a, b) => Math.hypot(a[0] - h.x, a[1] - h.z) - Math.hypot(b[0] - h.x, b[1] - h.z));
      const [tx, tz] = spots[0] ?? [A.x, A.z + 1.7];
      walkTo = goTo(tx, tz, hit); return;
    }
    const p = H.groundAt(sx, sy); if (p) walkTo = goTo(p.x, p.z);
  }, true);
  function pickActor(px, py, rect) {
    let best = null;
    for (const [id, A] of Object.entries(ACTORS)) {
      if (!A.h.group.visible) continue;
      const a = toScreen(A.x, 0, A.z, rect), b = toScreen(A.x, A.top, A.z, rect); if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(a[0] + dx * t - px, a[1] + dy * t - py);
      if (d < 34 && (!best || d < best.d)) best = { id, d };
    }
    return best?.id ?? null;
  }
  // 寻路：网格上 A*，再把能直走的拐点拉直。门开了、绳子解了时网格重算
  const G = 0.6, AREA = S.walkArea, GW = Math.ceil((AREA.x1 - AREA.x0) / G) + 1, GH = Math.ceil((AREA.z1 - AREA.z0) / G) + 1;
  const walkable = (x, z) => { const s = H.walk.surface(x, z); return !!s && !H.walk.why(x, z, s.y); };
  let grid = null;
  // 找路时离障碍留一点余地，免得贴着树干、墙角蹭着走
  const roomy = (x, z) => walkable(x, z) && [[0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]].every(([a, b]) => walkable(x + a, z + b));
  const cellFree = (i, j) => { grid ??= new Int8Array(GW * GH).fill(-1); const k = j * GW + i; if (grid[k] < 0) grid[k] = roomy(AREA.x0 + i * G, AREA.z0 + j * G) ? 1 : 0; return grid[k] === 1; };
  const clear = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.25); for (let k = 1; k <= n; k++) if (!roomy(ax + (bx - ax) * k / n, az + (bz - az) * k / n)) return false; return true; };
  function findPath(fx, fz, tx, tz) {
    const ci = (x) => Math.max(0, Math.min(GW - 1, Math.round((x - AREA.x0) / G))), cj = (z) => Math.max(0, Math.min(GH - 1, Math.round((z - AREA.z0) / G)));
    let [ei, ej] = [ci(tx), cj(tz)];
    if (!cellFree(ei, ej)) {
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
        const nn = nj * GW + ni, ng = g[cur] + Math.hypot(di, dj);
        if (ng < g[nn]) { g[nn] = ng; from[nn] = cur; open.push([ng + Math.hypot(ni - ei, nj - ej), nn]); }
      }
    }
    if (from[end] < 0 && end !== start) return null;
    const pts = [[tx, tz]];
    for (let c = from[end]; c >= 0 && c !== start; c = from[c]) pts.unshift([AREA.x0 + (c % GW) * G, AREA.z0 + Math.floor(c / GW) * G]);
    const out = []; let ax = fx, az = fz, k = 0;
    while (k < pts.length) { let far = k; for (let q = pts.length - 1; q > k; q--) if (clear(ax, az, pts[q][0], pts[q][1])) { far = q; break; } out.push(pts[far]); [ax, az] = pts[far]; k = far + 1; }
    return out;
  }
  function goTo(x, z, then = null) {
    const h = heroAt(), pts = h && findPath(h.x, h.z, x, z);
    if (!pts) { if (then) interact(then); return null; }
    return { pts, then, stuck: 0, last: null };
  }
  H.onStep((t, dt) => {
    const h = heroAt(); if (!h) return;
    if (walkTo) {
      const [wx, wz] = walkTo.pts[0], dx = wx - h.x, dz = wz - h.z, d = Math.hypot(dx, dz);
      if (walkTo.last) walkTo.stuck = Math.hypot(h.x - walkTo.last[0], h.z - walkTo.last[1]) < dt * 1.2 ? walkTo.stuck + dt : 0;
      walkTo.last = [h.x, h.z];
      if (walkTo.pts.length > 1 && d < 0.9) { walkTo.pts.shift(); walkTo.stuck = 0; }
      else if (d < 0.6 || walkTo.stuck > 0.8) { const then = walkTo.then; walkTo = null; S.steer(null); if (then) setTimeout(() => interact(then), 60); }
      else S.steer(dx, dz);
    }
    zoneTick();
  });
  // 走进一处地方：在引擎里也走过去；走到路牌那里：走出这张纸
  let zoneWait = 0;
  function zoneTick() {
    if (!view || busy || view.mode !== 'walk' || (zoneWait -= 1) > 0) return;
    zoneWait = 8; refreshHere();
    const here = view.audit.view.places?.player, h = heroAt(); if (!h) return;
    for (const [loc, P] of [...Object.entries(PLACES), ...Object.entries(EXITS)]) {
      if (loc === here || dist(h, P.x, P.z) > P.r) continue;
      if (PLACES[loc] && PLACES[here] && dist(h, PLACES[here].x, PLACES[here].z) < PLACES[here].r && P.r >= PLACES[here].r) continue;   // 还在原来那处的圈里：先不算走开
      const c = view.choices.find((x) => x.id === `go:${loc}`);
      if (!c) continue;
      if (c.disabled) { if ((deniedAt[loc] ?? 0) < performance.now() - 8000) { deniedAt[loc] = performance.now(); note(c.reason || `去不了${P.name}`, 'note'); } continue; }
      choose(c.id, c.label, true); return;
    }
  }
  // 走出了这张纸：一张卡写那边能做的事
  let awaySay = '', awayLoc = null;
  function showAway(loc) {
    if (awayLoc !== loc) awaySay = '';
    awayLoc = loc;
    $('awayName').textContent = nameOf(loc); $('awayText').textContent = awaySay || (EXITS[loc]?.text ?? '这块纸只摆了柳渡。');
    const list = $('awayList'); list.innerHTML = '';
    for (const c of view.choices) {
      const b = document.createElement('button'); b.textContent = c.label;
      if (c.disabled) { b.disabled = true; if (c.reason) { const s = document.createElement('small'); s.textContent = c.reason; b.appendChild(s); } }
      b.onclick = async () => {
        const back = /^go:loc:liudu_/.test(c.id) && PLACES[c.id.slice(3)];
        await choose(c.id, c.label);
        if (back) { const E = EXITS[loc]; if (E) S.place(E.x + (E.x < -25 ? 3 : 0), E.z - (E.z > 14 ? 3 : 0)); }
      };
      list.appendChild(b);
    }
    $('away').classList.add('on');
  }

  // ---- 键盘 ---------------------------------------------------------------------------------------------------
  addEventListener('keydown', (e) => {
    if (e.repeat && !/^(Key[WASD]|Arrow)/.test(e.code)) return;
    if (/^(Key[WASD]|Arrow)/.test(e.code)) { walkTo = null; S.steer(null); if (view?.mode === 'menu' && !busy) leaveMenu(); return; }
    if (e.code === 'KeyL') { $('log').classList.toggle('on'); logBody.scrollTop = logBody.scrollHeight; $('log').scrollTop = 1e9; return; }
    if (!view || busy) return;
    if (view.mode === 'menu') {
      const live = view.choices.filter((c) => c.kind !== 'cancel');
      if (e.code === 'Escape' || e.code === 'Backspace') { e.preventDefault(); leaveMenu(); return; }
      const n = /^Digit([1-9])$/.exec(e.code)?.[1]; if (n && live[n - 1]) { e.preventDefault(); pick(live[n - 1]); return; }
      if (e.code === 'KeyQ' || e.code === 'ArrowUp') { focusIdx = Math.max(0, focusIdx - 1); drawMenu(); }
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); if (live[focusIdx]) pick(live[focusIdx]); }
      return;
    }
    if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); const n = nearest(); if (n) interact(n.id); }
    if (e.code === 'Escape') $('log').classList.remove('on');
  });
  const nearest = () => { const h = heroAt(); if (!h) return null; let best = null; for (const A of Object.values(ACTORS)) { if (!A.h.group.visible || !A.loc) continue; const d = dist(h, A.x, A.z); if (d < NEAR && (!best || d < best.d)) best = { id: A.id, d }; } return best; };

  // ---- 每一帧：名字条、气泡、提示、纸卡位置 -----------------------------------------------------------------------
  const hint = $('hint');
  (function frame() {
    requestAnimationFrame(frame);
    const rect = canvas.getBoundingClientRect(), v = view?.audit.view, here = v?.places?.player, h = heroAt(), now = performance.now();
    const walking = view?.mode === 'walk', facts = new Set(v?.facts || []);
    SPOTS.forEach((T, i) => {
      const show = view && (!T.P.shown || T.P.shown(facts)) && (PLACES[here] || T.exit);
      put(T.el, show ? toScreen(...T.P.tag, rect) : null, i % 2 ? 1.2 : -1.4); T.el.classList.toggle('here', T.loc === here);
    });
    const nn = walking ? nearest() : null;
    for (const A of Object.values(ACTORS)) {
      const el = A.h.group.visible && A.loc ? tagFor(A.id) : TAGS[A.id]; if (!el) continue;
      if (!A.h.group.visible || !A.loc) { el.style.display = 'none'; continue; }
      const d = h ? dist(h, A.x, A.z) : 99, talking = menuFor === A.id && view?.mode === 'menu';
      const bubbleUp = floats.some((f) => f.id === A.id && f.el.classList.contains('bubble') && f.until > now);
      const isNear = nn?.id === A.id && !busy, label = (isNear ? 'E ' : '') + nameOf(A.id);
      if (el.dataset.t !== label) { el.dataset.t = label; el.innerHTML = isNear ? `<kbd>E</kbd>${nameOf(A.id)}` : ''; if (!isNear) el.textContent = nameOf(A.id); }
      el.classList.toggle('new', !met.has(A.id) && A.id.startsWith('char:'));
      el.classList.toggle('near', isNear || talking);
      el.classList.toggle('far', d > 14);
      put(el, bubbleUp ? null : toScreen(A.x, A.top + 0.25, A.z, rect), 0);
    }
    hint.style.display = 'none';
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i], at = headOf(f.id);
      if (f.until < now || !at) { if (!f.el.classList.contains('fade')) { f.el.classList.add('fade'); f.until = Math.min(f.until, now); setTimeout(() => f.el.remove(), 450); } if (now - f.until > 500) floats.splice(i, 1); }
      const p = at && toScreen(at[0], f.side != null ? at[1] * 0.62 : at[1] + f.lift, at[2], rect);
      put(f.el, p && (f.side != null ? [p[0] + 46, p[1] + f.side * 26 - (now - f.until + 2600) * 0.008] : p));
    }
    placeMenu();
  })();
  setTimeout(() => $('help').classList.add('fade'), 12000);

  // ---- 结局、开局、存档 -------------------------------------------------------------------------------------------
  function showEnding(end) { $('endText').textContent = typeof end === 'string' ? end : end.name ?? end.text ?? end.id ?? ''; $('ending').classList.add('on'); }
  async function boot(replay) {
    busy = true; ended = false; lastLoc = null; $('ending').classList.remove('on'); await namesReady;
    startRec = startRec || await fetch('/start.json').then((r) => r.json());
    let r = await api({ op: 'new', seed: startRec.seed ?? 1 }); if (r.error) throw new Error(r.error); state = r.state;
    for (const a of startRec.actions) { r = await api({ op: 'choose', state, ...a }); if (r.error) throw new Error(`开局记录走不通：${a.choice} ${r.error}`); state = r.state; }
    log = [];
    for (const a of replay) {
      const q = await api({ op: 'choose', state, ...a });
      if (q.error) { note(`（存下的操作在“${a.choice}”这一步走不通了，从这里接着）`, 'note'); break; }
      state = q.state; log.push(a);
    }
    save(); await look();
    // 存档里可能停在菜单里：退回到走动
    for (let k = 0; k < 6 && view.mode === 'menu'; k++) { const b = view.choices.find((c) => c.kind === 'cancel'); if (!b) break; const q = await api({ op: 'choose', state, choice: b.id }); if (q.error) break; state = q.state; log.push({ choice: b.id }); await look(); }
    save();
    const here = view.audit.view.places?.player, P = PLACES[here];
    if (P && replay.length) S.place(P.x + 0.8, P.z + 1.4);
    lastLoc = here; busy = false; render(); showChanges();
    if (!replay.length) note(startRec.why ?? ''); else note('接着上次的地方。', 'note');
  }
  function bootSafe(replay, tries = 0) {
    boot(replay).catch((e) => { console.error(e); busy = false; if (tries < 5) { note('（内容正在改，过一会儿再试……）', 'note'); setTimeout(() => bootSafe(replay, tries + 1), 4000); } else note(`（出错了：${e.message}）`, 'note'); });
  }
  const saved = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
  const gate = $('gate');
  if (saved.length) {
    gate.classList.add('on');
    $('resume').onclick = () => { gate.classList.remove('on'); bootSafe(saved); };
    $('fresh').onclick = () => { gate.classList.remove('on'); localStorage.removeItem(LOG_KEY); bootSafe([]); };
  } else bootSafe([]);
  $('restart').onclick = () => { if (confirm('从村口重新开始？存下的操作会清掉。')) { localStorage.removeItem(LOG_KEY); location.reload(); } };
  $('export').onclick = () => {
    const blob = new Blob([JSON.stringify({ start: 'liudu', seed: startRec?.seed ?? 1, actions: log }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'liudu-actions.json'; a.click();
  };
  $('logBtn').onclick = () => $('log').classList.toggle('on');
  $('again').onclick = () => { localStorage.removeItem(LOG_KEY); location.reload(); };
  window.__rpg = { get view() { return view; }, get log() { return log; }, choose, interact, boot, ACTORS };
}
