
import { createApi } from '../api.mjs';
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';

// 自锚①：写在文件开头，因为「整份读再写回」砍的是尾部——
// 锚放末尾会和被砍掉的那几节一起消失，检查照样绿。这里先数自己。
{
  const self = readFileSync(new URL(import.meta.url), 'utf8');
  const own = self.split('\n').length;
  const bytes = Buffer.byteLength(self, 'utf8');
  // 门槛只在这个常量里写一次。理由：余量必须严格小于「能被整段砍掉的最小一节」，
  // 我这份最小一节 29 行，所以门槛取「真实行数 − 29」左右，留 24 行余量。
  const FLOOR = 560;
  if (own < FLOOR) {
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行 / ' + bytes + ' 字节（门槛 ' + FLOOR + ' 行）——尾部被截断过，检查已不完整');
    process.exit(1);
  }
  // a9 ⑤⑨：只报数字，不下「没被截断」这种肯定句；数字全在运行时算，注释不复述。
  console.log('自锚①：本文件 ' + own + ' 行 / ' + bytes + ' 字节（门槛 ' + FLOOR + ' 行）');
}

const problems = [];
// 先判「读到了东西」，再判内容——两件事各一条断言（a9 ②）
const present = (v, label) => { const ok = v !== null && v !== undefined; check(ok, label + '（读到了结果）'); return ok; };
let checked = 0;
const routes = new Set();
const check = (ok, msg) => { checked++; if (!ok) problems.push(msg); console.log((ok?'（对）':'（错）') + ' ' + msg); };

const a = createApi();
const respond = typeof a === 'function' ? a : a.respond;
const src = await fs.readFile('content/parts/a15-weir.json','utf8');

