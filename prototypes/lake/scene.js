// 静湖：用新版世界内容（world/content/parts/a3-lake.json、a1-ending.json）做的一块纸艺试玩区域。
// harness.js 原样来自 papercraft 模板；这里只有这块地方自己的纸片、地面、光和生命。玩法接在 game.js。
/*
BRIEF      连阴雨里的静湖北岸：一片石滩，守湖人的小屋，伸进湖里的一块平石。冷、湿、安静，人少。
           必须有：穿湿衣服的女孩站在石头缝里、她脚边一直不干的深蓝发带、小屋门口背对着湖坐着的老鸦和压得很小的一盏灯、
           平石上两个跪出来的浅窝和下到水里的石阶。月亮升起来时水面变银；雨停时光变清。不要：钱包、渡口那一带。
SUBJECT    雨里静着的一面湖。先看见的是平石（伸进湖里的浅色石台）和石滩上那个小小的人影。
STOCK      地面：冷灰的水彩纸，纤维少；纸片：哑光卡纸；水：同一张纸印上去，不立起来。
PALETTE    地面 浅 #c4c6b6 / 深 #a3aa98；湖 #7d9296 / 深 #5f777c；主色 湿石板 #66706f、苇黄 #a39760、湿绿 #58705a；
           强调 靛蓝 #34486e（发带，搭在浅色石头上）、琥珀灯 #f0b860、主角油布斗篷赭 #c0863a；墨 #2e2a30；影子 #3e5866；雾 #bcc5c6
LIGHT      雨天：冷白的主光从左侧 ~55° 偏轴、仰 ~40°，正面补光 ~0.35；影子石板青。小屋门口一盏暖灯。
           雨停：主光转暖、补光降；月出：银蓝的主光，影子深蓝，水面提亮。
LENS       HD-2D 式：fov 24，俯 30，距 54；清晰带 ~22%，最远模糊 20px@1080；上沿是层叠的远山和对岸的柳，下沿压着虚化的芦苇和柳枝。
FORMAT     16:9 浏览器内试玩，窗口大小。
GROUND     湿灰的岸，石滩是一片撒满卵石的浅色碎印；一条踩出来的泥路从右边来；路上有水洼；湖是印进纸里的水，
           雨圈和涟漪印在水上，靠岸有一圈碎沫。
LAYOUT     镜头在北岸往南看（画面上方是湖，右边是西）。泥路从右下进来到北岸，分出去：左到石滩和小屋，上到平石。
           石滩在左中沿岸，女孩在石缝里；小屋在左下，门朝镜头，老鸦坐在门口；平石在正上方伸进湖；远岸是被上沿
           切掉的层叠山影。种类：芦苇丛、莎草、湿石、卵石堆、垂柳（十字）、桤木（十字）、蕨、蘑菇、石堆、搁浅的平底船、
           晾网架、晒鱼架、柴堆、凳子、小桌和灯、木桶、苔石、水鸭、鹭。
MOTION     铰链立起：快升 10% 过冲、1 秒内停；人物出现/离开时单独起落；风里芦苇和柳枝轻摆。
LIFE       雨丝（雨停就收）、贴水的薄雾、湖上漂着的水鸭、一只站在浅水里的鹭、偶尔掠过的一群鸟。
TYPES      卡片（芦苇、石、人物、道具）、十字（柳、桤木）、叠层卡（远山、灌丛）、折盒（小屋）、平台（平石）、印在纸上（湖、路、石阶）。
SOUND      纸片翻折声，默认。
BANNED     贴纸白边、塑料光泽、天空和地平线、饱和的游戏绿、黑影子、雾滤镜盖住整面。
QA         开场俯视全景；石滩女孩近景；小屋门口；平石上；月出。
*/
import * as P2 from 'papercraft/lib/paperkit-2d.js';
import { makeCard, layeredCard, clusterLayout, platform, boxFold, PAPER_LIGHT } from 'papercraft/lib/paperkit-3d.js';
import * as EX from 'papercraft/examples/countryside.js';
import { createLife } from 'papercraft/lib/paper-life.js';
import { createHarness } from './harness.js';
import { startGame } from './game.js';

const C = {
  ground: '#c4c6b6', wash: '#aab09e', washB: '#b9bba8', mud: '#a69a82', mudLight: '#c2b8a0', mudEdge: '#7e735e', puddle: '#8fa2a4',
  rough: '#9ea58c', yard: '#bdb398', step: '#d2cdbe',
  water: '#7d9296', deep: '#5f777c', foam: '#e6e6da', rim: '#d9d8c8', shingle: '#c9c6b8',
  slate: '#66706f', slateB: '#7c8583', reed: '#a39760', reedB: '#8b8a58', green: '#58705a', greenB: '#6c7f5c', moss: '#8a9550',
  wood: '#7c6250', woodB: '#93785e', thatch: '#9b8a5e', red: '#b4493c', band: '#34486e', amber: '#f0b860', cape: '#c0863a',
  ink: '#2e2a30', cream: '#ece6d4', shadow: '#3e5866', haze: '#bcc5c6',
};

// 三套光：雨（默认）、雨停、月出。harness 只在开局用 mood；之后的切换由 setWeather 直接改灯和镜头
const MOODS = {
  rain: { key: '#e8e6de', ki: 2.5, dir: [-0.82, 0.72, 0.42], fill: '#bcc8d0', fi: 0.95, sky: '#dfe3df', skyG: '#6c7468', si: 0.62, leak: '#3e5866', glow: 1.0, lamp: 5,
    post: { exposure: 0.92, tint: [0.99, 1.0, 1.02], saturation: 0.86, haze: '#bcc5c6', hazeStart: 26, hazeEnd: 80, hazeAmount: 0.38, vignette: 0.06, vignetteColor: '#1e2a30', shadowTint: '#23343c' } },
  clear: { key: '#fff0dc', ki: 3.1, dir: [-0.85, 0.62, 0.48], fill: '#c8ccd4', fi: 0.8, sky: '#f0eee4', skyG: '#7a7c6a', si: 0.5, leak: '#4a5c6a', glow: 0.6, lamp: 3,
    post: { exposure: 0.9, tint: [1.02, 1.0, 0.99], saturation: 0.95, haze: '#cfd3cc', hazeStart: 30, hazeEnd: 90, hazeAmount: 0.28, vignette: 0.04, vignetteColor: '#2a2a2a', shadowTint: '#2a3338' } },
  moon: { key: '#cdd8f2', ki: 1.7, dir: [-0.7, 0.62, -0.2], fill: '#7c8ec0', fi: 0.75, sky: '#5a6aa4', skyG: '#262a40', si: 0.85, leak: '#26366a', wrap: 0.42, glow: 1.5, lamp: 4.5,
    post: { exposure: 0.98, tint: [0.97, 0.99, 1.04], saturation: 1.0, haze: '#1c2a4c', hazeStart: 16, hazeEnd: 60, hazeAmount: 0.75, vignette: 0.12, vignetteColor: '#0a0c24', shadowTint: '#141c48', shadowLift: 0.04 } },
};

// ---- 地形：湖岸线、路、几处地方 -------------------------------------------------------------------------------
const shoreZ = (x) => -10.2 + 1.6 * Math.sin(x * 0.13 + 0.6) + 0.9 * Math.sin(x * 0.31 + 2.0);
const FAR_Z = -27;                                                    // 远岸
const lakePts = (() => {
  const p = [];
  for (let x = -80; x <= 80; x += 1.5) p.push([x, shoreZ(x)]);
  for (let x = 80; x >= -80; x -= 3) p.push([x, FAR_Z + 1.2 * Math.sin(x * 0.2) + 0.8 * Math.sin(x * 0.53)]);
  return p;
})();
const FLAT = { x: 2.5, z: -8.3, w: 7, d: 4.6, h: 0.42 };               // 平石：从岸边伸进湖里的一块低石台，前沿搭在岸上
const HUT = { x: -18, z: -2.2, w: 6.2, d: 4.4, wallH: 3.6, roofH: 2.6 };
const NET = { x: 16.2, z: shoreZ(16.2) + 0.6 };                      // 北岸的晾网杆，立在水边，背后就是水
// 每处地方：走进这个圈就到了那里；tag 是它名字纸条挂的位置（地标头顶）
const PLACES = {
  'loc:lake_north': { x: 10, z: 2.5, r: 6.5, name: '北岸', tag: [NET.x, 5.7, NET.z] },
  'loc:lake_stones': { x: -9.5, z: -6.2, r: 5.2, name: '石滩', tag: [-11.5, 2.8, -9.0] },
  'loc:lake_hut': { x: -16.5, z: 2.2, r: 4.4, name: '守湖人小屋', tag: [HUT.x, HUT.wallH + HUT.roofH + 0.8, HUT.z] },
  'loc:lake_flat': { x: FLAT.x, z: FLAT.z - FLAT.d / 2, r: 2.6, name: '平石', tag: [FLAT.x, 4.0, FLAT.z - FLAT.d - 0.3] },
};
const WALK = { x0: -24, x1: 30, z0: -16, z1: 10 };                     // 走得到的范围：外面一圈深色荒草和矮丛，看得出边
// 小屋前的院子：南边一道编篱，东边两根门柱对着路，门柱北边一小段篱笆接到屋角；西边靠柴堆和走动范围的边
const FENCE = [[[-23.4, 4.4], [-21.4, 6.6], [-18.6, 6.9], [-15.8, 6.8], [-13.4, 6.0], [-12.6, 4.9]], [[-12.6, 1.5], [-14.6, -0.2]]];
const GATE = [[-12.6, 4.9], [-12.6, 1.5]];
// 泥路：从右边进来，到北岸，再分到石滩、小屋和平石
const ROADS = [
  [[38, 7.5], [28, 6], [20, 4.4], [13, 3], [8, 2], [3, 0.4], [-3, -1.6], [-8, -3.2]],
  [[3, 0.4], [-4, 1.2], [-10, 2.6], [-14, 3.4]],
  [[6, 1.4], [5, -3], [4, -6.5], [3.2, -9.4]],
];
const EXIT = { x: 27, z: 6, r: 4, name: '往渡口', tag: [28.6, 4.1, 3.9] };   // 往西出去（回对岸渡口）

// HD-2D 那种角度：俯 30，镜头近一些、焦段长一点，人物大；清晰带窄，前后虚得快，像拍一个小模型
const PITCH = 30;
const H = createHarness({ ground: C.ground, stock: '#eef0ea', moods: MOODS, mood: 'rain', play: true,
  view: { pitch: PITCH, dist: 54, fov: 24, target: [-2, 1.5, -5], follow: [-2.5, -2.5] },   // 主角靠画面中间偏下一点，头上留出纵深
  walkArea: WALK, subject: [-8, -4], focus: [-6, 1.5, -6],
  light: { leak: C.shadow, key: '#e8e6de', fill: '#bcc8d0', sky: '#dfe3df', ground: '#6c7468' },
  lens: { haze: C.haze, maxBlur: 20, focusBand: 0.22, ramp: 0.26, saturation: 0.86 } });
const { walk } = H;
const popup = (pts, paint, o = {}) => H.popup(pts, paint, o);
let rnd = P2.rng(17);
const D = P2.draw2, between = (a, b) => a + rnd() * (b - a);

