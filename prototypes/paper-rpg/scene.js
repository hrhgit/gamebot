// 柳渡：纸艺的自由走动 RPG。harness 借静湖的（/lake/harness.js，纸艺模板原样）；这里是柳渡自己的地面、房子、人和光。
// 玩法在 game.js：走进一处地方就到了那里，走近人和东西按 E 打交道，后果在场景里演出来。
/*
BRIEF      雨刚停的河边小村柳渡，上午。村口、井台、广场、北街上一排房子（小礼拜堂、三只鸦客栈、铁匠铺），东边一条河和渡口栈桥，
           东南一片河滩浅水，南街和六婶家钉死的门。人要一眼从背景里跳出来。
SUBJECT    一张摆满的村子沙盘。先看见的是人：每个人一身饱和的颜色、粗墨线勾边、脚下一块奶油色的底座，背景压成灰绿灰黄。
STOCK      地面：暖灰的水彩纸，纤维少；房子和杂物：哑光卡纸；人物：印得更细的卡纸（res 2），粗墨线。
PALETTE    地面 #c9c2ae / 荒地 #a7ab8a；路 #b3a487（浅 #c4b79a，边 #8a7a60）；灰泥 #d8cfbb、木架 #7a6654、石板瓦 #7d8590、茅草 #a8996c；
           河 #8fa3a3 / 深 #6f8889；沙 #d4c8a8；墨 #2a2428；奶油 #efe8d6；影子 #4c5866；雾 #c8cac0。
           人物的颜色另起一套、都比背景饱和：主角朱红 #c8452e、格里姆油布黄 #d8a325、阿棠靛蓝 #3b5ca8、玛尔塔绿 #3e8a5a……
LIGHT      雨后上午：暖白主光从左上 ~55° 偏轴、仰 ~48°，正面补光 ~0.3；影子灰蓝。铁匠铺炉口一盏暖灯。
LENS       fov 26，俯 43，距 53；清晰带 ~40%，最远模糊 14px@1080；下沿压着矮的莎草和石头。
GROUND     暖灰的地，路是踩实的黄土带，广场铺石，河滩是沙，河是印进纸里的水；走不到的地方一圈深一层的荒草。
LAYOUT     北是 −z（画面上方）。村口在西南，路往东经过井台到广场；北街一排房子背靠走动范围的北边；广场往东到栈桥，
           往东南到河滩；村口往东南是南街和六婶家。往上游的小路在铁匠铺和河之间，拉着一道绳子。
MOTION     铰链立起：快升 10% 过冲；人换地方时先倒下再在新地方立起；靠近的人转一点身子朝着你。
LIFE       贴地的薄雾、偶尔掠过的鸟、铁匠铺烟囱的烟、河上漂着的鸭子。
TYPES      卡片（人物、杂物、灌丛、石）、十字（柳、树）、折盒（四栋房子）、平台（栈桥）、印在纸上（路、广场、沙、河）。
BANNED     贴纸白边、塑料光泽、天空和地平线、饱和的游戏绿、黑影子；人物淹没在背景里。
*/
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, clusterLayout, platform, boxFold } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from '/lake/harness.js';
import { startGame } from './game.js';

const C = {
  ground: '#c9c2ae', wash: '#bfb9a3', washB: '#c6bfaa', rough: '#a7ab8a', roughB: '#98a07e',
  road: '#b3a487', roadLight: '#c4b79a', roadEdge: '#8a7a60', cobble: '#bdb4a0', cobbleB: '#a9a08c', yard: '#c2b79c',
  plaster: '#d8cfbb', timber: '#7a6654', slate: '#7d8590', thatch: '#a8996c', stone: '#a9a496', brick: '#9a6f5c',
  river: '#8fa3a3', deep: '#6f8889', foam: '#e8e8dc', rim: '#dcd6c4', sand: '#d4c8a8',
  green: '#7f8f6a', greenB: '#8e9a72', willow: '#90a078', moss: '#8a9550', reed: '#aa9d68',
  ink: '#2a2428', cream: '#efe8d6', shadow: '#4c5866', haze: '#c8cac0', amber: '#e0a030', key: '#1e1a1c',
};
const MOODS = {
  day: { key: '#fff2de', ki: 2.9, dir: [-0.8, 0.85, 0.45], fill: '#c8ced6', fi: 0.9, sky: '#eceae0', skyG: '#76786a', si: 0.55, leak: C.shadow, glow: 0.6, lamp: 3.5,
    post: { exposure: 0.92, tint: [1.01, 1.0, 0.99], saturation: 0.92, haze: C.haze, hazeStart: 40, hazeEnd: 110, hazeAmount: 0.25, vignette: 0.06, vignetteColor: '#2a2a2a', shadowTint: '#28323c' } },
};

// ---- 地形 ----------------------------------------------------------------------------------------------------
const riverX = (z) => 22 + 1.2 * Math.sin(z * 0.2);
const FAR_X = (z) => 41 + 1.5 * Math.sin(z * 0.17 + 1);
const PIER = { x: 24.5, z: -0.4, w: 8, d: 3.2, h: 0.42 };          // 栈桥：前沿 z，往北伸 d
const B = {                                                         // 房子：中心、宽、深、墙高、顶高
  chapel: { x: -20, z: -12, w: 6, d: 5, wallH: 4.4, roofH: 3.4 },
  inn: { x: -4, z: -13, w: 8.5, d: 5.5, wallH: 4, roofH: 3 },
  forge: { x: 10, z: -12, w: 6.5, d: 5, wallH: 3.4, roofH: 2.6 },
  liu: { x: -8, z: 6.5, w: 6, d: 4.4, wallH: 3.2, roofH: 2.4 },
};
const WELL = { x: -16, z: -2.2 };
const ROPE = { x0: 14, x1: 21.6, z: -11.4 };
// 每处地方：走进圈就到了那里；tag 是名字牌挂的位置
const PLACES = {
  'loc:liudu_gate': { x: -23, z: 10, r: 5, name: '柳渡村口', tag: [-26.5, 4.6, 6.6] },
  'loc:liudu_well': { x: -16, z: -0.2, r: 3, name: '井台', tag: [WELL.x, 4.2, WELL.z] },
  'loc:liudu_square': { x: 1, z: 0, r: 4.5, name: '广场', tag: [1, 3.6, -3.4] },
  'loc:liudu_chapel': { x: -20, z: -7.5, r: 3.5, name: '小礼拜堂', tag: [B.chapel.x, 9.6, B.chapel.z] },
  'loc:liudu_inn': { x: -4, z: -8, r: 3.8, name: '三只鸦客栈', tag: [B.inn.x, 8.4, B.inn.z] },
  'loc:liudu_forge': { x: 10, z: -7, r: 3.5, name: '铁匠铺', tag: [B.forge.x, 7.4, B.forge.z] },
  'loc:liudu_ferry': { x: 24, z: -2, r: 3, name: '渡口栈桥', tag: [27.8, 3.6, -3.4] },
  'loc:liudu_shallow': { x: 19, z: 10, r: 3.5, name: '河滩浅水', tag: [21, 3, 12] },
  'loc:upstream_landing': { x: 18.5, z: -16.4, r: 2.6, name: '上游石埠', tag: [18.5, 3.2, -18.4], shown: (f) => !f.has('upstream_closed') },
  'loc:liudu_south': { x: -8, z: 11.8, r: 3.2, name: '柳渡·南街', tag: [-3.6, 3, 13.4] },
  'loc:liu_room': { x: -8, z: 6.4, r: 1.8, name: '六婶家的屋里', tag: [B.liu.x, 4.4, B.liu.z - 1.6], shown: (f) => f.has('door_opened') },
};
// 走出这张纸：路牌立在路的尽头
const EXITS = {
  'loc:west_field': { x: -30, z: 9, r: 2.5, name: '往西野', tag: [-30.2, 3.6, 7.6], text: '村口往西，一片割过的野地。' },
  'loc:marsh_edge': { x: -17, z: 16.4, r: 2.5, name: '往沼泽', tag: [-15.4, 3.2, 16.2], text: '南边的路越走越软，芦苇高过头。' },
};
const WALK = { x0: -31, x1: 28.5, z0: -19, z1: 17 };
const ROADS = [
  [[-34, 9.2], [-27, 9.6], [-22, 9.4], [-18.5, 5], [-16, 1.4], [-11, 0.6], [-5, 0.2], [1, 0]],       // 村口 → 井台 → 广场
  [[-25, -5.6], [-16, -6], [-8, -5.6], [0, -5.4], [8, -5.8], [14.5, -6.6], [17.5, -10], [18.5, -16.5], [18.6, -22]],   // 北街，接往上游
  [[1, 0], [8, -1], [15, -1.6], [21, -2]],                           // 广场 → 栈桥
  [[3, 2], [9, 5.6], [15, 8.4], [19, 10]],                           // 广场 → 河滩
  [[-22, 9.4], [-15, 11.8], [-8, 12.4], [-2, 9], [1, 3.5]],          // 村口 → 南街 → 广场
  [[-24, 11], [-20, 14.2], [-17, 17.5], [-16, 22]],                  // 往沼泽
  [[-16, 1.4], [-17.2, -2.4], [-19, -5.6]],                         // 井台 → 礼拜堂
  [[-8, 12.4], [-8, 9.2]],                                          // 六婶家门口
];

const PITCH = 43;
const H = createHarness({ ground: C.ground, stock: '#f1ece0', moods: MOODS, mood: 'day', play: true,
  view: { pitch: PITCH, dist: 53, fov: 26, target: [-20, 1.5, 8], follow: [0, -1.8] },
  walkArea: WALK, subject: [-20, 8], focus: [-20, 1.5, 8],
  light: { leak: C.shadow, key: '#fff2de', fill: '#c8ced6', sky: '#eceae0', ground: '#76786a' },
  lens: { haze: C.haze, maxBlur: 14, focusBand: 0.4, ramp: 0.3, saturation: 0.92 } });
const { walk } = H;
const popup = (pts, paint, o = {}) => H.popup(pts, paint, o);
let rnd = P2.rng(23);
const D = P2.draw2, between = (a, b) => a + rnd() * (b - a);
const inRiver = (x, z) => x > riverX(z) && x < FAR_X(z) + 0.5;
const onPier = (x, z) => Math.abs(x - PIER.x) < PIER.w / 2 && z < PIER.z + 0.25 && z > PIER.z - PIER.d - 0.15;
const segDist = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const roadDist = (x, z) => { let d = 1e9; for (const r of ROADS) for (let i = 1; i < r.length; i++) d = Math.min(d, segDist(x, z, r[i - 1], r[i])); return d; };