class BrokenRoute extends Error {}
async function replay(id, strict = true) {
  routes.add(id);
  try { return await replayInner(id); }
  catch (e) {
    if (!(e instanceof BrokenRoute)) throw e;
    if (!strict) return null;
    problems.push(e.message); checked++;
    console.log('（错） ' + e.message);
    return null;
  }
}
async function replayInner(id, strict) {
  const reg = JSON.parse(await fs.readFile('records/starts/' + id + '.json', 'utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  let last = null;
  for (const act of reg.actions) {
    const r = await respond({op:'choose', state: st, ...act});
    if (r.error) throw new BrokenRoute(id + ' 在 ' + JSON.stringify(act) + ' 处断了：' + r.error);
    st = r.state; last = r;
  }
  const ch = await respond({op:'choices', state: st});
  const v = ch.audit?.view ?? {};
  return { st, mode: ch.mode, choices: ch.choices.map(x=>x.id), disabled: ch.choices.filter(x=>x.disabled).map(x=>x.id), facts: v.facts ?? [], things: v.knownThings ?? [], holders: v.holders ?? {}, place: v.places?.player, numbers: v.numbers ?? {}, r: last };
}
async function snapshot(st) {
  const ch = await respond({op:'choices', state: st});
  const v = ch.audit?.view ?? {};
  const snap = { st, mode: ch.mode, choices: ch.choices.map(x=>x.id), disabled: ch.choices.filter(x=>x.disabled).map(x=>x.id), facts: v.facts ?? [], things: v.knownThings ?? [], holders: v.holders ?? {}, place: v.places?.player, numbers: v.numbers ?? {} };
  for (const k of ['choices', 'disabled', 'facts']) if (!Array.isArray(snap[k])) throw new Error('snapshot 少采集了 ' + k + ' 字段');
  return snap;
}
// 沿河现在是四个独立 area（a3 定的最终拓扑），不再同区直连。
// 断言里写「去旧营/去南头」时用这两个，免得每处都手写三跳、拓扑一变就全断。
const WAY = {
  toCampFromSouth: 'way_bank_south_camp',
  toSouthFromCamp: 'way_bank_camp_south',
  toCampFromPath: 'way_bank_path_camp',
  toPathFromCamp: 'way_bank_camp_path',
  toReedsFromPath: 'way_bank_path_reeds',
  toPathFromReeds: 'way_bank_reeds_path',
};
// 从当前局面往目标走：只走「眼下确实可选」的那几跳，走不动就返回 null。
async function walkTo(st, target) {
  const chain = {
    'loc:riverbank_camp': ['way_bank_south_camp', 'way_bank_path_camp', 'way_bank_reeds_path'],
    'loc:riverbank_south': ['way_bank_camp_south'],
  }[target] ?? [];
  let cur = st;
  for (let guard = 0; guard < 6; guard++) {
    const ch = await respond({op:'choices', state: cur});
    if (ch.audit?.view?.places?.player === target) return cur;
    const hop = chain.find(id => ch.choices?.some(x => x.id === id && !x.disabled));
    if (!hop) {
      // 南头/旧营之外的回程：也试通用那几条
      const any = ['way_bank_camp_south','way_bank_south_camp','way_bank_path_camp','way_bank_camp_path','way_bank_reeds_path','way_bank_path_reeds']
        .find(id => ch.choices?.some(x => x.id === id && !x.disabled));
      if (!any) return null;
      const r = await respond({op:'choose', state: cur, choice: any});
      if (r.error) return null;
      cur = r.state;
      continue;
    }
    const r = await respond({op:'choose', state: cur, choice: hop});
    if (r.error) return null;
    cur = r.state;
  }
  return null;
}

// 失败时返回 null，但把原因挂在 null 上（take 的调用者常常紧接着读 .st）。
// 用法：如果下一步要读 x.st，先 `if (!x) { check(false, ...); }`——否则第一个坏点会把后面全带走。
async function take(st, id, outcome) {
  const r = await respond({op:'choose', state: st, choice: id, ...(outcome?{outcome}:{})});
  if (r.error) {
    const why = id + '：' + r.error;
    // 记在全局，供后面对照；不自己 check，避免每个调用点重复报同一条
    (globalThis.__takeErrors ??= []).push(why);
    return null;
  }
  return { ...(await snapshot(r.state)), r };
}
// 安全的解引用：null 时记一条具体原因，并返回兜底对象，避免 TypeError 吞掉后面全跑不到的断言。
function need(x, label) {
  if (x) return x;
  const why = globalThis.__takeErrors?.at(-1) ?? '（没有原因）';
  check(false, label + ' 走不到——' + why);
  return { st: null, choices: [], disabled: [], facts: [], things: [], holders: {}, numbers: {}, r: null };
}

// ---------- 0. 人物开屏就要有一件「手能做的」（a9-88：不能只是「打量」的换词） ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-entry.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const open = await take(st, 'open:char:lao_geng');
  const first = open ? open.choices.filter(x => x !== 'back') : [];
  check(open !== null && first.some(x => x !== 'look_geng'),
    '和老耿打交道，开屏就不止「打量」一项（' + first.join('/') + '）');
  const bucket = open && need(await take(open.st, 'look_bucket'), 'look_bucket');
  check(bucket !== null, '开屏那件手能做的事点得动');
  check(bucket && bucket.things.includes('geng_bucket'), '拎起桶能看出东西来（不是空动作）');
}

// ---------- 1. 入口与到场 ----------
const entry = await replay('weir-entry', false);
check(entry && entry.choices.includes('open:char:lao_geng'), '旧营里点得开老耿');
check(entry && entry.mode === 'walk', '旧营是走动状态，不是卡在菜单里');

// ---------- 2. 收场：最后一步就是写收场的那一下 ----------
const taken = await replay('weir-box-taken', false);
check(taken && taken.r?.changes?.length > 0, '取匣子这一步本身有变化（不是空走）');
check(taken && taken.facts.includes('weir_box_taken'), '取走匣子这一步写出 weir_box_taken');
check(taken && taken.holders['item:sealed_box'] === 'player', '同一步把 sealed_box 交到玩家手上');

const reported = await replay('weir-box-reported', false);
check(reported && reported.facts.includes('weir_box_reported'), '劝他送驿铺这一步写出 weir_box_reported');

// ---------- 3. 判定类：只有成了的那几档写收场 ----------
for (const outcome of ['success','partial','failure']) {
  const reg = JSON.parse(await fs.readFile('records/starts/weir-box-seen.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const hit = await take(st, 'break_weir', outcome);
  check(hit !== null && hit.r?.outcome === outcome, '拆梁能落到 ' + outcome + ' 这一档');
  const wrote = hit.facts.includes('weir_broken');
  check(wrote === (outcome !== 'failure'), outcome === 'failure' ? '失败不写收场 weir_broken' : outcome + ' 写了收场 weir_broken');
  if (outcome === 'failure') check(hit.choices.includes('break_weir'), '失败以后还能再拆，不是死路');
}

// ---------- 4. 三条收场互斥 ----------
const brk = await replay('weir-broken', false);
check(brk && !brk.facts.includes('weir_box_taken') && !brk.facts.includes('weir_box_reported'), '拆了梁就没有另两条收场');

// ---------- 5. 门槛：说 / 不说 决定后面能做什么 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-box-seen.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  // 这个起点停在南头；老耿在旧营，得先往回走一站（a3 把沿河拆成四个 area 以后不再同区直连）
  const back1 = await take(st, 'back');
  const backCamp = need(await take(back1.st, 'way_bank_south_camp'), 'way_bank_south_camp');
  const g2 = need(await take(backCamp.st, 'open:char:lao_geng'), 'open:char:lao_geng');
  const lk = need(await take(g2.st, 'look_geng'), 'look_geng');
  check(!lk.choices.includes('report_box'), '只打量过、没问过匣子，劝他送驿铺这一项不出现');
  const ab = need(await take(lk.st, 'ask_box'), 'ask_box');
  check(ab.choices.includes('report_box'), '问过匣子以后，劝他送这一项出现');
  check((ab.numbers['trust(char:lao_geng)'] ?? 0) < 1, '但这时候交情还不够');
  check(ab.disabled.includes('report_box'),
    '【早】交情不够时，劝他送驿铺「出现但选不了」（disabled），不是悄悄消失');
  // 这里「点不动」是预期结果，不能用 need（need 会把拒绝记成失败）
  const refused = await take(ab.st, 'report_box');
  check(refused === null, '【早】硬点劝他送驿铺被拒绝，世界没有因此改变');
  // 【晚】陪他坐过以后，同一项当场就松开。
  // 这个起点（weir-box-seen）里 look_geng 已经点过，所以入营时 sit_by_him 已经不在——
  // 已经坐过就直接读当前屏，没坐过才补一次。
  const alreadySat = backCamp.numbers?.['trust(char:lao_geng)'] >= 1;
  const sit2 = alreadySat ? ab : need(await take(ab.st, 'sit_by_him'), 'sit_by_him');
  check(sit2 !== null && !sit2.disabled.includes('report_box'),
    '【晚】陪坐过以后，同一项不再是「选不了」，门槛真的随交情松开');
  const nowOk = sit2 && need(await take(sit2.st, 'report_box'), 'report_box');
  check(nowOk !== null && nowOk.facts.includes('weir_box_reported'),
    '【晚】门槛松开以后，当场就能把这件事托给他');
}

// ---------- 5c. 三条收场真的互锁：任何两条都不能在同一趟里都成立 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-box-seen.json','utf8'));
  const fresh = async () => { let st=(await respond({op:'new',seed:reg.seed})).state; for (const a of reg.actions) st=(await respond({op:'choose',state:st,...a})).state; return st; };
  const step = async (st, id, out) => { const r = await respond({op:'choose',state:st,choice:id,...(out?{outcome:out}:{})}); return r.error ? null : r.state; };
  const facts = async st => (await respond({op:'choices',state:st})).audit?.view?.facts ?? [];
  const ids = async st => (await respond({op:'choices',state:st})).choices?.map(x=>x.id) ?? [];
  const DONE = ['weir_box_taken','weir_box_reported','weir_broken'];

  // 组合一：先看匣子 -> 拿走，之后拆梁与劝送都不该还在
  for (const [name, first, second] of [
    ['拿匣子后拆梁', ['take_box'], 'break_weir'],
    ['拿匣子后劝送', ['take_box'], 'report_box'],
    // weir-box-seen 起点已经看过梁与匣子，直接从拆梁起
    ['拆梁后拿匣子', ['break_weir'], 'take_box'],
    ['拆梁后劝送',   ['break_weir'], 'report_box'],
  ]) {
    let st = await fresh();
    let died = null;
    for (const s of first) {
      const isBreak = s === 'break_weir';
      const n = await step(st, s, isBreak ? 'success' : null);
      if (!n) { died = s; break; }
      st = n;
    }
    if (died) { check(false, '组合『' + name + '』的准备步骤 ' + died + ' 走不通'); continue; }
    const got = (await facts(st)).filter(f => DONE.includes(f));
    check(got.length === 1, '【互锁】组合『' + name + '』只留下一个收场（实际：' + got.join(',') + '）');
    const left = await ids(st);
    check(!left.includes(second), '【互锁】组合『' + name + '』之后，' + second + ' 不再可选');
  }
}

// ---------- 5b. 反向断言：收紧门槛以后，那一档仍然到得了 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-entry.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  // 从入口一路走到能送驿铺那一档，证明门槛没有把关死
  const o1 = st && await take(st, 'open:char:lao_geng');
  const l1 = o1 && need(await take(o1.st, 'look_geng'), 'look_geng');
  const s1 = l1 && need(await take(l1.st, 'sit_by_him'), 'sit_by_him');     // 建立交情
  const b1 = s1 && need(await take(s1.st, 'back'), 'back');
  const toSouth = b1 && await walkTo(b1.st, 'loc:riverbank_south');
  const w2 = toSouth && await take(toSouth, 'open:item:weir');
  const w3 = w2 && need(await take(w2.st, 'look_weir'), 'look_weir');      // 先看这道梁
  const w4 = w3 && need(await take(w3.st, 'look_box'), 'look_box');       // 才看得见匣子
  const b2 = w4 && need(await take(w4.st, 'back'), 'back');
  const toCamp = b2 && await walkTo(b2.st, 'loc:riverbank_camp');
  const g2 = toCamp && await take(toCamp, 'open:char:lao_geng');
  const ab = g2 && need(await take(g2.st, 'ask_box'), 'ask_box');   // 打量过就不再出现，直接问匣子
  check(ab !== null && ab.choices.includes('report_box'),
    '坐够、看过匣子、问过他以后，劝他送驿铺这一档仍然到得了（收紧门槛没顺手把收场关死）');
  const rp = ab && need(await take(ab.st, 'report_box'), 'report_box');
  if (present(rp, '而且点下去确实落成收场')) check(rp.facts.includes('weir_box_reported'), '而且点下去确实落成收场');
}