// ---- 印在纸上的地面 ---------------------------------------------------------------------------------------------
let inLake = () => false;
const roadDist = (x, z) => { let d = 1e9; for (const r of ROADS) for (let i = 1; i < r.length; i++) { const [ax, az] = r[i - 1], [bx, bz] = r[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
H.printGround(({ g, ppu, X, Z, rnd: r, washes, torn, line, drifts, water }) => {
  washes([C.wash, C.wash, C.washB, C.washB, '#b3b8a6']);
  // 走不到的地方：走动范围外面一圈深一层的荒草地，边是撕开的，草茎更密
  {
    const E = 0.7, wob = (t) => 0.45 * Math.sin(t * 0.9) + 0.25 * Math.sin(t * 2.3 + 1), U = [[-90, -14]];
    for (let z = -14; z <= WALK.z1 + E; z += 1) U.push([WALK.x0 - E - wob(z), z]);
    for (let x = WALK.x0 - E; x <= WALK.x1 + E; x += 1) U.push([x, WALK.z1 + E + wob(x)]);
    for (let z = WALK.z1 + E; z >= -14; z -= 1) U.push([WALK.x1 + E + wob(z + 7), z]);
    U.push([90, -14], [90, 70], [-90, 70]);
    torn(U, P2.rgba(C.rough, 0.9), 'rgba(236,232,214,0.55)');
    for (let k = 0; k < 5200; k++) {
      const x = -60 + r() * 130, z = -12 + r() * 52;
      if (x > WALK.x0 - 1.2 && x < WALK.x1 + 1.2 && z < WALK.z1 + 1.2) continue;
      g.strokeStyle = P2.rgba(r() < 0.5 ? '#5e6a4c' : '#7a7c52', 0.55); g.lineWidth = 0.09 * ppu;
      g.beginPath(); g.moveTo(X(x), Z(z)); g.lineTo(X(x + (r() - 0.5) * 0.3), Z(z - 0.25 - r() * 0.35)); g.stroke();
    }
  }
  // 石滩：一片撒满卵石的浅色碎印，外面一圈被水浸深的边
  const sh = Array.from({ length: 30 }, (_, i) => { const a = i / 30 * Math.PI * 2, k = 1 + 0.12 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 7); return [-10 + Math.cos(a) * 9.5 * k, -7.6 + Math.sin(a) * 3.6 * k]; });
  torn(sh.map(([x, z]) => [-10 + (x + 10) * 1.08, -7.6 + (z + 7.6) * 1.22]), P2.rgba(P2.shade(C.shingle, -0.2), 0.85));
  torn(sh, P2.rgba(C.shingle, 0.95));
  for (let k = 0; k < 900; k++) {
    const a = r() * 6.283, q = Math.sqrt(r()), x = -10 + Math.cos(a) * 9 * q, z = -7.6 + Math.sin(a) * 3.4 * q, rr = (0.08 + r() * 0.2) * ppu;
    g.fillStyle = [P2.shade(C.slateB, 0.25), P2.shade(C.slate, 0.1), '#b2aea2', '#d8d4c6', '#8e9490'][Math.floor(r() * 5)];
    g.beginPath(); g.ellipse(X(x), Z(z), rr * 1.3, rr, r() * 3, 0, 7); g.fill();
  }
  // 北岸：路口踩出来的一片泥场，靠岸那边两道拖船拖出来的印子
  torn(Array.from({ length: 26 }, (_, i) => { const a = i / 26 * Math.PI * 2, k = 1 + 0.1 * Math.sin(a * 4 + 2); return [10.5 + Math.cos(a) * 5.6 * k, 0.2 + Math.sin(a) * 3.4 * k]; }), P2.rgba(C.mud, 0.55));
  for (const dx of [-0.7, 0.7]) line([[11 + dx, -1.5], [11.6 + dx, -4.5], [12 + dx, -7.2]], 0.32, P2.rgba(C.mudEdge, 0.5));
  // 小屋前的院子：压实的黄土，编篱围着
  torn([[-22.6, 0.4], [-23.0, 4.4], [-21.3, 6.3], [-18.6, 6.6], [-15.8, 6.5], [-13.5, 5.8], [-12.9, 4.8], [-12.9, 1.6], [-14.6, 0.1], [-18, 0.3]], P2.rgba(C.yard, 0.9));
  // 泥路：深一道的路边、泥、路中更浅，路面上的水洼
  for (const road of ROADS) line(road, 3.3, P2.rgba(C.mudEdge, 0.6));
  for (const road of ROADS) { line(road, 2.6, P2.rgba(C.mud, 0.95)); line(road, 1.2, P2.rgba(C.mudLight, 0.75)); }
  // 院门到屋门的一溜踏石
  for (let k = 0; k < 6; k++) {
    const t = k / 5, x = -12.6 + (-17.4 + 12.6) * t + (k % 2 ? 0.25 : -0.2), z = 3.1 + (1.9 - 3.1) * t + (k % 2 ? -0.2 : 0.15);
    g.fillStyle = P2.rgba(P2.shade(C.step, -0.35), 0.8); g.beginPath(); g.ellipse(X(x + 0.05), Z(z + 0.1), 0.6 * ppu, 0.38 * ppu, 0.2, 0, 7); g.fill();
    g.fillStyle = C.step; g.beginPath(); g.ellipse(X(x), Z(z), 0.56 * ppu, 0.34 * ppu, 0.2, 0, 7); g.fill();
  }
  for (const [x, z, rx, rz] of [[16, 3.6, 1.2, 0.5], [0.5, -0.4, 0.9, 0.4], [-6, 1.8, 0.8, 0.35], [4.6, -4.8, 0.6, 0.3], [24, 5.3, 0.9, 0.4]]) {
    g.fillStyle = P2.rgba(C.puddle, 0.9); g.beginPath(); g.ellipse(X(x), Z(z), rx * ppu, rz * ppu, 0.1, 0, 7); g.fill();
    g.strokeStyle = P2.rgba(C.foam, 0.7); g.lineWidth = 0.08 * ppu; g.beginPath(); g.ellipse(X(x + 0.2), Z(z), rx * 0.5 * ppu, rz * 0.4 * ppu, 0.1, 0, 7); g.stroke();
  }
  // 湖：岸边的浅色撕边、水、深处、风纹、靠岸的碎沫
  inLake = water(lakePts, { colors: [C.water, C.deep], rim: C.rim, edge: 'torn', inset: 0.55, markColor: 'rgba(234,236,226,0.75)', flow: 0.15, foam: P2.rgba(C.foam, 0.8), density: 1.3 });
  // 雨圈：水上一圈圈的小环
  for (let k = 0; k < 520; k++) {
    const x = -50 + r() * 100, z = FAR_Z + 1 + r() * (shoreZ(0) - FAR_Z);
    if (!inLake(x, z) || z > shoreZ(x) - 0.8) continue;
    const rr = (0.18 + r() * 0.35) * ppu; g.strokeStyle = P2.rgba(C.foam, 0.35 + r() * 0.3); g.lineWidth = 0.06 * ppu;
    g.beginPath(); g.ellipse(X(x), Z(z), rr, rr * 0.55, 0, 0, 7); g.stroke();
    if (r() < 0.4) { g.beginPath(); g.ellipse(X(x), Z(z), rr * 0.45, rr * 0.25, 0, 0, 7); g.stroke(); }
  }
  // 浮萍和几片睡莲叶，靠石滩那边
  for (let k = 0; k < 12; k++) { const x = -20 + r() * 14, z = shoreZ(x) - 1.2 - r() * 3, rr = (0.3 + r() * 0.25) * ppu, a = r() * 6.28;
    g.fillStyle = k % 2 ? '#5f7a58' : '#6f8a5e'; g.beginPath(); g.moveTo(X(x), Z(z)); g.arc(X(x), Z(z), rr, a, a + 5.6); g.closePath(); g.fill(); }
  // 平石下到水里的三级石阶，印在水上
  for (let s = 0; s < 3; s++) {
    const y0 = FLAT.z - FLAT.d - 0.15 - s * 0.75, k = 1 - s * 0.12;
    g.fillStyle = P2.rgba(P2.mix('#b8b6aa', C.water, s * 0.3), 0.95); g.fillRect(X(FLAT.x - 1.3 * k), Z(y0 - 0.6), 2.6 * k * ppu, 0.6 * ppu);
    g.fillStyle = P2.rgba(C.deep, 0.5); g.fillRect(X(FLAT.x - 1.3 * k), Z(y0 - 0.6), 2.6 * k * ppu, 0.12 * ppu);
  }
  // 远岸：湖那边一条湿绿的岸
  torn(Array.from({ length: 60 }, (_, i) => [-80 + i * 160 / 59, FAR_Z - 0.6 + 1.2 * Math.sin(i * 0.7)]).concat([[80, -60], [-80, -60]]), P2.rgba('#8f9a84', 0.95));
  // 草和苇的短线，聚成一片一片，不在水里
  drifts((x, y) => {
    g.strokeStyle = P2.rgba(r() < 0.5 ? '#6c7a58' : '#8f8e60', 0.7); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 4 - r() * 5); g.stroke();
  });
});
walk.block((x, z) => inLake(x, z) && !(Math.abs(x - FLAT.x) < FLAT.w / 2 && z < FLAT.z + 0.6 && z > FLAT.z - FLAT.d - 0.2));

// ---- 纸片 ------------------------------------------------------------------------------------------------------
const mound = (w, h, lobes = 6, depth = 0.18) => P2.shape.mound(rnd, { w, h, lobes, depth });
const peak = (w, h, lean = 0.15) => { const p = [[w / 2, 0]]; for (let i = 1; i < 28; i++) { const t = i / 28, x = w / 2 - t * w, k = Math.min(1, Math.abs(x / (w / 2) - lean)); p.push([x, h * (1 - Math.pow(k, 1.7)) * (0.95 + 0.05 * Math.sin(t * 11))]); } p.push([-w / 2, 0]); return p; };
// 芦苇：一束长叶，几根带穗；两层颜色，穗是深褐的
const reedShape = (w, h, n) => { const p = [[w / 2, 0]]; for (let i = 0; i < n; i++) { const t = (n - 1 - i) / (n - 1) - 0.5, tip = h * (0.65 + 0.35 * Math.cos(t * 2.2)) * (0.85 + rnd() * 0.25), x = t * w * 0.9 + (rnd() - 0.5) * w * 0.08; p.push([x + w * 0.06, tip * 0.32], [x + 0.08, tip], [x - w * 0.04, tip * 0.3]); } p.push([-w / 2, 0]); return p; };
const paintReeds = (col) => (P) => {
  const { box, r } = P;
  P.gradient(P2.shade(col, 0.14), P2.shade(col, -0.16), 0.5); P.felt(0.6);
  P.layer((g) => { g.fillStyle = P2.shade(col, -0.22); for (let i = 0; i < 6; i++) { const x = box.x0 + box.w * (0.12 + i * 0.15), w = box.w * 0.035; g.fillRect(x, box.y0, w, box.h * (0.4 + r() * 0.35)); } }, P2.shade(col, -0.22), { lip: 0.5 });
  P.layer((g) => { g.fillStyle = '#5a4030'; for (let i = 0; i < 4; i++) { const x = box.x0 + box.w * (0.2 + r() * 0.6), y = box.y0 + box.h * (0.68 + r() * 0.22); g.beginPath(); g.ellipse(x, y, box.w * 0.028, box.h * 0.07, 0, 0, 7); g.fill(); } }, '#5a4030', { lip: 0.6 });
  P.marks('tick', { color: P2.shade(col, 0.4), alpha: 0.4, size: 0.05, angle: 1.4 });
  P.innerShade(P2.shade(col, -0.6), { alpha: 0.3, blurPx: 8 });
};
// 湿石：石板青，雨里颜色深，上沿一点苔
const rockPaint = (moss) => EX.paintRock({ stone: rnd() < 0.5 ? C.slate : C.slateB, ink: C.ink, moss: moss ? C.moss : undefined }, { moss });
// 垂柳：冠子是一片往下挂的长条，十字插
const willowShape = (w, h) => { const p = [[w * 0.07, 0], [w * 0.07, h * 0.42]]; const n = 9; for (let i = 0; i <= n; i++) { const t = i / n, a = -0.15 + t * (Math.PI + 0.3), rx = w / 2, ry = h * 0.32, cx = 0, cy = h * 0.66; const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; p.push([x, y]); if (i < n && (i === 0 || i === n - 1 || i % 2 === 0)) p.push([x * 0.98, h * (0.12 + rnd() * 0.18)], [x * 0.9, y * 0.96]); } p.push([-w * 0.07, h * 0.42], [-w * 0.07, 0]); return p; };
const paintWillow = (leaf) => (P) => {
  const { box, r } = P, bark = '#4e4236';
  P.gradient(P2.shade(leaf, 0.12), P2.shade(leaf, -0.14), 0.6); P.felt(0.8);
  P.layer((g) => { g.fillStyle = bark; const cx = (box.x0 + box.x1) / 2; g.fillRect(cx - box.w * 0.06, box.y0 - 1, box.w * 0.12, box.h * 0.5); }, bark, { lip: 0.6 });
  P.layer((g) => { g.strokeStyle = P2.shade(leaf, 0.3); g.lineCap = 'round'; for (let i = 0; i < 16; i++) { const x = box.x0 + box.w * (0.08 + i / 16 * 0.84), y1 = box.y0 + box.h * (0.86 + r() * 0.08), y0 = box.y0 + box.h * (0.22 + r() * 0.25); g.lineWidth = box.w * 0.03; g.beginPath(); g.moveTo(x, y1); g.quadraticCurveTo(x + box.w * 0.03, (y0 + y1) / 2, x - box.w * 0.01, y0); g.stroke(); } }, P2.shade(leaf, 0.3), { lip: 0.7 });
  P.layer((g) => { g.fillStyle = P2.shade(leaf, -0.25); for (let i = 0; i < 22; i++) { const x = box.x0 + box.w * (0.1 + r() * 0.8), y = box.y0 + box.h * (0.3 + r() * 0.6); P2.fillLeaf(g, x, y, box.w * 0.11, -Math.PI / 2 + (r() - 0.5) * 0.4, 0.28); } }, P2.shade(leaf, -0.25), { lip: 0.5 });
  P.innerShade(P2.shade(leaf, -0.6), { alpha: 0.3, blurPx: 10 });
};
const plainPaint = (c, marks = null) => (P) => { P.gradient(P2.shade(c, 0.1), P2.shade(c, -0.12), 0.5); P.felt(0.8); if (marks) P.marks(marks, { color: P2.shade(c, -0.35), alpha: 0.35, size: 0.06 }); P.innerShade(P2.shade(c, -0.55), { alpha: 0.3, blurPx: 8 }); };
const K = {
  reeds: () => { const w = between(2.4, 3.6); return [reedShape(w, w * between(1.3, 1.7), 7), paintReeds(rnd() < 0.5 ? C.reed : C.reedB)]; },
  sedge: () => [P2.shape.mound(rnd, { w: 2.6, h: 1.6, lobes: 8, depth: 0.45 }), EX.paintBush({ leaf: C.greenB, accents: ['#c9c08a', '#a39760'] }, { bands: 1, motifs: false, grass: false })],
  rock: () => { const w = between(2.4, 4.2); return [P2.roughen(mound(w, w * 0.55, 4, 0.1), rnd), rockPaint(rnd() < 0.35)]; },
  pebbles: () => [P2.fromDrawing((g) => { D.ell(g, -0.5, 0.22, 0.3, 0.2); D.ell(g, 0.1, 0.3, 0.42, 0.28); D.ell(g, 0.62, 0.2, 0.24, 0.18); }, { w: 2, h: 0.66, name: 'pebbles' }).map(([x, y]) => [x * 1.6, y * 1.6]), rockPaint(false)],
  bush: () => { const w = between(3.6, 4.8); return [P2.roughen(mound(w, w * 0.6, 7, 0.14), rnd), EX.paintBush({ leaf: rnd() < 0.5 ? C.green : C.greenB, accents: ['#d8d0a8', C.red] }, { bands: 1 })]; },
  fern: () => [P2.shape.mound(rnd, { w: 2.4, h: 1.5, lobes: 9, depth: 0.5 }), EX.paintBush({ leaf: '#5d7a54', accents: ['#a8b878', '#c9c08a'] }, { bands: 1, motifs: false })],
  mushroom: () => [EX.props.mushroom(between(1.2, 1.6)), EX.paintMushroom({ cap: '#a65a3a', spots: C.cream })],
  cairn: () => [P2.fromDrawing((g) => { D.ell(g, 0, 0.16, 0.42, 0.17); D.ell(g, 0.02, 0.44, 0.32, 0.14); D.ell(g, -0.02, 0.66, 0.22, 0.1); D.ell(g, 0.01, 0.82, 0.13, 0.07); }, { w: 1, h: 0.95, name: 'cairn' }).map(([x, y]) => [x * 2.2, y * 2.2]), rockPaint(true)],
  punt: () => [P2.fromDrawing((g) => { D.poly(g, [[-1, 0.36], [1, 0.36], [0.78, 0], [-0.86, 0]]); D.rect(g, 0.5, 0.3, 0.06, 0.9); }, { w: 2.2, h: 1.3, name: 'punt' }).map(([x, y]) => [x * 2.2, y * 2.2]), EX.paintWood({ wood: C.woodB }, { planks: 3 })],
  netframe: () => [P2.fromDrawing((g) => { D.rect(g, -1, 0, 0.1, 1.5); D.rect(g, 0.9, 0, 0.1, 1.5); D.rect(g, -1.05, 1.42, 2.1, 0.08); D.poly(g, [[-0.95, 1.42], [0.95, 1.42], [0.7, 0.5], [-0.6, 0.4]]); }, { w: 2.2, h: 1.6, name: 'net' }).map(([x, y]) => [x * 2, y * 2]),
    (P) => { const { box, g } = P; P.fill(C.wood); P.draw(() => { g.fillStyle = '#9a9a86'; g.beginPath(); g.moveTo(box.x0 + box.w * 0.06, box.y1 - box.h * 0.06); g.lineTo(box.x1 - box.w * 0.06, box.y1 - box.h * 0.06); g.lineTo(box.x0 + box.w * 0.8, box.y0 + box.h * 0.32); g.lineTo(box.x0 + box.w * 0.22, box.y0 + box.h * 0.26); g.closePath(); g.fill(); }); P.marks('hatch', { color: '#5a5a4c', alpha: 0.55, size: 0.05, angle: 0.8 }); P.marks('hatch', { color: '#5a5a4c', alpha: 0.45, size: 0.05, angle: -0.8 }); P.innerShade('#2a2018', { alpha: 0.35, blurPx: 6 }); }],
  fishrack: () => [P2.fromDrawing((g) => { D.rect(g, -0.8, 0, 0.08, 1.3); D.rect(g, 0.72, 0, 0.08, 1.3); D.rect(g, -0.85, 1.2, 1.7, 0.07); for (let i = 0; i < 4; i++) D.poly(g, [[-0.5 + i * 0.34, 1.2], [-0.42 + i * 0.34, 1.2], [-0.4 + i * 0.34, 0.75], [-0.46 + i * 0.34, 0.68], [-0.52 + i * 0.34, 0.75]]); }, { w: 1.8, h: 1.35, name: 'fishrack' }).map(([x, y]) => [x * 1.9, y * 1.9]),
    (P) => { const { box, g } = P; P.fill(C.wood); P.draw(() => { g.fillStyle = '#b8b4a2'; for (let i = 0; i < 4; i++) { const x = box.x0 + box.w * (0.2 + i * 0.19); g.fillRect(x - box.w * 0.04, box.y0 + box.h * 0.45, box.w * 0.08, box.h * 0.43); } }); P.marks('tick', { color: '#6a6a5c', alpha: 0.5, size: 0.04, angle: 0 }); P.innerShade('#2a2018', { alpha: 0.35, blurPx: 6 }); }],
  woodpile: () => [P2.fromDrawing((g) => { for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) D.ell(g, -0.48 + i * 0.32 + row * 0.16, 0.15 + row * 0.27, 0.16, 0.15); }, { w: 1.3, h: 0.9, name: 'woodpile' }).map(([x, y]) => [x * 2.1, y * 2.1]),
    (P) => { P.gradient('#8a6a4c', '#6a4e38', 0.5); P.marks('dot', { color: '#d8c49a', alpha: 0.7, size: 0.06, density: 0.5 }); P.innerShade('#2a1a10', { alpha: 0.4, blurPx: 6 }); }],
  bucket: () => [P2.fromDrawing((g) => { D.poly(g, [[-0.32, 0.62], [0.32, 0.62], [0.25, 0], [-0.25, 0]]); }, { w: 0.7, h: 0.66, name: 'bucket' }).map(([x, y]) => [x * 1.8, y * 1.8]), EX.paintWood({ wood: C.woodB }, { planks: 4, vertical: true })],
  stool: () => [P2.fromDrawing((g) => { D.rect(g, -0.42, 0.5, 0.84, 0.12, 0.03); D.rect(g, -0.36, 0, 0.08, 0.52); D.rect(g, 0.28, 0, 0.08, 0.52); }, { w: 0.9, h: 0.65, name: 'stool' }).map(([x, y]) => [x * 2, y * 2]), EX.paintWood({ wood: C.wood }, { planks: 1 })],
  hill: (k) => [P2.roughen(peak(18 - k * 2.4, 7 - k * 1.4, 0.1), rnd), (P) => { const c = P2.shade('#7e8f80', -0.12 + k * 0.1); P.gradient(P2.shade(c, 0.1), P2.shade(c, -0.08), 0.4); P.felt(0.6); P.marks('tick', { color: P2.shade(c, 0.25), alpha: 0.35, size: 0.05, angle: 1.2 }); P.innerShade(P2.shade(c, -0.5), { alpha: 0.25, blurPx: 12 }); }],
  farHill: () => [P2.roughen(peak(30, 12, 0.08), rnd), (P) => { const c = '#9aa6a2'; P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.06), 0.4); P.felt(0.5); P.marks('tick', { color: P2.shade(c, 0.2), alpha: 0.3, size: 0.04, angle: 1.2 }); P.innerShade(P2.shade(c, -0.4), { alpha: 0.2, blurPx: 14 }); }],
  heron: () => [P2.fromDrawing((g) => { D.ell(g, 0, 1.0, 0.32, 0.2, -0.3); D.rect(g, 0.18, 1.05, 0.06, 0.5); D.ell(g, 0.24, 1.58, 0.1, 0.08); D.poly(g, [[0.3, 1.6], [0.62, 1.55], [0.3, 1.54]]); D.rect(g, -0.03, 0, 0.04, 0.9); D.rect(g, 0.07, 0, 0.04, 0.9); }, { w: 1.3, h: 1.7, name: 'heron' }).map(([x, y]) => [x * 1.6, y * 1.6]),
    (P) => { const { box, g } = P; P.gradient('#c8ccc8', '#9ea4a2', 0.5); P.felt(0.6); P.draw(() => { g.fillStyle = '#3e4448'; g.fillRect(box.x0 + box.w * 0.55, box.y0 + box.h * 0.9, box.w * 0.3, box.h * 0.04); g.fillStyle = '#d0a040'; g.fillRect(box.x0 + box.w * 0.72, box.y0 + box.h * 0.9, box.w * 0.26, box.h * 0.025); }); P.marks('tick', { color: '#6e7476', alpha: 0.45, size: 0.04, angle: 0.4 }); P.innerShade('#2a3034', { alpha: 0.3, blurPx: 6 }); }],
};
// 地标：每处地方一样别处没有的东西，远远就认得出那是哪儿
const LM = {
  // 编篱：一排桩，中间横着编的枝条
  fence: (L) => P2.drawnPiece((g, ink) => {
    const n = Math.max(2, Math.round(L / 1.0));
    g.fillStyle = ink('#7e6c52'); D.rect(g, -L / 2, 0.22, L, 0.82, 0.04);
    g.fillStyle = ink('#5e4e3c', 'print'); for (let row = 0; row < 4; row++) for (let i = 0; i < n * 2; i++) D.ell(g, -L / 2 + (i + 0.5 + (row % 2) * 0.5) * L / (n * 2), 0.33 + row * 0.2, L / (n * 5.5), 0.065);
    g.fillStyle = ink('#a2906c', 'print'); for (let row = 0; row < 4; row++) D.rect(g, -L / 2, 0.4 + row * 0.2, L, 0.035);
    g.fillStyle = ink('#4e4236'); for (let i = 0; i <= n; i++) D.rect(g, -L / 2 + i * L / n - 0.06, 0, 0.12, 1.28 + ((i * 7) % 3) * 0.07, 0.03);
  }, { w: L + 0.3, h: 1.5, name: 'fence' }),
  // 门柱：高一截的桩，顶上削尖；sign 时挂一块箭头木牌（s = 1 朝右，-1 朝左）
  post: (sign = 0) => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#4e4236'); D.rect(g, -0.1, 0, 0.2, 2.3, 0.03); D.poly(g, [[-0.16, 2.3], [0.16, 2.3], [0, 2.52]]);
    g.fillStyle = ink('#6e5a46', 'print'); D.rect(g, -0.1, 1.9, 0.2, 0.06); D.rect(g, -0.1, 0.55, 0.2, 0.06);
    g.fillStyle = ink('#3e4a42', 'print'); D.rect(g, -0.1, 0, 0.2, 0.26);
    if (sign) { const s = sign; g.fillStyle = ink('#c2ad80'); D.poly(g, [[0.06 * s, 1.78], [0.62 * s, 1.8], [0.84 * s, 1.62], [0.62 * s, 1.44], [0.06 * s, 1.46]]); g.fillStyle = ink('#8a5a36', 'print'); D.rect(g, Math.min(0.16 * s, 0.5 * s), 1.6, 0.34, 0.05); }
  }, { w: 1.9, h: 2.6, name: 'post' }),
  // 路口的指路牌：三块箭头木牌，没有字，颜色各不同
  sign: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#4e4236'); D.rect(g, -0.09, 0, 0.18, 2.7, 0.03);
    for (const [s, y, tilt, col] of [[1, 2.35, 0.05, '#c2ad80'], [-1, 1.95, -0.04, '#b29a70'], [-1, 1.55, 0.12, '#a8b0a0']]) {
      g.fillStyle = ink(col); D.poly(g, [[0.04 * s, y + 0.15], [0.86 * s, y + 0.15 + tilt], [1.08 * s, y + tilt], [0.86 * s, y - 0.15 + tilt], [0.04 * s, y - 0.15]]);
      g.fillStyle = ink(P2.shade(col, -0.35), 'print'); D.rect(g, s > 0 ? 0.2 : -0.72, y - 0.025 + tilt / 2, 0.52, 0.05);
    }
    g.fillStyle = ink('#3e4a42', 'print'); D.rect(g, -0.09, 0, 0.18, 0.28);
  }, { w: 2.4, h: 2.8, name: 'signpost' }),
  // 北岸的晾网杆：三根高杆，挂着一张长网，网上一排浮子
  netPoles: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#8e9286'); D.poly(g, [[-1.55, 3.45], [1.55, 3.45], [1.52, 1.7], [1.1, 1.3], [0.6, 1.5], [0, 1.25], [-0.6, 1.5], [-1.1, 1.2], [-1.52, 1.6]]);
    g.fillStyle = ink('#5e6258', 'print'); for (let row = 0; row < 5; row++) for (let i = 0; i < 9; i++) { const x = -1.35 + i * 0.34 + (row % 2) * 0.17, y = 3.2 - row * 0.36; if (y > 1.55 + Math.abs(Math.sin(x * 2.6)) * 0.1) D.poly(g, [[x, y + 0.09], [x + 0.08, y], [x, y - 0.09], [x - 0.08, y]]); }
    g.fillStyle = ink('#4e4236'); for (const x of [-1.62, 0, 1.62]) D.rect(g, x - 0.08, 0, 0.16, 3.9, 0.03); D.rect(g, -1.78, 3.42, 3.56, 0.11);
    g.fillStyle = ink('#c8703e', 'print'); for (let i = 0; i < 7; i++) D.ell(g, -1.3 + i * 0.43, 3.3, 0.09, 0.065);
    g.fillStyle = ink('#3e4a42', 'print'); for (const x of [-1.62, 0, 1.62]) D.rect(g, x - 0.08, 0, 0.16, 0.3);
  }, { w: 3.8, h: 4.0, name: 'net poles' }),
  // 平石两角的拴船桩：泡黑的一截，缠着绳
  mooring: () => P2.drawnPiece((g, ink) => {
    g.fillStyle = ink('#5a4a3a'); D.rect(g, -0.15, 0, 0.3, 2.6, 0.07);
    g.fillStyle = ink('#3a4644', 'print'); D.rect(g, -0.15, 0, 0.3, 0.75);
    g.fillStyle = ink('#c6b88e'); D.rect(g, -0.2, 1.72, 0.4, 0.24, 0.05);
    g.fillStyle = ink('#94845c', 'print'); D.rect(g, -0.2, 1.81, 0.4, 0.045);
  }, { w: 0.5, h: 2.7, name: 'mooring post' }),
};
// 一张卡沿着地上的一段 A→B 立着（正面朝镜头那一侧）
const along = ([ax, az], [bx, bz]) => { let yaw = Math.atan2(-(bz - az), bx - ax); if (Math.cos(yaw) < 0) yaw += Math.PI; return { x: (ax + bx) / 2, z: (az + bz) / 2, yaw, len: Math.hypot(bx - ax, bz - az) }; };
const SWAY = new Set(['reeds', 'sedge', 'fern', 'bush']);
const keepOut = [], mark = (x, z, r) => keepOut.push([x, z, r]);
const free = (x, z, m = 0) => !inLake(x, z) && z < 30 && roadDist(x, z) > 1.8 + m && keepOut.every(([hx, hz, r]) => Math.hypot(x - hx, z - hz) > r + m);
const LIFE = { floaters: [], shy: [] };
const BACK_TO_FRONT = ['bush', 'reeds', 'netframe', 'fishrack', 'rock', 'cairn', 'woodpile', 'bucket', 'sedge', 'fern', 'pebbles', 'mushroom'];
// 镜头低，前面的东西容易挡人。走动范围以南（镜头这一侧）的东西，隔 dz 远只能高过 tan(俯角)·dz，脚边多一点点，挡不住走到南边的主角；
// 走动范围里面的填充不高过主角大半个身子（2.6），他走到后面也看得见头和肩
const TAN = Math.tan(PITCH * Math.PI / 180);
const lowSouth = (pts, s, x, z) => {
  const h = P2.bbox(pts).h;
  if (z > WALK.z1) return Math.min(s, (TAN * (z - WALK.z1) + 0.3) / h);
  return x > WALK.x0 && x < WALK.x1 ? Math.min(s, 2.6 / h) : s;
};
function group(x, z, kinds, size = 1, ok = free) {
  const rank = (k) => { const i = BACK_TO_FRONT.indexOf(k); return i < 0 ? 99 : i; };
  kinds = kinds.slice().sort((a, b) => rank(a) - rank(b));
  clusterLayout(x, z, { n: kinds.length, size: size * 5, seed: Math.round(x * 13 + z * 7) & 1023 }).forEach((c, i) => {
    if (!ok(c.x, c.z, 0.2)) return;
    const [pts, paint] = K[kinds[i]](), want = c.scale * size, s = lowSouth(pts, want, c.x, c.z);
    if (s < want * 0.5) return;
    popup(pts, paint, { x: c.x, z: c.z, yaw: c.yaw, scale: s, sway: SWAY.has(kinds[i]) ? 0.6 : 0, solid: ['rock', 'cairn', 'woodpile', 'bush'].includes(kinds[i]) ? 0.8 * size : 0 });
  });
}

