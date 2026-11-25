// 柳渡 · 纸艺立体书前端试做 —— 接引擎、键盘和纸片面板。
// 剧情文字全部来自引擎：handle() 回来的 text、choices 的 label、地方的 descOf、人和东西的名字。
// 这里只决定它们印在哪张纸上。
import { Game } from '../../world/engine/game.mjs';
import { whereIs, thingsAt, heldBy, exitList, descOf, PLAYER } from '../../world/engine/model.mjs';
import { parts } from '../../world/web/world-data.js';
import { buildVillage, DIRV } from './scene.js';

const $ = (id) => document.getElementById(id);
const loading = $('loading');

const game = new Game(parts);
await game.useExternalTalk();

// ---- the region on the page: village x 2-8, y 0-4 ------------------------------------------------------------------
const inRegion = (p) => p && p.area === 'village' && p.x >= 2 && p.x <= 8 && p.y >= 0 && p.y <= 4;
const regionIds = game.world.places.filter(inRegion).map((p) => p.id);
const REGION = new Set(regionIds);
const params = new URLSearchParams(location.search);
let seed = Number(params.get('seed') ?? 1) || 1;
let begun = game.handle({ op: 'new', seed });
let stateId = begun.state;
const startAt = whereIs(game.get(stateId), PLAYER);

const region = {
  start: REGION.has(startAt) ? startAt : 'loc:village_road_fork',
  places: regionIds.map((id) => {
    const p = game.world.things.get(id);
    return { id, gx: p.x, gy: p.y, exits: exitList(p).map((e) => ({ dir: e.direction, to: e.to, inside: REGION.has(e.to) })) };
  }),
  // fixed things (the well, the flagpole, the altar ...): cards that stand where they are, faced like anyone else
  fixed: regionIds.flatMap((place) => thingsAt(game.get(stateId), place).filter((id) => game.world.things.get(id)?.fixed).map((id) => ({ id, place }))),
};
const V = buildVillage(region);
loading?.remove();

// ---- looks: how each person is printed (by id; the names stay the engine's) -----------------------------------------
const LOOKS = {
  smith: { robe: '#5a4a3e', apron: '#8a6a4a', prop: 'hammer', hair: '#3a2a1e', beard: '#3a2a1e' },
  reaper: { robe: '#8a7a4a', hat: 'wide', prop: 'scythe' },
  gleaner: { robe: '#9a6a4a', hat: 'scarf', capColor: '#c9a25a', prop: 'sheaf' },
  well_fetcher: { robe: '#5f7a8a', hat: 'scarf', capColor: '#e8dcc3', prop: 'bucket' },
  innkeeper: { robe: '#7a3a2e', apron: '#efe4c8', hair: '#6a4a2a' },
  minstrel: { robe: '#4a5a7a', hat: 'cap', capColor: '#b0533a', prop: 'lute' },
  old_priest: { robe: '#3e3a40', trim: '#c9a25a', hair: '#dcd6cc', beard: '#dcd6cc', prop: 'book' },
  ferryman: { robe: '#4f6a62', hat: 'wide', prop: 'oar', beard: '#7a6a5a' },
  child_ti: { robe: '#b0533a', hair: '#4a2a1a', small: true },
  leaving_man: { robe: '#6a5a4a', hat: 'cap', capColor: '#5a4a36', prop: 'pack' },
  old_soldier: { robe: '#5a5e4a', trim: '#a89c88', hair: '#cfc8bc', beard: '#cfc8bc', prop: 'staff' },
  watchman: { robe: '#4a4a5a', hat: 'hood', prop: 'staff' },
  boot_keeper: { robe: '#6a4a3a', apron: '#a07a50' },
  kitchen_girl: { robe: '#8a5a5a', hat: 'scarf', capColor: '#efe4c8', apron: '#efe4c8', small: true },
  tavern_boy: { robe: '#7a6a3a', hat: 'cap', capColor: '#4a5a6a', small: true },
  dog: { kind: 'dog' },
};
const PALETTE = ['#7a5a4a', '#5f6e5a', '#6a5a7a', '#8a6a3a', '#4f6a7a', '#7a4a3a'];
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
function lookOf(id) {
  const key = id.replace(/^char:/, '');
  if (LOOKS[key]) return LOOKS[key];
  const h = hash(key), person = game.world.isPerson(id);
  if (!person) return { kind: 'dog' };
  return { robe: PALETTE[h % PALETTE.length], hat: [null, 'cap', 'wide', 'scarf', 'hood'][(h >> 3) % 5], capColor: PALETTE[(h >> 6) % PALETTE.length] };
}
function itemLook(id) {
  const name = game.world.name(id) || '';
  const kind = /桶/.test(name) ? 'bucket' : /钥匙/.test(name) ? 'key' : /桨/.test(name) ? 'oar' : /蜡烛|烛/.test(name) ? 'candle'
    : /酒|瓶/.test(name) ? 'bottle' : /炖|汤|碗|粥|饭/.test(name) ? 'bowl' : /信|纸|告示|单/.test(name) ? 'letter'
    : /铁|钉|刀|锤/.test(name) ? 'iron' : /布|被|毯/.test(name) ? 'sheet' : 'bundle';
  return { kind, color: PALETTE[hash(id) % PALETTE.length] };
}