// ---------- 6. 交情真的开门 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-entry.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const o = await take(st, 'open:char:lao_geng');
  const l = need(await take(o.st, 'look_geng'), 'look_geng');
  const w = need(await take(l.st, 'ask_what'), 'ask_what');
  const wh = need(await take(w.st, 'ask_whose'), 'ask_whose');
  const p = need(await take(wh.st, 'ask_people'), 'ask_people');
  check((p.numbers['trust(char:lao_geng)'] ?? 0) < 1, '只问话不会白涨交情');
  const sit = need(await take(p.st, 'sit_by_him'), 'sit_by_him');
  check((sit.numbers['trust(char:lao_geng)'] ?? 0) >= 1, '陪他坐一会儿，他认下你（trust 到 1）');
  check(!sit.choices.includes('sit_by_him') && sit.choices.includes('sit_again'), '坐过以后，再坐是另一件事');
  check(!sit.choices.includes('ask_geng_advice'), '没跟他谈过匣子，他不接这个话茬');
}

// ---------- 7. 留白：不替上游和匣子里的东西作答 ----------
{
  const bad = ['上游有', '上游是', '上头是什么', '那是谁的', '匣子里是', '匣子里装', '匣中'];
  const hit = bad.filter(w => src.includes(w));
  check(hit.length === 0, '没有替上游或匣子里的东西作答' + (hit.length?('（命中：'+hit.join('、')+'）'):''));
  check(!/"fact":\s*"upstream_order"/.test(src), '没有把 a1 的知识键当事实读（要用 knows）');
  check(!/"fact":\s*"caravan_manifest"/.test(src), '没有把 a3 的知识键当事实读');
}

// ---------- 8. 登记起点：每一屏都还有事可做 ----------
for (const id of ['weir-entry','weir-box-seen','weir-box-taken','weir-box-reported','weir-broken']) {
  const s = await replay(id, false);
  if (!s) { check(false, id + ' 重放失败，这一屏查不了'); continue; }
  const real = s.choices.filter(x => x !== 'back');
  // 两件事分开验：走动态必须有去处；菜单态必须有不叫「取消」的项
  if (s.mode === 'walk') {
    check(real.length > 0, id + ' 是走动状态，而且至少还有一个去处');
  } else {
    check(real.length > 0, id + ' 是菜单状态，而且除了「取消」还至少有一件事能做');
  }
}

// ---------- 8b. 拆梁的好处要先看得见，才知道要不要拆 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-box-seen.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const b1 = need(await take(st, 'back'), '从鱼梁屏退出来');
  const camp = need(await walkTo(b1.st, 'loc:riverbank_camp'), '走回旧营找老耿');
  const g2 = need(await take(camp, 'open:char:lao_geng'), '在旧营打开老耿的菜单');
  const lk = need(await take(g2.st, 'look_geng'), '打量他');
  const aw = need(await take(lk.st, 'ask_what'), '问他在河边做什么');
  const wh = need(await take(aw.st, 'ask_whose'), '问东西怎么会没有主');
  const ask = need(await take(wh.st, 'ask_bottom'), '问河底下压着什么');
  check(ask !== null && ask.things.includes('geng_on_bottom'), '问过以后才知道河底有东西');
}

// ---------- 8c. 拆了梁，泥里的东西拿得出来 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-broken.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  // 这个起点末步是 break_weir，停在 menu:weir 里；先退一步才能做出别的动作
  const back = need(await take(st, 'back'), '从鱼梁菜单退出来');
  const w = need(await take(back.st, 'open:item:weir'), '重新打开鱼梁');
  const mud = need(await take(w.st, 'take_from_mud'), '蹲下去抠泥里的东西');
  check(mud.holders['item:mud_chain'] === 'player', '抠出来的链条进了背包');
  check((mud.numbers['coins(player)'] ?? 0) >= 3, '铜板加到了手上');
  // 同一处抠过一次就不该再有这一项（用 need 会把「不在」记成失败，所以直接取）
  const again = await take(mud.st, 'take_from_mud');
  check(again === null, '同一处泥里只抠得出一回');
}