// ---- 人物：每个是一张分层的卡（主角之外的人站着不动，正对镜头） ------------------------------------------
// 女孩：湿透的灰蓝衣服贴在身上，黑发湿成一绺一绺，光脚
const girlPiece = () => P2.drawnPiece((g, ink) => {
  g.fillStyle = ink('#5c6a78'); D.poly(g, [[-0.34, 0.14], [0.34, 0.14], [0.22, 1.16], [-0.22, 1.16]]);
  g.fillStyle = ink('#4a5866', 'print'); for (const x of [-0.18, 0, 0.16]) D.rect(g, x - 0.02, 0.16, 0.04, 0.9);
  g.fillStyle = ink('#e6d2bc'); D.rect(g, -0.13, 0, 0.09, 0.18, 0.03); D.rect(g, 0.04, 0, 0.09, 0.18, 0.03);
  g.fillStyle = ink('#e6d2bc'); D.ell(g, 0, 1.38, 0.22, 0.25);
  g.fillStyle = ink('#262428'); D.poly(g, [[-0.25, 1.5], [0.25, 1.5], [0.28, 1.0], [0.16, 1.24], [0.1, 1.52], [-0.1, 1.52], [-0.16, 1.24], [-0.28, 1.0]]);
  g.fillStyle = ink('#262428', 'print'); D.ell(g, -0.08, 1.36, 0.025, 0.035); D.ell(g, 0.08, 1.36, 0.025, 0.035);
  g.fillStyle = ink('#e6d2bc'); D.rect(g, -0.37, 0.6, 0.11, 0.5, 0.04); D.rect(g, 0.26, 0.6, 0.11, 0.5, 0.04);
  g.fillStyle = ink(P2.rgba('#e8eef2', 0.9), 'print'); for (const [x, y] of [[-0.2, 0.5], [0.12, 0.8], [-0.05, 0.3], [0.24, 0.42]]) D.ell(g, x, y, 0.025, 0.05);
}, { w: 1, h: 1.7, name: 'girl' });
// 老鸦：穿得比季节厚，坐着，背对着湖（也就是脸朝我们），手搁在膝上
const laoyaPiece = () => P2.drawnPiece((g, ink) => {
  g.fillStyle = ink('#76684f'); D.rect(g, -0.52, 0.42, 1.04, 1.0, 0.2);
  g.fillStyle = ink('#94835f', 'print'); D.rect(g, -0.52, 0.42, 1.04, 0.16, 0.06); D.rect(g, -0.04, 0.6, 0.08, 0.8);
  g.fillStyle = ink('#4e4e58'); D.rect(g, -0.38, 0.0, 0.3, 0.48, 0.06); D.rect(g, 0.08, 0.0, 0.3, 0.48, 0.06);
  g.fillStyle = ink('#28221e'); D.rect(g, -0.42, 0, 0.36, 0.1, 0.04); D.rect(g, 0.06, 0, 0.36, 0.1, 0.04);
  g.fillStyle = ink('#a89870'); D.rect(g, -0.4, 1.3, 0.8, 0.22, 0.1);
  g.fillStyle = ink('#d4d0c4'); D.ell(g, 0, 1.7, 0.24, 0.26);
  g.fillStyle = ink('#5a5250'); D.rect(g, -0.3, 1.86, 0.6, 0.18, 0.08); D.poly(g, [[-0.42, 1.86], [0.42, 1.86], [0.3, 1.94], [-0.3, 1.94]]);
  g.fillStyle = ink('#2a2420', 'print'); D.rect(g, -0.12, 1.7, 0.08, 0.025); D.rect(g, 0.05, 1.7, 0.08, 0.025); D.rect(g, -0.1, 1.55, 0.2, 0.06, 0.03);
  g.fillStyle = ink('#cfc8b8'); D.ell(g, -0.3, 0.6, 0.09, 0.07); D.ell(g, 0.3, 0.6, 0.09, 0.07);
  g.fillStyle = ink('#5e533f', 'print'); for (const y of [0.78, 1.04]) D.rect(g, -0.5, y, 1.0, 0.035);   // 棉袄绗的线
}, { w: 1.2, h: 2.1, name: 'laoya' });
// 发带：一条湿的深蓝旧布，绣着半个“禾”字，搭在一块浅色石头上
const bandPiece = () => P2.drawnPiece((g, ink) => {
  g.fillStyle = ink('#d6d2c2'); D.ell(g, 0, 0.3, 0.46, 0.3);                       // 浅色圆石
  g.fillStyle = ink('#bcb6a4', 'print'); D.ell(g, 0.12, 0.2, 0.3, 0.14);
  g.fillStyle = ink('#4a68a4'); D.poly(g, [[-0.5, 0.42], [-0.2, 0.6], [0.2, 0.58], [0.48, 0.42], [0.54, 0.02], [0.24, 0.0], [0.22, 0.2], [0.0, 0.26], [-0.2, 0.22], [-0.24, 0.0], [-0.54, 0.04]]);   // 宽布搭在石头上，两头垂下
  g.fillStyle = ink('#3a5486', 'print'); D.rect(g, -0.46, 0.08, 0.16, 0.04); D.rect(g, 0.3, 0.1, 0.18, 0.04);
  g.fillStyle = ink('#e6d8a4', 'print'); D.rect(g, -0.1, 0.45, 0.2, 0.035); D.rect(g, -0.015, 0.38, 0.035, 0.15); D.rect(g, -0.4, 0.33, 0.12, 0.03);  // 半个“禾”字 + 一道边
  g.fillStyle = ink(P2.rgba('#eef4f6', 0.9), 'print'); D.ell(g, 0.28, 0.4, 0.025, 0.035); D.ell(g, -0.24, 0.45, 0.025, 0.035);   // 水珠
}, { w: 1.1, h: 0.62, name: 'hairband' });
// 戒指：小桌上一枚素银戒指，旁边那盏火苗压得很小的灯
const tablePiece = (ring) => P2.drawnPiece((g, ink) => {
  g.fillStyle = ink(C.wood); D.rect(g, -0.55, 0.62, 1.1, 0.1, 0.03); D.rect(g, -0.48, 0, 0.08, 0.64); D.rect(g, 0.4, 0, 0.08, 0.64);
  g.fillStyle = ink('#3a3430'); D.rect(g, -0.3, 0.72, 0.22, 0.32, 0.04);
  g.fillStyle = ink(C.amber, 'print'); D.ell(g, -0.19, 0.86, 0.05, 0.07);
  if (ring) { g.fillStyle = ink('#c8ccd0'); D.ell(g, 0.22, 0.79, 0.1, 0.07); g.fillStyle = ink(C.wood, 'print'); D.ell(g, 0.22, 0.79, 0.055, 0.035); }
}, { w: 1.2, h: 1.1, name: 'table' });
const ringPiece = () => P2.drawnPiece((g, ink) => { g.fillStyle = ink('#c8ccd0'); D.ell(g, 0, 0.12, 0.14, 0.12); g.fillStyle = ink('#8f9a96', 'print'); D.ell(g, 0, 0.12, 0.08, 0.065); }, { w: 0.4, h: 0.3, name: 'ring' });