// ---- 印在纸上的地面 ---------------------------------------------------------------------------------------------
H.printGround(({ g, ppu, X, Z, rnd: r, washes, torn, line, drifts, water }) => {
  washes([C.wash, C.washB, C.wash, '#c2bca6', '#bdb8a0']);
  // 走不到的地方：一圈深一层的荒草，撕开的边
  {
    const E = 0.6, wob = (t) => 0.45 * Math.sin(t * 0.9) + 0.25 * Math.sin(t * 2.3 + 1);
    const U = [];
    for (let x = WALK.x0 - E; x <= 15; x += 1) U.push([x, -15.5 - E - wob(x)]);
    U.push([15.2, -15.5], [15.2, WALK.z0 - E], [22, WALK.z0 - E], [22, -70], [-90, -70], [-90, 70], [22, 70], [22, WALK.z1 + E]);
    for (let x = 22; x >= WALK.x0 - E; x -= 1) U.push([x, WALK.z1 + E + wob(x)]);
    for (let z = WALK.z1 + E; z >= -15.5; z -= 1) U.push([WALK.x0 - E - wob(z + 3), z]);
    torn(U, P2.rgba(C.rough, 0.92), 'rgba(236,232,214,0.5)');
    for (let k = 0; k < 4200; k++) {
      const x = -60 + r() * 82, z = -40 + r() * 76;
      if (x > WALK.x0 - 1 && z > -15.2 && z < WALK.z1 + 1) continue;
      if (x > 15 && z > WALK.z0 - 1) continue;
      g.strokeStyle = P2.rgba(r() < 0.5 ? '#6e7a58' : '#8a8a5e', 0.5); g.lineWidth = 0.09 * ppu;
      g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x + (r() - 0.5) * 0.3), Z(z - 0.25 - r() * 0.35)); g.stroke();
    }
  }
  // 河滩：一片沙，靠水那边深一点
  const sandPts = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, k = 1 + 0.12 * Math.sin(a * 3 + 1); return [19.5 + Math.cos(a) * 6.5 * k, 10.5 + Math.sin(a) * 4.4 * k]; });
  torn(sandPts.map(([x, z]) => [19.5 + (x - 19.5) * 1.1, 10.5 + (z - 10.5) * 1.15]), P2.rgba(P2.shade(C.sand, -0.12), 0.8));
  torn(sandPts, P2.rgba(C.sand, 0.96));
  for (let k = 0; k < 260; k++) { const a = r() * 6.28, q = Math.sqrt(r()), x = 19.5 + Math.cos(a) * 6 * q, z = 10.5 + Math.sin(a) * 4 * q;
    g.fillStyle = ['#b8ac90', '#e2d8bc', '#a8a08a'][Math.floor(r() * 3)]; g.beginPath(); g.ellipse(X(x), Z(z), 0.12 * ppu, 0.08 * ppu, r() * 3, 0, 7); g.fill(); }
  // 院子：几处压实的黄土
  for (const [cx, cz, rx, rz] of [[B.forge.x, -8.4, 4.6, 2.4], [B.inn.x, -9.2, 5.6, 2.2], [B.chapel.x, -8.6, 4, 2], [B.liu.x, 9.4, 4.2, 1.6], [WELL.x, -1.4, 3.4, 2.6], [-23.5, 10.4, 5.2, 3.6]]) {
    torn(Array.from({ length: 22 }, (_, i) => { const a = i / 22 * Math.PI * 2, k = 1 + 0.08 * Math.sin(a * 4 + cx); return [cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]; }), P2.rgba(C.yard, 0.8));
  }
  // 路：深一道的路边、黄土、路中更浅
  for (const road of ROADS) line(road, 3.1, P2.rgba(C.roadEdge, 0.55));
  for (const road of ROADS) { line(road, 2.5, P2.rgba(C.road, 0.96)); line(road, 1.1, P2.rgba(C.roadLight, 0.7)); }
  // 广场：一圈铺石，石块一块一块印出来
  {
    const R = 6.2, cx = 1.5, cz = -0.4;
    torn(Array.from({ length: 34 }, (_, i) => { const a = i / 34 * Math.PI * 2; return [cx + Math.cos(a) * (R + 0.5), cz + Math.sin(a) * (R * 0.72 + 0.4)]; }), P2.rgba(C.roadEdge, 0.7));
    torn(Array.from({ length: 34 }, (_, i) => { const a = i / 34 * Math.PI * 2; return [cx + Math.cos(a) * R, cz + Math.sin(a) * R * 0.72]; }), P2.rgba(C.cobbleB, 0.95));
    for (let row = -6; row <= 6; row++) for (let col = -9; col <= 9; col++) {
      const x = cx + col * 0.72 + (row % 2) * 0.36, z = cz + row * 0.6;
      if (((x - cx) / R) ** 2 + ((z - cz) / (R * 0.72)) ** 2 > 0.92) continue;
      g.fillStyle = [C.cobble, P2.shade(C.cobble, 0.08), P2.shade(C.cobble, -0.05)][Math.floor(r() * 3)];
      g.beginPath(); g.roundRect(X(x - 0.31), Z(z - 0.25), 0.62 * ppu, 0.5 * ppu, 0.1 * ppu); g.fill();
    }
  }
  // 井台：一圈石板
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, x = WELL.x + Math.cos(a) * 2, z = WELL.z + 0.4 + Math.sin(a) * 1.5;
    g.fillStyle = k % 2 ? '#b8b2a2' : '#c6c0ae'; g.beginPath(); g.ellipse(X(x), Z(z), 0.62 * ppu, 0.42 * ppu, a, 0, 7); g.fill(); }
  // 六婶家地板：门开了以后，屋里这块看得见
  g.fillStyle = '#9a7e60'; g.fillRect(X(B.liu.x - B.liu.w / 2 + 0.1), Z(B.liu.z - B.liu.d / 2 + 0.1), (B.liu.w - 0.2) * ppu, (B.liu.d - 0.2) * ppu);
  g.fillStyle = '#86694e'; for (let i = 0; i < 9; i++) g.fillRect(X(B.liu.x - B.liu.w / 2 + 0.1), Z(B.liu.z - B.liu.d / 2 + 0.1 + i * 0.5), (B.liu.w - 0.2) * ppu, 0.05 * ppu);
  // 河：岸边的浅色撕边、水、深处、水纹
  const rp = [];
  for (let z = -80; z <= 80; z += 1.5) rp.push([riverX(z), z]);
  for (let z = 80; z >= -80; z -= 2) rp.push([FAR_X(z), z]);
  const wet = water(rp, { colors: [C.river, C.deep], rim: C.rim, edge: 'torn', inset: 0.5, markColor: 'rgba(236,238,228,0.75)', flow: 0.5, foam: P2.rgba(C.foam, 0.8), density: 1.2 });
  void wet;
  // 对岸：一条湿绿的岸
  torn(Array.from({ length: 50 }, (_, i) => { const z = -80 + i * 160 / 49; return [FAR_X(z) - 0.4 + 0.5 * Math.sin(i * 0.9), z]; }).concat([[90, 80], [90, -80]]), P2.rgba('#9aa286', 0.96));
  // 草的短线：一片一片
  drifts((x, y) => {
    g.strokeStyle = P2.rgba(r() < 0.5 ? '#7a865e' : '#9a9266', 0.6); g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 4 - r() * 4); g.stroke();
  });
});

// ---- 走：河挡人（栈桥上可以走），北边一排房子背后走不过去，往上游那道绳子 ------------------------------------------
const WORLD = { rope: true, houseShut: true };
walk.block((x, z) => inRiver(x, z) && !onPier(x, z));
walk.block((x, z) => z < -15 && x < 15);
walk.block((x, z) => WORLD.rope && Math.abs(z - ROPE.z) < 0.4 && x > ROPE.x0 - 0.3 && x < ROPE.x1);
{ // 六婶家：门钉着时整个挡住；门开了以后是一间剖开的屋子，后墙和两边挡人，前面门洞进得去
  const L = B.liu, x0 = L.x - L.w / 2, x1 = L.x + L.w / 2, z0 = L.z - L.d / 2, z1 = L.z + L.d / 2;
  walk.block((x, z) => {
    if (x < x0 - 0.35 || x > x1 + 0.35 || z < z0 - 0.35 || z > z1 + 0.35) return false;
    if (WORLD.houseShut) return true;
    if (z < z0 + 0.45 || x < x0 + 0.45 || x > x1 - 0.45) return true;                    // 后墙、两边
    if (z > z1 - 0.35 && Math.abs(x - L.x) > 1.0) return true;                             // 门两边的矮墙
    return false;
  });
}
const wallRect = ({ x, z, w, d }, r = 0.35) => { const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2; for (const [a, b, c, e] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) walk.wall(a, b, c, e, { r, name: 'house' }); };