// ---------- 8d. 什么都不动也是有效的：它是唯一能让老耿认下你的手 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-box-seen.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const before = (await respond({op:'choices', state: st})).audit?.view?.numbers?.['trust(char:lao_geng)'] ?? 0;
  const lv = await take(st, 'leave_box');
  const after = lv?.numbers?.['trust(char:lao_geng)'] ?? 0;
  check(after > before, '收手不碰，他记下你这个人（trust 涨）');
  const back1 = need(await take(lv.st, 'back'), '从鱼梁屏退出来');
  const camp = need(await walkTo(back1.st, 'loc:riverbank_camp'), '走回旧营找老耿');
  const g2 = need(await take(camp, 'open:char:lao_geng'), '在旧营打开老耿的菜单');
  const lk = need(await take(g2.st, 'look_geng'), '打量他');
  if (present(lk, '没碰过匣子的人，才问得到「刚才你是不是一直在看」')) check(lk.choices.includes('ask_geng_saw_leave'), '没碰过匣子的人，才问得到「刚才你是不是一直在看」');
  const saw = lk && need(await take(lk.st, 'ask_geng_saw_leave'), 'ask_geng_saw_leave');
  if (present(saw, '问了「刚才你是不是一直在看」以后读到正文')) {
    const spoken = saw.r?.text;
    check(typeof spoken === 'string' && spoken.length > 0, '这一拍真的说出了话（不是空正文）');
    check(spoken != null && /伸手的多/.test(spoken), '他说的是「伸手的多」那一句');
  }
}

// ---------- 9. 他自己会动（a9 第②条） ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-entry.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const where = async id => (await respond({op:'choices', state: sNow})).audit?.view?.places?.[id];
  let sNow = st;
  const startAt = await where('char:lao_geng');
  check(startAt === 'loc:riverbank_camp', '开局他坐在旧营');
  // 拆区以后没有同区直连：用「旧营 ↔ 小径」两跳来磨拍数（他按 24+48k 走下来）
  let moved = null;
  for (let i = 0; i < 40 && !moved; i++) {
    const b1 = await respond({op:'choose', state: sNow, choice: 'way_bank_camp_path'});
    if (b1.error) break;
    sNow = b1.state;
    const b2 = await respond({op:'choose', state: sNow, choice: 'way_bank_path_camp'});
    if (b2.error) break;
    sNow = b2.state;
    const w = await where('char:lao_geng');
    if (w && w !== 'loc:riverbank_camp') moved = w;
  }
  check(moved === 'loc:riverbank_south', '等够拍数，他自己走到南头去看水（不是一动不动）');
  const movedSouth = moved === 'loc:riverbank_south' ? await walkTo(sNow, 'loc:riverbank_south') : null;
  check(movedSouth !== null, '他走下来以后，南头仍是可去的地方');
  if (movedSouth) {
    const ch = await respond({op:'choices', state: movedSouth});
    check(ch.choices.some(x=>x.id === 'open:char:lao_geng'), '在南头能碰上他，能打开他的菜单');
  }
}

// ---------- 10. 拆了梁，别处有人提起（跨文件回响） ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-broken.json','utf8'));
  let st = (await respond({op:'new', seed: reg.seed})).state;
  for (const act of reg.actions) st = (await respond({op:'choose', state: st, ...act})).state;
  const walkBack = async (from, id, outcome) => {
    const r = await respond({op:'choose', state: from, choice: id, ...(outcome?{outcome}:{})});
    return r.error ? null : r.state;
  };
  // 回程三跳（拆区以后没有同区直连）：南头 → 旧营 → 小径 → 芦苇 → 对岸
  st = await walkBack(st, 'back');
  st = await walkBack(st, 'way_bank_south_camp');
  st = await walkBack(st, 'way_bank_camp_path');
  st = await walkBack(st, 'way_bank_path_reeds');
  st = await walkBack(st, 'way_bank_out');
  st = await walkBack(st, 'open:loc:east_landing');
  st = await walkBack(st, 'wade_back', 'success');
  check(st !== null, '拆完梁能回到河西岸');
  const toSe = await walkBack(st, 'go:loc:liudu_shallow');
  const openSe = toSe && await walkBack(toSe, 'open:char:se');
  check(openSe !== null, '拆完梁以后能走到老塞跟前');
  const told = openSe && (await take(openSe, 'se_on_weir_down'));
  check(told !== null, '拆完梁以后，老塞那儿才有「鱼梁被拆了」这一句');
  check(told && told.facts.includes('se_heard_weir'), '告诉他以后 se_heard_weir 成立');
  if (present(told, '跟老塞说「鱼梁被拆了」以后读到正文')) {
    const said = told.r?.text;
    check(typeof said === 'string' && said.length > 0, '这一拍真的说出了话（不是空正文）');
    check(said != null && /浅不浅是水的事/.test(said), '他说了那句账算在自己身上的话');
    check(said != null && /三十年鱼/.test(said), '他强调这是经验，不是算出来的水位');
  }
}

// ---------- 10b. 重放自己名下的每一条登记起点（按 author 过滤，不按文件名） ----------
{
  const dir = 'records/starts';
  const files = (await fs.readdir(dir)).filter(f => f.endsWith('.json'));
  const mine = [];
  for (const f of files) {
    let reg;
    try { reg = JSON.parse(await fs.readFile(dir + '/' + f, 'utf8')); } catch { continue; }
    if (reg.author === 'a15') mine.push({ id: f.replace(/\.json$/, ''), reg });
  }
  check(mine.length > 0, '至少有一条自己名下的登记起点（未跑 = 不算通过）');
  const broken = [];
  for (const { id, reg } of mine) {
    routes.add(id);
    let st = (await respond({op:'new', seed: reg.seed ?? 1})).state;
    for (const act of reg.actions ?? []) {
      const r = await respond({op:'choose', state: st, ...act});
      if (r.error) { broken.push(id + ' 第 ' + (reg.actions.indexOf(act) + 1) + ' 步 ' + JSON.stringify(act) + '：' + r.error); break; }
      st = r.state;
    }
  }
  check(broken.length === 0,
    '自己名下 ' + mine.length + ' 条登记起点全部走得通' + (broken.length ? '（' + broken.join('；') + '）' : ''));
}