// ---- 主角：油布斗篷的旅人，兜帽、背上一个靛蓝包袱、一只手提着小灯（按模板的不穿插做法搭） ---------
const heroDoll = () => {
  const g = new H.THREE.Group(), body = new H.THREE.Group(); g.add(body);
  const PROFILE = -Math.PI / 2, T = 0.05, GAP = 0.03, SIDE = 0.01;
  const card = ([pts, paint], seed, { x = 0, y = 0, z = 0, ry = 0, parent = body, back = 'mirror', name = '', cut = null } = {}) => {
    const m = makeCard(pts, { paint, paper: H.paper, thickness: T, edgeWidth: 0.04, pxPerUnit: 64, seed, back, folds: [], geomPts: cut });
    m.position.set(x, y, z); m.rotation.y = ry; m.name = name; parent.add(m); return m;
  };
  const ext = ([pts]) => pts.reduce((e, [x, y]) => ({ x0: Math.min(e.x0, x), x1: Math.max(e.x1, x), y0: Math.min(e.y0, y), y1: Math.max(e.y1, y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const behind = (piece, z0) => z0 - T / 2 - GAP - ext(piece).x1;
  const band = (pts, lo, hi, k = 1) => [[lo, 1], [hi, -1]].reduce((poly, [v, s]) => { const out = [], ok = (p) => s * (p[k] - v) >= 0; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; if (ok(a)) out.push(a); if (ok(a) !== ok(b)) { const t = (v - a[k]) / (b[k] - a[k]); out.push(k ? [a[0] + (b[0] - a[0]) * t, v] : [v, a[1] + (b[1] - a[1]) * t]); } }); return out; }, pts);
  const plain = (c) => (P) => { P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0.5); P.felt(); P.innerShade(P2.shade(c, -0.5), { alpha: 0.25, blurPx: 8 }); };
  const cape = C.cape, capeSide = '#a8742f', lining = '#e8dcc0', trousers = '#4a4a52', skin = '#ecd2b2', hair = '#4a3428';
  const Z = { hat: 0.16, face: 0.08, jacket: 0, legs: -0.16 };
  const jacketFront = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(cape); D.poly(gg, [[-0.44, 0], [0.44, 0], [0.34, 1.28], [-0.34, 1.28]]);
    gg.fillStyle = ink(lining); D.poly(gg, [[-0.26, 1.28], [0.26, 1.28], [0.08, 1.06], [-0.08, 1.06]]);
    gg.fillStyle = ink('#8a5a26', 'print'); D.rect(gg, -0.03, 0.1, 0.06, 0.96); D.rect(gg, -0.44, 0.1, 0.88, 0.05);
    gg.fillStyle = ink('#3e5a6a', 'print'); D.ell(gg, 0.13, 0.95, 0.04, 0.04); D.ell(gg, 0.13, 0.7, 0.04, 0.04); D.ell(gg, 0.13, 0.45, 0.04, 0.04);
    gg.fillStyle = ink(P2.rgba('#f0ece0', 0.8), 'print'); for (const [x, y] of [[-0.22, 0.8], [0.25, 0.3], [-0.15, 0.35]]) D.ell(gg, x, y, 0.025, 0.05);
  }, { w: 0.95, h: 1.3, name: 'cape' });
  const jacketY = 0.78, jx = ext(jacketFront), jacketTop = jacketY + jx.y1;
  card(jacketFront, 301, { y: jacketY, z: Z.jacket, back: plain(P2.shade(cape, -0.06)), name: 'cape' });
  const jacketSidePiece = P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(capeSide); D.rect(gg, -0.24, 0, 0.48, 1.24, 0.12); gg.fillStyle = ink('#8a5a26', 'print'); D.rect(gg, -0.02, 0.05, 0.04, 1.1); }, { w: 0.55, h: 1.3, name: 'cape side' });
  const TORSO = 0.32, jacketSideZ = behind(jacketSidePiece, Z.jacket), jacketBack = Z.jacket - T / 2 - GAP - TORSO;
  card(jacketSidePiece, 302, { y: 0.8, z: jacketSideZ, ry: PROFILE, name: 'cape side', cut: band(jacketSidePiece[0], jacketBack - jacketSideZ, 9, 0) });
  const legFront = (i) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(trousers); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = ink('#3a2a1e'); D.rect(gg, -0.12, 0, 0.24, 0.26, 0.07); }, { w: 0.3, h: 1.0, name: `leg ${i}` });
  const legSide = (i) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(P2.shade(trousers, -0.08)); D.rect(gg, -0.1, 0.18, 0.2, 0.8, 0.05); gg.fillStyle = ink('#3a2a1e'); D.rect(gg, -0.1, 0, 0.3, 0.26, 0.08); }, { w: 0.45, h: 1.0, name: `leg ${i} side` });
  const hipX = ext(legFront(0)).x1 + T / 2 + SIDE;
  const legs = [-hipX, hipX].map((x, i) => { const hip = new H.THREE.Group(); hip.position.set(x, 0.95, Z.legs); body.add(hip); const side = legSide(i); card(legFront(i), 310 + i, { y: -0.97, parent: hip, name: `leg ${i}` }); card(side, 320 + i, { y: -0.97, z: behind(side, 0), ry: PROFILE, parent: hip, name: `leg ${i} side` }); return hip; });
  const face = P2.drawnPiece((gg, ink) => {
    gg.fillStyle = ink(skin); D.ell(gg, 0, 0.38, 0.36, 0.38);
    gg.fillStyle = ink(hair, 'print'); D.rect(gg, -0.3, 0.52, 0.6, 0.1, 0.05);
    gg.fillStyle = ink('#2a1608', 'print'); D.ell(gg, -0.12, 0.35, 0.04, 0.05); D.ell(gg, 0.12, 0.35, 0.04, 0.05);
    gg.fillStyle = ink('#c9845a', 'print'); for (const fx of [-0.2, -0.16, 0.16, 0.2]) D.ell(gg, fx, 0.25, 0.015, 0.015);
    gg.fillStyle = ink('#7a3a22', 'print'); D.rect(gg, -0.06, 0.17, 0.12, 0.03, 0.015);
  }, { w: 0.8, h: 0.8, name: 'face' });
  card(face, 304, { y: 1.88, z: Z.face, back: plain(capeSide), name: 'face' });
  const hatY = 2.42, headY = 1.86;
  const headSide = P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(P2.shade(skin, -0.04)); D.ell(gg, 0, 0.38, 0.34, 0.38); gg.fillStyle = ink(capeSide); D.ell(gg, -0.12, 0.44, 0.26, 0.34); gg.fillStyle = ink('#2a1608', 'print'); D.ell(gg, 0.22, 0.35, 0.03, 0.045); }, { w: 0.75, h: 0.8, name: 'head side' });
  const headSideZ = behind(headSide, Z.face), headBack = headSideZ + ext(headSide).x0;
  card(headSide, 305, { y: headY, z: headSideZ, ry: PROFILE, name: 'head side', cut: band(headSide[0], jacketTop + GAP - headY, hatY - GAP - headY) });
  // 兜帽：前面一张盖住额头的帽檐，侧面一张兜帽尖朝后
  const hood = (c) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.poly(gg, [[-0.38, 0], [0.38, 0], [0.3, 0.3], [0.05, 0.46], [-0.3, 0.32]]); gg.fillStyle = ink(P2.shade(c, -0.22)); D.rect(gg, -0.39, 0, 0.78, 0.09, 0.04); gg.fillStyle = ink(lining, 'print'); D.rect(gg, -0.3, 0.14, 0.6, 0.03); }, { w: 0.8, h: 0.5, name: 'hood' });
  card(hood(cape), 306, { y: hatY, z: Z.hat, name: 'hood' });
  const hoodSide = hood(P2.shade(cape, -0.06));
  card(hoodSide, 307, { y: hatY, z: behind(hoodSide, Z.face), ry: PROFILE, name: 'hood side' });
  const armArt = (c, name) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(c); D.rect(gg, -0.1, 0.14, 0.2, 0.66, 0.09); gg.fillStyle = ink(lining); D.rect(gg, -0.1, 0.12, 0.2, 0.08, 0.04); gg.fillStyle = ink(skin); D.ell(gg, 0, 0.08, 0.09, 0.08); }, { w: 0.3, h: 0.85, name });
  const shoulderX = jx.x1 + ext(armArt(cape, 'arm')).x1 + SIDE;
  const arms = [-shoulderX, shoulderX].map((x, i) => { const sh = new H.THREE.Group(); sh.position.set(x, 1.98, Z.jacket); body.add(sh); const side = armArt(capeSide, `arm ${i} side`); card(armArt(cape, `arm ${i}`), 330 + i, { y: -0.8, parent: sh, name: `arm ${i}` }); card(side, 340 + i, { y: -0.8, z: behind(side, 0), ry: PROFILE, parent: sh, name: `arm ${i} side` }); return sh; });
  // 小提灯：挂在右手下面，灯罩是暖黄的
  const lantern = P2.drawnPiece((gg, ink) => { gg.fillStyle = ink('#3a3430'); D.rect(gg, -0.16, 0, 0.32, 0.06); D.rect(gg, -0.16, 0.36, 0.32, 0.06); D.poly(gg, [[-0.1, 0.42], [0.1, 0.42], [0, 0.56]]); gg.fillStyle = ink(C.amber); D.rect(gg, -0.12, 0.06, 0.24, 0.3, 0.03); gg.fillStyle = ink('#fff0c0', 'print'); D.ell(gg, 0, 0.2, 0.04, 0.07); }, { w: 0.4, h: 0.6, name: 'lantern' });
  card(lantern, 350, { y: -0.8 - GAP - ext(lantern).y1, ry: PROFILE, parent: arms[1], name: 'lantern' });
  // 背上的靛蓝包袱
  const bundle = (side) => P2.drawnPiece((gg, ink) => { gg.fillStyle = ink(side ? '#33496a' : '#3c5478'); D.rect(gg, side ? -0.22 : -0.32, 0, side ? 0.44 : 0.64, 0.8, 0.22); gg.fillStyle = ink('#e8dcc0', 'print'); for (let k = 0; k < 3; k++) D.ell(gg, (side ? -0.1 : -0.16) + k * (side ? 0.1 : 0.16), 0.3 + (k % 2) * 0.22, 0.04, 0.04); gg.fillStyle = ink('#8a5a26', 'print'); D.rect(gg, side ? -0.22 : -0.32, 0.56, side ? 0.44 : 0.64, 0.05); }, { w: 0.75, h: 0.85, name: 'bundle' });
  const bundleSide = bundle(true), bs = ext(bundleSide), bundleY = 1.0, DEPTH = 0.25;
  const bundleSideZ = jacketBack - GAP - bs.x1, bundleZ = bundleSideZ + bs.x1 - DEPTH - GAP - T / 2;
  card(bundleSide, 361, { x: T + SIDE, y: bundleY, z: bundleSideZ, ry: PROFILE, name: 'bundle side', cut: band(bundleSide[0], bs.x1 - DEPTH, 9, 0) });
  card(bundle(false), 360, { y: bundleY, z: Math.min(bundleZ, headBack - T / 2 - GAP), name: 'bundle' });
  const legLen = 0.97 * 1.25, stepLen = 1.2, R = stepLen / (2 * legLen);
  const leg = (ph, gait) => { const u = (ph / Math.PI) % 2, A = gait * R; if (u >= 1) return A * (3 - 2 * u); const e = u * u * (3 - 2 * u); return A * (2 * e - 1); };
  g.userData.stride = (walked, gait) => { const ph = walked / stepLen * Math.PI, l0 = leg(ph, gait), l1 = leg(ph + Math.PI, gait); legs[0].rotation.x = -l0; legs[1].rotation.x = -l1; arms[0].rotation.x = l0 * 0.7; arms[1].rotation.x = l1 * 0.7 * 0.3; body.position.y = Math.abs(Math.sin(ph)) * 0.05 * gait; };
  return g;
};