// ---- what is where: every card in the region follows the engine's facts ---------------------------------------------
function syncCards() {
  const state = game.get(stateId), list = [];
  for (const place of regionIds) for (const id of thingsAt(state, place)) {
    if (id === PLAYER) continue;
    if (game.world.isCharacter(id)) list.push({ id, look: lookOf(id), place });
    else if (!game.world.things.get(id)?.fixed) list.push({ id, look: itemLook(id), place, item: true });
  }
  V.syncFigures(list);
}

// ---- the hero and the engine's place --------------------------------------------------------------------------------
// He walks freely on the keys. The page is cut into the engine's places (cells); a walk inside one never reaches the
// engine. Stepping over a side into the next cell sends move:<dir> behind the scenes: the engine's text comes out as
// usual, and if it does not let him go (no exit, the ferry wants money) he is pushed back and its words are shown.
// heroCell: the cell the engine has him in (a place id, or a pocket id: the strip past an open edge of the map).
let heroCell = REGION.has(startAt) ? startAt : null;
let offPage = null;
let safe = null;             // the last point he stood on inside heroCell
let refused = null;          // { from, to, state }: the side the engine just refused; bounced without asking again
let doorLatch = null;        // a door he stands in: it fires once until he steps off it
/** A move the game made (a number key, a sign, a talk that sends him somewhere): walk him there, or put him there. */
function followHero(dir, before) {
  const here = whereIs(game.get(stateId), PLAYER);
  if (here === before) return;
  if (REGION.has(here)) {
    offPage = null; const to = V.standOf(here);
    if (dir && DIRV[dir] && before && (REGION.has(before) || heroCell?.startsWith('pocket:'))) V.walkTo([to], afterWalk); else V.jump(to[0], to[1]);
    heroCell = here;
  } else {
    offPage = here;
    const q = REGION.has(before) ? V.pocketOfPlace(before, dir) : null;   // leaving over an open edge: into its strip
    if (q) { const c = V.centreOf(q.id), v = DIRV[dir], s = V.standOf(before); V.walkTo([v[0] ? [c[0] - v[0] * 1.5, s[1]] : [s[0], c[1] - v[1] * 1.5]], afterWalk); heroCell = q.id; }
    else if (!heroCell?.startsWith('pocket:')) { const p = V.heroAt(); heroCell = V.cellAt(p[0], p[1]); }   // somewhere off the map: he waits where he is
  }
}
function afterWalk() { const p = V.heroAt(); safe = p; drawUi(); }
function backInside(p) {   // a point ~1.4 inside heroCell from where he crossed, toward its middle
  const c = V.centreOf(heroCell) || p, s = safe || c, dx = c[0] - s[0], dz = c[1] - s[1], d = Math.hypot(dx, dz) || 1, k = Math.min(1.4, d);
  return [s[0] + dx / d * k, s[1] + dz / d * k];
}
function bounceBack(p) { const b = backInside(p); V.pushTo(b[0], b[1]); bump(); }
V.onStep(() => {
  if (mode !== 'walk' || V.walking() || !heroCell) return;
  const p = V.heroAt(), c = V.cellAt(p[0], p[1]);
  if (!c) return;
  if (c === heroCell) {
    safe = p;
    if (refused && Math.hypot(p[0] - (refused.at[0]), p[1] - refused.at[1]) > 3) refused = null;
    // doors (up / down, or a way to a place not beside this one): walked into
    const d = V.doors.find((q) => q.from === heroCell && Math.hypot(p[0] - q.x, p[1] - q.z) < 1.3);
    if (d && doorLatch !== d) { doorLatch = d; crossTo(null, d.dir, p); }
    else if (!d) doorLatch = null;
    return;
  }
  const dir = V.dirBetween(heroCell, c);
  if (!dir) { bounceBack(p); return; }
  if (refused && refused.from === heroCell && refused.to === c && refused.state === stateId) { bounceBack(p); return; }
  crossTo(c, dir, p);
});
/** He stepped into cell c (null: through a door) going dir: ask the engine. */
function crossTo(c, dir, p) {
  const before = whereIs(game.get(stateId), PLAYER), from = heroCell;
  const r = act(`move:${dir}`); if (!r) { bounceBack(p); return; }
  const here = whereIs(game.get(stateId), PLAYER);
  if (here === before) { refused = { from, to: c, state: stateId, at: p }; if (c) bounceBack(p); drawUi(); return; }
  refused = null;
  const target = c && c.startsWith('pocket:') ? V.pockets.find((q) => q.id === c)?.to : c;
  if (c && here === target) { heroCell = c; offPage = REGION.has(here) ? null : here; safe = p; }
  else if (REGION.has(here)) { heroCell = here; offPage = null; const s = V.standOf(here); V.jump(s[0], s[1]); safe = s; }   // the engine took him elsewhere
  else { offPage = here; if (c) heroCell = c; else bounceBack(p); }
  drawUi();
}