// ---- 纸片：杂物和草木 -------------------------------------------------------------------------------------------
const mound = (w, h, lobes = 6, depth = 0.18) => P2.shape.mound(rnd, { w, h, lobes, depth });
const plain = (c, marks = null) => (P) => { P.gradient(P2.shade(c, 0.1), P2.shade(c, -0.12), 0.5); P.felt(0.8); if (marks) P.marks(marks, { color: P2.shade(c, -0.35), alpha: 0.35, size: 0.06 }); P.innerShade(P2.shade(c, -0.55), { alpha: 0.3, blurPx: 8 }); };
const rockPaint = (moss) => EX.paintRock({ stone: rnd() < 0.5 ? '#9a978a' : '#a8a596', ink: C.ink, moss: moss ? C.moss : undefined }, { moss });
const reedShape = (w, h, n) => { const p = [[w / 2, 0]]; for (let i = 0; i < n; i++) { const t = (n - 1 - i) / (n - 1) - 0.5, tip = h * (0.65 + 0.35 * Math.cos(t * 2.2)) * (0.85 + rnd() * 0.25), x = t * w * 0.9; p.push([x + w * 0.06, tip * 0.32], [x + 0.08, tip], [x - w * 0.04, tip * 0.3]); } p.push([-w / 2, 0]); return p; };
const paintReeds = (col) => (P) => {
  const { box, r } = P;
  P.gradient(P2.shade(col, 0.14), P2.shade(col, -0.16), 0.5); P.felt(0.6);
  P.layer((g) => { g.fillStyle = P2.shade(col, -0.22); for (let i = 0; i < 6; i++) g.fillRect(box.x0 + box.w * (0.12 + i * 0.15), box.y0, box.w * 0.035, box.h * (0.4 + r() * 0.35)); }, P2.shade(col, -0.22), { lip: 0.5 });
  P.layer((g) => { g.fillStyle = '#6a4a34'; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(box.x0 + box.w * (0.2 + r() * 0.6), box.y0 + box.h * (0.68 + r() * 0.22), box.w * 0.028, box.h * 0.07, 0, 0, 7); g.fill(); } }, '#6a4a34', { lip: 0.6 });
  P.innerShade(P2.shade(col, -0.6), { alpha: 0.3, blurPx: 8 });
};
const willowShape = (w, h) => { const p = [[w * 0.07, 0], [w * 0.07, h * 0.42]]; const n = 9; for (let i = 0; i <= n; i++) { const t = i / n, a = -0.15 + t * (Math.PI + 0.3), x = Math.cos(a) * w / 2, y = h * 0.66 + Math.sin(a) * h * 0.32; p.push([x, y]); if (i < n && (i === 0 || i === n - 1 || i % 2 === 0)) p.push([x * 0.98, h * (0.14 + rnd() * 0.16)], [x * 0.9, y * 0.96]); } p.push([-w * 0.07, h * 0.42], [-w * 0.07, 0]); return p; };
const paintWillow = (leaf) => (P) => {
  const { box, r } = P, bark = '#5a4a3c';
  P.gradient(P2.shade(leaf, 0.12), P2.shade(leaf, -0.14), 0.6); P.felt(0.8);
  P.layer((g) => { g.fillStyle = bark; const cx = (box.x0 + box.x1) / 2; g.fillRect(cx - box.w * 0.06, box.y0 - 1, box.w * 0.12, box.h * 0.5); }, bark, { lip: 0.6 });
  P.layer((g) => { g.strokeStyle = P2.shade(leaf, 0.3); g.lineCap = 'round'; for (let i = 0; i < 16; i++) { const x = box.x0 + box.w * (0.08 + i / 16 * 0.84), y1 = box.y0 + box.h * (0.86 + r() * 0.08), y0 = box.y0 + box.h * (0.22 + r() * 0.25); g.lineWidth = box.w * 0.03; g.beginPath(); g.moveTo(x, y1); g.quadraticCurveTo(x + box.w * 0.03, (y0 + y1) / 2, x - box.w * 0.01, y0); g.stroke(); } }, P2.shade(leaf, 0.3), { lip: 0.7 });
  P.layer((g) => { g.fillStyle = P2.shade(leaf, -0.22); for (let i = 0; i < 22; i++) P2.fillLeaf(g, box.x0 + box.w * (0.1 + r() * 0.8), box.y0 + box.h * (0.3 + r() * 0.6), box.w * 0.11, -Math.PI / 2 + (r() - 0.5) * 0.4, 0.28); }, P2.shade(leaf, -0.22), { lip: 0.5 });
  P.innerShade(P2.shade(leaf, -0.6), { alpha: 0.3, blurPx: 10 });
};
const tree = (w = 6, h = 8) => [P2.roughen(EX.shape.tree(rnd, { w, h, lobes: 8, canopy: 0.72, trunk: 0.24 }), rnd), EX.paintTree({ leaf: rnd() < 0.5 ? C.green : C.greenB, trunk: '#5a4a3c', ink: C.ink, accents: ['#b8c088', '#d8d0a8'] }, { trunkTop: 0.28 })];
const K = {
  bush: () => { const w = between(3.2, 4.4); return [P2.roughen(mound(w, w * 0.6, 7, 0.14), rnd), EX.paintBush({ leaf: rnd() < 0.5 ? C.green : C.greenB, accents: ['#e0d6ae', '#c46a4a'] }, { bands: 1 })]; },
  sedge: () => [P2.shape.mound(rnd, { w: 2.4, h: 1.4, lobes: 8, depth: 0.45 }), EX.paintBush({ leaf: C.greenB, accents: ['#d0c690', '#aa9d68'] }, { bands: 1, motifs: false, grass: false })],
  fern: () => [P2.shape.mound(rnd, { w: 2.2, h: 1.3, lobes: 9, depth: 0.5 }), EX.paintBush({ leaf: '#74895e', accents: ['#b0bc80', '#d0c690'] }, { bands: 1, motifs: false })],
  flowers: () => [P2.shape.mound(rnd, { w: 2.2, h: 1.1, lobes: 7, depth: 0.3 }), EX.paintBush({ leaf: '#7f8f62', accents: ['#e8dcc0', '#d8a0a0'] }, { bands: 1, flowers: true })],
  rock: () => { const w = between(2.2, 3.6); return [P2.roughen(mound(w, w * 0.55, 4, 0.1), rnd), rockPaint(rnd() < 0.35)]; },
  pebbles: () => [P2.fromDrawing((g) => { D.ell(g, -0.5, 0.22, 0.3, 0.2); D.ell(g, 0.1, 0.3, 0.42, 0.28); D.ell(g, 0.62, 0.2, 0.24, 0.18); }, { w: 2, h: 0.66, name: 'pebbles' }).map(([x, y]) => [x * 1.5, y * 1.5]), rockPaint(false)],
  mushroom: () => [EX.props.mushroom(between(1.0, 1.4)), EX.paintMushroom({ cap: '#a65a3a', spots: C.cream })],
  reeds: () => { const w = between(2.2, 3.2); return [reedShape(w, w * between(1.3, 1.6), 7), paintReeds(C.reed)]; },
  barrel: () => [EX.props.barrel(between(1.1, 1.3)), EX.paintWood({ wood: '#8a6a4e' }, { planks: 4, vertical: true })],
  crate: () => [P2.fromDrawing((g) => D.rect(g, -0.5, 0, 1, 0.9, 0.03), { w: 1.1, h: 1, name: 'crate' }).map(([x, y]) => [x * 1.3, y * 1.3]), EX.paintWood({ wood: '#9a7a58' }, { planks: 3 })],
  woodpile: () => [P2.fromDrawing((g) => { for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) D.ell(g, -0.48 + i * 0.32 + row * 0.16, 0.15 + row * 0.27, 0.16, 0.15); }, { w: 1.3, h: 0.9, name: 'woodpile' }).map(([x, y]) => [x * 2, y * 2]),
    (P) => { P.gradient('#8a6a4c', '#6a4e38', 0.5); P.marks('dot', { color: '#d8c49a', alpha: 0.7, size: 0.06, density: 0.5 }); P.innerShade('#2a1a10', { alpha: 0.4, blurPx: 6 }); }],
  bench: () => [EX.props.bench(1.0), EX.paintWood({ wood: '#8a6a4e' }, { planks: 2 })],
  bucket: () => [P2.fromDrawing((g) => D.poly(g, [[-0.32, 0.62], [0.32, 0.62], [0.25, 0], [-0.25, 0]]), { w: 0.7, h: 0.66, name: 'bucket' }).map(([x, y]) => [x * 1.6, y * 1.6]), EX.paintWood({ wood: '#8a6a4e' }, { planks: 4, vertical: true })],
  fence: (L) => P2.drawnPiece((g, ink) => {
    const n = Math.max(2, Math.round(L / 1.1));
    g.fillStyle = ink('#8a785c'); for (let k = 0; k < 2; k++) D.rect(g, -L / 2, 0.42 + k * 0.42, L, 0.13, 0.03);
    g.fillStyle = ink('#5e4e3e'); for (let i = 0; i <= n; i++) D.rect(g, -L / 2 + i * L / n - 0.07, 0, 0.14, 1.15 + ((i * 7) % 3) * 0.06, 0.03);
  }, { w: L + 0.3, h: 1.35, name: 'fence' }),
  hill: (k) => [P2.roughen(P2.shape.mound(rnd, { w: 20 - k * 3, h: 7 - k * 1.5, lobes: 5, depth: 0.12 }), rnd), plain(P2.shade('#8f9a80', -0.1 + k * 0.08), 'tick')],
};
const SWAY = new Set(['sedge', 'fern', 'bush', 'reeds', 'flowers']);
const SOLID = new Set(['rock', 'bush', 'barrel', 'crate', 'woodpile']);
const keepOut = [], mark = (x, z, r) => keepOut.push([x, z, r]);
const free = (x, z, m = 0) => !inRiver(x, z) && roadDist(x, z) > 1.9 + m && keepOut.every(([hx, hz, r]) => Math.hypot(x - hx, z - hz) > r + m);
// 镜头这一侧（南边走动范围以外）的东西矮到挡不住走到边上的人；走动范围里面的填充不高过人大半个身子
const TAN = Math.tan(PITCH * Math.PI / 180);
const lowSouth = (pts, s, x, z) => { const h = P2.bbox(pts).h; if (z > WALK.z1) return Math.min(s, (TAN * (z - WALK.z1) + 0.4) / h); return x > WALK.x0 && x < WALK.x1 && z > -15 ? Math.min(s, 2.2 / h) : s; };
const BACK_TO_FRONT = ['bush', 'reeds', 'woodpile', 'barrel', 'crate', 'rock', 'bench', 'bucket', 'sedge', 'fern', 'flowers', 'pebbles', 'mushroom'];
function group(x, z, kinds, size = 1) {
  const rank = (k) => { const i = BACK_TO_FRONT.indexOf(k); return i < 0 ? 99 : i; };
  kinds = kinds.slice().sort((a, b) => rank(a) - rank(b));
  clusterLayout(x, z, { n: kinds.length, size: size * 5, seed: Math.round(x * 13 + z * 7) & 1023 }).forEach((c, i) => {
    if (!free(c.x, c.z, 0.2)) return;
    const [pts, paint] = K[kinds[i]](), want = c.scale * size, s = lowSouth(pts, want, c.x, c.z);
    if (s < want * 0.5) return;
    popup(pts, paint, { x: c.x, z: c.z, yaw: c.yaw, scale: s, sway: SWAY.has(kinds[i]) ? 0.6 : 0, solid: SOLID.has(kinds[i]) && c.z > -15 ? 0.7 * s : 0 });
  });
}
const along = ([ax, az], [bx, bz]) => { let yaw = Math.atan2(-(bz - az), bx - ax); if (Math.cos(yaw) < 0) yaw += Math.PI; return { x: (ax + bx) / 2, z: (az + bz) / 2, yaw, len: Math.hypot(bx - ax, bz - az) }; };

// ---- 房子：灰泥墙、木架、窗、门；屋顶石板瓦或茅草 --------------------------------------------------------------
function paintPlaster(P, { door = 0.5, doorW = 0.18, windows = [], timber = true, wall = C.plaster, glass = '#55606c', base = '#8e8676' } = {}) {
  const { box } = P;
  P.gradient(P2.shade(wall, 0.08), P2.shade(wall, -0.1), 0.5); P.felt(0.9);
  P.layer((g) => g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h * 0.12), base, { lip: 0.5 });              // 墙脚
  if (timber) P.layer((g) => {                                                                                     // 木架
    const t = box.w * 0.035; g.fillRect(box.x0 - 1, box.y1 - t * 1.2, box.w + 2, t * 1.2); g.fillRect(box.x0 - 1, box.y0 + box.h * 0.5, box.w + 2, t);
    for (const u of [0, 0.25, 0.75, 1]) g.fillRect(box.x0 + box.w * u - t / 2, box.y0, t, box.h);
    g.save(); g.beginPath(); g.rect(box.x0, box.y0 + box.h * 0.5, box.w, box.h * 0.5); g.clip(); g.lineWidth = t * 0.8; g.strokeStyle = g.fillStyle;
    for (const [a, b] of [[0, 0.25], [0.75, 1]]) { g.beginPath(); g.moveTo(box.x0 + box.w * a, box.y0 + box.h * 0.5); g.lineTo(box.x0 + box.w * b, box.y1); g.stroke(); }
    g.restore();
  }, C.timber, { lip: 0.6 });
  for (const [u, v, ww = 0.13, hh = 0.2] of windows) P.layer((g) => {
    const w = box.w * ww, h = box.h * hh, x = box.x0 + box.w * u, y = box.y0 + box.h * v;
    g.fillStyle = '#4a3a2e'; g.fillRect(x - w * 0.62, y - h * 0.6, w * 1.24, h * 1.2);
    g.fillStyle = glass; g.fillRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle = 'rgba(236,236,226,0.5)'; g.fillRect(x - w * 0.38, y - h * 0.38, w * 0.18, h * 0.6);
    g.fillStyle = '#4a3a2e'; g.fillRect(x - w * 0.04, y - h / 2, w * 0.08, h); g.fillRect(x - w / 2, y - h * 0.04, w, h * 0.08);
    g.fillStyle = '#8a6a4e'; g.fillRect(x - w * 0.7, y - h * 0.72, w * 1.4, h * 0.12);
  }, glass, { lip: 0.7 });
  if (door != null) P.layer((g) => {
    const w = box.w * doorW, h = box.h * 0.6, x = box.x0 + box.w * door;
    g.fillStyle = '#5a4030'; g.beginPath(); g.moveTo(x - w / 2, box.y0); g.lineTo(x - w / 2, box.y0 + h * 0.8); g.quadraticCurveTo(x, box.y0 + h * 1.08, x + w / 2, box.y0 + h * 0.8); g.lineTo(x + w / 2, box.y0); g.closePath(); g.fill();
    g.fillStyle = '#7a5a40'; for (let i = 1; i < 4; i++) g.fillRect(x - w / 2 + w * i / 4 - w * 0.02, box.y0, w * 0.04, h * 0.84);
  }, '#5a4030', { lip: 0.6 });
  P.innerShade(P2.shade(wall, -0.6), { alpha: 0.3, blurPx: 10 });
}
const paintStone = (P, o = {}) => { paintPlaster(P, { ...o, timber: false, wall: C.stone, base: '#7e7a6e' }); P.marks('brick', { color: P2.shade(C.stone, -0.4), alpha: 0.3, size: 0.12 }); };
const paintSlate = (P) => {
  const { box } = P;
  P.gradient(P2.shade(C.slate, 0.1), P2.shade(C.slate, -0.14), 0.4); P.felt(0.6);
  for (let k = 0; k < 5; k++) P.layer((g) => { const y = box.y0 + box.h * k / 5; for (let i = 0; i < 12; i++) { const x = box.x0 + box.w * (i + (k % 2) * 0.5) / 12; g.beginPath(); g.roundRect(x, y - 1, box.w / 12 - 1.5, box.h * 0.22, [0, 0, 6, 6]); g.fill(); } }, P2.shade(C.slate, -0.04 + k * 0.035), { lip: 0.7, shadow: 0.5 });
  P.innerShade(P2.shade(C.slate, -0.6), { alpha: 0.32, blurPx: 10 });
};
const paintThatch = (P) => {
  const { box } = P;
  P.gradient(P2.shade(C.thatch, 0.08), P2.shade(C.thatch, -0.16), 0.4); P.felt(0.8);
  for (let k = 0; k < 4; k++) P.layer((g) => g.fillRect(box.x0 - 1, box.y0 + box.h * k / 4 - 1, box.w + 2, box.h * 0.2), P2.shade(C.thatch, -0.05 + k * 0.05), { lip: 0.8, shadow: 0.5 });
  P.marks('hatch', { color: P2.shade(C.thatch, -0.4), alpha: 0.45, size: 0.05, angle: 1.45 });
  P.innerShade(P2.shade(C.thatch, -0.6), { alpha: 0.35, blurPx: 10 });
};
const paintTiles = (P) => { const c = '#9a5a46'; P.gradient(P2.shade(c, 0.1), P2.shade(c, -0.14), 0.4); P.felt(0.6);
  for (let k = 0; k < 4; k++) P.layer((g) => g.fillRect(P.box.x0 - 1, P.box.y0 + P.box.h * k / 4 - 1, P.box.w + 2, P.box.h * 0.18), P2.shade(c, -0.04 + k * 0.04), { lip: 0.7, shadow: 0.45 });
  P.marks('tick', { color: P2.shade(c, -0.35), alpha: 0.4, size: 0.05, angle: 1.57 }); P.innerShade(P2.shade(c, -0.6), { alpha: 0.3, blurPx: 10 }); };