// ---- 地标：小屋、平石、人物和东西 -----------------------------------------------------------------------------
// 小屋：竖板墙、一扇亮着的小窗、敞着的门，茅草顶；门朝镜头
const paintPlanks = (P, { door = false, window = false } = {}) => {
  const { box, g, r } = P;
  P.gradient(P2.shade(C.wood, 0.12), P2.shade(C.wood, -0.1), 0.5); P.felt(0.9);
  P.layer((gg) => { for (let i = 0; i < 9; i++) { gg.fillStyle = i % 2 ? P2.shade(C.wood, -0.08) : P2.shade(C.wood, 0.06); gg.fillRect(box.x0 + box.w * i / 9, box.y0 - 1, box.w / 9 - box.w * 0.006, box.h + 2); } }, C.wood, { lip: 0.5, shadow: 0.3 });
  P.marks('tick', { color: P2.shade(C.wood, -0.4), alpha: 0.4, size: 0.04, angle: 1.57 });
  P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h * 0.12), '#5c5c50', { lip: 0.6 });   // 泡过水的墙脚
  if (window) P.layer((gg) => { const w = box.w * 0.16, h = box.h * 0.22, x = box.x0 + box.w * 0.72, y = box.y0 + box.h * 0.5; gg.fillStyle = '#3a3028'; gg.fillRect(x - w * 0.62, y - h * 0.62, w * 1.24, h * 1.24); gg.fillStyle = C.amber; gg.fillRect(x - w / 2, y - h / 2, w, h); gg.fillStyle = '#3a3028'; gg.fillRect(x - w * 0.04, y - h / 2, w * 0.08, h); gg.fillRect(x - w / 2, y - h * 0.04, w, h * 0.08); }, C.amber, { lip: 0.7 });
  if (door) P.layer((gg) => { const w = box.w * 0.2, h = box.h * 0.72, x = box.x0 + box.w * 0.32; gg.fillStyle = '#2e2622'; gg.fillRect(x - w / 2, box.y0, w, h); gg.fillStyle = P2.rgba(C.amber, 0.5); gg.fillRect(x - w * 0.3, box.y0 + h * 0.1, w * 0.6, h * 0.4); }, '#2e2622', { lip: 0.6 });
  if (door) P.layer((gg) => { gg.fillStyle = '#9a9a86'; for (let i = 0; i < 3; i++) { const x = box.x0 + box.w * (0.52 + i * 0.07); gg.beginPath(); gg.moveTo(x, box.y0 + box.h * 0.86); gg.lineTo(x + box.w * 0.05, box.y0 + box.h * 0.86); gg.lineTo(x + box.w * 0.035, box.y0 + box.h * (0.42 + r() * 0.1)); gg.closePath(); gg.fill(); } }, '#9a9a86', { lip: 0.6 });   // 门边挂着的渔网
  P.innerShade(P2.shade(C.wood, -0.6), { alpha: 0.32, blurPx: 10 });
};
const paintThatch = (P) => {
  const { box } = P;
  P.gradient(P2.shade(C.thatch, 0.08), P2.shade(C.thatch, -0.16), 0.4); P.felt(0.8);
  for (let k = 0; k < 4; k++) P.layer((gg) => gg.fillRect(box.x0 - 1, box.y0 + box.h * k / 4 - 1, box.w + 2, box.h * 0.2), P2.shade(C.thatch, -0.05 + k * 0.05), { lip: 0.8, shadow: 0.5 });
  P.marks('hatch', { color: P2.shade(C.thatch, -0.4), alpha: 0.45, size: 0.05, angle: 1.45 });
  P.marks('hatch', { color: P2.shade(C.thatch, 0.3), alpha: 0.3, size: 0.06, angle: 1.7 });
  P.innerShade(P2.shade(C.thatch, -0.6), { alpha: 0.35, blurPx: 10 });
};
const paintStoneDeck = (P) => {
  const { box, g } = P, c = '#b8b4a6';
  P.gradient(P2.shade(c, 0.08), P2.shade(c, -0.1), 0.5); P.felt(1.1);
  P.marks('dot', { color: P2.shade(c, -0.4), alpha: 0.4, size: 0.03, density: 0.5 });
  // 两个跪出来的浅窝
  P.layer((gg) => { for (const dx of [-0.13, 0.13]) { gg.beginPath(); gg.ellipse(box.x0 + box.w * (0.5 + dx), box.y0 + box.h * 0.38, box.w * 0.075, box.h * 0.12, 0, 0, 7); gg.fill(); } }, P2.shade(c, -0.22), { lip: 0, shadow: 0, shade: 0.5 });
  P.layer((gg) => { for (const [x, y, w, h] of [[0.12, 0.7, 0.18, 0.12], [0.75, 0.2, 0.14, 0.1], [0.8, 0.75, 0.1, 0.08]]) { gg.beginPath(); gg.ellipse(box.x0 + box.w * x, box.y0 + box.h * y, box.w * w / 2, box.h * h / 2, 0.3, 0, 7); gg.fill(); } }, P2.rgba(C.puddle, 0.9), { lip: 0, shadow: 0 });   // 积水
  P.marks('tick', { color: P2.shade(c, -0.35), alpha: 0.3, size: 0.05, angle: 0.3 });
  P.innerShade(P2.shade(c, -0.55), { alpha: 0.3, blurPx: 10 });
};
const paintStoneFace = (P) => { const c = '#9a988c'; P.gradient(P2.shade(c, 0.06), P2.shade(c, -0.2), 0.5); P.marks('brick', { color: P2.shade(c, -0.45), alpha: 0.45, size: 0.12 }); P.layer((g) => g.fillRect(P.box.x0 - 1, P.box.y0 - 1, P.box.w + 2, P.box.h * 0.3), '#6e7c6a', { lip: 0.5 }); P.innerShade(P2.shade(c, -0.6), { alpha: 0.35, blurPx: 6 }); };