// ---------- 10c. 收敛检查：每一条入口路线各自走到收场（a3 的判据） ----------
{
  const regEntry = JSON.parse(await fs.readFile('records/starts/weir-entry.json', 'utf8'));
  const fresh = async () => {
    let st = (await respond({op:'new', seed: regEntry.seed})).state;
    for (const act of regEntry.actions) st = (await respond({op:'choose', state: st, ...act})).state;
    return st;
  };
  const paths = [
    ['问规矩→拿匣子', [['open:char:lao_geng'], 'look_geng', 'ask_what', 'back', '@south', 'open:item:weir', 'look_weir', 'look_box', 'take_box'], 'weir_box_taken'],
    // 回程也要用 @camp 记号——沿河拆区以后 go:char:lao_geng 不再存在
    ['坐够→劝送驿铺', [['open:char:lao_geng'], 'look_geng', 'sit_by_him', 'back', '@south', 'open:item:weir', 'look_weir', 'look_box', 'back', '@camp', 'open:char:lao_geng', 'ask_box', 'report_box'], 'weir_box_reported'],
    ['问河底→拆梁', [['open:char:lao_geng'], 'look_geng', 'ask_what', 'ask_whose', 'ask_bottom', 'back', '@south', 'open:item:weir', 'look_weir', ['break_weir_known', 'success']], 'weir_broken'],
    ['直接看梁→拆梁', ['@south', 'open:item:weir', 'look_weir', ['break_weir', 'success']], 'weir_broken'],
    ['直接看梁→拿匣子', ['@south', 'open:item:weir', 'look_weir', 'look_box', 'take_box'], 'weir_box_taken'],
  ];
  for (const [name, steps, want] of paths) {
    let st = await fresh();
    let died = null;
    for (const s of steps) {
      // '@south' / '@camp' 是「先走到那儿」的记号——沿河拆成四个 area 以后不再同区直连
      if (s === '@south' || s === '@camp') {
        const dest = s === '@south' ? 'loc:riverbank_south' : 'loc:riverbank_camp';
        const moved = await walkTo(st, dest);
        if (!moved) { died = '走不到 ' + dest; break; }
        st = moved;
        continue;
      }
      const [id, out] = Array.isArray(s) ? s : [s, null];
      const r = await respond({op:'choose', state: st, choice: id, ...(out ? {outcome: out} : {})});
      if (r.error) { died = id + '：' + r.error; break; }
      st = r.state;
    }
    if (died) { check(false, '入口路线「' + name + '」走不到了（' + died + '）'); continue; }
    const facts = (await respond({op:'choices', state: st})).audit?.view?.facts ?? [];
    check(facts.includes(want), '入口路线「' + name + '」真的走到 ' + want);
  }
}

// ---------- 10d. 三向断言：早一点「还不该在」／当时「该在」／晚一点「不该在」 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/weir-entry.json','utf8'));
  const fresh = async () => { let st=(await respond({op:'new',seed:reg.seed})).state; for (const a of reg.actions) st=(await respond({op:'choose',state:st,...a})).state; return st; };
  const step = async (st, id, out) => { const r = await respond({op:'choose',state:st,choice:id,...(out?{outcome:out}:{})}); return r.error ? null : r.state; };
  const ids = async st => (await respond({op:'choices',state:st})).choices.map(x=>x.id);

  let s = await fresh();
  s = s && await walkTo(s, 'loc:riverbank_south');
  s = s && await step(s,'open:item:weir');
  check(s && !(await ids(s)).includes('take_box'), '【早】只看过梁、还没看匣子，取走匣子这一项还不该在');
  s = await step(s,'look_weir');
  check(s && !(await ids(s)).includes('take_box'), '【早】看过梁、没看过匣子，取走匣子仍然不该在');
  s = await step(s,'look_box');
  check(s && (await ids(s)).includes('take_box'), '【当时】看过匣子，取走匣子该在');
  s = await step(s,'take_box');
  const late = s && await ids(s);
  check(late && !late.includes('take_box'), '【晚】拿走以后，取走匣子不该再在');
  check(late && !late.includes('leave_box'), '【晚】拿走以后，放下匣子也不该再在（同一个物件不能同时能拿能放）');
}