function house(b, paints, yaw = 0, seed = 1) {
  const node = boxFold({ w: b.w, d: b.d, wallH: b.wallH, roofH: b.roofH, paper: H.paper, seed, print: H.cardOpts(b.x, b.z), paints });
  const h = popup(null, null, { node, height: b.wallH + b.roofH, x: b.x, z: b.z, yaw });
  wallRect(b); mark(b.x, b.z, Math.max(b.w, b.d) * 0.6 + 0.6);
  return h;
}
const LM = {
  // 礼拜堂背后的钟架：一张高卡，露出屋顶上面的那截
  bell: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink(C.stone); D.poly(g, [[-0.9, 0], [0.9, 0], [0.8, 8.2], [0, 9.4], [-0.8, 8.2]]);
    g.fillStyle = ink('#4a4a52'); D.rect(g, -0.45, 6.6, 0.9, 1.2, 0.4);
    g.fillStyle = ink('#c89a3a'); D.poly(g, [[-0.28, 6.8], [0.28, 6.8], [0.2, 7.5], [-0.2, 7.5]]); D.ell(g, 0, 6.74, 0.08, 0.08);
    g.fillStyle = ink(C.slate); D.poly(g, [[-1.05, 8.1], [1.05, 8.1], [0, 9.6]]);
    g.fillStyle = ink('#e8e0c8', 'print'); D.rect(g, -0.03, 9.6, 0.06, 0.6); D.rect(g, -0.22, 9.95, 0.44, 0.06);
  }, { w: 2.2, h: 10.3, name: 'bell tower' }),
  chimney: () => P2.drawnPiece((g, ink) => { g.fillStyle = ink(C.brick); D.rect(g, -0.5, 0, 1.0, 7.4, 0.04); g.fillStyle = ink('#3a3030'); D.rect(g, -0.6, 7.2, 1.2, 0.35, 0.05);
    g.fillStyle = ink(P2.shade(C.brick, -0.25), 'print'); for (let k = 0; k < 16; k++) D.rect(g, -0.5 + ((k % 2) * 0.25), 3.2 + k * 0.25, 0.5, 0.04); }, { w: 1.3, h: 7.7, name: 'chimney' }),
  // 客栈的招牌：一根杆子挑出一块木牌，牌上三只黑鸦
  crows: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#4e4236'); D.rect(g, -0.1, 0, 0.2, 3.6, 0.03); D.rect(g, -0.1, 3.4, 1.5, 0.14);
    g.fillStyle = ink('#c9a86a'); D.rect(g, 0.15, 2.0, 1.25, 1.2, 0.08);
    g.fillStyle = ink('#2a2428', 'print'); for (const [x, y, s] of [[0.42, 2.72, 1], [0.78, 2.5, 0.9], [1.12, 2.78, 1]]) { D.ell(g, x, y, 0.13 * s, 0.09 * s); D.ell(g, x + 0.1 * s, y + 0.08 * s, 0.06 * s, 0.06 * s); D.poly(g, [[x - 0.1 * s, y], [x - 0.26 * s, y - 0.06 * s], [x - 0.08 * s, y - 0.06 * s]]); }
    g.fillStyle = ink('#e0a030', 'print'); D.rect(g, 0.25, 2.12, 1.05, 0.06);
  }, { w: 1.7, h: 3.7, name: 'inn sign' }),
  anvil: () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#6a5a48'); D.rect(g, -0.35, 0, 0.7, 0.55, 0.05); g.fillStyle = ink('#3a3a42'); D.poly(g, [[-0.62, 0.55], [0.5, 0.55], [0.75, 0.8], [0.4, 0.92], [-0.62, 0.92]]); g.fillStyle = ink('#8a8a96', 'print'); D.rect(g, -0.58, 0.86, 1.1, 0.04); }, { w: 1.5, h: 1, name: 'anvil' }),
  furnace: () => P2.drawnPiece((g, ink) => { g.fillStyle = ink(C.brick); D.rect(g, -0.8, 0, 1.6, 1.6, 0.3); g.fillStyle = ink('#3a2a24'); D.rect(g, -0.42, 0.25, 0.84, 0.7, 0.3); g.fillStyle = ink('#f0a030'); D.ell(g, 0, 0.52, 0.3, 0.2); g.fillStyle = ink('#ffd878', 'print'); D.ell(g, 0, 0.5, 0.14, 0.09); }, { w: 1.7, h: 1.7, name: 'furnace' }),
  well: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#5e4e3e'); D.rect(g, -1.2, 0.6, 0.16, 2.4); D.rect(g, 1.04, 0.6, 0.16, 2.4);
    g.fillStyle = ink(C.thatch); D.poly(g, [[-1.6, 2.9], [1.6, 2.9], [0, 3.8]]);
    g.fillStyle = ink('#9a978a'); D.rect(g, -1.25, 0, 2.5, 1.0, 0.15);
    g.fillStyle = ink('#7e7a6e', 'print'); for (let i = 0; i < 5; i++) D.rect(g, -1.25 + i * 0.5, 0.48, 0.04, 0.5); D.rect(g, -1.25, 0.46, 2.5, 0.04);
    g.fillStyle = ink('#4e4236'); D.rect(g, -1.1, 2.3, 2.2, 0.1); g.fillStyle = ink('#8a6a4e'); D.rect(g, -0.2, 1.4, 0.4, 0.45, 0.05);
    g.fillStyle = ink('#c8b88e', 'print'); D.rect(g, -0.015, 1.85, 0.03, 0.45);
  }, { w: 3.3, h: 3.9, name: 'well' }),
  sign: (dir) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#4e4236'); D.rect(g, -0.09, 0, 0.18, 2.5, 0.03);
    g.fillStyle = ink('#c2ad80'); D.poly(g, [[0.04 * dir, 2.25], [0.9 * dir, 2.25], [1.12 * dir, 2.05], [0.9 * dir, 1.85], [0.04 * dir, 1.85]]);
    g.fillStyle = ink('#8a5a36', 'print'); D.rect(g, dir > 0 ? 0.2 : -0.75, 2.03, 0.55, 0.05);
  }, { w: 2.4, h: 2.6, name: 'signpost' }),
  stall: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#5e4e3e'); D.rect(g, -1.5, 0, 0.12, 2.5); D.rect(g, 1.38, 0, 0.12, 2.5);
    g.fillStyle = ink('#8a6a4e'); D.rect(g, -1.5, 0.7, 3, 0.5, 0.04);
    g.fillStyle = ink('#c0603e'); D.poly(g, [[-1.75, 2.4], [1.75, 2.4], [1.55, 2.95], [-1.55, 2.95]]);
    g.fillStyle = ink('#efe2c4', 'print'); for (let i = 0; i < 6; i++) D.rect(g, -1.7 + i * 0.6, 2.42, 0.3, 0.5);
    g.fillStyle = ink('#d8a325', 'print'); for (let i = 0; i < 5; i++) D.ell(g, -1.1 + i * 0.55, 1.32, 0.18, 0.13);
  }, { w: 3.6, h: 3, name: 'stall' }),
  rope: () => P2.drawnPiece((g, ink) => {
    const L = ROPE.x1 - ROPE.x0;
    g.fillStyle = ink('#5e4e3e'); D.rect(g, -L / 2, 0, 0.2, 1.7, 0.04); D.rect(g, L / 2 - 0.2, 0, 0.2, 1.7, 0.04); D.rect(g, -0.1, 0, 0.2, 1.5, 0.04);
    g.fillStyle = ink('#c8b88e'); g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, x = -L / 2 + L * t, y = 1.45 - 0.35 * Math.sin(Math.PI * ((t * 2) % 1)); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    for (let i = 40; i >= 0; i--) { const t = i / 40, x = -L / 2 + L * t, y = 1.33 - 0.35 * Math.sin(Math.PI * ((t * 2) % 1)); g.lineTo(x, y); } g.closePath(); g.fill();
    g.fillStyle = ink('#c8452e'); for (const u of [-0.3, 0.25]) D.poly(g, [[L * u - 0.2, 1.2], [L * u + 0.2, 1.2], [L * u, 0.85]]);
  }, { w: ROPE.x1 - ROPE.x0 + 0.3, h: 1.8, name: 'rope' }),
  table: () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#7a5a40'); D.rect(g, -0.8, 0.8, 1.6, 0.12, 0.03); D.rect(g, -0.7, 0, 0.1, 0.82); D.rect(g, 0.6, 0, 0.1, 0.82);
    g.fillStyle = ink('#d8cfbb'); D.rect(g, -0.5, 0.92, 0.22, 0.26, 0.04); D.rect(g, 0.25, 0.92, 0.22, 0.26, 0.04); }, { w: 1.8, h: 1.2, name: 'table' }),
  bed: () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#6a4e38'); D.rect(g, -1.2, 0, 0.14, 1.1); D.rect(g, -1.2, 0.25, 2.4, 0.3); g.fillStyle = ink('#b0406a'); D.rect(g, -1.0, 0.5, 2.2, 0.3, 0.1); g.fillStyle = ink('#efe2c4', 'print'); for (let i = 0; i < 5; i++) D.ell(g, -0.7 + i * 0.42, 0.65, 0.08, 0.06); }, { w: 2.5, h: 1.2, name: 'bed' }),
  backWall: (w) => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#cfc4ae'); D.rect(g, -w / 2, 0, w, 2.9); g.fillStyle = ink(C.timber); D.rect(g, -w / 2, 2.7, w, 0.2); D.rect(g, -w / 2, 0, 0.18, 2.9); D.rect(g, w / 2 - 0.18, 0, 0.18, 2.9);
    g.fillStyle = ink('#55606c'); D.rect(g, -1.6, 1.3, 0.8, 0.8); g.fillStyle = ink('#8a6a4e', 'print'); D.rect(g, -1.62, 1.68, 0.84, 0.05); D.rect(g, 1.0, 1.6, 1.2, 0.08);
    g.fillStyle = ink('#c8b88e', 'print'); for (let i = 0; i < 3; i++) D.rect(g, 1.1 + i * 0.36, 1.68, 0.2, 0.3, 0.05); }, { w: w + 0.2, h: 3, name: 'back wall' }),
  stub: (w) => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#cfc4ae'); D.rect(g, -w / 2, 0, w, 0.9); g.fillStyle = ink(C.timber); D.rect(g, -w / 2, 0.75, w, 0.15); }, { w: w + 0.1, h: 0.95, name: 'wall stub' }),
};