const ACTORS = {};   // 实体 id → { slots: { key: { x, z, handle } }, shown }
function actor(id, slots, make, o = {}) {
  const A = { slots: {}, shown: null };
  for (const [key, [x, z, extra = {}]] of Object.entries(slots)) {
    const [pts, paint] = make();
    const h = popup(pts, paint, { x, z, yaw: extra.yaw ?? 0, scale: o.scale ?? 1, sway: o.sway ?? 0.1, order: 999 });
    A.slots[key] = { x, z, h, place: extra.place, top: P2.bbox(pts).h * (o.scale ?? 1) };   // top：头顶多高，给界面挂记号
  }
  ACTORS[id] = A;
}

function buildWorld() {
  // 小屋
  {
    const node = boxFold({ w: HUT.w, d: HUT.d, wallH: HUT.wallH, roofH: HUT.roofH, paper: H.paper, seed: 71, print: H.cardOpts(HUT.x, HUT.z),
      paints: { front: (P) => paintPlanks(P, { door: true, window: true }), gable: (P) => paintPlanks(P, { window: false }), roof: paintThatch } });
    const h = popup(null, null, { node, height: HUT.wallH + HUT.roofH, x: HUT.x, z: HUT.z, yaw: 0.12, solid: 3.2 });
    H.glowing(h.group); H.lamp(HUT.x + 0.8, 1.6, HUT.z + HUT.d / 2 + 1.6, 1.1, 10);
    mark(HUT.x, HUT.z, 4.6);
    popup(...K.woodpile(), { x: HUT.x - 3.9, z: HUT.z + 1.2, yaw: 0.3 });
    popup(...K.netframe(), { x: HUT.x + 4.6, z: HUT.z - 0.4, yaw: -0.2 });
    popup(...K.bucket(), { x: HUT.x + 3.4, z: HUT.z + 2.9 });
    popup(...K.stool(), { x: HUT.x - 0.9, z: HUT.z + 3.6, yaw: 0.1 });
    popup(...K.fishrack(), { x: HUT.x - 4.4, z: HUT.z + 4.2, yaw: 0.4 });
    mark(HUT.x, HUT.z + 3.8, 2.2);
    // 院子：编篱一段一张，挡人；院门两根门柱对着来的路
    for (const run of FENCE) for (let i = 1; i < run.length; i++) {
      const a = run[i - 1], b = run[i], s = along(a, b);
      popup(...LM.fence(s.len), { x: s.x, z: s.z, yaw: s.yaw, sway: 0 });
      walk.wall(a[0], a[1], b[0], b[1], { r: 0.3, name: 'fence' });
    }
    GATE.forEach(([x, z], i) => { popup(...LM.post(i ? 0 : -1), { x, z, scale: 1.15 }); walk.solid(x, z, 0.3); });
    mark(-17.8, 3.6, 4.4);
  }
  // 平石：伸进湖里的低石台，可以走上去；下水的石阶印在水上
  {
    const node = platform({ w: FLAT.w, d: FLAT.d, h: FLAT.h, paper: H.paper, seed: 141, paints: { face: paintStoneFace, deck: paintStoneDeck, support: paintStoneFace }, print: H.cardOpts(FLAT.x, FLAT.z) });
    node.name = 'flat stone';
    popup(null, null, { node, height: FLAT.h, x: FLAT.x, z: FLAT.z, level: true });
    walk.add(node); H.spots.flat = [FLAT.x, FLAT.z];
    mark(FLAT.x, FLAT.z - FLAT.d / 2, 4.6);
    for (const [dx, dz] of [[-4.6, -0.2], [4.8, 0.3]]) popup(...K.reeds(), { x: FLAT.x + dx, z: FLAT.z + dz + 0.6, sway: 0.7, scale: 0.9 });
    for (const s of [-1, 1]) popup(...LM.mooring(), { x: FLAT.x + s * (FLAT.w / 2 + 0.45), z: FLAT.z - FLAT.d + 0.5, scale: 1.3 });
  }
  // 石滩：几块大湿石围出一道石缝，女孩站在里面
  {
    for (const [x, z, s] of [[-12.6, -9.0, 1.2], [-9.0, -9.4, 1.0], [-14.8, -7.6, 0.9], [-6.4, -8.2, 0.8], [-16.5, -9.6, 1.1]]) popup(...K.rock(), { x, z, scale: s, solid: 0.9 * s });
    for (const [x, z] of [[-16.0, -5.2], [-6.8, -5.4], [-13.4, -5.8], [-5.2, -6.6]]) popup(...K.pebbles(), { x, z, yaw: (rnd() - 0.5) * 0.6, scale: 0.8 + rnd() * 0.3 });
    popup(...K.cairn(), { x: -4.4, z: -9.0, scale: 1.0 });
    mark(-10, -7.6, 3.5);
  }
  // 北岸：搁浅的平底船、石堆、一根拴船桩
  {
    popup(...K.punt(), { x: 12, z: shoreZ(12) + 1.6, yaw: -0.35, scale: 1.1 });
    popup(...K.cairn(), { x: 15.5, z: 0.2 });
    popup(...K.rock(), { x: 7.5, z: shoreZ(7.5) + 1.3, scale: 0.8 });
    mark(12, shoreZ(12) + 1.6, 3);
    // 晾网杆立在泥场靠湖那头的水边：镜头低，杆子要是立在泥场中间，主角走到它后面会被网整个挡住；水边就绕不到背后了。路口一根指路牌
    popup(...LM.netPoles(), { x: NET.x, z: NET.z, scale: 1.25, sway: 0.15, sight: true }); walk.wall(NET.x - 2.3, NET.z, NET.x + 2.3, NET.z, { r: 0.4, name: 'net' });
    mark(NET.x, NET.z, 3); mark(13.6, -3.2, 2.6);                     // 泥场空着
    popup(...K.bucket(), { x: 11.4, z: -2.6, scale: 0.9 }); popup(...K.netframe(), { x: 16.6, z: -2.0, yaw: -0.3, scale: 0.8 });
    popup(...LM.sign(), { x: 4.4, z: 3.1, scale: 1.2 }); walk.solid(4.4, 3.1, 0.3); mark(4.4, 3.1, 1.6);
    // 出口：路两边两根门柱，北边那根挂着朝外的箭头
    for (const [x, z, s] of [[28.6, 3.9, 1], [28.1, 8.3, 0]]) { popup(...LM.post(s), { x, z, scale: 1.3 }); walk.solid(x, z, 0.3); mark(x, z, 1.4); }
    for (const P of Object.values(PLACES)) mark(P.x, P.z, P.r * 0.55);   // 每处地方中间空出来，留给那里的人和东西
  }
  // 人物和东西：每个可能出现的地方先摆好，按局面立起或倒下
  actor('char:girl', { 'loc:lake_stones': [-10.8, -8.2], 'loc:lake_hut': [HUT.x + 2.6, HUT.z + 3.4], 'loc:lake_flat': [FLAT.x + 1.8, FLAT.z - 1.8], 'loc:lake_north': [9, 0.2] }, () => [girlPiece()[0], girlPiece()[1]], { scale: 2.0 });
  actor('char:laoya', { 'loc:lake_hut': [HUT.x - 0.9, HUT.z + 3.75], 'loc:lake_flat': [FLAT.x - 1.8, FLAT.z - 1.6], 'loc:lake_stones': [-5.8, -7.4], 'loc:lake_north': [10.5, 0.6] }, () => [laoyaPiece()[0], laoyaPiece()[1]], { scale: 1.75 });
  actor('item:hairband', { 'loc:lake_stones': [-9.6, -7.0], 'loc:lake_flat': [FLAT.x + 0.4, FLAT.z - 3.2] }, () => [bandPiece()[0], bandPiece()[1]], { scale: 2.0, sway: 0 });
  actor('item:ring', { 'loc:lake_hut': [HUT.x + 1.6, HUT.z + 3.9], 'loc:lake_flat': [FLAT.x, FLAT.z - 1.4] }, () => [ringPiece()[0], ringPiece()[1]], { scale: 1.6, sway: 0 });
  popup(...tablePiece(false), { x: HUT.x + 1.6, z: HUT.z + 3.55, scale: 1.5 });
  walk.solid(HUT.x + 1.6, HUT.z + 3.55, 0.9);                     // 小桌和屋子挡人：绕着走
  { const x0 = HUT.x - HUT.w / 2, x1 = HUT.x + HUT.w / 2, z0 = HUT.z - HUT.d / 2, z1 = HUT.z + HUT.d / 2;
    for (const [a, b, c, d] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) walk.wall(a, b, c, d, { r: 0.35, name: 'hut' }); }
  mark(-10.8, -8.2, 1.4);

  // 湖上的生命：水鸭、浅水里的鹭
  for (const [x, z, s, yaw] of [[-3, -17, 1.0, 0.4], [-1.4, -18.2, 0.8, -0.3], [12, -16, 0.9, 0.2]]) LIFE.floaters.push([popup(EX.critter.duck(1.5, { body: '#8a7a5a', head: '#3e5a4a' })[0], EX.critter.duck(1.5, { body: '#8a7a5a', head: '#3e5a4a' })[1], { x, z, yaw, scale: s }), 0.5]);
  popup(...K.heron(), { x: -20, z: shoreZ(-20) - 1.2, scale: 1.3 });

  // 远岸：被上沿切掉的层叠山影和一排柳。镜头低，上沿看得很远：近的一层三五组，后面再一层连成片、更大更淡的远山，
  // 主角走到湖边时上沿也还是山，不露出地
  for (let x = -70; x <= 78; x += 12 + rnd() * 4) popup(...K.farHill(), { x, z: FAR_Z - 11 - rnd() * 3, scale: 1.0 + rnd() * 0.3 });
  for (const [hx, hz] of [[-44, FAR_Z - 3.5], [-20, FAR_Z - 3], [8, FAR_Z - 4], [32, FAR_Z - 3], [55, FAR_Z - 3.5]]) for (let k = 0; k < 3; k++) popup(...K.hill(k), { x: hx + (k - 1) * 1.4, z: hz + k * 1.3 });
  for (let x = -60; x <= 66; x += 7 + rnd() * 3) popup(willowShape(5, 7), paintWillow('#6f8268'), { x, z: FAR_Z - 0.8 + rnd(), cross: true, sway: 0.5, scale: 0.9 + rnd() * 0.3 });

  // 岸边的芦苇：沿着湖岸一丛一丛，避开平石、石滩女孩那一块和路口
  rnd = P2.rng(202);
  for (let x = -40; x <= 44; x += 2.2 + rnd() * 1.8) {
    const z = shoreZ(x) + 0.3 + rnd() * 1.2;
    if (Math.abs(x - FLAT.x) < 5 || (x > -13 && x < -7) || !free(x, z, -1.2)) continue;
    popup(...K.reeds(), { x, z, sway: 0.8, scale: 0.9 + rnd() * 0.35 });
  }
  // 两岸的大树：垂柳和桤木。都在走动范围外面、水边或封死的角上，主角走不到它们背后（镜头低，一棵树就能把人整个吞掉）；
  // 擦着树冠边走过时镜头稍抬或稍偏让开（sight）。北岸水边那棵柳的十字片有一半朝岸上伸，第四项给它一圈挡人的范围：人走到垂枝边上就停
  for (const [x, z, kind, keep] of [[-23, -5, 'willow'], [-27.5, 5, 'alder'], [22.5, shoreZ(22.5) + 0.5, 'willow', 2.8], [33.5, -1, 'alder'], [34, 12, 'willow'], [-30, -2, 'alder']]) {
    if (!free(x, z, 0.5)) continue;
    if (keep) walk.solid(x, z, keep);
    if (kind === 'willow') popup(willowShape(6.5, 8.5), paintWillow(C.greenB), { x, z, cross: true, sway: 0.7, sight: true });
    else popup(P2.roughen(EX.shape.tree(rnd, { w: 6, h: 8.5, lobes: 8, canopy: 0.72, trunk: 0.24 }), rnd), EX.paintTree({ leaf: C.green, trunk: '#4e4236', ink: C.ink, accents: ['#a8b878', '#d8d0a8'] }, { trunkTop: 0.28 }), { x, z, cross: true, sway: 0.6, sight: true });
    mark(x, z, 3);
  }

  // 主角：开局在石滩上
  const doll = heroDoll(), hero = popup(null, null, { node: doll, height: 3.1, x: -7.5, z: -4.6, sway: 0.2, scale: 1.25 });
  H.setHero(hero, { stride: doll.userData.stride });
  mark(-7.5, -4.6, 2);

  // 填充：一片一片的小组合，不进水、不压路
  const cellSeed = (gx, gz, salt) => (Math.imul(Math.round(gx * 10), 73856093) ^ Math.imul(Math.round(gz * 10), 19349663) ^ Math.imul(salt, 83492791)) >>> 0;
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28];
  const lush = (x, z) => 0.5 + 0.26 * Math.sin(x * 0.13 + ph[0]) * Math.sin(z * 0.17 + ph[1]) + 0.18 * Math.sin(x * 0.21 + z * 0.15 + ph[2]);
  const placed = [];
  const DRESS = ['bush', 'bush', 'sedge', 'sedge', 'rock', 'rock', 'fern', 'fern', 'mushroom', 'reeds', 'pebbles', 'cairn'];
  const kindsFor = (n) => { const out = []; while (out.length < n) { const k = DRESS[Math.floor(rnd() * DRESS.length)]; if (!out.includes(k)) out.push(k); } return out; };
  // 走动范围的边上一排矮丛：西边、东边用灌丛，南边（镜头这一侧）只用矮的莎草、蕨和石头，挡不住走到边上的主角
  rnd = P2.rng(404);
  const hedge = (x, z, kinds, s) => { if (!free(x, z, -1.2) || placed.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.5)) return; placed.push([x, z]); const k = kinds[Math.floor(rnd() * kinds.length)], [pts, paint] = K[k](), want = s * (0.85 + rnd() * 0.3), sc = lowSouth(pts, want, x, z); if (sc >= want * 0.5) popup(pts, paint, { x, z, scale: sc, sway: SWAY.has(k) ? 0.6 : 0 }); };
  for (let z = shoreZ(WALK.x0) + 1.5; z <= WALK.z1 + 1; z += 1.9 + rnd() * 0.6) hedge(WALK.x0 - 1.7 + rnd() * 0.5, z, ['bush', 'sedge', 'fern', 'bush', 'rock'], 0.8);
  for (let x = WALK.x0 - 0.5; x <= WALK.x1 + 0.5; x += 1.7 + rnd() * 0.6) hedge(x, WALK.z1 + 1.9 + rnd() * 0.4, ['sedge', 'fern', 'sedge', 'pebbles', 'rock'], 0.7);
  for (let z = shoreZ(WALK.x1) + 1.5; z <= WALK.z1 + 1; z += 1.9 + rnd() * 0.6) if (Math.abs(z - 6.2) > 3.2) hedge(WALK.x1 + 1.7 + rnd() * 0.5, z, ['bush', 'sedge', 'fern', 'bush', 'rock'], 0.8);
  // 小屋背后那条窄地封起来：屋子又高又近，主角走到屋后会被整个挡住。东屋角一道矮丛连到水边（也是石滩的西头），
  // 西屋角一道接到走动范围的边上，经过那棵柳
  { const x0 = HUT.x - HUT.w / 2, x1 = HUT.x + HUT.w / 2, zb = HUT.z - HUT.d / 2;
    for (const [ax, az, bx, bz] of [[x1, zb, x1 + 0.4, -8], [x1 + 0.4, -8, x1 + 0.9, shoreZ(x1 + 0.9) - 0.8], [x0, zb, WALK.x0 - 0.4, zb - 0.2]]) {
      walk.wall(ax, az, bx, bz, { r: 0.45, name: 'hedge' });
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.6));
      for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t + (rnd() - 0.5) * 0.4, z = az + (bz - az) * t; if (z > shoreZ(x) + 0.3) hedge(x, z, ['bush', 'fern', 'sedge', 'bush', 'reeds'], 0.85); }
    } }
  // 走动范围里面疏一些，空地看得出来；外面密，是走不进去的荒地
  const inWalk = (x, z) => x > WALK.x0 && x < WALK.x1 && z < WALK.z1;
  const fill = (see) => { for (let gz = -14; gz <= 24; gz += 3.0) for (let gx = -46; gx <= 50; gx += 3.0) {
    rnd = P2.rng(cellSeed(gx, gz, 19));
    const x = gx + (rnd() - 0.5) * 2.4, z = gz + (rnd() - 0.5) * 2.4, l = lush(x, z), w = inWalk(x, z);
    if (!see(x, z, 0.1, 3) || l < (w ? 0.42 : 0.28) || !free(x, z, 1.2) || placed.some(([px, pz]) => Math.hypot(x - px, z - pz) < (w ? 3.8 : 2.9))) continue;
    placed.push([x, z]); group(x, z, kindsFor(3 + Math.floor(rnd() * 3)), 0.9);
  } };
  fill(H.inReach);
  for (let gz = -12; gz <= 22; gz += 2) for (let gx = -40; gx <= 44; gx += 2) {
    rnd = P2.rng(cellSeed(gx, gz, 69));
    const x = gx + (rnd() - 0.5) * 1.6, z = gz + (rnd() - 0.5) * 1.6, w = inWalk(x, z);
    if (!H.inReach(x, z, 0.05, 1) || lush(x, z) < (w ? 0.38 : 0.26) || !free(x, z, 0.3) || placed.some(([px, pz]) => Math.hypot(x - px, z - pz) < (w ? 2.4 : 1.8))) continue;
    placed.push([x, z]);
    const k = ['sedge', 'fern', 'pebbles', 'sedge', 'mushroom', 'rock'][Math.floor(rnd() * 6)], [pts, paint] = K[k](), yaw = (rnd() - 0.5) * 0.7, want = 0.6 + rnd() * 0.25, s = lowSouth(pts, want, x, z);
    if (s >= want * 0.5) popup(pts, paint, { x, z, yaw, scale: s, sway: SWAY.has(k) ? 0.6 : 0 });
  }
  // 下沿压着的大片芦苇和柳，虚掉：放在走动范围再往南，lowSouth 让它们矮到挡不住走到南边的主角
  rnd = P2.rng(303);
  for (const [x, z, s, kind] of [[-30, 19, 1.3, 'willow'], [-20, 17.5, 1.6, 'reeds'], [-9, 18, 1.5, 'reeds'], [2, 20, 1.25, 'willow'], [12, 17.5, 1.6, 'reeds'], [22, 19.5, 1.3, 'willow'], [34, 17.5, 1.5, 'reeds']]) {
    const [pts, paint] = kind === 'reeds' ? K.reeds() : [willowShape(6.5, 8.5), paintWillow(C.green)];
    popup(pts, paint, { x, z, cross: kind !== 'reeds', scale: lowSouth(pts, s, x, z), sway: kind === 'reeds' ? 0.7 : 0.6 });
  }
}

