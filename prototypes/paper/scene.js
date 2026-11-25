// 柳渡 · 纸艺立体书前端试做 —— 场景（3D 部分）。
// 这里只搭“书里的纸模型”：地面印刷、房子、井、礼拜堂、客栈、码头、人物卡片和主角纸偶。
// 剧情文字一个字也不写在这里：人和东西叫什么、在哪儿，全由 game.js 从引擎读出来再告诉场景。
//
// ---- paper spec ------------------------------------------------------------------------------------------------
// BRIEF    a sleepy river village (柳渡, "willow ferry") at the heart of a text RPG about a sleeping king; late
//          summer, overcast-warm day, quiet and a little sad; must-have: houses, the well, the chapel, the inn, the
//          wharf, people as printed cut-outs; must-not: any story text invented by the front end, step counters.
// SUBJECT  the village grid of the game laid out on the page, each engine place a rectangle; the hero walks freely
//          on the keys, sides without an exit are fenced (a stone wall on the village edge); the reader looks first
//          at the plaza and its well, the hero beside it.
// STOCK    cream cardstock for every print, light fibre; the ground is a watercolour-washed sheet.
// PALETTE  ground loam #cdc3a6 (light) / #b8ad8c (dark wash); lanes #ece0c4; cobbles #bdb19a;
//          lead: willow greens #7e8f5e #97a46c #5f7550; accents: rust #b0533a, slate #6d7a86, thatch #c9a25a;
//          walls limewash #e8dcc3, timber #7a5236; river teal-grey #6f9a96; ink #3b2a1e; shadow leak umber #7a5034.
// LIGHT    warm key from the left (harness day mood, azimuth ~-60, elevation ~50), fill ~0.3, umber shadow leak.
// LENS     fov 26, pitch 48, sharp band ~40 % around the hero, blur to ~14 px; willow crowns and roofs at the bottom edge.
// FORMAT   the live browser window (authored 16:9); the right ~360 px hold the paper notes of the UI.
// GROUND   loam washes; torn pale lanes along every exit of the map; a cobbled plaza; ochre wheat strips with
//          furrows; the river printed into the page with a torn bank; graves and garden beds printed flat.
// LAYOUT   the game's grid: x = (col - 5) * 9, rows at z -22 / -13 / -4 / 5 / 15 (north is far). Buildings sit in the
//          squares between lanes, so a lane never runs through a house. Groups of dressing in the free squares.
// MOTION   harness flat-stack rise; NPC cards fold down and up when they move; a speaker hops on his hinge.
// LIFE     willow leaves falling, a crow flock (三只鸦), chimney smoke, cloud shadows, hens that peck and scatter.
// TYPES    box folds (houses, chapel, inn, forge), cards (people, props, signs), crosses (willows), platform (jetty),
//          layered cards (bushes), the printed page (lanes, plaza, fields, river).
// SOUND    harness flaps only.
// BANNED   sky / horizon / book edge in view, grey shadows, story text in the scene, glossy anything.
// QA       the overview at start; the hero walking a lane; a talk sheet open with an NPC hopping.
// -----------------------------------------------------------------------------------------------------------------
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, layeredCard, boxFold, platform } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';
import { boxHouse } from 'papercraft/examples/built-ground.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from './harness.js';

const C = {
  ground: '#cdc3a6', wash: '#b8ad8c', washGreen: '#a9ad86', lane: '#ece0c4', cobble: '#bdb19a', cobbleDark: '#a39680',
  willow: '#7e8f5e', willowB: '#97a46c', willowC: '#5f7550', slate: '#6d7a86', thatch: '#c9a25a', wall: '#e8dcc3',
  timber: '#7a5236', rust: '#b0533a', river: '#6f9a96', riverDeep: '#4f7c7a', wheat: '#c8b47a', ink: '#3b2a1e',
  window: '#f2c26a', door: '#5b6e62', stone: '#a89c88', hay: '#d0b26a',
};
const D = P2.draw2;

// the grid of the game, as places on the page
export const GX = (gx) => (gx - 5) * 9;
const ROWZ = { 0: -22, 1: -13, 2: -4, 3: 5, 4: 15 };
export const GZ = (gy) => ROWZ[gy] ?? (gy < 0 ? -22 + gy * 9 : 15 + (gy - 4) * 10);
export const DIRV = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

/**
 * buildVillage(region): region = { places: [{ id, gx, gy, exits: [{ dir, to, inside }] }], start, fixed: [{ id, place }] }
 * Returns the API game.js drives: hero movement, NPC / item cards, projection for the F label.
 */