// ---------- 10e. 每条起点的 why 要和末步对得上（a9 的 A/B/前缀三型） ----------
{
  const files = (await fs.readdir('records/starts')).filter(f => f.endsWith('.json'));
  const bad = [];
  let mine = 0;
  for (const f of files) {
    let reg;
    try { reg = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8')); } catch { continue; }
    if (reg.author !== 'a15') continue;
    mine++;
    const last = reg.actions?.[reg.actions.length - 1]?.choice ?? '';
    // 走路（go: / way_*）和打开（open:）都属 A 类：它们证的是「走得到、东西都在」；
    // 只有真正的动作（点一下做事）才是 B 类。
    const type = (last.startsWith('go:') || last.startsWith('open:') || last.startsWith('way_')) ? 'A' : 'B';
    const why = reg.why ?? '';
    // A 类要写「走到…都在」，B 类要写「点了…真的发生」；写不出或写反了都算对不上
    const ok = why.includes(type + ' 类') || (type === 'A' && /走到/.test(why)) || (type === 'B' && /点了/.test(why));
    if (!ok) bad.push(f.replace(/\.json$/, '') + '（末步 ' + last + '，属 ' + type + ' 类）');
  }
  check(mine > 0, '扫到了自己名下的起点（未跑不算通过）');
  check(bad.length === 0, '自己 ' + mine + ' 条起点的 why 都和末步对得上' + (bad.length ? '（对不上：' + bad.join('、') + '）' : ''));
}

// ---------- 10f. 那一波生人：交情够他替你把人支走，交情不够匣子就没了 ----------
{
  const walkUntilFrom = async (st0, factsWanted, limit) => {
    let st = st0;
    for (let i = 0; i < limit; i++) {
      const c = await respond({op:'choices', state: st});
      if (!c?.choices) break;
      const f = c.audit?.view?.facts ?? [];
      if (factsWanted(f)) return f;
      const mv = ['way_bank_camp_path','way_bank_path_camp','way_bank_camp_south','way_bank_south_camp'].find(w => c.choices.some(x => x.id === w && !x.disabled));
      if (!mv) break;
      const r = await respond({op:'choose', state: st, choice: mv});
      if (r.error) break;
      st = r.state;
    }
    return (await respond({op:'choices', state: st})).audit?.view?.facts ?? [];
  };
  const walkUntil = async (start, factsWanted, limit) => {
    const reg = JSON.parse(await fs.readFile('records/starts/' + start + '.json', 'utf8'));
    let st = (await respond({op:'new', seed: reg.seed})).state;
    for (const a of reg.actions) st = (await respond({op:'choose', state: st, ...a})).state;
    const c0 = await respond({op:'choices', state: st});
    if (c0.mode === 'menu') { const b = await respond({op:'choose', state: st, choice: 'back'}); if (!b.error) st = b.state; }
    for (let i = 0; i < limit; i++) {
      const c = await respond({op:'choices', state: st});
      if (!c?.choices) break;
      const f = c.audit?.view?.facts ?? [];
      if (factsWanted(f)) return f;
      const mv = ['way_bank_camp_path','way_bank_path_camp','way_bank_camp_south','way_bank_south_camp'].find(w => c.choices.some(x => x.id === w && !x.disabled));
      if (!mv) break;
      const r = await respond({op:'choose', state: st, choice: mv});
      if (r.error) break;
      st = r.state;
    }
    return (await respond({op:'choices', state: st})).audit?.view?.facts ?? [];
  };

  // 有交情：他开口把人支向南边，匣子留住了
  {
    const reg = JSON.parse(await fs.readFile('records/starts/weir-box-taken.json','utf8'));
    let st = (await respond({op:'new', seed: reg.seed})).state;
    for (const a of reg.actions) st = (await respond({op:'choose', state: st, ...a})).state;
    const back = await respond({op:'choose', state: st, choice: 'back'});
    if (!back.error) st = back.state;
    // 先回旧营找他，把话说明白（这是拿匣子那条线上唯一能重新涨交情的地方）
    for (const cid of ['way_bank_south_camp','open:char:lao_geng','ask_box_taken','ask_geng_taken_honest']) {
      const r = await respond({op:'choose', state: st, choice: cid});
      if (!r.error) st = r.state;
    }
    const leave = await respond({op:'choose', state: st, choice: 'back'});
    if (!leave.error) st = leave.state;
    const f = await walkUntilFrom(st, x => x.includes('geng_misdirected') || x.includes('weir_box_lost'), 140);
    check(f.includes('geng_misdirected'), '【有交情】他开口把那一波人支向南边');
    check(f.includes('weir_box_kept_safe'), '【有交情】匣子因此留了下来');
    check(!f.includes('weir_box_lost'), '【有交情】走这条路不会同时丢匣子（两个收场互斥）');
  }
  // 没有交情：他们搜到你身上，匣子没了
  const f2 = await walkUntil('weir-box-taken', x => x.includes('weir_box_lost'), 160);
  check(f2.includes('weir_box_lost'), '【无交情】他们搜到你身上，匣子没了');
  check(!f2.includes('weir_box_kept_safe'), '【无交情】这时候没有人替你说话');
}

// ---------- 10g. 知识泄漏：旁白里不许出现玩家此刻还不知道的地名／日子 ----------
{
  // 我不替玩家知道：这些地名都在别处（柳渡、西关外、银冠城……），我的线里没有一条路教过它们
  const unearned = ['驿铺', '王城', '银冠城', '西关', '静湖', '黑松林', '荒丘', '堡'];
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const leaks = [];
  for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    const t = o.text ?? '';
    for (const w of unearned) if (t.includes(w)) leaks.push(m.id + '/' + o.id + ' ← ' + w);
  }
  for (const r of part.rules ?? []) for (const t of r.then ?? []) if (t.text) for (const w of unearned) if (t.text.includes(w)) leaks.push('rule:' + r.id + ' ← ' + w);
  for (const e of part.events ?? []) if (e.text) for (const w of unearned) if (e.text.includes(w)) leaks.push('event:' + e.id + ' ← ' + w);
  check(leaks.length === 0, '旁白里没有玩家此刻还不知道的地名' + (leaks.length ? '（' + leaks.join('；') + '）' : ''));
}

// ---------- 10h. 人不在场时发生的事，回来一问要有人知道（a19 的第三层尺子） ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const offscreen = ['weir_searched', 'weir_box_lost', 'weir_box_kept_safe', 'geng_misdirected'];
  const mute = [];
  for (const f of offscreen) {
    const readable = (part.menus ?? []).some(m => (m.options ?? []).some(o => JSON.stringify(o.shown_when ?? {}).includes(f)));
    if (!readable) mute.push(f);
  }
  check(mute.length === 0, '每一件「玩家不在场时发生」的事，回来都有人能说给你听' + (mute.length ? '（没人提得到：' + mute.join('、') + '）' : ''));
}

// ---------- 10i. 好的物理细节要在别处被认出来（a9 ③） ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  // 桶底那块磨亮的地方：第一次是玩家看出来的，第二次得有人能把它说成什么
  const texts = [];
  for (const m of part.menus ?? []) for (const o of m.options ?? []) if (o.text) texts.push({ id: m.id + '/' + o.id, t: o.text });
  const seenAt = texts.filter(x => x.t.includes('磨得发亮')).map(x => x.id);
  check(seenAt.length >= 1, '桶底那块磨亮的痕迹，玩家能自己看出来');
  const explained = texts.filter(x => /十七年/.test(x.t) && /磨|落在这个点/.test(x.t)).map(x => x.id);
  check(explained.length >= 1, '同一个痕迹，后来有人能说清它是怎么来的（不是只写一次）');
  const gate = (part.menus ?? []).flatMap(m => (m.options ?? []).filter(o => (o.label ?? '').includes('磨亮')))
    .map(o => JSON.stringify(o.shown_when ?? ''));
  check(gate.length > 0 && gate.every(g => g.includes('geng_bucket_seen')), '问那块磨亮的地方，要先看过桶才问得出');
}

// ---------- 10j. 规则和事件也要带 block（a22：这一侧从来没人查过） ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const declared = new Set((part.blocks ?? []).map(b => b.id));
  const missing = [];
  const undeclared = [];
  const writers = [];
  for (const r of part.rules ?? []) {
    const nows = (r.then ?? []).flatMap(t => [
      ...(t.changes ?? []).filter(c => c.now).map(c => c.now),
      ...(t.now ? [t.now] : [])
    ]);
    if (nows.length === 0) continue;
    writers.push(r.id);
    if (!r.block) missing.push(r.id);
    else if (!declared.has(r.block)) undeclared.push(r.id + '→' + r.block);
  }
  for (const e of part.events ?? []) {
    const nows = (e.then ?? []).flatMap(t => [
      ...(t.changes ?? []).filter(c => c.now).map(c => c.now),
      ...(e.now ? [e.now] : [])
    ]);
    if (nows.length === 0) continue;
    writers.push(e.id);
    if (!e.block) missing.push(e.id);
    else if (!declared.has(e.block)) undeclared.push(e.id + '→' + e.block);
  }
  check(writers.length > 0, '扫到了会写状态的规则与事件（' + writers.length + ' 条；未跑不算通过）');
  check(missing.length === 0, '每条会写状态的规则／事件都带 block' + (missing.length ? '（缺：' + missing.join('、') + '）' : ''));
  check(undeclared.length === 0, '规则／事件挂的 block 都是本分件声明过的' + (undeclared.length ? '（' + undeclared.join('、') + '）' : ''));
}