// ---- text on paper: narration slips and speech notes ----------------------------------------------------------------
const logEl = $('log');
const SPEECH = /^(.{1,12}?)：「/;
const nameToId = new Map();
for (const [id] of (game.world.things.entries ? game.world.things.entries() : [])) if (String(id).startsWith('char:')) nameToId.set(game.world.name(id), id);
function slips(text, meta = false) {
  if (!text) return;
  const lines = String(text).split('\n').map((s) => s.trim());
  let para = [];
  const flush = () => { if (para.length) { addSlip(para.join('\n'), meta ? 'meta' : 'narr'); para = []; } };
  const speakers = [];
  for (const l of lines) {
    if (!l) { flush(); continue; }
    const m = l.match(SPEECH);
    if (m && !meta) { flush(); addSlip(l.slice(m[0].length - 1), 'speech', m[1]); speakers.push(m[1]); }
    else para.push(l);
  }
  flush();
  speakers.forEach((n, i) => { const id = nameToId.get(n); if (id) setTimeout(() => V.hop(id), 120 + i * 260); });
  while (logEl.children.length > 14) logEl.firstChild.remove();
  logEl.scrollTop = logEl.scrollHeight;
}
let tilt = 0;
function addSlip(text, kind, who = '') {
  const d = document.createElement('div');
  d.className = `slip ${kind}`;
  d.style.setProperty('--tilt', `${[-0.8, 0.6, -0.3, 0.9, -0.6][tilt++ % 5]}deg`);
  if (who) { const t = document.createElement('div'); t.className = 'who'; t.textContent = who; d.appendChild(t); }
  const p = document.createElement('div'); p.className = 'body'; p.textContent = text; d.appendChild(p);
  logEl.appendChild(d);
  [...logEl.children].forEach((c, i, a) => c.classList.toggle('old', i < a.length - 4));
}

// ---- choices ---------------------------------------------------------------------------------------------------------
const DIR_CN = { north: '北', east: '东', south: '南', west: '西', up: '上', down: '下' };
const ARROW = { north: '↑', east: '→', south: '↓', west: '←', up: '⇡', down: '⇣' };
const PAGE_WORDS = 9;
let choices = [], shown = [], mode = 'walk', page = 0, lastSlot = '';