export function buildVillage(region) {
  const byId = new Map(region.places.map((p) => [p.id, p]));
  const standOf = (id) => { const p = byId.get(id); return p ? [GX(p.gx), GZ(p.gy)] : null; };
  const start = standOf(region.start) || [0, -13];

  const H = createHarness({
    ground: C.ground, play: true, mood: 'day',
    view: { pitch: 48, dist: 62, target: [start[0] + 6, 1.5, start[1] + 2], follow: [6, 3] },
    bounds: { x0: -72, x1: 72, z0: -78, z1: 46 },
    walkArea: { x0: -40, x1: 40, z0: -34, z1: 28 }, camBox: { x0: -30, x1: 34, z0: -28, z1: 22 },
    subject: start, light: { leak: '#7a5034' },
  });
  const { walk } = H;
  const popup = (pts, paint, o = {}) => H.popup(pts, paint, o);

  // ---- lanes: every exit edge inside the region, and stubs that run off the page ---------------------------------
  const lanes = [], stubs = [];
  { const seen = new Set();
    for (const p of region.places) for (const e of p.exits) {
      const a = standOf(p.id), v = DIRV[e.dir]; if (!v) continue;
      if (e.inside && byId.has(e.to)) { const k = [p.id, e.to].sort().join('|'); if (seen.has(k)) continue; seen.add(k); lanes.push([a, standOf(e.to)]); }
      else stubs.push([a, [a[0] + v[0] * 12, a[1] + v[1] * 12]]);
    } }
  const segDist = (x, z, [[ax, az], [bx, bz]]) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
  const laneDist = (x, z) => Math.min(...lanes.map((s) => segDist(x, z, s)), ...stubs.map((s) => segDist(x, z, s)));
  const nodeDist = (x, z) => Math.min(...region.places.map((p) => Math.hypot(x - GX(p.gx), z - GZ(p.gy))));
  const keepOut = []; const mark = (x, z, r) => keepOut.push([x, z, r]);
  const RIVER_X = (z) => 32.5 + Math.sin(z * 0.11) * 1.6 + Math.sin(z * 0.27 + 1) * 0.8;
  const free = (x, z, m = 0) => laneDist(x, z) > 2.1 + m && nodeDist(x, z) > 4.2 + m && x < RIVER_X(z) - 2.5 - m && keepOut.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r + m);

  // ---- cells: every engine place owns a rectangle of the page; its sides are open only where the engine has an exit ----
  const ROWB = [-26.5, -17.5, -8.5, 0.5, 10, 20];
  const rectOf = (gx, gy) => { const zc = GZ(gy), [z0, z1] = gy >= 0 && gy <= 4 ? [ROWB[gy], ROWB[gy + 1]] : [zc - 4.5, zc + 4.5]; return { x0: GX(gx) - 4.5, x1: GX(gx) + 4.5, z0, z1 }; };
  const SIDE = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };
  const REV = { north: 'south', south: 'north', east: 'west', west: 'east' };
  const edgeOf = (r, d) => d === 'north' ? [r.x0, r.z0, r.x1, r.z0] : d === 'south' ? [r.x0, r.z1, r.x1, r.z1] : d === 'east' ? [r.x1, r.z0, r.x1, r.z1] : [r.x0, r.z0, r.x0, r.z1];
  const DEPTH = 6;   // how far past an open border he may walk (the next page, the engine's place off this map)
  const pocketOf = (r, d) => d === 'north' ? { x0: r.x0, x1: r.x1, z0: r.z0 - DEPTH, z1: r.z0 } : d === 'south' ? { x0: r.x0, x1: r.x1, z0: r.z1, z1: r.z1 + DEPTH }
    : d === 'east' ? { x0: r.x1, x1: r.x1 + DEPTH, z0: r.z0, z1: r.z1 } : { x0: r.x0 - DEPTH, x1: r.x0, z0: r.z0, z1: r.z1 };
  const atGrid = new Map(region.places.map((p) => [`${p.gx},${p.gy}`, p]));
  const cells = region.places.map((p) => ({ id: p.id, gx: p.gx, gy: p.gy, ...rectOf(p.gx, p.gy) }));
  const cellById = new Map(cells.map((c) => [c.id, c]));
  const edges = [], pockets = [], doors = [];
  { const seen = new Set();
    for (const p of region.places) {
      const r = rectOf(p.gx, p.gy), node = standOf(p.id);
      for (const d of Object.keys(SIDE)) {
        const [dx, dy] = SIDE[d], nb = atGrid.get(`${p.gx + dx},${p.gy + dy}`), ex = p.exits.find((e) => e.dir === d);
        if (nb) {
          const k = [p.id, nb.id].sort().join('|'); if (seen.has(k)) continue; seen.add(k);
          const open = (ex && ex.to === nb.id) || nb.exits.some((e) => e.dir === REV[d] && e.to === p.id);
          edges.push({ seg: edgeOf(r, d), open, border: false });
        } else {
          const open = !!(ex && !ex.inside);
          edges.push({ seg: edgeOf(r, d), open, border: true });
          if (open) pockets.push({ id: `pocket:${p.id}:${d}`, from: p.id, dir: d, to: ex.to, ...pocketOf(r, d) });
        }
      }
      // up / down, and exits that lead somewhere other than the neighbour on that side: a door in the cell, walked into
      let n = 0;
      for (const e of p.exits) {
        const v = SIDE[e.dir], nb = v && atGrid.get(`${p.gx + v[0]},${p.gy + v[1]}`);
        if (v && ((nb && e.to === nb.id) || (!nb && !e.inside))) continue;
        const off = v ? [node[0] + v[0] * 3 + v[1] * 2.4, node[1] + v[1] * 3 - v[0] * 2.4] : [node[0] + (n % 2 ? -2.8 : 2.8), node[1] - 2.6];
        doors.push({ from: p.id, dir: e.dir, to: e.to, x: off[0], z: off[1] }); n++;
      }
    } }
  const inRect = (r, x, z) => x >= r.x0 && x < r.x1 && z >= r.z0 && z < r.z1;
  /** Which engine place (or the page past an open border) the point (x, z) is in; null: nowhere he may walk. */
  const cellAt = (x, z) => { for (const c of cells) if (inRect(c, x, z)) return c.id; for (const q of pockets) if (inRect(q, x, z)) return q.id; return null; };
  walk.block((x, z) => !cellAt(x, z));
  // closed sides: a wall in the walk field (he cannot slip along it into the next cell) and a fence or a stone wall card
  for (const e of edges) if (!e.open) { const [x0, z0, x1, z1] = e.seg; walk.wall(x0, z0, x1, z1, { r: 0.45, name: e.border ? 'border wall' : 'fence' }); for (let t = 0; t <= 1.001; t += 0.17) mark(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, 0.9); }
  // a corner where no closed side ends: a bollard, so he never slips corner-to-corner into a diagonal cell
  const bollards = [];
  { const seen = new Set();
    for (const c of cells) for (const [x, z] of [[c.x0, c.z0], [c.x1, c.z0], [c.x0, c.z1], [c.x1, c.z1]]) {
      const k = `${x},${z}`; if (seen.has(k)) continue; seen.add(k);
      if (edges.some((e) => !e.open && ((e.seg[0] === x && e.seg[1] === z) || (e.seg[2] === x && e.seg[3] === z)))) continue;
      walk.solid(x, z, 0.5); bollards.push([x, z]); mark(x, z, 1.0);
    } }

  // fields and the plaza (world rects)
  const FIELDS = [[10.5, -21, 25.5, -15, -0.04], [19.8, -11.6, 25.4, -5.6, 0.05], [10.8, -11.4, 16.6, -5.8, 0]];
  const PLAZA = [[-20.5, -6.4], [11.2, -6.6], [11.6, 7.2], [-20.2, 7.6]];
  const GRAVES = [-16.6, 6.6, -10.6, 13.4];

  let riverIn = null;
  H.printGround(({ g, ppu, X, Z, rnd, washes, torn, bandOf, line, drifts, water }) => {
    washes([C.wash, C.wash, C.washGreen, C.washGreen, '#d8cdb0']);
    // wheat strips: torn greyed-ochre paper with furrows
    for (const [x0, z0, x1, z1] of FIELDS) {
      torn([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], P2.rgba(C.wheat, 0.85));
      g.strokeStyle = P2.rgba(P2.shade(C.wheat, -0.32), 0.5); g.lineWidth = 0.2 * ppu;
      for (let z = z0 + 0.7; z < z1 - 0.4; z += 0.85) { g.beginPath(); g.moveTo(X(x0 + 0.5), Z(z)); g.lineTo(X(x1 - 0.5), Z(z + 0.15)); g.stroke(); }
    }
    // the plaza: a torn cobble sheet, its stones printed as dabs
    torn(PLAZA, C.cobble, 'rgba(255,246,226,0.6)');
    for (let k = 0; k < 2400; k++) {
      const x = -20 + rnd() * 31, z = -6 + rnd() * 13.2, r = (0.22 + rnd() * 0.16) * ppu;
      g.fillStyle = P2.rgba(rnd() < 0.5 ? C.cobbleDark : '#d2c7b0', 0.55); g.beginPath(); g.ellipse(X(x), Z(z), r * 1.3, r, rnd() * 3, 0, 7); g.fill();
    }
    // the river and its bank
    const riverPts = [];
    for (let z = -80; z <= 48; z += 2) riverPts.push([RIVER_X(z), z]);
    const riverPoly = [...riverPts, [80, 48], [80, -80]];
    torn(riverPoly.map(([x, z], i) => (i < riverPts.length ? [x - 1.1, z] : [x, z])), '#efe4c8');
    riverIn = water(riverPoly, { colors: [C.river, C.riverDeep], rim: null, edge: 'torn', flow: Math.PI / 2, markColor: 'rgba(240,236,220,0.75)', density: 0.6 });
    // the lanes: torn pale strips, a worn centre, grit
    for (const s of [...lanes, ...stubs]) {
      const [[ax, az], [bx, bz]] = s, pts = [];
      for (let t = 0; t <= 1.0001; t += 0.1) pts.push([ax + (bx - ax) * t + Math.sin(t * 9 + ax) * 0.12, az + (bz - az) * t + Math.cos(t * 7 + az) * 0.12]);
      torn(bandOf(pts, 1.25), C.lane);
      line(pts, 0.6, P2.rgba('#f8efd8', 0.5));
      for (let k = 0; k < 40; k++) { const t = rnd(), x = ax + (bx - ax) * t + (rnd() - 0.5) * 1.8, z = az + (bz - az) * t + (rnd() - 0.5) * 1.8; g.fillStyle = P2.rgba(P2.shade(C.lane, -0.3), 0.5); g.beginPath(); g.arc(X(x), Z(z), (0.05 + rnd() * 0.06) * ppu, 0, 7); g.fill(); }
    }
    // closed sides of a place: a trodden strip of darker earth under the fence; the village edge a ditch
    for (const e of edges) if (!e.open) {
      const [x0, z0, x1, z1] = e.seg, pts = [];
      for (let t = 0; t <= 1.0001; t += 0.1) pts.push([x0 + (x1 - x0) * t + (z0 === z1 ? 0 : Math.sin(t * 11 + z0) * 0.1), z0 + (z1 - z0) * t + (z0 === z1 ? Math.sin(t * 11 + x0) * 0.1 : 0)]);
      if (e.border) { torn(bandOf(pts, 0.75), P2.rgba('#6f6448', 0.55)); line(pts, 0.25, P2.rgba('#4f7c7a', 0.45)); }
      else line(pts, 0.7, P2.rgba('#8a7a5a', 0.45));
    }
    // the churchyard: a darker turf patch with printed grave mounds
    torn([[GRAVES[0], GRAVES[1]], [GRAVES[2], GRAVES[1]], [GRAVES[2], GRAVES[3]], [GRAVES[0], GRAVES[3]]], P2.rgba('#8f9870', 0.7));
    // grass ticks and small flowers gathered in drifts
    drifts((x, y) => {
      if (rnd() < 0.8) { g.strokeStyle = P2.rgba(rnd() < 0.5 ? '#6f7a52' : '#8e9663', 0.7); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y - 4 - rnd() * 5); g.stroke(); }
      else { g.fillStyle = rnd() < 0.6 ? '#efe4c8' : '#b0533a'; for (let q = 0; q < 5; q++) { const t = q / 5 * 6.283; g.beginPath(); g.arc(x + Math.cos(t) * 2, y + Math.sin(t) * 2, 1.4, 0, 7); g.fill(); } }
    });
  });
  if (riverIn) walk.block(riverIn);   // the river: he does not wade (the jetty is a surface over it)

  // ---- pieces -----------------------------------------------------------------------------------------------------
  let rnd = P2.rng(101);
  const between = (a, b) => a + rnd() * (b - a);
  const mound = (w, h, lobes = 7, depth = 0.18) => P2.shape.mound(rnd, { w, h, lobes, depth });
  const flat = (c) => (P) => { P.gradient(P2.shade(c, 0.1), P2.shade(c, -0.12), 0.5); P.felt(0.8); P.innerShade(P2.shade(c, -0.55), { alpha: 0.3, blurPx: 8 }); };
  const wood = (c = C.timber, n = 3, vertical = false) => EX.paintWood({ wood: c }, { planks: n, vertical });
  const willow = () => { const h = between(8, 10.5), w = h * between(0.62, 0.74); return [P2.roughen(EX.shape.tree(rnd, { w, h, lobes: 9, canopy: 0.78, trunk: 0.2, depth: 0.22 }), rnd), EX.paintTree({ leaf: [C.willow, C.willowB, C.willowC][Math.floor(rnd() * 3)], trunk: '#6a4a32', ink: C.ink }, { trunkTop: 0.22, leaves: 24, branches: 6 })]; };
  const bush = (x, z, s = 1) => {
    const w = between(4.5, 6) * s, col = rnd() < 0.5 ? C.willowC : C.willow, inner = P2.mix(col, '#e8d9a8', 0.45);
    const node = layeredCard([
      { pts: P2.roughen(mound(w, w * 0.44, 6, 0.2), rnd), paint: EX.paintBush({ leaf: P2.shade(col, -0.08) }, { bands: 0, motifs: false, grass: false }) },
      { pts: P2.roughen(mound(w * 0.72, w * 0.3, 5, 0.14), rnd), paint: EX.paintBush({ leaf: inner, stem: P2.shade(col, -0.35) }, { bands: 0, flowers: rnd() < 0.4 }), z: 0.4 },
    ], H.cardOpts(x, z, 1));
    return popup(null, null, { node, height: w * 0.44, x, z, sway: 0.5 });
  };
  const K = {
    tuft: () => [P2.shape.mound(rnd, { w: 3, h: 2.2, lobes: 7, depth: 0.42 }), EX.paintBush({ leaf: '#8e9663' }, { bands: 2, motifs: false })],
    reeds: () => [P2.shape.mound(rnd, { w: 2.8, h: 3.4, lobes: 9, depth: 0.45 }), EX.paintBush({ leaf: '#7c8a56' }, { bands: 1, motifs: false })],
    rock: () => { const w = between(2.6, 3.6); return [P2.roughen(mound(w, w * 0.55, 4, 0.1), rnd), EX.paintRock({ stone: C.stone, ink: C.ink })]; },
    barrel: () => [EX.props.barrel(2.0), wood('#8a5a36', 4, true)],
    crate: () => [P2.fromDrawing((gg) => { D.rect(gg, -0.9, 0, 1.8, 1.5, 0.05); }, { w: 1.9, h: 1.6, name: 'crate' }), (P) => { wood('#9a6a40', 3)(P); P.marks('stripe', { color: '#5a3a22', alpha: 0.35, size: 0.06, angle: 0.8 }); }],
    fence: () => [EX.shape.fence({ w: 5, h: 1.8, pickets: 6 }), wood('#a07a50', 1)],
    bench: () => [EX.props.bench(2.0), wood(C.timber)],
    hay: () => [P2.roughen(P2.shape.mound(rnd, { w: 3.4, h: 2.4, lobes: 3, depth: 0.05 }), rnd), (P) => { P.gradient(P2.shade(C.hay, 0.12), P2.shade(C.hay, -0.2), 0.5); P.marks('hatch', { color: P2.shade(C.hay, -0.4), alpha: 0.45, size: 0.05, angle: 0.5 }); P.marks('hatch', { color: P2.shade(C.hay, 0.3), alpha: 0.35, size: 0.07, angle: -0.4 }); P.innerShade(P2.shade(C.hay, -0.6), { alpha: 0.4, blurPx: 8 }); }],
    grave: () => [P2.fromDrawing((gg) => { D.rect(gg, -0.45, 0, 0.9, 1.0, 0.05); D.ell(gg, 0, 1.0, 0.45, 0.4); }, { w: 1, h: 1.45, name: 'grave' }), (P) => { P.gradient('#c4baa6', '#9a917e', 0.4); P.marks('dot', { color: '#6a6252', alpha: 0.4, size: 0.04, density: 0.5 }); P.draw((gg) => { gg.fillStyle = '#6a6252'; const b = P.box; gg.fillRect(b.x0 + b.w * 0.46, b.y0 + b.h * 0.35, b.w * 0.08, b.h * 0.4); gg.fillRect(b.x0 + b.w * 0.32, b.y0 + b.h * 0.58, b.w * 0.36, b.h * 0.07); }); P.innerShade('#4a4232', { alpha: 0.35, blurPx: 6 }); }],
    hen: () => EX.critter.hen(1.3),
  };

  const LIFE = { chimneys: [], creatures: [] };
  const blds = [];   // building footprints [x, z, half-w, half-d]: no fence card is stood inside a house
  const house = (x, z, { w = 5, d = 4, wallH = 3.4, roofH = 2.6, roof = C.slate, wall = C.wall, yaw = 0, windows = 2, seed = 70 } = {}) => {
    const node = boxHouse({ w, d, wallH, roofH, windows, colors: { wall, roof, window: C.window, door: C.door, ink: C.ink, chimney: '#9a5a3e' }, paper: H.paper, seed, print: H.cardOpts(x, z) });
    const h = popup(null, null, { node, height: wallH + roofH, x, z, yaw, solid: Math.min(w, d) * 0.45 });
    if (node.userData.chimneyTop) LIFE.chimneys.push(node.userData.chimneyTop);
    H.glowing(h.group); mark(x, z, Math.max(w, d) * 0.7); blds.push([x, z, w / 2 + 0.4, d / 2 + 0.4]); return h;
  };

  // the forge: dark timber box, a glowing doorway, an anvil and the fire in the yard
  house(-23, -9.2, { w: 6, d: 4.6, wallH: 3.2, roofH: 2.2, roof: '#5c646c', wall: '#b59a7c', seed: 81, windows: 1 });
  { const [pts, paint] = [P2.fromDrawing((gg) => { D.rect(gg, -1.0, 0, 2.0, 0.9, 0.1); D.rect(gg, -0.2, 0.9, 0.4, 0.3); D.rect(gg, -0.7, 1.2, 1.4, 0.35, 0.08); }, { w: 2.1, h: 1.6, name: 'forge fire' }),
      (P) => { P.gradient('#8a6a52', '#5a4434', 0.5); P.marks('brick', { color: '#3a2a1e', alpha: 0.5, size: 0.1 }); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0 + b.w * 0.2, b.y0 + b.h * 0.08, b.w * 0.6, b.h * 0.42); }, '#e8873a', { lip: 0.7 }); P.layer((gg) => { const b = P.box; gg.beginPath(); gg.ellipse(b.x0 + b.w * 0.5, b.y0 + b.h * 0.25, b.w * 0.16, b.h * 0.16, 0, 0, 7); gg.fill(); }, '#f6c45a', { lip: 0.5 }); P.innerShade('#2a1a10', { alpha: 0.4, blurPx: 6 }); }];
    const x = -15.6, z = -6.4; popup(pts, paint, { x, z, scale: 1.4 }); H.lamp(x, 1.4, z + 0.4, 1, 8); mark(x, z, 1.8); LIFE.chimneys.push({ object: null, at: [x, 2.2, z] }); }
  popup(P2.fromDrawing((gg) => { D.rect(gg, -0.7, 0.75, 1.4, 0.3, 0.06); D.poly(gg, [[0.7, 1.05], [1.15, 0.92], [0.7, 0.8]]); D.rect(gg, -0.22, 0, 0.44, 0.8); D.rect(gg, -0.5, 0, 1.0, 0.18); }, { w: 2.4, h: 1.2, name: 'anvil' }), flat('#5a5a60'), { x: -13.4, z: -8.6, scale: 1.3 });
  mark(-13.4, -8.6, 1.4);

  // houses in the squares between the lanes
  house(-23.5, -18, { roof: C.thatch, seed: 71 });
  house(-13.5, -18, { roof: C.slate, seed: 73, w: 5.4 });
  house(-4.5, -18.2, { roof: C.thatch, seed: 75, w: 4.6, d: 3.8, wallH: 3.1, roofH: 2.3, windows: 1 });
  house(4.6, -18, { roof: '#7a6a5e', seed: 77, w: 4.8 });
  house(4.6, -9, { roof: C.slate, seed: 79, w: 5, d: 3.8 });
  house(-23, 0.4, { roof: C.thatch, seed: 83, w: 5.2 });
  house(-22.6, 10, { roof: C.slate, seed: 85, w: 4.6, windows: 1 });
  house(13.6, 10.2, { roof: C.thatch, seed: 87, w: 5.2, d: 4 });
  house(4.6, 10.4, { roof: '#7a6a5e', seed: 89, w: 4.4, d: 3.6, wallH: 3, roofH: 2.2, windows: 1 });
  house(22.6, -0.2, { roof: '#5c646c', wall: '#d6c6a6', seed: 91, w: 5.6, d: 3.8, wallH: 2.8, roofH: 1.8, windows: 1 });   // the wharf shed

  // the chapel: a tall limewash box fold with a slate roof and a bell-cote card on its ridge
  {
    const x = -4.6, z = 10.2, w = 5.6, d = 4.6, wallH = 4.4, roofH = 3.2;
    const chapelFront = (P) => {
      const { box } = P; EX.paintWall({ wall: '#ece2cc', window: '#e9c47a', ink: C.ink })(P);
      P.layer((gg) => { const cx = (box.x0 + box.x1) / 2, dw = box.w * 0.22, dh = box.h * 0.5; gg.beginPath(); gg.moveTo(cx - dw / 2, box.y0); gg.lineTo(cx - dw / 2, box.y0 + dh * 0.7); gg.quadraticCurveTo(cx, box.y0 + dh * 1.15, cx + dw / 2, box.y0 + dh * 0.7); gg.lineTo(cx + dw / 2, box.y0); gg.closePath(); gg.fill(); }, '#5a4a3a', { lip: 0.8 });
      P.layer((gg) => { const cx = (box.x0 + box.x1) / 2, r = box.w * 0.1; gg.beginPath(); gg.arc(cx, box.y0 + box.h * 0.8, r, 0, 7); gg.fill(); }, '#c9a24a', { lip: 0.8 });
      P.marks('panel', { color: '#8a7a62', alpha: 0.25, size: 0.1, region: { ...box, y1: box.y0 + box.h * 0.12 } });
      P.innerShade('#5a4a3a', { alpha: 0.3, blurPx: 10 });
    };
    const node = boxFold({ w, d, wallH, roofH, paper: H.paper, seed: 95, print: H.cardOpts(x, z),
      paints: { front: chapelFront, gable: EX.paintWall({ wall: '#e4d8bf', window: '#e9c47a', ink: C.ink }, { windows: 1, wallH }), roof: EX.paintRoof({ roof: '#5f6b78' }, { rows: 6 }) } });
    const cote = makeCard(P2.fromDrawing((gg) => { D.rect(gg, -0.5, 0, 1.0, 1.4); D.poly(gg, [[-0.7, 1.4], [0, 2.3], [0.7, 1.4]]); D.rect(gg, -0.06, 2.2, 0.12, 0.7); D.rect(gg, -0.25, 2.6, 0.5, 0.1); }, { w: 1.5, h: 2.95, name: 'bell cote' }),
      { paper: H.paper, thickness: 0.08, edgeWidth: 0.06, back: 'kraft', seed: 96, folds: ['bottom'], pxPerUnit: 48, paint: (P) => { flat('#e2d6bc')(P); P.layer((gg) => { const b = P.box; gg.beginPath(); gg.arc(b.x0 + b.w / 2, b.y0 + b.h * 0.28, b.w * 0.2, 0, 7); gg.fill(); }, '#4a3a2c', { lip: 0.6 }); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0 + b.w * 0.42, b.y0 + b.h * 0.12, b.w * 0.16, b.h * 0.2); }, '#b08a3a', { lip: 0.5 }); P.layer((gg) => { const b = P.box; gg.beginPath(); gg.moveTo(b.x0, b.y0 + b.h * 0.47); gg.lineTo(b.x0 + b.w / 2, b.y0 + b.h * 0.78); gg.lineTo(b.x1, b.y0 + b.h * 0.47); gg.closePath(); gg.fill(); }, '#5f6b78', { lip: 0.6 }); } });
    cote.position.set(w * 0.28, -0.1, 0); node.userData.ridge.add(cote);
    const h = popup(null, null, { node, height: wallH + roofH + 2.5, x, z, yaw: 0, solid: 2.4 }); H.glowing(h.group); mark(x, z, 4.2); blds.push([x, z, w / 2 + 0.4, d / 2 + 0.4]);
    for (const [gx, gz] of [[-15.4, 8.2], [-13.4, 8.8], [-11.6, 8.0], [-15, 11.4], [-12.6, 11.9]]) { popup(...K.grave(), { x: gx, z: gz, scale: 1.1 + rnd() * 0.25, yaw: (rnd() - 0.5) * 0.3 }); }
    mark(-13.5, 10, 3.6);
  }

  // the inn "三只鸦": a long thatched box fold, a hanging sign printed with three crows, a bench and barrels
  {
    const x = 22.6, z = 10.2, w = 7, d = 4.8, wallH = 3.8, roofH = 2.8;
    const node = boxHouse({ w, d, wallH, roofH, windows: 3, colors: { wall: '#e6d4b2', roof: C.thatch, window: C.window, door: '#6a4a32', ink: C.ink, chimney: '#9a5a3e' }, paper: H.paper, seed: 97, print: H.cardOpts(x, z) });
    const h = popup(null, null, { node, height: wallH + roofH, x, z, solid: 3 }); H.glowing(h.group); LIFE.chimneys.push(node.userData.chimneyTop); mark(x, z, 4.8); blds.push([x, z, w / 2 + 0.4, d / 2 + 0.4]);
    H.lamp(x, 2.4, z + 3, 1, 10);
  }
  const crowSign = () => [P2.fromDrawing((gg) => { D.rect(gg, -0.08, 0, 0.16, 2.6); D.rect(gg, -0.08, 2.42, 1.3, 0.16); D.rect(gg, 0.3, 2.3, 0.06, 0.2); D.rect(gg, 1.0, 2.3, 0.06, 0.2); D.rect(gg, 0.2, 1.3, 1.0, 1.05, 0.06); }, { w: 2.8, h: 2.7, name: 'inn sign' }),
    (P) => { wood('#6a4a32', 1)(P); const b = P.box; P.layer((gg) => { gg.fillRect(b.x0 + b.w * 0.2, b.y0 + b.h * 0.49, b.w * 0.72, b.h * 0.39); }, '#e2cfa4', { lip: 0.7 });
      P.layer((gg) => { for (let i = 0; i < 3; i++) { const cx = b.x0 + b.w * (0.34 + i * 0.22), cy = b.y0 + b.h * (0.62 + (i % 2) * 0.1); gg.beginPath(); gg.ellipse(cx, cy, b.w * 0.07, b.h * 0.035, 0.2, 0, 7); gg.fill(); gg.beginPath(); gg.moveTo(cx - b.w * 0.08, cy); gg.lineTo(cx - b.w * 0.15, cy + b.h * 0.04); gg.lineTo(cx - b.w * 0.02, cy + b.h * 0.02); gg.fill(); } }, '#2e2622', { lip: 0.4 }); }];

  // the well on the plaza: stone ring, posts, a slate cap
  { const x = 2.8, z = -1.4;
    popup(P2.fromDrawing((gg) => { D.rect(gg, -0.66, 0, 1.32, 0.62, 0.08); D.rect(gg, -0.56, 0.5, 0.1, 0.85); D.rect(gg, 0.46, 0.5, 0.1, 0.85); D.poly(gg, [[-0.86, 1.25], [0, 1.7], [0.86, 1.25]]); D.rect(gg, -0.5, 0.95, 1.0, 0.06); }, { w: 1.8, h: 1.75, name: 'well' }),
      (P) => { const { box, g } = P; P.gradient(P2.shade(C.stone, 0.12), P2.shade(C.stone, -0.15), 0.4); P.marks('brick', { color: P2.shade(C.stone, -0.45), alpha: 0.55, size: 0.08 });
        P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.37, box.w + 2, box.h * 0.34), C.timber, { lip: 0.6 });
        P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.71, box.w + 2, box.h), C.slate, { lip: 0.8 });
        P.marks('scallop', { color: P2.shade(C.slate, -0.35), alpha: 0.6, size: 0.1, region: { ...box, y0: box.y0 + box.h * 0.74 } });
        P.innerShade('#3a3028', { alpha: 0.35, blurPx: 8 }); void g; },
      { x, z, scale: 2.2, solid: 0.9 }); mark(x, z, 2.6); }
  // the market stall on the plaza's north side: a striped awning on two poles, a table of produce
  { const x = -6.2, z = -1.6;
    popup(P2.fromDrawing((gg) => { D.rect(gg, -1.2, 0, 0.1, 2.2); D.rect(gg, 1.1, 0, 0.1, 2.2); D.poly(gg, [[-1.45, 2.1], [1.45, 2.1], [1.25, 2.6], [-1.25, 2.6]]); D.rect(gg, -1.2, 0.7, 2.4, 0.3); D.rect(gg, -1.0, 0, 0.12, 0.75); D.rect(gg, 0.88, 0, 0.12, 0.75); for (let i = 0; i < 5; i++) D.ell(gg, -0.8 + i * 0.4, 1.08, 0.16, 0.13); }, { w: 3, h: 2.7, name: 'stall' }),
      (P) => { const { box } = P; wood(C.timber, 2)(P); P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.78, box.w + 2, box.h), '#e8dcc3', { lip: 0.8 }); P.marks('stripe', { color: C.rust, alpha: 0.85, size: 0.12, angle: Math.PI / 2, region: { ...box, y0: box.y0 + box.h * 0.78 } });
        P.layer((gg) => { for (let i = 0; i < 5; i++) { gg.beginPath(); gg.ellipse(box.x0 + box.w * (0.23 + i * 0.135), box.y0 + box.h * 0.4, box.w * 0.05, box.h * 0.045, 0, 0, 7); gg.fill(); } }, '#c88a3a', { lip: 0.5 }); P.innerShade('#3a2a1e', { alpha: 0.3, blurPx: 6 }); },
      { x, z, scale: 1.5 }); mark(x, z, 2.6); }
  // the flagpole at the fork
  { const x = 2.4, z = -15.6;
    popup(P2.fromDrawing((gg) => { D.rect(gg, -0.06, 0, 0.12, 4.6); D.poly(gg, [[0.06, 4.5], [1.6, 4.2], [1.2, 3.95], [1.6, 3.7], [0.06, 3.6]]); D.ell(gg, 0, 4.65, 0.12, 0.12); D.rect(gg, -0.35, 0, 0.7, 0.2); }, { w: 3.4, h: 4.9, name: 'flagpole' }),
      (P) => { const { box } = P; P.fill('#6a4a32'); P.layer((gg) => gg.fillRect(box.x0 + box.w * 0.08, box.y0 + box.h * 0.74, box.w, box.h * 0.2), C.rust, { lip: 0.7 }); P.marks('stripe', { color: '#e2c27a', alpha: 0.5, size: 0.06, region: { ...box, x0: box.x0 + box.w * 0.08, y0: box.y0 + box.h * 0.74, y1: box.y0 + box.h * 0.94 } }); P.innerShade('#2a1a10', { alpha: 0.3, blurPx: 5 }); },
      { x, z, scale: 1.6, sway: 0.25 }); mark(x, z, 1.2); }
  // the notice board at the plaza's south-east corner
  { const x = 12.0, z = 2.4;
    popup(P2.fromDrawing((gg) => { D.rect(gg, -0.85, 0, 0.12, 1.9); D.rect(gg, 0.73, 0, 0.12, 1.9); D.rect(gg, -1.0, 0.85, 2.0, 1.2, 0.04); D.poly(gg, [[-1.15, 2.0], [1.15, 2.0], [0, 2.4]]); }, { w: 2.4, h: 2.45, name: 'notice board' }),
      (P) => { const { box } = P; wood(C.timber, 2)(P); P.layer((gg) => { const cols = [[0.22, 0.42, 0.25, 0.22], [0.52, 0.45, 0.22, 0.28], [0.3, 0.7, 0.3, 0.14], [0.6, 0.76, 0.18, 0.12]]; for (const [u, v, w, h] of cols) gg.fillRect(box.x0 + box.w * u, box.y0 + box.h * v, box.w * w, box.h * h); }, '#f1e6cc', { lip: 0.7 });
        P.marks('hatch', { color: '#8a7a62', alpha: 0.35, size: 0.04, region: { x0: box.x0 + box.w * 0.2, x1: box.x0 + box.w * 0.8, y0: box.y0 + box.h * 0.42, y1: box.y0 + box.h * 0.86 } }); P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.84, box.w + 2, box.h), '#5c646c', { lip: 0.6 }); },
      { x, z, scale: 1.5 }); mark(x, z, 1.8); }
  // the inn sign on the east lane (inn_sign) and benches / barrels around the inn door
  popup(...crowSign(), { x: 20.6, z: -6.8, scale: 1.5 }); mark(20.6, -6.8, 1.4);
  popup(...K.barrel(), { x: 18.8, z: 13.6, scale: 0.9 }); popup(...K.bench(), { x: 25.8, z: 13.6, yaw: -0.1 });

  // the wharf: a plank jetty into the river, mooring posts, crates, the oar chest, the ferry
  {
    const JW = 9, JD = 2.4, JH = 0.45, jx = 33, jz = 5.6;
    const posts = (w, h) => P2.fromDrawing((gg) => { D.rect(gg, -w / 2, h - 0.14, w, 0.14); const n = Math.round(w / 0.8); for (let i = 0; i <= n; i++) D.rect(gg, -w / 2 + i * (w - 0.16) / n, 0, 0.16, h); }, { w: w + 0.1, h: h + 0.05, name: 'posts' });
    const jetty = platform({ w: JW, d: JD, h: JH, paper: H.paper, seed: 141, facePts: posts(JW, JH), supportPts: posts(JW * 0.9, JH).map(([px, py]) => [px, py - JH]),
      paints: { face: wood(C.timber, 1, true), deck: wood('#8a6a4a', Math.round(JW / 0.45), true), support: wood(C.timber, 1, true) }, print: H.cardOpts(jx, jz) });
    jetty.name = 'jetty';
    popup(null, null, { node: jetty, height: JH, x: jx, z: jz, level: true }); walk.add(jetty);
    for (const dx of [2.6, 4.2]) popup(posts(0.18, 1.1), wood(C.timber, 1, true), { x: jx + dx, z: jz - 1.4, scale: 1 });
    popup(P2.fromDrawing((gg) => { D.poly(gg, [[-1.3, 0.38], [1.3, 0.38], [0.9, 0], [-0.9, 0]]); D.rect(gg, -1.2, 0.36, 0.2, 0.18); }, { w: 2.7, h: 0.6, name: 'ferry' }),
      (P) => { const { box } = P; wood('#7a5a3a', 3)(P); P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 + box.h * 0.55, box.w + 2, box.h * 0.12), C.rust, { lip: 0.6 }); },
      { x: 36.5, z: 9.6, scale: 2.0, sway: 0.3 });
    mark(jx, jz, 0);
  }
  for (const [x, z, k] of [[29.4, -6.6, 'crate'], [30.0, -1.6, 'barrel'], [28.8, 1.6, 'crate'], [30.4, 2.2, 'barrel']]) popup(...K[k](), { x, z, scale: 0.9 + rnd() * 0.2, yaw: (rnd() - 0.5) * 0.4 });
  for (const z of [-28, -19, -10, 14, 21, 28]) popup(...K.reeds(), { x: RIVER_X(z) - 1.4, z, sway: 0.7 });

  // hay on the wheat strips; fences round the fields
  for (const [x, z] of [[13, -17.8], [17.4, -19.2], [22.6, -17.2], [22.4, -8.6], [13.6, -8.2]]) popup(...K.hay(), { x, z, yaw: (rnd() - 0.5) * 0.4 });
  for (const [x, z, yaw] of [[12.8, -14.0, 0.05], [22.8, -14.1, -0.04], [22.4, -4.9, 0.03]]) popup(...K.fence(), { x, z, yaw });

  // ---- the closed sides: fence cards between places, a low stone wall on the village edge, bollards at open corners ----
  { const fenceP = () => [EX.shape.fence({ w: 5, h: 1.7, pickets: 6 }), wood('#a07a50', 1)];
    const wallP = () => [P2.fromDrawing((gg) => { D.rect(gg, -2.5, 0, 5, 1.45, 0.06); D.rect(gg, -2.6, 1.4, 5.2, 0.24, 0.06); }, { w: 5.3, h: 1.7, name: 'stone wall' }),
      (P) => { P.gradient(P2.shade(C.stone, 0.12), P2.shade(C.stone, -0.18), 0.4); P.marks('brick', { color: P2.shade(C.stone, -0.5), alpha: 0.55, size: 0.12 }); P.innerShade('#3a3028', { alpha: 0.35, blurPx: 6 }); }];
    const inBld = (x, z) => blds.some(([bx, bz, hw, hd]) => Math.abs(x - bx) < hw && Math.abs(z - bz) < hd);
    for (const e of edges) if (!e.open) {
      const [x0, z0, x1, z1] = e.seg, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 4.6)), piece = L / n, along = z0 === z1;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (inBld(x, z) || x > RIVER_X(z) - 1.2) continue;
        popup(...(e.border ? wallP() : fenceP()), { x, z, yaw: along ? (rnd() - 0.5) * 0.04 : Math.PI / 2, scale: piece / 5 * 0.98 });
      }
    }
    for (const [x, z] of bollards) if (!inBld(x, z) && x < RIVER_X(z) - 1)
      popup(P2.fromDrawing((gg) => { D.rect(gg, -0.2, 0, 0.4, 1.0, 0.08); D.ell(gg, 0, 1.0, 0.24, 0.18); }, { w: 0.55, h: 1.25, name: 'bollard' }), flat(C.stone), { x, z, scale: 1.1 });
    // doors: up / down, or a way to a place that is not the neighbour on that side (none on this map today)
    for (const d of doors) popup(P2.fromDrawing((gg) => { D.rect(gg, -0.9, 0, 0.22, 2.2); D.rect(gg, 0.68, 0, 0.22, 2.2); D.poly(gg, [[-1.05, 2.1], [0, 2.8], [1.05, 2.1]]); }, { w: 2.2, h: 2.85, name: 'door' }),
      (P) => { wood('#6a4a32', 1)(P); P.innerShade('#2a1a10', { alpha: 0.35, blurPx: 5 }); }, { x: d.x, z: d.z, scale: 1.3 });
  }

  // ---- fixed things of the engine (the well, the flagpole ...): the scenery card that is it, or a card made for it ----
  const KNOWN = { 'item:village_well': [2.8, -1.4, 4.2], 'item:village_flagpole': [2.4, -15.6, 5.6], 'item:stall_table': [-6.2, -1.6, 3.8],
    'item:forge_fire': [-15.6, -6.4, 2.6], 'item:notice_board': [12.0, 2.4, 3.8], 'item:inn_sign': [20.6, -6.8, 4.0] };   // [x, z, tag height]
  const fixedAt = new Map();   // id -> [x, y, z] (y: where the F tag floats)
  const taken = new Map();     // place -> [[x, z]] spots used by fixed cards and figures
  const hashS = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const spotOk = (x, z) => {
    if (!walk.surface(x, z)) return false;
    for (let k = 0; k < 8; k++) if (!walk.surface(x + Math.cos(k * 0.785) * 1.1, z + Math.sin(k * 0.785) * 1.1)) return false;
    return keepOut.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r * 0.8);
  };
  /** A free spot in a place, ~want from its node, at least gap from what already stands there; null when full. */
  function spotIn(place, key, want = 2.8, gap = 2.3) {
    const c = cellById.get(place); if (!c) return null;
    const [nx, nz] = standOf(place), used = taken.get(place) || [], j = hashS(key);
    let best = null, bs = Infinity;
    for (let x = c.x0 + 1.2; x <= c.x1 - 1.2; x += 0.7) for (let z = c.z0 + 1.2; z <= c.z1 - 1.2; z += 0.7) {
      const dn = Math.hypot(x - nx, z - nz); if (dn < 1.8) continue;
      if (used.some(([ux, uz]) => Math.hypot(x - ux, z - uz) < gap)) continue;
      const s = Math.abs(dn - want) + (laneDist(x, z) < 1.0 ? 1.2 : 0) + (z < nz - 2 ? 0.4 : 0) + (((j + Math.round(x * 7) * 13 + Math.round(z * 7) * 29) % 97) / 97) * 0.9;
      if (s < bs && spotOk(x, z)) { bs = s; best = [x, z]; }
    }
    if (best) taken.set(place, [...used, best]);
    return best;
  }
  const release = (place, spot) => { const u = taken.get(place); if (u) taken.set(place, u.filter((s) => s !== spot)); };
  const fixedPiece = (id) => {
    if (/altar/.test(id)) return [P2.fromDrawing((gg) => { D.rect(gg, -1.1, 0, 2.2, 1.0, 0.05); D.rect(gg, -1.3, 0.95, 2.6, 0.22, 0.05); D.rect(gg, -0.75, 1.15, 0.12, 0.5); D.rect(gg, 0.63, 1.15, 0.12, 0.5); D.rect(gg, -0.05, 1.15, 0.1, 0.8); D.rect(gg, -0.3, 1.6, 0.6, 0.1); }, { w: 2.7, h: 2.0, name: 'altar' }),
      (P) => { P.gradient('#e4dac4', '#b8ab92', 0.4); P.marks('brick', { color: '#8a7e68', alpha: 0.4, size: 0.1 }); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0 + b.w * 0.38, b.y0 + b.h * 0.6, b.w * 0.24, b.h * 0.4); }, '#c9a24a', { lip: 0.6 }); P.innerShade('#4a3a2c', { alpha: 0.3, blurPx: 6 }); }, 1.3];
    if (/hatch|trap/.test(id)) return [P2.fromDrawing((gg) => { D.rect(gg, -1.0, 0, 2.0, 0.42, 0.04); D.rect(gg, -0.2, 0.4, 0.4, 0.16); }, { w: 2.1, h: 0.6, name: 'hatch' }),
      (P) => { wood('#6a4a32', 4, true)(P); P.marks('stripe', { color: '#3a2a1e', alpha: 0.4, size: 0.05 }); }, 1.4];
    if (/hearth|fire|stove/.test(id)) return [P2.fromDrawing((gg) => { D.rect(gg, -1.0, 0, 2.0, 1.1, 0.1); D.rect(gg, -1.2, 1.05, 2.4, 0.3, 0.05); D.rect(gg, 0.5, 1.3, 0.4, 1.2); }, { w: 2.5, h: 2.6, name: 'hearth' }),
      (P) => { P.gradient('#a08a72', '#6a5a4a', 0.5); P.marks('brick', { color: '#3a2a1e', alpha: 0.5, size: 0.1 }); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0 + b.w * 0.2, b.y0 + b.h * 0.58, b.w * 0.5, b.h * 0.3); }, '#e8873a', { lip: 0.6 }); }, 1.2];
    return [P2.fromDrawing((gg) => { D.rect(gg, -1.0, 0, 2.0, 1.0, 0.06); D.rect(gg, -1.06, 0.95, 2.12, 0.3, 0.1); }, { w: 2.2, h: 1.3, name: 'chest' }),
      (P) => { wood('#8a5a36', 3)(P); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0 + b.w * 0.44, b.y0 + b.h * 0.35, b.w * 0.12, b.h * 0.25); }, '#c9a24a', { lip: 0.5 }); P.innerShade('#3a2a1e', { alpha: 0.35, blurPx: 6 }); }, 1.2];
  };
  for (const f of region.fixed || []) {
    const k = KNOWN[f.id], c = cellById.get(f.place);
    if (k && c && inRect(c, k[0], k[1])) { fixedAt.set(f.id, [k[0], k[2], k[1]]); taken.set(f.place, [...(taken.get(f.place) || []), [k[0], k[1]]]); continue; }
    const s = spotIn(f.place, f.id, 3.2, 2.6); if (!s) continue;
    const [pts, paint, scale] = fixedPiece(f.id);
    popup(pts, paint, { x: s[0], z: s[1], scale, solid: 0.5 });
    if (/hearth|fire/.test(f.id)) H.lamp(s[0], 1.2, s[1] + 0.4, 0.8, 6);
    fixedAt.set(f.id, [s[0], 2.6, s[1]]); mark(s[0], s[1], 1.6);
  }

  // ---- the fill: willows along the bank and around the edges, groups of different pieces in the open squares ------
  rnd = P2.rng(202);
  const trees = [];
  const tree = (x, z, s = 1) => { if (!free(x, z, 1.2) || trees.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 4.6)) return false; trees.push([x, z]); popup(...willow(), { x, z, cross: true, sway: 0.8, scale: s }); return true; };
  for (let z = -46; z <= 34; z += 5.5) tree(RIVER_X(z) - 3.6 + (rnd() - 0.5) * 1.2, z + (rnd() - 0.5) * 2);
  for (let k = 0; k < 260; k++) {
    const x = -62 + rnd() * 92, z = -64 + rnd() * 100;
    const inside = x > -30 && x < 31 && z > -27 && z < 19;
    if (inside && rnd() < 0.82) continue;   // the village itself keeps most of its open ground
    if (!H.inReach(x, z, 0.05, 4)) continue;
    tree(x, z, inside ? 0.9 : 1 + rnd() * 0.25);
  }
  const DRESS = ['bush', 'tuft', 'rock', 'barrel', 'tuft', 'crate', 'bush', 'rock'];
  const groupAt = (x, z, n) => {
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rnd(), r = 1.2 + rnd() * 1.6, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.7;
      if (!free(px, pz, 0.1)) continue;
      const kind = DRESS[(i + Math.floor(rnd() * 8)) % DRESS.length];
      if (kind === 'bush') bush(px, pz, 0.8 + rnd() * 0.3);
      else popup(...K[kind](), { x: px, z: pz, yaw: (rnd() - 0.5) * 0.6, scale: 0.7 + rnd() * 0.35, sway: kind === 'tuft' ? 0.6 : 0 });
    }
    mark(x, z, 2.6);
  };
  for (const [x, z] of [[-13.5, -8.6], [-4.4, -8.4], [-22.6, -24.5], [-30.6, -12], [-31, 3], [-31.4, 12], [-4.4, 21.5], [12.6, 20.6], [24, 20.8], [-14.6, 21.2], [14, -26], [-14, -26], [0, -27], [26.4, -24]])
    if (free(x, z, -2.2)) groupAt(x, z, 5 + Math.floor(rnd() * 3));
  for (let k = 0; k < 120; k++) {   // small tufts between the groups
    const x = -40 + rnd() * 72, z = -36 + rnd() * 64; if (!free(x, z, 0.2) || !H.inReach(x, z, 0.05, 1)) continue;
    popup(...K[rnd() < 0.7 ? 'tuft' : 'rock'](), { x, z, scale: 0.55 + rnd() * 0.25, sway: 0.5 }); mark(x, z, 1.2);
  }
  // hens by the houses
  for (const [x, z] of [[-19.4, -15.6], [8.0, -11.0], [-19.8, 3.2], [16.8, 13.4]]) if (free(x, z, -1.5)) { const h = popup(...K.hen(), { x, z, yaw: (rnd() - 0.5) * 0.8 }); LIFE.creatures.push(h); }

  // ---- the hero: a traveller paper model (front + profile cards on pivots), facing +z ------------------------------
  const doll = heroDoll(H);
  const hero = popup(null, null, { node: doll, height: 3.1, x: start[0], z: start[1], sway: 0.2, scale: 1.2 });
  H.setHero(hero, { stride: doll.userData.stride });

  // ---- life -------------------------------------------------------------------------------------------------------
  const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 41, wind: [0.8, 0.5] });
  life.fallers({ count: 46, cut: 'leaf', colors: [C.willowB, '#b8b46a', C.willow, '#c8a24a'], size: [0.18, 0.28], land: 9 });
  life.flock({ size: 3, height: 4.2, colors: ['#3e3532', '#4d433d'], every: 26 });
  life.puffs({ at: LIFE.chimneys.filter((c) => c.object), perEmitter: 3, life: 4, rise: 0.4, size: [0.12, 0.24], colors: ['#efe6d4', '#e4dccb'] });
  life.cloudShadows({ count: 4, color: '#2a1e18' });
  for (const h of LIFE.creatures) life.critter(h.group, { behaviour: 'peck', hero: hero.group.position, walk: H.walk, roam: 1.4 });
  life.reset(H.target);
  H.onStep((t, dt) => life.update(dt, H.target));
  H.onRestart(() => life.reset(H.target));

  // ---- the hero: walked by the player's keys (the harness), or along a route when the game moves him ------------------
  const pc = () => window.__papercraft;
  let route = [], onArrive = null, bounce = null;
  const facing = [0, 1], lastPos = [start[0], start[1]];
  H.onStep((t, dt) => {
    const api = pc(); if (!api) return;
    const p = api.heroPos, mx = p.x - lastPos[0], mz = p.z - lastPos[1], m = Math.hypot(mx, mz);
    if (m > 0.004) { facing[0] = mx / m; facing[1] = mz / m; }
    lastPos[0] = p.x; lastPos[1] = p.z;
    if (bounce) {   // pushed back out of a side the engine did not let him through
      bounce.t = Math.min(1, bounce.t + dt / 0.24); const k = 1 - (1 - bounce.t) ** 2;
      api.place(bounce.a[0] + (bounce.b[0] - bounce.a[0]) * k, bounce.a[1] + (bounce.b[1] - bounce.a[1]) * k);
      if (bounce.t >= 1) bounce = null;
      return;
    }
    if (!route.length) return;
    const [tx, tz] = route[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.32) { route.shift(); if (!route.length) { api.steer(null); const f = onArrive; onArrive = null; f?.(); } return; }
    api.steer(dx, dz);
  });
  /** Walk along points [[x, z], ...]; done() when he arrives. */
  let walkTimer = 0;
  const walkTo = (points, done) => {
    route = points.slice(); onArrive = done || null; if (!route.length) { done?.(); return; }
    // a throttled tab (hidden, slow machine) must not leave him half-way: finish on the wall clock as well
    const p = pc()?.heroPos, d = p ? points.reduce((acc, [x, z], i) => acc + Math.hypot(x - (i ? points[i - 1][0] : p.x), z - (i ? points[i - 1][1] : p.z)), 0) : 10;
    clearTimeout(walkTimer); const mine = route; walkTimer = setTimeout(() => { if (route === mine && route.length) finish(); }, (d / 5 + 1.2) * 1000);
  };
  const jump = (x, z) => { route = []; onArrive = null; bounce = null; pc()?.steer(null); pc()?.place(x, z); lastPos[0] = x; lastPos[1] = z; };
  const walking = () => route.length > 0 || !!bounce;
  /** Finish the walk at once (a new command came in before he arrived). */
  const finish = () => { if (!route.length) return; const [x, z] = route[route.length - 1]; const f = onArrive; jump(x, z); f?.(); };
  /** Push him back to (x, z) over a quarter second. */
  const pushTo = (x, z) => { const p = pc()?.heroPos; if (!p) return; route = []; onArrive = null; pc().steer(null); bounce = { a: [p.x, p.z], b: [x, z], t: 0 }; };
  const heroAt = () => { const p = pc()?.heroPos; return p ? [p.x, p.z] : start.slice(); };

  // ---- NPC and item cards: created the first time the game puts them in the region, each on its own spot ------------
  const figures = new Map();   // id -> { h, place, spot, items }
  const timers = [];
  H.onStep((t, dt) => { for (let i = timers.length - 1; i >= 0; i--) { timers[i][0] -= dt; if (timers[i][0] <= 0) { const f = timers[i][1]; timers.splice(i, 1); f(); } } });
  const later = (s, f) => timers.push([s, f]);
  const setAt = (f, [x, z]) => { f.h.group.position.set(x, f.h.group.position.y, z); f.h.x = x; f.h.z = z; };
  const sliding = new Set();
  /** 站着滑到新位置（约 0.5 秒），不倒下。 */
  const slide = (f, to) => { const p = f.h.group.position; f.slide = { a: [p.x, p.z], b: to, t: 0 }; sliding.add(f); };
  H.onStep((t, dt) => { for (const f of sliding) { const s = f.slide; if (!s) { sliding.delete(f); continue; } s.t = Math.min(1, s.t + dt / 0.5); const k = s.t * s.t * (3 - 2 * s.t); setAt(f, [s.a[0] + (s.b[0] - s.a[0]) * k, s.a[1] + (s.b[1] - s.a[1]) * k]); if (s.t >= 1) { f.slide = null; sliding.delete(f); } } });
  function figure(id, look, items) {
    let f = figures.get(id); if (f) return f;
    const [pts, paint, scale] = items ? itemPiece(look) : personPiece(look);
    const h = popup(pts, paint, { x: 0, z: 0, yaw: 0, scale, sway: items ? 0 : 0.15 });
    h.group.visible = false; h.reset(0);
    f = { h, place: null, spot: null, items }; figures.set(id, f); return f;
  }
  /** Place every card: list = [{ id, look, place, item }]; a card keeps its spot while it stays; ids not in the list fold away. */
  function syncFigures(list) {
    const seen = new Set();
    for (const e of list) {
      const f = figure(e.id, e.look, e.item); seen.add(e.id);
      if (f.place === e.place && f.spot) continue;
      if (f.spot) release(f.place, f.spot);
      const pos = spotIn(e.place, e.id, e.item ? 2.4 : 3.0, e.item ? 1.8 : 2.4) || standOf(e.place).map((v, i) => v + (i ? 2 : 1.5));
      f.place = e.place; f.spot = pos;
      // 纸片不再倒下再立起：已经站着的就滑到新位置，第一次出现的直接立着
      const show = () => { f.h.reset(1); f.h.group.visible = true; };
      if (f.h.group.visible) slide(f, pos); else { setAt(f, pos); show(); }
    }
    for (const [id, f] of figures) if (!seen.has(id) && f.place !== null) {
      if (f.spot) release(f.place, f.spot);
      f.place = null; f.spot = null; f.slide = null; f.h.group.visible = false;
    }
  }
  function hop() {}   // 说话时不再往下点一下（以前是半倒再立起）
  /** Where the F tag floats over a person or a thing ([x, y, z]); null when it is not on the page. */
  function anchor(id) {
    if (fixedAt.has(id)) return fixedAt.get(id);
    const f = figures.get(id); if (!f || !f.spot) return null; return [f.spot[0], (f.items ? 1.6 : 3.8), f.spot[1]];
  }
  const v3 = new H.THREE.Vector3();
  function project([x, y, z]) { v3.set(x, y, z).project(H.camera); const r = H.renderer.domElement.getBoundingClientRect(); return [r.left + (v3.x + 1) / 2 * r.width, r.top + (1 - v3.y) / 2 * r.height, v3.z < 1]; }
  function heroAnchor() { const p = hero.group.position; return [p.x, 4.4, p.z]; }
  /** The side of a crossing: from cell a to cell b (place ids or pocket ids) -> a direction, or null (diagonal, unknown). */
  function dirBetween(a, b) {
    const pa = pockets.find((q) => q.id === a), pb = pockets.find((q) => q.id === b);
    if (pb && pb.from === a) return pb.dir;
    if (pa && pa.from === b) return REV[pa.dir];
    const ca = cellById.get(a), cb = cellById.get(b); if (!ca || !cb) return null;
    const dx = cb.gx - ca.gx, dy = cb.gy - ca.gy;
    return dx === 1 && !dy ? 'east' : dx === -1 && !dy ? 'west' : dy === 1 && !dx ? 'south' : dy === -1 && !dx ? 'north' : null;
  }
  const pocketOfPlace = (from, dir) => pockets.find((q) => q.from === from && q.dir === dir) || null;
  const centreOf = (id) => { const c = cellById.get(id) || pockets.find((q) => q.id === id); return c ? [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2] : null; };

  H.start();
  return { H, standOf, walkTo, jump, walking, finish, pushTo, heroAt, facing, cellAt, dirBetween, pocketOfPlace, centreOf, pockets, doors,
    syncFigures, hop, anchor, heroAnchor, project, onStep: H.onStep, DIRV };
}