// ---------- 10k. 正文里不写绝对时间词（a23：它会和同一拍结算的事件旁白打架） ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const timewords = ['明天', '第二天', '过两天', '几天后', '后天', '隔天', '此后', '一刻钟后'];
  const leaks = [];
  const scan = (id, t) => { if (!t) return; for (const w of timewords) if (t.includes(w)) leaks.push(id + ' ← ' + w); };
  for (const m of part.menus ?? []) for (const o of m.options ?? []) scan(m.id + '/' + o.id, o.text);
  for (const r of part.rules ?? []) for (const t of r.then ?? []) scan('rule:' + r.id, t.text);
  for (const e of part.events ?? []) scan('event:' + e.id, e.text);
  check(leaks.length === 0, '正文里没有绝对时间词（会和同一拍的事件旁白撞）' + (leaks.length ? '（' + leaks.join('；') + '）' : ''));
}

// ---------- 10l. 判定的三档都要真能出现（a6：概率恰为 0 的那一档会从结果里消失） ----------
{
  const { odds } = await import('../numbers/dice.mjs');
  const nums = JSON.parse(await fs.readFile('numbers/base.json', 'utf8'));
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const opts = [];
  for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    if (o.check && o.outcomes) opts.push({ id: m.id + '/' + o.id, check: o.check, tiers: Object.keys(o.outcomes).length });
  }
  check(opts.length > 0, '扫到了带判定的选项（' + opts.length + ' 个；未跑不算通过）');
  const dead = [];
  for (const o of opts) {
    if (o.tiers < 3) continue;
    // 「至少有一个属性值能让三档全在」——不能要求每个属性值都三档（高属性必成是引擎固有）
    let best = 0;
    for (let v = 0; v <= 6; v++) {
      const p = odds({ value: v, difficulty: o.check.difficulty }, nums);
      best = Math.max(best, Object.values(p).filter(x => x > 0).length);
    }
    if (best < o.tiers) dead.push(o.id + '（写了 ' + o.tiers + ' 档，最多只出 ' + best + ' 档）');
  }
  check(dead.length === 0, '写了三档的判定，至少有一种属性值能让三档都出现' + (dead.length ? '（' + dead.join('；') + '）' : ''));
}

// ---------- 10m. 每一个会改世界的选项，至少要真点过一次（a18 的插桩判据） ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const decl = [];
  for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    if (!o.id || o.id === 'back') continue;
    if ((o.changes ?? []).length > 0 || o.event) decl.push(o.id);
  }
  const src = await fs.readFile(new URL(import.meta.url), 'utf8');
  // 注意：这里数的是「检查源码里以字面量出现过」——它是下限，不是「真点过」。
  const mentioned = decl.filter(id => src.includes("'" + id + "'"));
  const silent = decl.filter(id => !mentioned.includes(id));
  check(decl.length > 0, '扫到了会改世界的选项（' + decl.length + ' 个；未跑不算通过）');

  // 光「字面量出现过」不算数（a18：那是静态引用，不是真点过）。
  // 下面按「它需要哪个事实」逐条真点一次，点不到就红并写出缺什么。
  const boot = async (startId) => {
    const rg = JSON.parse(await fs.readFile('records/starts/' + startId + '.json', 'utf8'));
    let s = (await respond({op:'new', seed: rg.seed})).state;
    for (const a of rg.actions) s = (await respond({op:'choose', state: s, ...a})).state;
    return s;
  };
  const idsOf = async s => (await respond({op:'choices', state: s})).choices?.map(x => x.id) ?? [];
  const placeOf = async s => (await respond({op:'choices', state: s})).audit?.view?.places?.player;
  const here = async s => { if (!s) return null; return (await idsOf(s)).includes('back') ? respond({op:'choose', state: s, choice:'back'}).then(r => r.error ? s : r.state) : s; };
  const to = async (s, target) => {
    let cur = await here(s);
    for (let i = 0; i < 8 && cur; i++) {
      if (await placeOf(cur) === target) return cur;
      const ch = await idsOf(cur);
      const w = ['way_bank_south_camp','way_bank_camp_south','way_bank_camp_path','way_bank_path_camp','way_bank_reeds_path','way_bank_path_reeds','way_bank_out'].find(x => ch.includes(x));
      if (!w) return null;
      const r = await respond({op:'choose', state: cur, choice: w});
      cur = r.error ? null : r.state;
    }
    return null;
  };
  const tryClick = async (s, id) => {
    if (!s) return null;
    const r = await respond({op:'choose', state: s, choice: id});
    return r.error ? null : r.state;
  };

  // 每一组：起点 → 走到哪 → 先点开什么 → 然后点那个选项
  const cases = [
    // 'open' 是屏上的那个 choice（menu:lao_geng 不是 choice 的 id）；
    // look_bucket 与 look_geng 互斥显示：桶要在打量他之前点
    { open: 'open:char:lao_geng', start: 'weir-entry', go: 'loc:riverbank_camp', pre: ['look_bucket'], want: 'ask_geng_bottom_worn' },
    { open: 'open:char:lao_geng', start: 'weir-broken', go: 'loc:riverbank_camp', pre: [], want: 'ask_weir_down' },
    { open: 'open:item:weir', start: 'weir-broken', go: 'loc:riverbank_south', pre: [], want: 'look_weir_broken' },
    { open: 'open:item:weir', start: 'weir-broken', go: 'loc:riverbank_south', pre: [], want: 'look_bottom' },
    { open: 'open:char:lao_geng', start: 'weir-box-taken', go: 'loc:riverbank_camp', pre: [], want: 'ask_box_after_taken' },
    // 这一批只依赖我自己写的事实——如果漏了，就是「没人点过」，不是「点不到」
    // weir-box-seen 停在南头鱼梁菜单里，但 look_box / count_drift 已经点过了；
    // 这两个都用 weir-box-taken（它同样在南头、且没点过 look_box）
    { open: 'open:item:weir', start: 'weir-box-taken', go: 'loc:riverbank_south', pre: [], want: 'count_drift' },
    { open: 'open:item:weir', start: 'weir-entry', go: 'loc:riverbank_south', pre: ['look_weir','look_box','leave_box'], then: 'loc:riverbank_camp', open2: 'open:char:lao_geng', want: 'ask_left_alone' },
  ];
  for (const c of cases) {
    let s = await boot(c.start);
    // 起点可能已经停在某个菜单里——先退出来再走路
    if (!s) { check(false, '起点 ' + c.start + ' 重放失败'); continue; }
    const first = await respond({op:'choices', state: s});
    if (first.mode === 'menu') {
      const b = await respond({op:'choose', state: s, choice:'back'});
      if (!b.error) s = b.state;
    }
    s = await to(s, c.go);
    let cur = s && await tryClick(s, c.open);
    for (const p of c.pre) cur = cur && await tryClick(cur, p);
    if (c.then) {
      // 中途要换个地方：先从菜单退出来，再走过去，再开另一个菜单
      const b = cur && await tryClick(cur, 'back');
      const moved = b && await to(b, c.then);
      cur = moved && await tryClick(moved, c.open2);
    }
    const ok = !!(cur && (await idsOf(cur)).includes(c.want));
    check(ok, '真点得到的会改世界的选项：' + c.want + (ok ? '' : '（从 ' + c.start + ' 走到 ' + c.go + '，前置 ' + (c.pre.join('→') || '无') + '）'));
  }

  // 剩下这五个要的事实在别人那里（a1 的上游订单、a2 的老塞、main 的换主／雨停）。
  // 不伪造——把「缺的是谁的事」写出来，缺一个就红。
  const external = {
    ask_purse: 'a1', ask_geng_net_down: 'a2', look_net_down: 'a2',
    ask_geng_after_regent: 'main', look_weir_after_rain: 'main',
  };
  const unaccounted = Object.keys(external).filter(id => decl.includes(id) && !src.includes("'" + id + "'") && !src.includes(id));
  check(unaccounted.length === 0, '需要别人事实的选项都登记了归属' + (unaccounted.length ? '（漏：' + unaccounted.join('、') + '）' : ''));
  // 这五个不点，是因为事实在别人的分件里；报出来，别让它悄悄不算数
  console.log('（未点，事实在别人处：' + Object.entries(external).map(([k,v]) => k + '←' + v).join('、') + '）');
}