// ---- 人物：正脸的大头纸偶，一身饱和的颜色，粗墨线勾边，脚下一块奶油色底座 -----------------------------------------
const SKIN = '#f0d2b0';
const keyed = ([pts, paint], width = 3.2) => [pts, (P) => { paint(P); P.outline(C.key, { widthPx: width, misregPx: [0, 0], alpha: 0.92 }); }];
function figure(s) {
  const k = s.kid ? 0.78 : 1, legTop = 0.5 * k, bodyTop = 1.2 * k, hr = s.kid ? 0.3 : 0.31, headY = bodyTop + hr * 0.95;
  const skin = s.skin ?? SKIN, hem = s.robe ? 0.12 : legTop - 0.08, bw = (s.wide ? 0.46 : 0.38) + (s.robe ? 0.08 : 0);
  return keyed(P2.drawnPiece((g, ink) => {
    // 道具在身后的部分（长杆）
    if (s.prop === 'rod') { g.fillStyle = ink('#6a5038'); D.poly(g, [[0.42, 0.5], [0.48, 0.5], [0.95, bodyTop + 1.0], [0.9, bodyTop + 1.02]]); }
    if (s.prop === 'staff') { g.fillStyle = ink('#6a5038'); D.rect(g, -0.6, 0, 0.08, bodyTop + 0.45, 0.03); }
    // 腿和鞋
    g.fillStyle = ink(s.legs ?? '#4a4450'); D.rect(g, -0.2, 0.08, 0.15, legTop, 0.04); D.rect(g, 0.05, 0.08, 0.15, legTop, 0.04);
    g.fillStyle = ink(s.shoes ?? '#2e2622'); D.rect(g, -0.25, 0, 0.22, 0.13, 0.06); D.rect(g, 0.03, 0, 0.22, 0.13, 0.06);
    // 胳膊（在身子后面一层）
    g.fillStyle = ink(P2.shade(s.body, -0.12)); D.rect(g, -bw - 0.06, legTop + 0.2, 0.16, bodyTop - legTop - 0.25, 0.07); D.rect(g, bw - 0.1, legTop + 0.2, 0.16, bodyTop - legTop - 0.25, 0.07);
    g.fillStyle = ink(skin); D.ell(g, -bw + 0.02, legTop + 0.2, 0.09, 0.08); D.ell(g, bw - 0.02, legTop + 0.2, 0.09, 0.08);
    // 身子：外衣或长袍
    g.fillStyle = ink(s.body); D.poly(g, [[-bw, hem], [bw, hem], [0.3 * k + 0.02, bodyTop], [-0.3 * k - 0.02, bodyTop]]);
    if (s.trim) { g.fillStyle = ink(s.trim, 'print'); D.rect(g, -bw + 0.02, hem + 0.02, bw * 2 - 0.04, 0.07); D.rect(g, -0.03, hem + 0.1, 0.06, bodyTop - hem - 0.2); }
    if (s.belt) { g.fillStyle = ink(s.belt, 'print'); D.rect(g, -bw * 0.88, legTop + 0.18, bw * 1.76, 0.07); }
    if (s.apron) { g.fillStyle = ink(s.apron); D.poly(g, [[-0.26, hem + 0.04], [0.26, hem + 0.04], [0.22, bodyTop - 0.2], [-0.22, bodyTop - 0.2]]); g.fillStyle = ink(P2.shade(s.apron, -0.2), 'print'); D.rect(g, -0.2, hem + 0.22, 0.4, 0.04); }
    if (s.dots) { g.fillStyle = ink(s.dots, 'print'); for (let i = 0; i < 7; i++) D.ell(g, -bw * 0.6 + (i % 3) * bw * 0.6, hem + 0.15 + Math.floor(i / 3) * 0.2, 0.035, 0.035); }
    if (s.collar) { g.fillStyle = ink(s.collar); D.poly(g, [[-0.17, bodyTop + 0.02], [0.17, bodyTop + 0.02], [0, bodyTop - 0.16]]); }
    if (s.scarf) { g.fillStyle = ink(s.scarf); D.rect(g, -0.25, bodyTop - 0.1, 0.5, 0.15, 0.06); D.poly(g, [[0.08, bodyTop - 0.06], [0.2, bodyTop - 0.06], [0.24, bodyTop - 0.42], [0.12, bodyTop - 0.4]]); }
    // 头：后面的头发、脸、刘海
    if (s.hair && s.long) { g.fillStyle = ink(s.hair); D.poly(g, [[-hr * 1.02, headY + 0.05], [hr * 1.02, headY + 0.05], [hr * 0.95, headY - hr * 1.25], [-hr * 0.95, headY - hr * 1.25]]); }
    g.fillStyle = ink(skin); D.ell(g, 0, headY, hr, hr * 1.04);
    if (s.beard) { g.fillStyle = ink(s.beard); D.poly(g, [[-hr * 0.9, headY - 0.05], [hr * 0.9, headY - 0.05], [hr * 0.5, headY - hr * 1.2], [0, headY - hr * 1.38], [-hr * 0.5, headY - hr * 1.2]]); }
    if (s.hair) { g.fillStyle = ink(s.hair); D.poly(g, [[-hr * 1.04, headY + 0.02], [-hr * 0.9, headY + hr * 0.7], [0, headY + hr * 1.08], [hr * 0.9, headY + hr * 0.7], [hr * 1.04, headY + 0.02], [hr * 0.6, headY + hr * 0.52], [-hr * 0.5, headY + hr * 0.55]]); }
    if (s.bun) { g.fillStyle = ink(s.hair ?? '#3a2a22'); D.ell(g, 0, headY + hr * 1.12, hr * 0.42, hr * 0.32); }
    // 脸：两只黑眼睛、两团红脸蛋、小嘴；不高兴的人眉毛压下来
    g.fillStyle = ink('#221612', 'print'); D.ell(g, -hr * 0.36, headY - 0.02, 0.04, 0.05); D.ell(g, hr * 0.36, headY - 0.02, 0.04, 0.05);
    if (s.brow) { D.poly(g, [[-hr * 0.55, headY + 0.1], [-hr * 0.15, headY + 0.06], [-hr * 0.15, headY + 0.09], [-hr * 0.55, headY + 0.14]]); D.poly(g, [[hr * 0.55, headY + 0.1], [hr * 0.15, headY + 0.06], [hr * 0.15, headY + 0.09], [hr * 0.55, headY + 0.14]]); }
    g.fillStyle = ink('#e08a78', 'print'); D.ell(g, -hr * 0.62, headY - 0.12, 0.06, 0.04); D.ell(g, hr * 0.62, headY - 0.12, 0.06, 0.04);
    if (!s.beard) { g.fillStyle = ink('#8a3a2a', 'print'); D.rect(g, -0.05, headY - 0.18, 0.1, 0.025, 0.012); }
    // 帽子
    const hc = s.hatColor;
    if (s.hat === 'straw') { g.fillStyle = ink(hc ?? '#d8be78'); D.ell(g, 0, headY + hr * 0.62, hr * 1.75, hr * 0.26); D.ell(g, 0, headY + hr * 0.95, hr * 0.85, hr * 0.42); g.fillStyle = ink('#a8452e', 'print'); D.rect(g, -hr * 0.82, headY + hr * 0.72, hr * 1.64, 0.05); }
    if (s.hat === 'cap') { g.fillStyle = ink(hc ?? '#3b5ca8'); D.ell(g, 0, headY + hr * 0.72, hr * 1.02, hr * 0.5); D.rect(g, -hr * 1.1, headY + hr * 0.5, hr * 2.2, 0.08, 0.04); }
    if (s.hat === 'sou') { g.fillStyle = ink(hc ?? '#c8941e'); D.poly(g, [[-hr * 1.5, headY + hr * 0.42], [hr * 1.5, headY + hr * 0.42], [hr * 0.9, headY + hr * 0.75], [hr * 0.6, headY + hr * 1.25], [-hr * 0.6, headY + hr * 1.25], [-hr * 0.9, headY + hr * 0.75]]); }
    if (s.hat === 'kerchief') { g.fillStyle = ink(hc ?? '#c8452e'); D.poly(g, [[-hr * 1.1, headY + hr * 0.2], [hr * 1.1, headY + hr * 0.2], [hr * 0.8, headY + hr * 0.9], [0, headY + hr * 1.12], [-hr * 0.8, headY + hr * 0.9]]); g.fillStyle = ink('#efe2c4', 'print'); for (let i = 0; i < 4; i++) D.ell(g, -hr * 0.6 + i * hr * 0.4, headY + hr * 0.6, 0.03, 0.03); }
    if (s.hat === 'hood') { g.fillStyle = ink(hc ?? s.body); D.poly(g, [[-hr * 1.18, headY - hr * 0.6], [-hr * 1.15, headY + hr * 0.5], [-hr * 0.6, headY + hr * 1.12], [hr * 0.6, headY + hr * 1.12], [hr * 1.15, headY + hr * 0.5], [hr * 1.18, headY - hr * 0.6], [hr * 0.9, headY - hr * 0.62], [hr * 0.88, headY + hr * 0.4], [-hr * 0.88, headY + hr * 0.4], [-hr * 0.9, headY - hr * 0.62]]); }
    // 拿在手里的
    if (s.prop === 'ledger') { g.fillStyle = ink('#2f6a74'); D.rect(g, bw - 0.18, legTop + 0.12, 0.3, 0.38, 0.03); g.fillStyle = ink('#efe2c4', 'print'); D.rect(g, bw - 0.14, legTop + 0.42, 0.22, 0.04); }
    if (s.prop === 'hammer') { g.fillStyle = ink('#6a5038'); D.rect(g, bw + 0.02, legTop + 0.12, 0.07, 0.5); g.fillStyle = ink('#3a3a42'); D.rect(g, bw - 0.08, legTop + 0.56, 0.28, 0.14, 0.03); }
    if (s.prop === 'bucket') { g.fillStyle = ink('#8a6a4e'); D.poly(g, [[bw - 0.18, legTop - 0.25], [bw + 0.26, legTop - 0.25], [bw + 0.2, legTop + 0.12], [bw - 0.12, legTop + 0.12]]); g.fillStyle = ink('#5a7a9a', 'print'); D.rect(g, bw - 0.12, legTop + 0.06, 0.32, 0.05); }
    if (s.prop === 'mug') { g.fillStyle = ink('#d8cfbb'); D.rect(g, bw - 0.12, legTop + 0.12, 0.2, 0.24, 0.04); g.fillStyle = ink('#e0a030', 'print'); D.rect(g, bw - 0.1, legTop + 0.3, 0.16, 0.05); }
    if (s.prop === 'basket') { g.fillStyle = ink('#b08a50'); D.ell(g, -bw + 0.02, legTop + 0.0, 0.26, 0.18); g.fillStyle = ink('#7a5a30', 'print'); D.rect(g, -bw - 0.2, legTop + 0.02, 0.44, 0.04); }
    if (s.prop === 'book') { g.fillStyle = ink('#2a2428'); D.rect(g, -0.2, legTop + 0.25, 0.4, 0.3, 0.03); g.fillStyle = ink('#c89a3a', 'print'); D.rect(g, -0.03, legTop + 0.3, 0.06, 0.2); }
  }, { w: 1.7, h: headY + hr * 1.6 + (s.prop === 'rod' ? 0.6 : 0), res: 110, name: s.name ?? 'figure' }));
}
// 每个人的样子：颜色互相拉开，也都比背景饱和
const LOOKS = {
  'char:grimm': { body: '#d8a325', trim: '#7a5a20', hat: 'sou', hatColor: '#c8941e', beard: '#7a6a5a', legs: '#3e4a5a', wide: true, brow: true },
  'char:alma': { body: '#5a4a44', apron: '#a8774a', hat: 'kerchief', hatColor: '#c8452e', hair: '#3a2420', prop: 'hammer', legs: '#3a3438' },
  'char:woman': { body: '#3b5ca8', robe: true, trim: '#e8d8a8', hair: '#2a2024', long: true, scarf: '#e8d8a8' },
  'char:tidy': { body: '#e8b830', robe: true, kid: true, scarf: '#c8452e', hair: '#5a3424', bun: true, dots: '#efe2c4' },
  'char:marta': { body: '#3e8a5a', robe: true, apron: '#efe2c4', hair: '#8a4a2a', bun: true, prop: 'mug' },
  'char:se': { body: '#4a6aa0', hat: 'straw', legs: '#6a5a48', beard: '#d8d4c8', prop: 'rod' },
  'char:laoke': { body: '#7a3a6a', trim: '#d8b860', hair: '#8a8a8a', beard: '#9a9a9a', prop: 'mug', wide: true },
  'char:huangliu': { body: '#d77a2a', belt: '#5a3a20', hat: 'cap', hatColor: '#5a3a20', legs: '#4a4038', brow: true },
  'char:liu_shen': { body: '#b0406a', robe: true, apron: '#d8cfbb', hair: '#4a3a3a', bun: true, prop: 'basket' },
  'char:peer': { body: '#2f7d84', trim: '#efe2c4', hair: '#c89a50', prop: 'ledger', legs: '#3a3a48' },
  'char:bran': { body: '#2a2830', robe: true, collar: '#f4f0e4', hair: '#7a6a60', prop: 'book' },
  'char:lian': { body: '#e07a8a', robe: true, hair: '#2a2024', long: true, prop: 'bucket', apron: '#efe2c4' },
  'char:old_zhou': { body: '#7a5a3e', hat: 'cap', hatColor: '#3b5ca8', beard: '#cfc8b8', legs: '#4a4038', prop: 'staff' },
};
const GENERIC = ['#8a4a8a', '#3a7a6a', '#b0603a', '#5a6aa0', '#9a8a3a', '#a04a4a'];
const lookFor = (id) => LOOKS[id] ?? { body: GENERIC[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % GENERIC.length], hair: '#3a2a24', hat: id.length % 2 ? 'cap' : null, hatColor: '#5a4a3a' };
// 东西：一张小卡，墨线细一点
const THINGS = {
  'item:notice': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#9a978a'); D.poly(g, [[-0.6, 0], [0.6, 0], [0.5, 1.5], [0, 1.75], [-0.5, 1.5]]); g.fillStyle = ink('#efe2c4'); D.rect(g, -0.36, 0.55, 0.72, 0.8, 0.02); g.fillStyle = ink('#6c6258', 'print'); for (let i = 0; i < 5; i++) D.rect(g, -0.28, 1.2 - i * 0.13, 0.5 - (i % 2) * 0.12, 0.035); g.fillStyle = ink('#c8452e', 'print'); D.ell(g, 0.2, 0.68, 0.07, 0.07); }, { w: 1.3, h: 1.8, name: 'notice' }),
  'item:oar': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#a8845a'); D.poly(g, [[-1.3, 0.1], [0.6, 0.18], [0.6, 0.26], [-1.3, 0.22]]); D.poly(g, [[0.55, 0.06], [1.35, 0], [1.4, 0.44], [0.55, 0.38]]); g.fillStyle = ink('#3a2a20', 'print'); D.poly(g, [[0.9, 0.06], [1.0, 0.36], [1.04, 0.34], [0.95, 0.05]]); }, { w: 2.8, h: 0.5, name: 'oar' }),
  'item:boat': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#6a4e38'); D.poly(g, [[-2.2, 0.9], [2.4, 0.9], [1.9, 0.1], [-1.8, 0.1]]); g.fillStyle = ink('#8a6a4e'); D.rect(g, -2.1, 0.75, 4.4, 0.18, 0.04); g.fillStyle = ink('#c8452e', 'print'); D.rect(g, -1.6, 0.42, 3.4, 0.08); g.fillStyle = ink('#5e4e3e'); D.rect(g, 1.5, 0.9, 0.12, 1.4); }, { w: 4.8, h: 2.4, name: 'boat' }),
  'item:letter_half': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#6a5a48'); D.rect(g, -0.4, 0, 0.8, 0.7, 0.04); g.fillStyle = ink('#efe2c4'); D.poly(g, [[-0.3, 0.72], [0.28, 0.72], [0.3, 1.12], [0.12, 1.02], [0.02, 1.16], [-0.12, 1.04], [-0.3, 1.1]]); g.fillStyle = ink('#3a2a20', 'print'); D.rect(g, -0.22, 0.86, 0.4, 0.03); D.rect(g, -0.22, 0.95, 0.3, 0.03); }, { w: 0.9, h: 1.2, name: 'letter' }),
  'item:ash_heap': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#7a7670'); D.ell(g, 0, 0.2, 0.9, 0.32); D.ell(g, 0.1, 0.38, 0.55, 0.28); g.fillStyle = ink('#c8452e', 'print'); D.ell(g, 0.2, 0.42, 0.06, 0.04); D.ell(g, -0.3, 0.26, 0.05, 0.03); g.fillStyle = ink('#4a4642', 'print'); D.ell(g, -0.1, 0.5, 0.18, 0.06); }, { w: 1.9, h: 0.8, name: 'ash' }),
  'item:door': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#6a4e38'); D.rect(g, -0.62, 0, 1.24, 2.3, 0.06); g.fillStyle = ink('#8a6a4e'); for (let i = 0; i < 3; i++) D.rect(g, -0.6 + i * 0.41, 0.02, 0.38, 2.24, 0.03);
    g.fillStyle = ink('#c8b88e'); D.poly(g, [[-0.8, 1.6], [0.8, 0.9], [0.8, 1.1], [-0.8, 1.8]]); D.poly(g, [[-0.8, 0.5], [0.8, 0.65], [0.8, 0.85], [-0.8, 0.7]]);
    g.fillStyle = ink('#2a2428', 'print'); for (const [x, y] of [[-0.66, 1.7], [0.66, 1.0], [-0.66, 0.6], [0.66, 0.76]]) D.ell(g, x, y, 0.05, 0.05); }, { w: 1.7, h: 2.4, name: 'door' }),
  'item:mothers_bundle': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#3b5ca8'); D.ell(g, 0, 0.32, 0.5, 0.34); D.poly(g, [[-0.16, 0.6], [0, 0.88], [0.16, 0.6]]); g.fillStyle = ink('#efe2c4', 'print'); for (let i = 0; i < 6; i++) D.ell(g, -0.3 + (i % 3) * 0.3, 0.2 + Math.floor(i / 3) * 0.24, 0.04, 0.04); }, { w: 1.1, h: 0.9, name: 'bundle' }),
  'item:old_zhou_cart': () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#8a6a4e'); D.rect(g, -1.6, 0.6, 3.2, 0.9, 0.05); g.fillStyle = ink('#c8b078'); D.ell(g, -0.6, 1.6, 0.6, 0.34); D.ell(g, 0.5, 1.62, 0.65, 0.36); g.fillStyle = ink('#4e4236'); D.ell(g, -0.9, 0.55, 0.55, 0.55); D.ell(g, 0.9, 0.55, 0.55, 0.55); D.rect(g, 1.5, 0.9, 1.0, 0.1);
    g.fillStyle = ink('#8a7a60', 'print'); D.ell(g, -0.9, 0.55, 0.12, 0.12); D.ell(g, 0.9, 0.55, 0.12, 0.12); g.fillStyle = ink('#6a5038', 'print'); D.rect(g, -1.6, 1.0, 3.2, 0.05); }, { w: 4.2, h: 2.1, name: 'cart' }),
};
const thingFor = (id) => keyed((THINGS[id] ?? (() => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#b08a50'); D.rect(g, -0.4, 0, 0.8, 0.6, 0.06); g.fillStyle = ink('#7a5a30', 'print'); D.rect(g, -0.4, 0.28, 0.8, 0.05); D.rect(g, -0.03, 0, 0.06, 0.6); }, { w: 0.9, h: 0.7, name: 'thing' })))(), 2.4);
const THING_SCALE = { 'item:boat': 1.3, 'item:old_zhou_cart': 1.2, 'item:door': 1.3, 'item:oar': 1.2 };
// 底座：一块奶油色的圆纸片，墨线一圈，平放在脚下
let discSeed = 900;
function disc(r, fill, ring) {
  const pts = Array.from({ length: 32 }, (_, i) => { const a = i / 32 * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r * 0.82]; });
  const m = makeCard(pts, { paint: (P) => { P.gradient(P2.shade(fill, 0.04), P2.shade(fill, -0.06), 0.5); P.felt(0.5); P.outline(ring, { widthPx: 4, misregPx: [0, 0], alpha: 0.85 }); }, paper: H.paper, thickness: 0.03, edgeWidth: 0.03, pxPerUnit: 40, seed: discSeed++, back: false, folds: [], contact: null });
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015; return m;
}

// ---- 演员：每个人和每样东西一个铰链；换地方时先倒下，挪过去再立起来 -----------------------------------------------
// 各自的老地方（设计好的位置）；不在老地方时，在那处地方围一圈的空位里找一个
const HOME = {
  'char:tidy': ['loc:liudu_gate', -21.2, 8.1], 'item:notice': ['loc:liudu_gate', -26.2, 7.0], 'char:peer': ['loc:liudu_gate', -24.6, 8.0],
  'char:old_zhou': ['loc:liudu_gate', -20.2, 12.2], 'item:old_zhou_cart': ['loc:liudu_gate', -23.4, 13.6], 'item:mothers_bundle': ['loc:liudu_gate', -20.0, 8.9],
  'char:lian': ['loc:liudu_well', -13.9, -1.4], 'char:bran': ['loc:liudu_chapel', -18.3, -8.6], 'item:letter_half': ['loc:liudu_chapel', -22.2, -8.8],
  'char:marta': ['loc:liudu_inn', -6.2, -9.2], 'char:laoke': ['loc:liudu_inn', -1.6, -8.6], 'char:huangliu': ['loc:liudu_inn', 0.4, -7.2],
  'char:alma': ['loc:liudu_forge', 11.6, -8.4], 'char:grimm': ['loc:liudu_ferry', 25.6, -2.4], 'char:woman': ['loc:liudu_ferry', 22.2, -1.6],
  'item:oar': ['loc:liudu_ferry', 27.4, -1.4], 'item:boat': ['loc:liudu_ferry', 27.8, 1.2],
  'char:se': ['loc:liudu_shallow', 21.0, 11.0], 'char:liu_shen': ['loc:liudu_south', -5.4, 12.4], 'item:ash_heap': ['loc:liudu_south', -11.6, 12.8],
  'item:door': ['loc:liudu_south', B.liu.x, B.liu.z + B.liu.d / 2 + 0.25],
};
const ACTORS = {};
function makeActor(id) {
  if (ACTORS[id]) return ACTORS[id];
  const isChar = id.startsWith('char:');
  const [pts, paint] = isChar ? figure(lookFor(id)) : thingFor(id);
  const scale = isChar ? 1.8 : (THING_SCALE[id] ?? 1.5);
  const h = popup(pts, paint, { x: 0, z: 0, yaw: 0, scale, sway: isChar ? 0.06 : 0, order: 999, res: isChar ? 2 : 1.4, effects: 1 });
  if (id !== 'item:boat' && id !== 'item:door') h.group.add(disc(isChar ? 0.62 : 0.5, C.cream, C.ink));
  const top = P2.bbox(pts).h * scale;
  h.set(0, 0); h.reset(0); h.group.visible = false;
  return (ACTORS[id] = { id, h, isChar, x: 0, z: 0, top, at: null, yaw: 0, timer: 0 });
}
for (const id of Object.keys(HOME)) makeActor(id);
for (const id of Object.keys(LOOKS)) makeActor(id);

// ---- 摆村子 --------------------------------------------------------------------------------------------------
const HOUSE = {};
function buildWorld() {
  // 小礼拜堂：石墙、石板瓦、背后一座钟架
  { const b = B.chapel;
    house(b, { front: (P) => paintStone(P, { door: 0.5, doorW: 0.22, windows: [[0.2, 0.62, 0.12, 0.3], [0.8, 0.62, 0.12, 0.3]], glass: '#6a7a9a' }), gable: (P) => paintStone(P, { door: null, windows: [[0.5, 0.6, 0.18, 0.25]] }), roof: paintSlate }, 0, 31);
    popup(...LM.bell(), { x: b.x + 1.6, z: b.z - b.d / 2 - 0.4, scale: 1 });
    popup(...K.bench(), { x: b.x + 2.6, z: b.z + b.d / 2 + 1.6, yaw: -0.1 });
    mark(b.x, b.z + b.d / 2 + 2, 2.6); }
  // 三只鸦客栈：灰泥木架、茅草顶，门口两张桌子
  { const b = B.inn;
    house(b, { front: (P) => paintPlaster(P, { door: 0.5, doorW: 0.16, windows: [[0.2, 0.32], [0.8, 0.32], [0.2, 0.75], [0.5, 0.75], [0.8, 0.75]], glass: '#b88a4a' }), gable: (P) => paintPlaster(P, { door: null, windows: [[0.5, 0.4]] }), roof: paintThatch }, 0, 41);
    popup(...LM.crows(), { x: b.x + b.w / 2 + 0.6, z: b.z + b.d / 2 + 0.8, scale: 1.1 }); walk.solid(b.x + b.w / 2 + 0.6, b.z + b.d / 2 + 0.8, 0.3);
    for (const [x, z] of [[b.x - 2.6, b.z + b.d / 2 + 2.0], [b.x + 2.0, b.z + b.d / 2 + 2.2]]) { popup(...LM.table(), { x, z, scale: 1.2 }); walk.solid(x, z, 0.8); }
    popup(...K.barrel(), { x: b.x - b.w / 2 - 0.8, z: b.z + 1.4 }); popup(...K.barrel(), { x: b.x - b.w / 2 - 1.2, z: b.z + 2.6, }); walk.solid(b.x - b.w / 2 - 1, b.z + 2, 0.9); }
  // 铁匠铺：砖墙、红瓦，烟囱冒烟，门口铁砧和炉子
  { const b = B.forge;
    house(b, { front: (P) => paintPlaster(P, { door: 0.36, doorW: 0.28, windows: [[0.76, 0.5, 0.16, 0.22]], wall: '#c8b8a0', glass: '#c87a3a' }), gable: (P) => paintPlaster(P, { door: null, windows: [], wall: '#c8b8a0' }), roof: paintTiles }, 0, 51);
    popup(...LM.chimney(), { x: b.x + 1.8, z: b.z - b.d / 2 + 0.3, scale: 1 });
    popup(...LM.anvil(), { x: b.x - 1.4, z: b.z + b.d / 2 + 1.6, scale: 1.3 }); walk.solid(b.x - 1.4, b.z + b.d / 2 + 1.6, 0.6);
    popup(...LM.furnace(), { x: b.x - 3.9, z: b.z + 1.4, scale: 1.2 }); walk.solid(b.x - 3.9, b.z + 1.4, 0.9);
    H.lamp(b.x - 3.9, 0.8, b.z + 2.4, 1.0, 8);
    popup(...K.woodpile(), { x: b.x + b.w / 2 + 1.0, z: b.z + 1.2 }); popup(...K.bucket(), { x: b.x + 0.6, z: b.z + b.d / 2 + 1.0 }); }
  // 六婶家：门钉死了的灰泥小屋；门开了以后换成剖开的屋里
  { const b = B.liu;
    HOUSE.liu = house(b, { front: (P) => paintPlaster(P, { door: null, windows: [[0.18, 0.55, 0.14, 0.24], [0.82, 0.55, 0.14, 0.24]] }), gable: (P) => paintPlaster(P, { door: null, windows: [] }), roof: paintThatch }, 0, 61);
    walk.solids.splice(walk.solids.length - 4, 4);                      // 挡人交给上面那个看门开没开的 block
    const inside = [
      popup(...LM.backWall(b.w - 0.2), { x: b.x, z: b.z - b.d / 2 + 0.2 }),
      popup(...LM.stub(b.w / 2 - 1.0), { x: b.x - b.w / 4 - 0.5, z: b.z + b.d / 2 - 0.1 }),
      popup(...LM.stub(b.w / 2 - 1.0), { x: b.x + b.w / 4 + 0.5, z: b.z + b.d / 2 - 0.1 }),
      popup(...LM.table(), { x: b.x + 1.4, z: b.z - 0.2, scale: 1.1 }),
      popup(...LM.bed(), { x: b.x - 1.4, z: b.z - 1.0, scale: 1.1 }),
      popup(...K.crate(), { x: b.x + 2.2, z: b.z - 1.3, scale: 0.8 }),
    ];
    HOUSE.inside = inside;
    popup(...K.woodpile(), { x: b.x - b.w / 2 - 1.0, z: b.z + 0.6 }); walk.solid(b.x - b.w / 2 - 1.0, b.z + 0.6, 0.8);
    popup(...K.fence(3.2), { x: b.x + b.w / 2 + 1.8, z: b.z + 1.8, yaw: 0 }); walk.wall(b.x + b.w / 2 + 0.2, b.z + 1.8, b.x + b.w / 2 + 3.4, b.z + 1.8, { r: 0.3 }); }
  // 井台
  popup(...LM.well(), { x: WELL.x, z: WELL.z, scale: 1 }); walk.solid(WELL.x, WELL.z, 1.5); mark(WELL.x, WELL.z, 2.4);
  popup(...K.bucket(), { x: WELL.x - 1.9, z: WELL.z + 1.2 });
  // 广场：北边一个货摊，东边一条长凳
  popup(...LM.stall(), { x: 2.6, z: -4.4, scale: 1 }); walk.wall(1, -4.4, 4.4, -4.4, { r: 0.4 });
  popup(...K.bench(), { x: 6.4, z: 1.8, yaw: -0.2 }); popup(...K.crate(), { x: -2.4, z: -3.8 }); popup(...K.crate(), { x: -1.6, z: -4.4, scale: 0.8 }); walk.solid(-2, -4, 0.9);
  mark(1.5, -0.4, 6.4);
  // 栈桥：伸进河里的木台，可以走上去
  { const node = platform({ w: PIER.w, d: PIER.d, h: PIER.h, paper: H.paper, seed: 141, print: H.cardOpts(PIER.x, PIER.z),
      paints: { face: (P) => EX.paintWood({ wood: '#7a6050' }, { planks: 2 })(P), deck: (P) => EX.paintWood({ wood: '#9a8064' }, { planks: 9, vertical: true })(P), support: (P) => EX.paintWood({ wood: '#5e4a3c' }, { planks: 1 })(P) } });
    node.name = 'pier'; popup(null, null, { node, height: PIER.h, x: PIER.x, z: PIER.z, level: true }); walk.add(node);
    mark(PIER.x, PIER.z - PIER.d / 2, 5); }
  // 往上游那道绳子
  HOUSE.rope = popup(...LM.rope(), { x: (ROPE.x0 + ROPE.x1) / 2, z: ROPE.z, scale: 1 }); mark((ROPE.x0 + ROPE.x1) / 2, ROPE.z, 3.5);
  popup(...K.rock(), { x: 17.5, z: -17.8, scale: 0.9 }); popup(...K.pebbles(), { x: 20, z: -15.4 });
  // 出口的路牌
  popup(...LM.sign(-1), { x: -29.6, z: 7.4, scale: 1.2 }); walk.solid(-29.6, 7.4, 0.3); mark(-29.6, 7.4, 2);
  popup(...LM.sign(1), { x: -15.8, z: 15.6, scale: 1.1 }); walk.solid(-15.8, 15.6, 0.3); mark(-15.8, 15.6, 2);
  // 每处地方中间空着，留给那里的人和东西
  for (const P of Object.values(PLACES)) mark(P.x, P.z, P.r * 0.6);
  for (const [, x, z] of Object.values(HOME)) mark(x, z, 1.4);

  // 大树：村口两棵柳，河边一排柳，北边房子后面的树
  rnd = P2.rng(77);
  for (const [x, z, kind, s = 1] of [[-30.4, 15.6, 'willow', 0.9], [-16.4, 3.6, 'willow', 0.75], [16, 4.2, 'willow', 0.9], [-12.4, -12, 'tree', 0.9], [3.8, -12.6, 'tree', 0.85], [15.4, -13.8, 'tree', 0.8], [-27.2, -9, 'tree'], [-28.6, -1, 'willow']]) {
    if (kind === 'willow') popup(willowShape(6, 8), paintWillow(C.willow), { x, z, cross: true, sway: 0.6, sight: true, scale: s });
    else popup(...tree(6, 8), { x, z, cross: true, sway: 0.5, sight: true, scale: s });
    walk.solid(x, z, 0.6 * s); mark(x, z, 2.6 * s);
  }
  for (let z = -30; z <= 30; z += 4.5 + rnd() * 2) {                  // 河两岸的柳
    const x = riverX(z) - 1.6; if (z > -15 && z < 16 && Math.abs(z + 2) < 4) continue;
    if (free(x, z, -1)) { popup(willowShape(5.5, 7.5), paintWillow(C.willow), { x, z, cross: true, sway: 0.6, sight: true, scale: 0.85 + rnd() * 0.2 }); walk.solid(x, z, 0.5); mark(x, z, 2); }
    popup(willowShape(6, 8), paintWillow('#8a9872'), { x: FAR_X(z) + 2 + rnd() * 2, z: z + 1, cross: true, sway: 0.5, scale: 0.9 + rnd() * 0.3 });
  }
  for (let z = -40; z <= 40; z += 2.2 + rnd() * 1.6) { const x = riverX(z) - 0.4 + rnd() * 0.5; if (!onPier(x, z) && Math.abs(z + 2) > 3 && rnd() < 0.7 && !(z > 7 && z < 14)) popup(...K.reeds(), { x, z, sway: 0.8, scale: 0.8 + rnd() * 0.3 }); }
  // 北边：房子背后一排树和远山，被上沿切掉
  for (let x = -60; x <= 40; x += 5 + rnd() * 3) { const z = -18 - rnd() * 4; if (x > 14 && x < 23) continue; popup(...tree(6.5, 9), { x, z, cross: true, sway: 0.4, scale: 0.9 + rnd() * 0.3 }); }
  for (const [hx, hz] of [[-48, -30], [-24, -31], [0, -30], [24, -32], [48, -30]]) for (let k = 0; k < 3; k++) popup(...K.hill(k), { x: hx + (k - 1) * 1.6, z: hz + k * 1.4 });
  for (let x = -40; x <= 15; x += 2.6 + rnd()) { const k = ['bush', 'bush', 'sedge', 'fern'][Math.floor(rnd() * 4)], [pts, paint] = K[k](); if (free(x, -16.2, -1.4)) popup(pts, paint, { x, z: -16.2 - rnd() * 0.8, scale: 0.9, sway: 0.5 }); }

  // 主角：开局在村口
  const doll = heroDoll(), hero = popup(null, null, { node: doll, height: 3.1, x: -24.5, z: 10.8, sway: 0.2, scale: 1.25 });
  hero.group.add(disc(0.62, '#f0c060', C.ink));
  H.setHero(hero, { stride: doll.userData.stride });
  mark(-24.5, 10.8, 2);

  // 填充：一片一片的小组合，不进水、不压路；走动范围里面疏一些
  const cellSeed = (gx, gz, salt) => (Math.imul(Math.round(gx * 10), 73856093) ^ Math.imul(Math.round(gz * 10), 19349663) ^ Math.imul(salt, 83492791)) >>> 0;
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const lush = (x, z) => 0.5 + 0.26 * Math.sin(x * 0.13 + ph[0]) * Math.sin(z * 0.17 + ph[1]) + 0.18 * Math.sin(x * 0.21 + z * 0.15 + ph[2]);
  const placed = [];
  const DRESS = ['bush', 'bush', 'sedge', 'sedge', 'rock', 'fern', 'fern', 'flowers', 'flowers', 'mushroom', 'pebbles'];
  const kindsFor = (n) => { const out = []; while (out.length < n) { const k = DRESS[Math.floor(rnd() * DRESS.length)]; if (!out.includes(k)) out.push(k); } return out; };
  const inWalk = (x, z) => x > WALK.x0 && x < WALK.x1 && z < WALK.z1 && z > -15;
  for (let gz = -24; gz <= 30; gz += 3) for (let gx = -50; gx <= 50; gx += 3) {
    rnd = P2.rng(cellSeed(gx, gz, 19));
    const x = gx + (rnd() - 0.5) * 2.4, z = gz + (rnd() - 0.5) * 2.4, l = lush(x, z), w = inWalk(x, z);
    if (!H.inReach(x, z, 0.1, 3) || l < (w ? 0.45 : 0.26) || !free(x, z, w ? 1.2 : 0.4) || placed.some(([px, pz]) => Math.hypot(x - px, z - pz) < (w ? 4.2 : 2.8))) continue;
    if (x > FAR_X(z) - 1 && x < FAR_X(z) + 1.5) continue;
    placed.push([x, z]); group(x, z, kindsFor(3 + Math.floor(rnd() * 3)), w ? 0.8 : 0.95);
  }
  for (let gz = -20; gz <= 26; gz += 2) for (let gx = -44; gx <= 46; gx += 2) {
    rnd = P2.rng(cellSeed(gx, gz, 69));
    const x = gx + (rnd() - 0.5) * 1.6, z = gz + (rnd() - 0.5) * 1.6, w = inWalk(x, z);
    if (!H.inReach(x, z, 0.05, 1) || lush(x, z) < (w ? 0.4 : 0.24) || !free(x, z, 0.3) || placed.some(([px, pz]) => Math.hypot(x - px, z - pz) < (w ? 2.6 : 1.8))) continue;
    placed.push([x, z]);
    const k = ['sedge', 'fern', 'pebbles', 'flowers', 'mushroom', 'rock'][Math.floor(rnd() * 6)], [pts, paint] = K[k](), want = 0.6 + rnd() * 0.25, s = lowSouth(pts, want, x, z);
    if (s >= want * 0.5) popup(pts, paint, { x, z, yaw: (rnd() - 0.5) * 0.7, scale: s, sway: SWAY.has(k) ? 0.6 : 0 });
  }
  // 走动范围南边一排矮的：莎草、石头，挡不住走到边上的人
  rnd = P2.rng(404);
  for (let x = WALK.x0; x <= 21; x += 1.8 + rnd() * 0.6) { const z = WALK.z1 + 1.8 + rnd() * 0.5; if (!free(x, z, -1.2)) continue; const k = ['sedge', 'fern', 'sedge', 'pebbles', 'rock', 'flowers'][Math.floor(rnd() * 6)], [pts, paint] = K[k](), want = 0.8, s = lowSouth(pts, want, x, z); if (s >= want * 0.4) popup(pts, paint, { x, z, scale: s, sway: SWAY.has(k) ? 0.6 : 0 }); }
  for (let z = -14; z <= WALK.z1 + 1; z += 1.9 + rnd() * 0.6) { const x = WALK.x0 - 1.7 + rnd() * 0.5; if (!free(x, z, -1.2) || Math.abs(z - 9.4) < 2.6) continue; const k = ['bush', 'sedge', 'fern', 'bush'][Math.floor(rnd() * 4)]; popup(...K[k](), { x, z, scale: 0.85, sway: 0.5 }); }
}

// ---- 主角：朱红斗篷的旅人，背上一个靛蓝包袱；每张卡都勾粗墨线（按模板不穿插的做法搭） ----------------------------
function heroDoll() {
  const g = new H.THREE.Group(), body = new H.THREE.Group(); g.add(body);
  const PROFILE = -Math.PI / 2, T = 0.05, GAP = 0.03, SIDE = 0.01;
  const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '', cut = null } = {}) => {
    const m = makeCard(pts, { paint: (P) => { paint(P); P.outline(C.key, { widthPx: 2.6, misregPx: [0, 0], alpha: 0.9 }); }, paper: H.paper, thickness: T, edgeWidth: 0.04, pxPerUnit: 96, seed, back, folds: [], geomPts: cut });
    m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
  };
  const ext = ([pts]) => pts.reduce((e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const behind = (piece, z0) => z0 - T / 2 - GAP - ext(piece).x1;
  const band = (pts, lo, hi, k = 1) => [[lo, 1], [hi, -1]].reduce((poly, [v, s]) => { const out = [], ok = (p) => s * (p[k] - v) >= 0; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if (ok(a)) out.push(a); if (ok(a) !== ok(b)) { const t = (v - a[k]) / (b[k] - a[k]); out.push(k ? [a[0] + (b[0] - a[0]) * t, v] : [v, a[1] + (b[1] - a[1]) * t]); } }); return out; }, pts);
  const plainP = (c) => (P) => { P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0.5); P.felt(); P.innerShade(P2.shade(c, -0.5), { alpha: 0.25, blurPx: 8 }); };
  const cape = '#c8452e', capeSide = '#a8392a', lining = '#f0e2c0', trousers = '#3e3a48', skin = SKIN, hair = '#3a2420';
  const Z = { hat: 0.16, face: 0.08, jacket: 0, legs: -0.16 };
  const jacketFront = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(cape); D.poly(gg, [[-0.46, 0], [0.46, 0], [0.34, 1.28], [-0.34, 1.28]]);
    gg.fillStyle = ink(lining); D.poly(gg, [[-0.26, 1.28], [0.26, 1.28], [0.08, 1.04], [-0.08, 1.04]]);
    gg.fillStyle = ink('#e0a030', 'print'); D.rect(gg, -0.46, 0.08, 0.92, 0.07); D.rect(gg, -0.03, 0.15, 0.06, 0.9);
    gg.fillStyle = ink('#2a2428', 'print'); D.rect(gg, -0.4, 0.55, 0.8, 0.08);
    gg.fillStyle = ink('#e0a030', 'print'); D.rect(gg, -0.07, 0.53, 0.14, 0.12, 0.02);
  }, { w: 0.95, h: 1.3, name: 'cape' });
  const jacketY = 0.78, jx = ext(jacketFront), jacketTop = jacketY + jx.y1;
  card(jacketFront, 301, { y: jacketY, z: Z.jacket, back: plainP(P2.shade(cape, -0.06)), name: 'cape' });
  const jacketSidePiece = P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(capeSide); D.rect(gg, -0.24, 0, 0.48, 1.24, 0.12); gg.fillStyle = ink('#e0a030', 'print'); D.rect(gg, -0.24, 0.08, 0.48, 0.06); }, { w: 0.55, h: 1.3, name: 'cape side' });
  const TORSO = 0.32, jacketSideZ = behind(jacketSidePiece, Z.jacket), jacketBack = Z.jacket - T / 2 - GAP - TORSO;
  card(jacketSidePiece, 302, { y: 0.8, z: jacketSideZ, ry: PROFILE, name: 'cape side', cut: band(jacketSidePiece[0], jacketBack - jacketSideZ, 9, 0) });
  const legFront = (i) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(trousers); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = ink('#3a2a1e'); D.rect(gg, -0.12, 0, 0.24, 0.26, 0.07); }, { w: 0.3, h: 1.0, name: `leg ${i}` });
  const legSide = (i) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(P2.shade(trousers, -0.08)); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = ink('#3a2a1e'); D.rect(gg, -0.1, 0, 0.3, 0.26, 0.08); }, { w: 0.45, h: 1.0, name: `leg ${i} side` });
  const hipX = ext(legFront(0)).x1 + T / 2 + SIDE;
  const legs = [-hipX, hipX].map((x, i) => { const hip = new H.THREE.Group(); hip.position.set(x, 0.95, Z.legs); body.add(hip); const side = legSide(i); card(legFront(i), 310 + i, { y: -0.97, parent: hip, name: `leg ${i}` }); card(side, 320 + i, { y: -0.97, z: behind(side, 0), ry: PROFILE, parent: hip, name: `leg ${i} side` }); return hip; });
  const face = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(skin); D.ell(gg, 0, 0.4, 0.4, 0.42);
    gg.fillStyle = ink(hair, 'print'); D.rect(gg, -0.32, 0.6, 0.64, 0.12, 0.05);
    gg.fillStyle = ink('#221612', 'print'); D.ell(gg, -0.14, 0.38, 0.045, 0.055); D.ell(gg, 0.14, 0.38, 0.045, 0.055);
    gg.fillStyle = ink('#e08a78', 'print'); D.ell(gg, -0.24, 0.27, 0.06, 0.04); D.ell(gg, 0.24, 0.27, 0.06, 0.04);
    gg.fillStyle = ink('#8a3a2a', 'print'); D.rect(gg, -0.06, 0.2, 0.12, 0.03, 0.015);
  }, { w: 0.85, h: 0.88, name: 'face' });
  card(face, 304, { y: 1.86, z: Z.face, back: plainP(capeSide), name: 'face' });
  const hatY = 2.5, headY = 1.86;
  const headSide = P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(P2.shade(skin, -0.04)); D.ell(gg, 0, 0.4, 0.38, 0.42); gg.fillStyle = ink(capeSide); D.ell(gg, -0.14, 0.46, 0.28, 0.36); gg.fillStyle = ink('#221612', 'print'); D.ell(gg, 0.24, 0.37, 0.035, 0.05); }, { w: 0.8, h: 0.88, name: 'head side' });
  const headSideZ = behind(headSide, Z.face), headBack = headSideZ + ext(headSide).x0;
  card(headSide, 305, { y: headY, z: headSideZ, ry: PROFILE, name: 'head side', cut: band(headSide[0], jacketTop + GAP - headY, hatY - GAP - headY) });
  const hood = (c) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.poly(gg, [[-0.42, 0], [0.42, 0], [0.32, 0.32], [0.05, 0.5], [-0.32, 0.34]]); gg.fillStyle = ink(P2.shade(c, -0.22)); D.rect(gg, -0.43, 0, 0.86, 0.09, 0.04); gg.fillStyle = ink('#e0a030', 'print'); D.rect(gg, -0.3, 0.15, 0.6, 0.035); }, { w: 0.9, h: 0.55, name: 'hood' });
  card(hood(cape), 306, { y: hatY, z: Z.hat, name: 'hood' });
  const hoodSide = hood(P2.shade(cape, -0.06));
  card(hoodSide, 307, { y: hatY, z: behind(hoodSide, Z.face), ry: PROFILE, name: 'hood side' });
  const armArt = (c, name) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.rect(gg, -0.1, 0.14, 0.2, 0.66, 0.09); gg.fillStyle = ink(lining); D.rect(gg, -0.1, 0.12, 0.2, 0.08, 0.04); gg.fillStyle = ink(skin); D.ell(gg, 0, 0.08, 0.09, 0.08); }, { w: 0.3, h: 0.85, name });
  const shoulderX = jx.x1 + ext(armArt(cape, 'arm')).x1 + SIDE;
  const arms = [-shoulderX, shoulderX].map((x, i) => { const sh = new H.THREE.Group(); sh.position.set(x, 1.98, Z.jacket); body.add(sh); const side = armArt(capeSide, `arm ${i} side`); card(armArt(cape, `arm ${i}`), 330 + i, { y: -0.8, parent: sh, name: `arm ${i}` }); card(side, 340 + i, { y: -0.8, z: behind(side, 0), ry: PROFILE, parent: sh, name: `arm ${i} side` }); return sh; });
  const bundle = (side) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(side ? '#33496a' : '#3c5478'); D.rect(gg, side ? -0.22 : -0.32, 0, side ? 0.44 : 0.64, 0.8, 0.22); gg.fillStyle = ink('#efe2c4', 'print'); for (let k = 0; k < 3; k++) D.ell(gg, (side ? -0.1 : -0.16) + k * (side ? 0.1 : 0.16), 0.3 + (k % 2) * 0.22, 0.04, 0.04); }, { w: 0.75, h: 0.85, name: 'bundle' });
  const bundleSide = bundle(true), bs = ext(bundleSide), bundleY = 1.0, DEPTH = 0.25;
  const bundleSideZ = jacketBack - GAP - bs.x1, bundleZ = bundleSideZ + bs.x1 - DEPTH - GAP - T / 2;
  card(bundleSide, 361, { x: T + SIDE, y: bundleY, z: bundleSideZ, ry: PROFILE, name: 'bundle side', cut: band(bundleSide[0], bs.x1 - DEPTH, 9, 0) });
  card(bundle(false), 360, { y: bundleY, z: Math.min(bundleZ, headBack - T / 2 - GAP), name: 'bundle' });
  const legLen = 0.97 * 1.25, stepLen = 1.2, R = stepLen / (2 * legLen);
  const leg = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; if (u >= 1) return A * (3 - 2 * u); const e = u * u * (3 - 2 * u); return A * (2 * e - 1); };
  g.userData.stride = (walked, gait) => { const ph = walked / stepLen * Math.PI, l0 = leg(ph, gait), l1 = leg(ph + Math.PI, gait); legs[0].rotation.x = -l0; legs[1].rotation.x = -l1; arms[0].rotation.x = l0 * 0.7; arms[1].rotation.x = l1 * 0.7; body.position.y = Math.abs(Math.sin(ph)) * 0.05 * gait; };
  return g;
}