// ---- people: printed cut-outs, one look per character ------------------------------------------------------------
// look = { kind, robe, trim, hat, hair, skin, prop, small } (game.js picks it by id; unknown ids get a hashed one)
function personPiece(look) {
  const L = { robe: '#7a6a5a', trim: '#e8dcc3', hair: '#5a3a22', skin: '#efd6b4', hat: null, prop: null, small: false, ...look };
  if (L.kind === 'dog') {
    const [pts, paint] = EX.critter.fox(1.9, { coat: '#8f7458', pale: '#ece0c8', dark: '#3e2e22' });
    return [pts, paint, 1];
  }
  const s = L.small ? 0.72 : 1;
  const [pts, paint] = P2.drawnPiece((g, ink) => {
    // the prop behind the body
    if (L.prop === 'scythe') { g.fillStyle = ink('#7a5a3a'); D.rect(g, 0.62, 0, 0.08, 2.9); g.fillStyle = ink('#a8b0b4'); D.poly(g, [[0.66, 2.9], [-0.3, 2.7], [0.6, 2.62]]); }
    if (L.prop === 'staff') { g.fillStyle = ink('#7a5a3a'); D.rect(g, -0.7, 0, 0.09, 2.7); }
    if (L.prop === 'oar') { g.fillStyle = ink('#9a7448'); D.rect(g, 0.62, 0.3, 0.09, 2.6); D.ell(g, 0.665, 0.45, 0.16, 0.42); }
    if (L.prop === 'pack') { g.fillStyle = ink('#8a6a42'); D.rect(g, -0.66, 0.9, 0.42, 0.8, 0.1); }
    // legs and feet
    g.fillStyle = ink('#3e3028'); D.rect(g, -0.28, 0, 0.22, 0.6, 0.05); D.rect(g, 0.06, 0, 0.22, 0.6, 0.05);
    // the robe / coat: a trapezoid with rounded shoulders
    g.fillStyle = ink(L.robe); D.poly(g, [[-0.6, 0.35], [0.6, 0.35], [0.42, 1.9], [-0.42, 1.9]]); D.ell(g, 0, 1.88, 0.44, 0.16);
    g.fillStyle = ink(L.trim, 'print'); D.rect(g, -0.6, 0.35, 1.2, 0.12); D.rect(g, -0.06, 0.5, 0.12, 1.35);
    if (L.apron) { g.fillStyle = ink(L.apron, 'print'); D.poly(g, [[-0.36, 0.5], [0.36, 0.5], [0.3, 1.45], [-0.3, 1.45]]); }
    if (L.belt) { g.fillStyle = ink(L.belt, 'print'); D.rect(g, -0.5, 1.12, 1.0, 0.1); }
    // arms
    g.fillStyle = ink(P2.shade(L.robe, -0.12)); D.rect(g, -0.66, 0.95, 0.2, 0.9, 0.08); D.rect(g, 0.46, 0.95, 0.2, 0.9, 0.08);
    g.fillStyle = ink(L.skin); D.ell(g, -0.56, 0.95, 0.1, 0.09); D.ell(g, 0.56, 0.95, 0.1, 0.09);
    if (L.prop === 'bucket') { g.fillStyle = ink('#8a7a62'); D.poly(g, [[0.4, 0.4], [0.86, 0.4], [0.8, 0.86], [0.46, 0.86]]); g.fillStyle = ink('#5a4a3a', 'print'); D.rect(g, 0.42, 0.6, 0.42, 0.05); }
    if (L.prop === 'hammer') { g.fillStyle = ink('#6a4a32'); D.rect(g, 0.52, 0.3, 0.07, 0.7); g.fillStyle = ink('#5a5a62'); D.rect(g, 0.38, 0.3, 0.36, 0.18, 0.03); }
    if (L.prop === 'lute') { g.fillStyle = ink('#b07a3a'); D.ell(g, 0.1, 1.1, 0.3, 0.26); D.rect(g, 0.25, 1.2, 0.45, 0.08); g.fillStyle = ink('#4a2a18', 'print'); D.ell(g, 0.1, 1.1, 0.08, 0.08); }
    if (L.prop === 'sheaf') { g.fillStyle = ink('#d0b26a'); D.poly(g, [[-0.9, 0.6], [-0.55, 0.6], [-0.4, 1.6], [-1.05, 1.6]]); g.fillStyle = ink('#9a7a3a', 'print'); D.rect(g, -0.88, 0.95, 0.4, 0.07); }
    if (L.prop === 'book') { g.fillStyle = ink('#5a2a22'); D.rect(g, -0.28, 1.0, 0.56, 0.4, 0.03); g.fillStyle = ink('#d8c07a', 'print'); D.rect(g, -0.04, 1.02, 0.08, 0.36); }
    // head, hair, face
    g.fillStyle = ink(L.skin); D.ell(g, 0, 2.3, 0.34, 0.36);
    g.fillStyle = ink(L.hair, 'print'); D.rect(g, -0.32, 2.42, 0.64, 0.2, 0.08);
    if (L.beard) { g.fillStyle = ink(L.beard, 'print'); D.ell(g, 0, 2.06, 0.22, 0.16); }
    g.fillStyle = ink('#2a1a10', 'print'); D.ell(g, -0.12, 2.3, 0.04, 0.05); D.ell(g, 0.12, 2.3, 0.04, 0.05);
    g.fillStyle = ink('#c9845a', 'print'); D.ell(g, -0.2, 2.2, 0.05, 0.03); D.ell(g, 0.2, 2.2, 0.05, 0.03);
    if (L.hat === 'wide') { g.fillStyle = ink('#6a5a42'); D.rect(g, -0.6, 2.55, 1.2, 0.12, 0.05); D.rect(g, -0.3, 2.6, 0.6, 0.32, 0.12); }
    if (L.hat === 'hood') { g.fillStyle = ink(P2.shade(L.robe, -0.1)); D.poly(g, [[-0.42, 2.2], [0.42, 2.2], [0.3, 2.75], [0, 2.9], [-0.3, 2.75]]); g.fillStyle = ink(L.skin); D.ell(g, 0, 2.3, 0.24, 0.26); g.fillStyle = ink('#2a1a10', 'print'); D.ell(g, -0.09, 2.3, 0.035, 0.045); D.ell(g, 0.09, 2.3, 0.035, 0.045); }
    if (L.hat === 'cap') { g.fillStyle = ink(L.capColor || '#b0533a'); D.rect(g, -0.34, 2.5, 0.68, 0.2, 0.1); }
    if (L.hat === 'scarf') { g.fillStyle = ink(L.capColor || '#c9a25a'); D.ell(g, 0, 2.52, 0.38, 0.2); }
  }, { w: 2.2, h: 3.0, name: 'person' });
  return [pts, paint, 1.15 * s];
}