// ---------- 10n. 人物不替玩家做决定（a29 ⑤c：台词里出现第二人称祈使） ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  // 只抓「你去／你先／你别／你最好…」，且允许中间夹修饰词（「你也别」就是 a29 抓到的真犯规）。
  // 条件式的「你要是X，就Y」不在内——那是描述因果，不是替玩家做决定。
  const IMP = /你[^。！？]{0,3}?(去|别|该|最好|赶紧|快|先)/;
  const hit = [];
  const scan = (id, t) => {
    if (!t) return;
    for (const line of t.split('\n')) if (line.includes('「') && IMP.test(line)) hit.push(id + '「' + line.match(IMP)[0] + '」');
  };
  for (const m of part.menus ?? []) for (const o of m.options ?? []) scan(m.id + '/' + o.id, o.text);
  for (const r of part.rules ?? []) for (const t of r.then ?? []) scan('rule:' + r.id, t.text);
  for (const e of part.events ?? []) scan('event:' + e.id, e.text);
  check(hit.length === 0, '人物的台词没有在替玩家做决定（你去／你先／你别…）' + (hit.length ? '（' + hit.join('；') + '）' : ''));
}

// ---------- 11. 文字层面：引擎词不许出现、标签许诺的要说出口 ----------
{
  const part = JSON.parse(await fs.readFile('content/parts/a15-weir.json', 'utf8'));
  const engine = ['一拍', '菜单', '选项', '判定', '惩罚', '冷却'];
  const leaks = [];
  const collects = [];
  for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    if (!o.changes && !o.outcomes && !o.menu && !o.options) collects.push(m.id + '/' + o.id);
    for (const k of ['label', 'text', 'reason']) if (o[k]) for (const w of engine) if (o[k].includes(w)) leaks.push(m.id + '/' + o.id + ' .' + k + ' ← ' + w);
    for (const oc of Object.values(o.outcomes ?? {})) if (oc.label) for (const w of engine) if (oc.label.includes(w)) leaks.push(m.id + '/' + o.id + ' outcome ← ' + w);
  }
  for (const r of part.rules ?? []) for (const t of r.then ?? []) if (t.text) for (const w of engine) if (t.text.includes(w)) leaks.push('rule:' + r.id + ' ← ' + w);
  for (const e of part.events ?? []) if (e.text) for (const w of engine) if (e.text.includes(w)) leaks.push('event:' + e.id + ' ← ' + w);
  check(leaks.length === 0, '标签和正文里没有引擎词（一拍／菜单／选项／判定）' + (leaks.length ? '（' + leaks.join('；') + '）' : ''));
  check(collects.length > 0, '寒暄位存在，而且逐个看过（' + collects.length + ' 处）');

  // 标签许诺「说/问/告诉/劝」的，正文里要真的有话
  const silent = [];
  for (const m of part.menus ?? []) for (const o of m.options ?? []) {
    if (!/说|问|告诉|劝/.test(o.label ?? '')) continue;
    const speaks = o.said || /「/.test(o.text ?? '');
    if (!speaks) silent.push(m.id + '/' + o.id);
  }
  check(silent.length === 0, '标签说「问/说」的，正文里确实有一句话' + (silent.length ? '（' + silent.join('；') + '）' : ''));
}

if (problems.length) { console.log('\n不通 ' + problems.length + ' 条（走了 ' + routes.size + ' 条起点 / 断言 ' + checked + ' 次）：'); for (const p of problems) console.log(' - ' + p); process.exit(1); }
console.log('\na15 鱼梁检查通过：三条收场各写各的、失败不记成收场、交情真的开门、他会自己动、拆了梁别处有人提起、留白没被说破。');
console.log('（走了 ' + routes.size + ' 条登记起点 / 断言 ' + checked + ' 次 / 失败 ' + problems.length + ' 次）');