function stageOf(state) { const s = game.world.story?.stages ?? []; return s.find((x) => x.id === state.stage) ?? s[0] ?? null; }
function pageOf(answer, all) {
  const words = all.filter((c) => c.kind !== 'cancel'), cancel = all.filter((c) => c.kind === 'cancel');
  if (answer.mode !== 'talk' || (answer.slot?.index ?? 0) < 2 || words.length <= PAGE_WORDS) return all;
  const pages = Math.ceil(words.length / PAGE_WORDS), at = ((page % pages) + pages) % pages;
  return [...words.slice(at * PAGE_WORDS, at * PAGE_WORDS + PAGE_WORDS), { id: '__more', kind: 'more', label: `换一批（第 ${at + 1}/${pages} 批）` }, ...cancel];
}
const opens = () => choices.filter((c) => c.kind === 'open' && c.id !== 'open:player');

function drawUi() {
  const state = game.get(stateId), here = whereIs(state, PLAYER), place = game.world.things.get(here);
  // the place tag
  $('placeName').textContent = place?.name ?? '';
  const stage = stageOf(state);
  $('stage').textContent = state.ending ? '主线：了结' : stage ? `主线：${stage.name}` : '';
  $('desc').textContent = descOf(state, place) || '';
  $('offpage').hidden = !offPage;
  // the status note
  const held = heldBy(state, PLAYER).map((id) => game.heldLabel(state, id));
  $('status').textContent = [`生命 ${state.numbers['health(player)'] ?? 10}`, game.timeWord(state), held.length ? `手上：${held.join('、')}` : '两手空空'].join(' · ');
  document.body.classList.toggle('night', state.facts.includes('night(world)'));

  const answer = game.handle({ op: 'choices', state: stateId });
  choices = answer.choices; mode = answer.mode;
  if (mode !== 'walk') releaseKeys();
  const slot = mode === 'talk' ? `${answer.slot.index}:${answer.slot.name}` : '';
  if (slot !== lastSlot) { lastSlot = slot; page = 0; }
  shown = pageOf(answer, choices);

  const sheet = $('sheet'), list = $('choices'), signs = $('signs');
  sheet.className = `sheet ${mode}`;
  $('prompt').textContent = mode === 'talk' ? `在说一句话 · 现在填「${answer.slot.name}」` : mode === 'menu' ? (game.world.name(focusTargetId()) || '') : '';
  list.replaceChildren(); signs.replaceChildren();
  const exits = new Map(exitList(place).map((e) => [e.direction, e.to]));
  shown.forEach((c, i) => {
    const mv = c.id.match(/^move:(\w+)$/);
    if (mode === 'walk' && mv && !exits.has(mv[1])) return;   // no exit that way: the fence says so already
    if (mode === 'walk' && mv && exits.has(mv[1])) {   // the exits become direction signs
      const s = document.createElement('button'); s.className = `signpost d-${mv[1]}`;
      s.innerHTML = `<span class="arrow"></span><span class="key"></span><span class="to"></span>`;
      s.querySelector('.arrow').textContent = ARROW[mv[1]] ?? '·';
      s.querySelector('.key').textContent = i < 9 ? String(i + 1) : '';
      s.querySelector('.to').textContent = `${DIR_CN[mv[1]] ?? mv[1]} · ${game.world.name(exits.get(mv[1]))}`;
      s.onclick = () => take(c.id); signs.appendChild(s); return;
    }
    const b = document.createElement('button');
    b.className = `choice k-${c.kind}`; b.dataset.id = c.id;
    const k = document.createElement('span'); k.className = 'key'; k.textContent = i < 9 ? String(i + 1) : '';
    b.append(k, document.createTextNode(c.label)); b.onclick = () => take(c.id); list.appendChild(b);
  });
  sheet.classList.remove('in'); void sheet.offsetWidth; sheet.classList.add('in');
  syncCards();
}
function focusTargetId() { const id = lastOpened; return id && id.startsWith('open:') ? id.slice(5) : null; }
let lastOpened = null;