// items: small props picked by the name's character (game.js passes look.kind)
function itemPiece(look) {
  const k = look.kind;
  const piece = (fn, w, h, paint) => [P2.fromDrawing(fn, { w, h, name: k }), paint, look.scale ?? 1];
  if (k === 'bucket') return piece((g) => { D.poly(g, [[-0.4, 0], [0.4, 0], [0.48, 0.7], [-0.48, 0.7]]); D.rect(g, -0.04, 0.7, 0.08, 0.3); }, 1.1, 1.1, (P) => { EX.paintWood({ wood: '#8a6a48' }, { planks: 4, vertical: true })(P); P.marks('stripe', { color: '#4a4440', alpha: 0.5, size: 0.08 }); });
  if (k === 'key') return piece((g) => { D.ell(g, -0.3, 0.3, 0.22, 0.22); D.rect(g, -0.1, 0.25, 0.7, 0.1); D.rect(g, 0.45, 0.1, 0.08, 0.18); }, 1.2, 0.6, (P) => { P.gradient('#b07a4a', '#7a4a2a', 0.5); P.marks('dot', { color: '#5a2a18', alpha: 0.5, size: 0.05 }); });
  if (k === 'oar') return piece((g) => { D.rect(g, -0.05, 0, 0.1, 2.0); D.ell(g, 0, 0.45, 0.18, 0.4); }, 0.6, 2.1, (P) => EX.paintWood({ wood: '#a07a4a' }, { planks: 1, vertical: true })(P));
  if (k === 'candle') return piece((g) => { D.rect(g, -0.12, 0, 0.24, 0.7); D.ell(g, 0, 0.82, 0.08, 0.14); D.rect(g, -0.25, 0, 0.5, 0.08); }, 0.6, 1.0, (P) => { const b = P.box; P.fill('#efe4c8'); P.layer((gg) => { gg.beginPath(); gg.ellipse(b.x0 + b.w / 2, b.y0 + b.h * 0.82, b.w * 0.14, b.h * 0.13, 0, 0, 7); gg.fill(); }, '#f2b04a', { lip: 0.5 }); P.innerShade('#8a7a5a', { alpha: 0.3, blurPx: 4 }); });
  if (k === 'bottle') return piece((g) => { D.rect(g, -0.22, 0, 0.44, 0.7, 0.1); D.rect(g, -0.08, 0.68, 0.16, 0.35); }, 0.6, 1.1, (P) => { P.gradient('#6a3a42', '#4a2430', 0.5); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0, b.y0 + b.h * 0.25, b.w, b.h * 0.2); }, '#e8dcc3', { lip: 0.5 }); });
  if (k === 'bowl') return piece((g) => { D.poly(g, [[-0.5, 0.4], [0.5, 0.4], [0.3, 0], [-0.3, 0]]); D.ell(g, -0.1, 0.5, 0.12, 0.15); D.ell(g, 0.15, 0.55, 0.12, 0.18); }, 1.1, 0.8, (P) => { P.gradient('#9a6a4a', '#6a4430', 0.5); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0, b.y0 + b.h * 0.6, b.w, b.h * 0.4); }, '#eadcc0', { lip: 0.5 }); });
  if (k === 'letter') return piece((g) => { D.poly(g, [[-0.45, 0], [0.45, 0.05], [0.4, 0.55], [-0.4, 0.6]]); }, 1, 0.7, (P) => { P.gradient('#e8d8b4', '#b89a6a', 0.5); P.marks('hatch', { color: '#6a5034', alpha: 0.4, size: 0.04 }); P.layer((gg) => { const b = P.box; gg.beginPath(); gg.moveTo(b.x1, b.y1); gg.lineTo(b.x1 - b.w * 0.3, b.y1); gg.lineTo(b.x1, b.y1 - b.h * 0.4); gg.closePath(); gg.fill(); }, '#3e2e22', { lip: 0.4 }); });
  if (k === 'iron') return piece((g) => { D.poly(g, [[-0.6, 0], [0.5, 0], [0.7, 0.3], [0.1, 0.5], [-0.4, 0.35]]); }, 1.4, 0.6, (P) => { P.gradient('#6a6a70', '#44444a', 0.5); P.marks('dot', { color: '#9a5a3a', alpha: 0.6, size: 0.05, density: 0.7 }); });
  if (k === 'sheet') return piece((g) => { D.rect(g, -0.55, 0, 1.1, 0.35, 0.05); }, 1.2, 0.4, (P) => { P.fill('#efe6d2'); P.marks('stripe', { color: '#b8a88a', alpha: 0.4, size: 0.06 }); });
  // a bundle: herbs, cloth, anything else
  return piece((g) => { D.ell(g, 0, 0.35, 0.45, 0.35); D.rect(g, -0.06, 0.6, 0.12, 0.3); }, 1.0, 0.95, (P) => { P.gradient(look.color || '#8a9a5a', P2.shade(look.color || '#8a9a5a', -0.25), 0.5); P.marks('tick', { color: '#3e4a2a', alpha: 0.4, size: 0.05 }); P.layer((gg) => { const b = P.box; gg.fillRect(b.x0, b.y0 + b.h * 0.55, b.w, b.h * 0.08); }, '#7a5a3a', { lip: 0.4 }); });
}