buildWorld();

// ---- 生命：雨丝、贴水的雾、漂着的水鸭、偶尔掠过的鸟 --------------------------------------------------------------
const life = createLife({ scene: H.scene, camera: H.camera, heroHeight: H.heroHeight, seed: 41, wind: [0.5, 0.2] });
const rain = life.fallers({ count: 260, cut: 'streak', streak: true, colors: ['#e8ecee', '#d4dade', '#f2f2ec'], size: [0.12, 0.2], fall: [5, 7], sway: 0.02, tumble: 0, land: 0.25, wind: 0.5 });
const mist = life.mist({ count: 9, color: '#e4e8e6', alpha: 0.12, y: 0.6 });
life.flock({ size: 4, every: 40, height: 3.2, colors: ['#3e4448', '#5a6064'] });
for (const [h, roam] of LIFE.floaters) life.critter(h.group, { behaviour: 'float', roam });
life.reset(H.target);
H.onStep((t, dt) => life.update(dt, H.target));
H.onRestart(() => life.reset(H.target));

H.start();

// ---- 天气：雨停、月出，运行中切换光（harness 的 mood 只在开局用） ---------------------------------------------------
const lights = { key: null, fill: null, sky: null, lamps: [] };
H.scene.traverse((o) => {
  if (o.isDirectionalLight) { if (o.castShadow) lights.key = o; else lights.fill = o; }
  else if (o.isHemisphereLight) lights.sky = o;
  else if (o.isPointLight) lights.lamps.push([o, o.intensity]);
});
let weatherNow = 'raintrue';   // 名字 + 是否在下雨
function setWeather(name, raining = name === 'rain') {
  if (name + raining === weatherNow || !MOODS[name]) return;
  weatherNow = name + raining;
  const M = MOODS[name], post = window.__papercraft.post;
  lights.key.color.set(M.key); lights.key.intensity = M.ki;
  if (M.dir) lights.key.position.copy(lights.key.target.position).addScaledVector(new H.THREE.Vector3(...M.dir).normalize(), 100);
  lights.fill.color.set(M.fill); lights.fill.intensity = M.fi;
  lights.sky.color.set(M.sky); lights.sky.groundColor.set(M.skyG); lights.sky.intensity = M.si;
  PAPER_LIGHT.leak.value.set(M.leak); PAPER_LIGHT.wrap.value = M.wrap ?? 0.3;
  for (const [L, base] of lights.lamps) L.intensity = base * (M.lamp / MOODS.rain.lamp);
  Object.assign(post.o, { hazeStart: 34, hazeEnd: 95, hazeAmount: 0.3, vignette: 0.03, shadowLift: 0.03 }, M.post); post.apply();
  rain.day = rain.night = raining ? 1 : 0;
  mist.day = mist.night = name === 'moon' ? 1.4 : name === 'rain' ? 1 : 0.5;
  life.setNight?.(name === 'moon' ? 1 : 0);
}

// ---- 交给玩法 -----------------------------------------------------------------------------------------------
// 人物和东西出现在新地方：旧位置的卡直接收走（不倒在地上），新位置的卡立起
const hideSlot = (s) => { s.h.set(0, 0); s.h.reset(0); s.h.group.visible = false; };
function showActor(id, key) {
  const A = ACTORS[id]; if (!A) return;
  key = key && A.slots[key] ? key : null;
  if (A.shown === key) return;
  const old = A.shown; A.shown = key;
  if (old) hideSlot(A.slots[old]);
  if (key) { const s = A.slots[key]; s.h.group.visible = true; s.h.set(1, 0.2); }
}
for (const A of Object.values(ACTORS)) for (const s of Object.values(A.slots)) hideSlot(s);
window.__actors = ACTORS;
startGame({ walkArea: WALK,
  H, PLACES, EXIT, ACTORS, showActor, setWeather,
  hero: () => window.__papercraft.heroPos,
  place: (x, z) => window.__papercraft.place(x, z),
  steer: (x, z) => window.__papercraft.steer(x, z),
});