/** Send one choice to the engine and print what it says; null on an error. */
function act(id) {
  page = 0;
  if (id.startsWith('open:')) lastOpened = id;
  const r = game.handle({ op: 'choose', state: stateId, choice: id });
  if (r.error) { slips(`出错：${r.error}`, true); return null; }
  stateId = r.state;
  slips(r.text);
  return r;
}
function take(id) {
  if (V.walking()) V.finish();
  if (id === '__more') { page += 1; drawUi(); return; }
  const dir = id.match(/^move:(\w+)$/)?.[1], before = whereIs(game.get(stateId), PLAYER);
  if (!act(id)) return;
  refused = null;
  followHero(dir, before);
  drawUi();
}
function restart(next) {
  seed = next; begun = game.handle({ op: 'new', seed }); stateId = begun.state;
  logEl.replaceChildren(); slips(`—— 种子 ${seed} ——`, true); slips(begun.text);
  const here = whereIs(game.get(stateId), PLAYER), s = V.standOf(here) || V.standOf(region.start);
  heroCell = REGION.has(here) ? here : region.start; offPage = REGION.has(here) ? null : here; refused = null; doorLatch = null;
  V.jump(s[0], s[1]); safe = s; drawUi();
}
function showGoal() {
  const stage = stageOf(game.get(stateId)); if (!stage) return;
  const what = String(stage.what ?? '').trim(), ok = what && !/玩家|设计|这一幕|应当/.test(what);
  slips(`主线 · ${stage.name}${ok ? `：${what}` : ''}`, true);
}

// ---- keys (capture phase). WASD / arrows go on to the harness, which walks him (two at once: on the diagonal);
// while a menu or a talk sheet is open they stay here, so he stands still ---------------------------------------------
const HARNESS_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (HARNESS_KEYS.has(e.code)) { if (mode !== 'walk') { e.stopImmediatePropagation(); e.preventDefault(); } return; }
  const key = e.key;
  if (key >= '1' && key <= '9') { const c = shown[Number(key) - 1]; if (c) { e.preventDefault(); take(c.id); } return; }
  if (key === 'Escape') { const c = choices.find((x) => x.kind === 'cancel'); if (c) { e.preventDefault(); take(c.id); } return; }
  if (key === 'f' || key === 'F') { e.preventDefault(); if (mode !== 'walk') return; const c = faced(); if (c) take(c.id); else bump(); return; }
  if (key === 'n' || key === 'N') { e.preventDefault(); restart(seed + 1); return; }
  if (key === '?' || key === '？' || (key === '/' && e.shiftKey)) { e.preventDefault(); showGoal(); return; }
}, { capture: true });
// a menu or a talk opened while a key was held: let the harness's keys go, so he stands still while it is open
function releaseKeys() { for (const code of HARNESS_KEYS) dispatchEvent(new KeyboardEvent('keyup', { code })); }
function bump() { const s = $('signs'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); }

// ---- facing: F is for the nearest person or thing in front of him (or right beside him) -----------------------------
const REACH = 4.2, BESIDE = 1.8;
function faced() {
  const p = V.heroAt(), [fx, fz] = V.facing;
  let best = null, bs = Infinity;
  for (const c of opens()) {
    const a = V.anchor(c.id.slice(5)); if (!a) continue;
    const dx = a[0] - p[0], dz = a[2] - p[1], d = Math.hypot(dx, dz), dot = d ? (dx * fx + dz * fz) / d : 1;
    if (!(d < BESIDE || (d < REACH && dot > 0.3))) continue;
    const s = d * (1.6 - dot); if (s < bs) { bs = s; best = c; }
  }
  return best;
}
// ---- the floating "F · name" tag over the faced person or thing -----------------------------------------------------
const tag = $('ftag');
let tickFocus = '';
function tick() {
  requestAnimationFrame(tick);
  const o = mode === 'walk' && !V.walking() ? faced() : null;
  const fid = o?.id ?? '';
  if (fid !== tickFocus) { tickFocus = fid; for (const b of $('choices').children) b.classList.toggle('focus', !!fid && b.dataset.id === fid); }
  if (!o) { tag.hidden = true; return; }
  const a = V.anchor(o.id.slice(5));
  const [x, y, ok] = V.project(a);
  tag.hidden = !ok; tag.style.transform = `translate(${x}px, ${y}px)`;
  tag.querySelector('.name').textContent = o.label;
}
requestAnimationFrame(tick);

slips(`—— 种子 ${seed} ——`, true);
slips(begun.text);
drawUi();
window.__paper = { game, get state() { return stateId; }, get cell() { return heroCell; }, take, faced, V };