// ---- the hero doll: the template's T-card paper model, dressed as a traveller ------------------------------------
function heroDoll(H) {
  const g = new H.THREE.Group(), body = new H.THREE.Group(); g.add(body);
  const PROFILE = -Math.PI / 2, T = 0.05, GAP = 0.03, SIDE = 0.01;
  const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '', cut = null } = {}) => {
    const m = makeCard(pts, { paint, paper: H.paper, thickness: T, edgeWidth: 0.04, pxPerUnit: 64, seed, back, folds: [], geomPts: cut });
    m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
  };
  const ext = ([pts]) => pts.reduce((e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const behind = (piece, z0) => z0 - T / 2 - GAP - ext(piece).x1;
  const band = (pts, lo, hi, k = 1) => [[lo, 1], [hi, -1]].reduce((poly, [v, s]) => {
    const out = [], ok = (p) => s * (p[k] - v) >= 0;
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if (ok(a)) out.push(a); if (ok(a) !== ok(b)) { const t = (v - a[k]) / (b[k] - a[k]); out.push(k ? [a[0] + (b[0] - a[0]) * t, v] : [v, a[1] + (b[1] - a[1]) * t]); } });
    return out;
  }, pts);
  const plain = (c) => (P) => { P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0.5); P.felt(); P.innerShade(P2.shade(c, -0.5), { alpha: 0.25, blurPx: 8 }); };
  const cloak = '#a8462e', cloakSide = '#8e3c28', collar = '#efe2c4', hat = '#5a4a36', trousers = '#4a4a3a', skin = '#f1d9b8', hair = '#5a3a22';
  const Z = { hat: 0.16, face: 0.08, jacket: 0, legs: -0.16 };
  const jacketFront = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(cloak); D.rect(gg, -0.4, 0, 0.8, 1.3, 0.2);
    gg.fillStyle = ink(collar); D.poly(gg, [[-0.28, 1.3], [0.28, 1.3], [0.1, 1.06], [-0.1, 1.06]]);
    gg.fillStyle = ink('#c9a25a', 'print'); D.rect(gg, -0.4, 0.55, 0.8, 0.09); D.ell(gg, 0, 0.6, 0.07, 0.07);
    gg.fillStyle = ink('#7a3020', 'print'); D.rect(gg, -0.03, 0.05, 0.06, 0.48); D.rect(gg, -0.34, 0.12, 0.2, 0.2, 0.04);
  }, { w: 0.85, h: 1.32, name: 'cloak' });
  const jacketY = 0.78, jx = ext(jacketFront), jacketTop = jacketY + jx.y1;
  card(jacketFront, 301, { y: jacketY, z: Z.jacket, back: plain(P2.shade(cloak, -0.06)), name: 'cloak' });
  const jacketSidePiece = P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(cloakSide); D.rect(gg, -0.24, 0, 0.48, 1.24, 0.18); gg.fillStyle = ink('#6a2a1a', 'print'); D.rect(gg, -0.02, 0.05, 0.04, 1.1); }, { w: 0.55, h: 1.3, name: 'cloak side' });
  const TORSO = 0.32, jacketSideZ = behind(jacketSidePiece, Z.jacket), jacketBack = Z.jacket - T / 2 - GAP - TORSO;
  card(jacketSidePiece, 302, { y: 0.8, z: jacketSideZ, ry: PROFILE, name: 'cloak side', cut: band(jacketSidePiece[0], jacketBack - jacketSideZ, 9, 0) });
  const legFront = (i) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(trousers); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = ink('#3a2416'); D.rect(gg, -0.12, 0, 0.24, 0.26, 0.07); }, { w: 0.3, h: 1.0, name: `leg ${i}` });
  const legSide = (i) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(P2.shade(trousers, -0.08)); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = ink('#3a2416'); D.rect(gg, -0.1, 0, 0.3, 0.26, 0.08); }, { w: 0.45, h: 1.0, name: `leg ${i} side` });
  const hipX = ext(legFront(0)).x1 + T / 2 + SIDE;
  const legs = [-hipX, hipX].map((x, i) => {
    const hip = new H.THREE.Group(); hip.position.set(x, 0.95, Z.legs); body.add(hip);
    const side = legSide(i);
    card(legFront(i), 310 + i, { y: -0.97, parent: hip, name: `leg ${i}` });
    card(side, 320 + i, { y: -0.97, z: behind(side, 0), ry: PROFILE, parent: hip, name: `leg ${i} side` });
    return hip;
  });
  const face = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(skin); D.ell(gg, 0, 0.38, 0.36, 0.38);
    gg.fillStyle = ink(hair, 'print'); D.rect(gg, -0.32, 0.48, 0.64, 0.14, 0.06);
    gg.fillStyle = ink('#2a1608', 'print'); D.ell(gg, -0.12, 0.35, 0.04, 0.05); D.ell(gg, 0.12, 0.35, 0.04, 0.05);
    gg.fillStyle = ink('#c9845a', 'print'); for (const fx of [-0.2, -0.16, 0.16, 0.2]) D.ell(gg, fx, 0.25, 0.015, 0.015);
    gg.fillStyle = ink('#8a3a22', 'print'); D.rect(gg, -0.07, 0.17, 0.14, 0.03, 0.015);
  }, { w: 0.8, h: 0.8, name: 'face' });
  card(face, 304, { y: 1.88, z: Z.face, back: plain(hair), name: 'face' });
  const hatY = 2.42, headY = 1.86;
  const headSide = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(P2.shade(skin, -0.04)); D.ell(gg, 0, 0.38, 0.34, 0.38);
    gg.fillStyle = ink(hair); D.ell(gg, -0.12, 0.44, 0.24, 0.32);
    gg.fillStyle = ink('#2a1608', 'print'); D.ell(gg, 0.22, 0.35, 0.03, 0.045);
  }, { w: 0.75, h: 0.8, name: 'head side' });
  const headSideZ = behind(headSide, Z.face), headBack = headSideZ + ext(headSide).x0;
  card(headSide, 305, { y: headY, z: headSideZ, ry: PROFILE, name: 'head side', cut: band(headSide[0], jacketTop + GAP - headY, hatY - GAP - headY) });
  // a wide-brimmed traveller's hat: brim band + crown with a rust band and a feather
  const hatPiece = (c) => P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(c); D.rect(gg, -0.5, 0, 1.0, 0.1, 0.05); D.rect(gg, -0.27, 0.06, 0.54, 0.34, 0.1);
    gg.fillStyle = ink('#b0533a', 'print'); D.rect(gg, -0.27, 0.1, 0.54, 0.07);
    gg.fillStyle = ink('#e8dcc3'); D.poly(gg, [[0.2, 0.15], [0.42, 0.5], [0.3, 0.16]]);
  }, { w: 1.05, h: 0.55, name: 'hat' });
  card(hatPiece(hat), 306, { y: hatY, z: Z.hat, name: 'hat' });
  const hatSide = hatPiece(P2.shade(hat, -0.06));
  card(hatSide, 307, { y: hatY, z: behind(hatSide, Z.face), ry: PROFILE, name: 'hat side' });
  const armArt = (c, name) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.rect(gg, -0.1, 0.14, 0.2, 0.66, 0.09); gg.fillStyle = ink(collar); D.rect(gg, -0.1, 0.12, 0.2, 0.09, 0.04); gg.fillStyle = ink(skin); D.ell(gg, 0, 0.08, 0.09, 0.08); }, { w: 0.3, h: 0.85, name });
  const shoulderX = jx.x1 + ext(armArt(cloak, 'arm')).x1 + SIDE;
  const arms = [-shoulderX, shoulderX].map((x, i) => {
    const sh = new H.THREE.Group(); sh.position.set(x, 1.98, Z.jacket); body.add(sh);
    const side = armArt(cloakSide, `arm ${i} side`);
    card(armArt(cloak, `arm ${i}`), 330 + i, { y: -0.8, parent: sh, name: `arm ${i}` });
    card(side, 340 + i, { y: -0.8, z: behind(side, 0), ry: PROFILE, parent: sh, name: `arm ${i} side` });
    return sh;
  });
  // a small lantern hanging from the right hand
  const lantern = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink('#4a3a2a'); D.rect(gg, -0.16, 0, 0.32, 0.42, 0.04); D.rect(gg, -0.04, 0.4, 0.08, 0.14);
    gg.fillStyle = ink('#f2c26a', 'print'); D.rect(gg, -0.1, 0.07, 0.2, 0.26, 0.03);
  }, { w: 0.4, h: 0.56, name: 'lantern' });
  card(lantern, 350, { y: -0.8 - GAP - ext(lantern).y1, ry: PROFILE, parent: arms[1], name: 'lantern' });
  // a bedroll pack on the back
  const pack = (side) => P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink('#c9b48a'); D.rect(gg, side ? -0.24 : -0.36, 0.86, side ? 0.48 : 0.72, 0.26, 0.12);
    gg.fillStyle = ink(side ? '#7a5a3a' : '#8a6a42'); D.rect(gg, side ? -0.22 : -0.32, 0, side ? 0.44 : 0.64, 0.86, 0.1);
    gg.fillStyle = ink('#5a3e26', 'print'); D.rect(gg, side ? -0.22 : -0.32, 0.4, side ? 0.44 : 0.64, 0.06);
  }, { w: 0.8, h: 1.15, name: 'pack' });
  const packSide = pack(true), bs = ext(packSide), packY = 0.96, DEPTH = 0.25;
  const packSideZ = jacketBack - GAP - bs.x1, packZ = packSideZ + bs.x1 - DEPTH - GAP - T / 2;
  card(packSide, 361, { x: T + SIDE, y: packY, z: packSideZ, ry: PROFILE, name: 'pack side', cut: band(packSide[0], bs.x1 - DEPTH, 9, 0) });
  card(pack(false), 360, { y: packY, z: Math.min(packZ, headBack - T / 2 - GAP), name: 'pack' });
  const legLen = 0.97 * 1.25, stepLen = 1.2, R = stepLen / (2 * legLen);
  const leg = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; if (u >= 1) return A * (3 - 2 * u); const e = u * u * (3 - 2 * u); return A * (2 * e - 1); };
  g.userData.stride = (walked, gait) => {
    const ph = walked / stepLen * Math.PI, l0 = leg(ph, gait), l1 = leg(ph + Math.PI, gait);
    legs[0].rotation.x = -l0; legs[1].rotation.x = -l1;
    arms[0].rotation.x = l0 * 0.7; arms[1].rotation.x = l1 * 0.7 * 0.3;
    body.position.y = Math.abs(Math.sin(ph)) * 0.05 * gait;
  };
  return g;
}