buildWorld();

// ---- 生命：贴地的雾、鸟、烟囱的烟、河上的鸭子 ------------------------------------------------------------------
const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 41, wind: [0.6, 0.2] });
life.mist({ count: 6, color: '#eceee6', alpha: 0.09, y: 0.7 });
life.flock({ size: 5, every: 34, height: 3.4, colors: ['#3e4448', '#5a6064'] });
life.puffs({ at: [[B.forge.x + 1.8, 7.7, B.forge.z - B.forge.d / 2 + 0.3], [B.inn.x - 2.6, 7.2, B.inn.z - 1.2]], perEmitter: 3, colors: ['#ece6d8', '#e0dacb'] });
for (const [x, z] of [[31, 6], [33, -8], [30, 16]]) { const [pts, paint] = EX.critter.duck(1.5, { body: '#8a7a5a', head: '#3e6a5a' }); life.critter(popup(pts, paint, { x, z, scale: 0.9 }).group, { behaviour: 'float', roam: 0.6 }); }
life.reset(H.target);
H.onStep((t, dt) => life.update(dt, H.target));
H.onRestart(() => life.reset(H.target));

H.start();

// ---- 交给玩法 -----------------------------------------------------------------------------------------------
const surfaceY = (x, z) => H.walk.surface(x, z)?.y ?? 0;
function placeActor(A, x, z) { A.x = x; A.z = z; A.h.x = x; A.h.z = z; A.h.group.position.set(x, surfaceY(x, z) + 0.02 + (z + 62) * 0.0006, z); }
// 让一个演员出现在 (x, z)、或者收走（x 为 null）。已经在别处立着的先倒下再挪
function showActor(id, spot) {
  const A = makeActor(id);
  const key = spot ? `${spot.x.toFixed(2)},${spot.z.toFixed(2)}` : null;
  if (A.at === key) return;
  clearTimeout(A.timer);
  const wasUp = A.at !== null; A.at = key;
  if (!spot) { if (wasUp) { A.h.set(0, 0); A.timer = setTimeout(() => { A.h.group.visible = false; }, 500); } return; }
  const up = () => { placeActor(A, spot.x, spot.z); A.h.group.visible = true; A.h.reset(0); A.h.set(1, 0.05); };
  if (wasUp) { A.h.set(0, 0); A.timer = setTimeout(up, 450); } else up();
}
// 事实改了场景：门开了、绳子解了
let factsNow = '';
function setFacts(facts) {
  const k = ['door_opened', 'upstream_closed'].map((f) => facts.has(f) ? 1 : 0).join('');
  if (k === factsNow) return false; const first = !factsNow; factsNow = k;
  const open = facts.has('door_opened'), rope = facts.has('upstream_closed');
  WORLD.houseShut = !open; WORLD.rope = rope;
  const show = (h, on) => { if (on) { h.group.visible = true; if (first) { h.reset(1); } else h.set(1, 0.3); } else if (first) { h.reset(0); h.group.visible = false; } else { h.set(0, 0); setTimeout(() => { if (h.open === 0) h.group.visible = false; }, 900); } };
  show(HOUSE.liu, !open); HOUSE.inside.forEach((h) => show(h, open)); show(HOUSE.rope, rope);
  return true;
}
// 靠近的人转一点身子朝着你
H.onStep((t, dt) => {
  const hp = window.__papercraft?.heroPos; if (!hp) return;
  for (const A of Object.values(ACTORS)) {
    if (!A.isChar || !A.h.group.visible) continue;
    const dx = hp.x - A.x, dz = hp.z - A.z, d = Math.hypot(dx, dz);
    const want = d < 7 && d > 0.3 ? Math.max(-0.45, Math.min(0.45, Math.atan2(dx, dz))) : 0;
    A.yaw += (want - A.yaw) * Math.min(1, dt * 4); A.h.group.rotation.y = A.yaw;
  }
});
window.__actors = ACTORS;
startGame({ walkArea: WALK, H, PLACES, EXITS, ACTORS, HOME, showActor, setFacts, free,
  hero: () => window.__papercraft.heroPos,
  place: (x, z) => window.__papercraft.place(x, z),
  steer: (x, z) => window.__papercraft.steer(x, z),
});
