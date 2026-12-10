
import { createApi } from '../api.mjs';
import fs from 'node:fs/promises';

const api = createApi();
const respond = typeof api === 'function' ? api : api.respond;
let problems = 0;
let okCount = 0;
const ok = (cond, msg) => { console.log((cond ? '（对）' : '（错）') + ' ' + msg); if (cond) okCount++; else problems++; };

const replay = async (id) => {
  const reg = JSON.parse(await fs.readFile('records/starts/' + id + '.json', 'utf8'));
  let st = (await respond({ op: 'new', seed: reg.seed })).state;
  for (const act of reg.actions) {
    const r = await respond({ op: 'choose', state: st, ...act });
    if (r.error) throw new Error(id + ' 断在 ' + JSON.stringify(act) + '：' + r.error);
    st = r.state;
  }
  const c = await respond({ op: 'choices', state: st });
  const v = c.audit?.view ?? {};
  return { st, mode: c.mode, choices: c.choices, facts: v.facts ?? [], numbers: v.numbers ?? {}, holders: v.holders ?? {}, place: v.places?.player };
};
const src = await fs.readFile('content/parts/a18-three-trees.json', 'utf8');

// ---------- 1. 入口 ----------
const entry = await replay('tt-entry');
ok(entry.place === 'loc:three_trees', '从界碑往西两拍，落在三棵树');
ok(entry.choices.some(c => c.id === 'go:loc:tt_mill') && entry.choices.some(c => c.id === 'go:loc:tt_head'), '磨坊和渠首都去得了');
ok(!entry.choices.some(c => c.id === 'open:char:tt_dou'), '第 24 拍以前，斗八还没来');
ok(!entry.facts.some(f => f.startsWith('tt_mill_') || f.startsWith('tt_water')), '刚进村时一个收场都没写');

// ---------- 2. 四个收场 ----------
const closures = [['tt-field', 'tt_water_to_field'], ['tt-mill', 'tt_mill_turns'], ['tt-both', 'tt_both_lean'], ['tt-sold', 'tt_mill_sold']];
for (const [id, fact] of closures) {
  const s = await replay(id);
  ok(s.facts.includes(fact), id + ' 走到 ' + fact);
}
const sold = await replay('tt-sold');
ok(sold.facts.includes('tt_dou_came_once') && sold.facts.includes('tt_dou_came_twice'), '被动那条：斗八来两回都被记下');
ok(!sold.facts.includes('tt_mill_turns'), '被动那条没有把磨写成转起来的');

// ---------- 3. 判定：只有成了的那几档写收场 ----------
{
  const base = await replay('tt-gate');
  for (const outcome of ['success', 'partial', 'failure']) {
    const r = await respond({ op: 'choose', state: base.st, choice: 'make_gate', outcome });
    const v = (await respond({ op: 'choices', state: r.state })).audit.view;
    ok(r.outcome === outcome, '做闸能落到 ' + outcome);
    const wrote = v.facts.includes('tt_gate_fixed');
    ok(wrote === (outcome !== 'failure'), outcome === 'failure' ? '失败不写 tt_gate_fixed' : outcome + ' 写了 tt_gate_fixed');
  }
}

// ---------- 4. 收场互斥 ----------
const exclusive = [
  ['tt-mill', ['tt_water_to_field', 'tt_both_lean', 'tt_mill_sold']],
  ['tt-field', ['tt_mill_turns', 'tt_both_lean', 'tt_mill_sold']],
  ['tt-both', ['tt_mill_turns', 'tt_water_to_field', 'tt_mill_sold']],
  ['tt-sold', ['tt_mill_turns', 'tt_water_to_field', 'tt_both_lean']]
];
for (const [id, others] of exclusive) {
  const s = await replay(id);
  ok(others.every(o => !s.facts.includes(o)), id + '：别的收场一个都没沾');
}

// ---------- 5. 门开在条件上 ----------
{
  const base = await replay('tt-entry');
  let st = (await respond({ op: 'choose', state: base.st, choice: 'go:loc:tt_head' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'open:item:tt_headgate' })).state;
  let c = await respond({ op: 'choices', state: st });
  ok(!c.choices.some(x => x.id === 'make_gate'), '手上没木头，做闸那一项不出现');
  ok(c.choices.some(x => x.id === 'pull_stone'), '但拆石头不需要前提，一直都在');

  const g = await replay('tt-gate');
  c = await respond({ op: 'choices', state: g.st });
  ok(c.choices.some(x => x.id === 'make_gate'), '问过闸的来历、手上有横木，做闸才出现');

  // 分水只能在闸做成以后才问
  const e2 = await replay('tt-entry');
  let st3 = (await respond({ op: 'choose', state: e2.st, choice: 'go:loc:tt_head' })).state;
  st3 = (await respond({ op: 'choose', state: st3, choice: 'open:item:tt_headgate' })).state;
  c = await respond({ op: 'choices', state: st3 });
  ok(!c.choices.some(x => x.id === 'divide_water'), '闸没做出来，「水给谁」还问不着');
}

// ---------- 6. 留白守卫 ----------
{
  const bad = ['他说要回来', '他没有回来', '他死了', '他还在', '不知道他还在不在', '他会回来', '她儿子回来了'];
  const hit = bad.filter(w => src.includes(w));
  ok(hit.length === 0, '阿桑男人的下落一个字都没有' + (hit.length ? '（命中：' + hit.join('、') + '）' : ''));
  ok(src.includes('往更西去了'), '冉婆只答「往更西去了」');
  ok(!/"fact":\s*"asang_man[^"]*"/.test(src), '没有替 a5 造关于她男人的事实键');
  ok(!/盐井(边上|那边)有[一二三四五六七八九十\d]/.test(src), '盐井只写「六盘磨」，没有替西边开地方');
}

// ---------- 7. 只读不写 a5 的键 ----------
{
  const a5keys = ['sang_across', 'sang_stopped', 'sang_took_cart', 'took_shuttle', 'paid_for_her', 'sang_permit', 'jiao_loom'];
  const writes = a5keys.filter(k => new RegExp('"now":\\s*"(not )?' + k + '"').test(src));
  ok(writes.length === 0, 'a5 的键一个都没写' + (writes.length ? '（写了：' + writes.join('、') + '）' : ''));
  const reads = a5keys.filter(k => new RegExp('"fact":\\s*"' + k + '"').test(src));
  ok(reads.includes('sang_across') && reads.includes('sang_stopped') && reads.includes('took_shuttle'), '读的是 fact:sang_across / sang_stopped / took_shuttle');
}

// ---------- 8. 每屏都还有事可做 ----------
for (const id of ['tt-entry', 'tt-gate', 'tt-field', 'tt-mill', 'tt-both', 'tt-sold']) {
  const s = await replay(id);
  const real = s.mode === 'walk' ? s.choices.filter(x => x.kind !== 'cancel') : s.choices.filter(x => x.id !== 'back');
  ok(real.length > 0, id + ' 这一屏还有事可做');
}

// ---------- 9. 收场以后不留死屏 ----------
{
  // 分水以后 menuAfter 回到闸那一级，再 back 一次才回走动
  const mill = await replay('tt-mill');
  let st = (await respond({ op: 'choose', state: mill.st, choice: 'back' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'go:loc:three_trees' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'go:loc:tt_mill' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'open:loc:tt_mill' })).state;
  let c = await respond({ op: 'choices', state: st });
  ok(c.choices.some(x => x.id === 'look_mill_turning'), '磨转起来以后，磨坊菜单换成转起来那一版');
  const s2 = await replay('tt-sold');
  let t2 = (await respond({ op: 'choose', state: s2.st, choice: 'go:loc:tt_mill' })).state;
  t2 = (await respond({ op: 'choose', state: t2, choice: 'open:loc:tt_mill' })).state;
  c = await respond({ op: 'choices', state: t2 });
  ok(c.choices.some(x => x.id === 'look_mill_empty'), '磨石被抬走以后，磨坊菜单换成空了那一版');
}

// ---------- 10. 收场锁：分过水以后不能再分一次（第 25 次试玩报的硬伤） ----------
{
  const mill = await replay('tt-mill');
  const retry = await respond({ op: 'choose', state: mill.st, choice: 'give_field' });
  ok(Boolean(retry.error), '水已经给过磨坊，再点「给坡下那块地」被拒绝');
  const inv = await respond({ op: 'inventory', state: mill.st });
  ok(inv.items.length === 1 && inv.items[0].id === 'item:tt_flour', '手上只有一袋面，没有再拿到豆种');
  for (const pair of [['tt-field', 'give_mill'], ['tt-both', 'give_both']]) {
    const s = await replay(pair[0]);
    const again = await respond({ op: 'choose', state: s.st, choice: pair[1] });
    ok(Boolean(again.error), pair[0] + '：收场以后再点 ' + pair[1] + ' 被拒绝');
  }
}

// ---------- 11. 雨停以后：写雨的句子要让开 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/west-rain.json', 'utf8'));
  let st = (await respond({ op: 'new', seed: reg.seed })).state;
  for (const act of reg.actions) st = (await respond({ op: 'choose', state: st, ...act })).state;
  const v = (await respond({ op: 'choices', state: st })).audit.view;
  ok(v.facts.includes('rain_stopped'), 'west-rain 起点确实在雨停以后');
  st = (await respond({ op: 'choose', state: st, choice: 'go:loc:milestone' })).state;
  const walk = await (async () => { const one = await respond({ op: 'choose', state: st, choice: 'go:loc:three_trees' }); return one; })();
  ok(typeof walk.text === 'string' && walk.text.length > 0, '雨停到场那一拍确实读到了正文（非空闸：不然下面那条会因为空串而假绿）');
  ok(walk.text.includes('土是白的'), '雨停以后到场那一版写的是干土（内容断言）');
  ok(!one0_has(walk.text), '雨停以后到场那一版不再写「草叶上的水」');
  st = walk.state;
  const place = (await respond({ op: 'choose', state: st, choice: 'open:loc:three_trees' })).state;
  const c = await respond({ op: 'choices', state: place });
  ok(c.choices.some(x => x.id === 'look_trees_dry'), '雨停以后看树是干的那一版');
  ok(!c.choices.some(x => x.id === 'look_trees'), '湿的那一版让开了');
}
function one0_has(text) { return text.includes('草叶上的水'); }

// ---------- 12. b35 第 1 次审读的六条作者意见，逐条钉住 ----------
{
  // 意见 1/2：两句旁白必须真的在对应状态才发
  const src2 = JSON.parse(await fs.readFile('content/parts/a18-three-trees.json', 'utf8'));
  const ev = id => src2.events.find(e => e.id === id);
  ok(JSON.stringify(ev('a18_field_first_water').if).includes('tt_water_to_field'), '意见1：坡下灌水的旁白挂在水的事实上');
  ok(JSON.stringify(ev('a18_mill_first_turn').if).includes('tt_mill_turns'), '意见2：磨声响起的旁白挂在磨转起来上');

  // 意见 3：磨石被抬走以后，闸上不能再做闸、不能再分水
  const sold = await replay('tt-sold');
  let s3 = (await respond({ op: 'choose', state: sold.st, choice: 'go:loc:tt_head' })).state;
  s3 = (await respond({ op: 'choose', state: s3, choice: 'open:item:tt_headgate' })).state;
  const c3 = await respond({ op: 'choices', state: s3 });
  ok(!c3.choices.some(x => x.id === 'make_gate' || x.id === 'divide_water' || x.id === 'pull_stone'), '意见3：磨石被抬走以后，闸上做闸／分水／拆石头都不再出现');

  // 意见 6：做闸失败以后，木头还在、还能再试
  const gate = await replay('tt-gate');
  let s6 = (await respond({ op: 'choose', state: gate.st, choice: 'make_gate', outcome: 'failure' })).state;
  const c6 = await respond({ op: 'choices', state: s6 });
  ok(c6.choices.some(x => x.id === 'make_gate'), '意见6：做闸失败以后还能再试一次');
  const inv6 = await respond({ op: 'inventory', state: s6 });
  ok(inv6.items.some(i => i.id === 'item:tt_plank'), '意见6：失败没把整根木头收走');

  // 意见 5：各分一半那一局，磨坊里要有「半开」的那一版
  const both = await replay('tt-both');
  let s5 = (await respond({ op: 'choose', state: both.st, choice: 'back' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'go:loc:three_trees' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'go:loc:tt_mill' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'open:loc:tt_mill' })).state;
  const c5 = await respond({ op: 'choices', state: s5 });
  // 意见5 拆成三条各自点名（a9：|| 只在同一拍时留；能拆就拆，红了知道坏在哪）
  ok(c5.choices.some(x => x.id === 'look_both_below'), '意见5：各分一半那一局，水轮有半开那一版（look_both_below）');
  ok(c5.choices.some(x => x.id === 'wait_mill_both'), '意见5：各分一半那一局，站着那一版也在（wait_mill_both）');
  ok(c5.choices.some(x => x.id === 'mill_grain'), '意见5：各分一半那一局，磨面那一项也开着（mill_grain）');

  ok(!c5.choices.some(x => x.id === 'look_below' || x.id === 'look_below_dry'), '意见5：半开那一局不再说「轮不动」');
}

// ---------- 13. 重放我名下的全部登记起点（按 author 过滤，不按文件名） ----------
{
  const files = (await fs.readdir('records/starts')).filter(f => f.endsWith('.json'));
  let n = 0, broken = 0;
  for (const f of files) {
    let reg;
    try { reg = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8')); } catch { continue; }
    if (reg.author !== 'a18') continue;
    n++;
    let st = (await respond({ op: 'new', seed: reg.seed })).state;
    let bad = null;
    for (const act of reg.actions) {
      const one = await respond({ op: 'choose', state: st, ...act });
      if (one.error) { bad = act.choice + '（' + one.error + '）'; break; }
      st = one.state;
    }
    if (bad) { broken++; console.log('（错） 起点 ' + f.replace('.json', '') + ' 断在 ' + bad); }
  }
  ok(n > 0, '按作者找到并重放了我名下的登记起点：' + n + ' 条');
  ok(broken === 0, '我名下 ' + n + ' 条起点全部重放得通（断了 ' + broken + ' 条）');
}

// ---------- 14. b35 第 2 次审读的六条意见 ----------
{
  // 意见1：斗八的开口必须挂上「他到了」
  const src3 = JSON.parse(await fs.readFile('content/parts/a18-three-trees.json', 'utf8'));
  const greet = src3.rules.find(r => r.id === 'a18_dou_greets');
  ok(JSON.stringify(greet.if).includes('tt_dou_came_once'), '意见1：斗八的开口挂了 tt_dou_came_once，不会在他出现前就说');

  // 意见2：磨转起来那一局，看渠不再是「走到地头就断了」
  const mill = await replay('tt-mill');
  let s2 = (await respond({ op: 'choose', state: mill.st, choice: 'back' })).state;
  s2 = (await respond({ op: 'choose', state: s2, choice: 'go:loc:three_trees' })).state;
  s2 = (await respond({ op: 'choose', state: s2, choice: 'open:loc:three_trees' })).state;
  const c2 = await respond({ op: 'choices', state: s2 });
  ok(c2.choices.some(x => x.id === 'look_channel_dry_bed'), '意见2：水全锁北支以后，看渠换成沟底只剩一线那一版');
  ok(!c2.choices.some(x => x.id === 'look_channel'), '意见2：收场前那一版让开了');

  // 意见3+4：各分一半那一局，渠、地、磨石各有半开的一版
  const both = await replay('tt-both');
  let s3 = (await respond({ op: 'choose', state: both.st, choice: 'back' })).state;
  s3 = (await respond({ op: 'choose', state: s3, choice: 'go:loc:three_trees' })).state;
  s3 = (await respond({ op: 'choose', state: s3, choice: 'open:loc:three_trees' })).state;
  const c3 = await respond({ op: 'choices', state: s3 });
  ok(c3.choices.some(x => x.id === 'look_channel_half'), '意见3：各半那一局有半开的水渠版本');
  ok(!c3.choices.some(x => x.id === 'look_channel'), '意见3：不再是「走到地头就断了」');

  // 意见5：石头挪走以后不能再做闸
  const field = await replay('tt-field');
  let s5 = (await respond({ op: 'choose', state: field.st, choice: 'back' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'open:item:tt_headgate' })).state;
  const c5 = await respond({ op: 'choices', state: s5 });
  ok(!c5.choices.some(x => x.id === 'make_gate'), '意见5：石头已经挪走，做闸那一项不再出现');
}

// ---------- 15. 打开一个人，第一屏不能只有「打量」和「取消」 ----------
{
  const entry2 = await replay('tt-entry');
  let sq = (await respond({ op: 'choose', state: entry2.st, choice: 'go:loc:tt_mill' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'open:char:tt_quan' })).state;
  let cq = await respond({ op: 'choices', state: sq });
  ok(cq.choices.filter(x => x.id !== 'back').length >= 2, '全叔那一屏一打开就至少有两件事可做（不是只有打量）');
  ok(cq.choices.some(x => x.id === 'ask_mill'), '而且其中一件就是「问他磨为什么不动」');

  let sr = (await respond({ op: 'choose', state: entry2.st, choice: 'go:loc:tt_head' })).state;
  sr = (await respond({ op: 'choose', state: sr, choice: 'open:char:tt_ran' })).state;
  const cr = await respond({ op: 'choices', state: sr });
  ok(cr.choices.filter(x => x.id !== 'back').length >= 2, '冉婆那一屏一打开就至少有两件事可做');
  ok(cr.choices.some(x => x.id === 'ask_ran_water'), '其中一件是「问她这是在做什么」');
}

// ---------- 16. 每一处地方和物件，打开时至少有两件事可做 ----------
{
  const src4 = JSON.parse(await fs.readFile('content/parts/a18-three-trees.json', 'utf8'));
  const entry3 = await replay('tt-entry');
  const stops = [
    ['loc:three_trees', 'loc:three_trees'],
    ['loc:tt_mill', 'go:loc:tt_mill'],
    ['loc:tt_head', 'go:loc:tt_head'],
  ];
  let thin = 0, opened = 0, skipped = 0;
  for (const pair of stops) {
    const place = pair[0], way = pair[1];
    let s = entry3.st;
    if (way !== place) s = (await respond({ op: 'choose', state: s, choice: way })).state;
    for (const ent of src4.entities) {
      if (ent.at !== place) continue;
      const openId = 'open:' + ent.id;
      const r = await respond({ op: 'choose', state: s, choice: openId });
      if (r.error) { skipped++; continue; }
      opened++;
      const c = await respond({ op: 'choices', state: r.state });
      const real = (c.choices || []).filter(x => x.id !== 'back');
      if (real.length < 2) { thin++; console.log('（错） ' + ent.id + ' 打开只有一件事：' + real.map(x => x.id).join(',')); }
    }
  }
  ok(opened > 0, '扫了我名下 ' + opened + ' 个入口（另有 ' + skipped + ' 个当时被 shown_when 挡着、这一屏根本点不到——「扫过且 0」和「根本没被扫」不能长一样）');
  ok(thin === 0, '打开以后没有一处只剩一件事（只有 ' + thin + ' 处，扫了 ' + opened + ' 个）');
  ok(skipped === 0 || skipped < src4.entities.length, '被挡住的入口数量说得出来（' + skipped + ' / ' + src4.entities.length + '）');
  // 被 shown_when 挡住的那个（斗八，第 24 拍才来）——等到他来了，也要能打开且不止一件事
  const src4b = JSON.parse(await fs.readFile('content/parts/a18-three-trees.json', 'utf8'));
  const late = await replay('tt-both');
  let lateSt = (await respond({ op: 'choose', state: late.st, choice: 'back' })).state;
  lateSt = (await respond({ op: 'choose', state: lateSt, choice: 'go:loc:three_trees' })).state;
  const douOpen = await respond({ op: 'choose', state: lateSt, choice: 'open:char:tt_dou' });
  ok(!douOpen.error, '斗八在场的那一局（各分一半，第 37 拍左右），他那一屏点得开');
  const douMenu = await respond({ op: 'choices', state: douOpen.state });
  const douReal = (douMenu.choices || []).filter(x => x.id !== 'back');
  ok(douReal.length >= 2, '斗八那一屏一打开就至少两件事可做（现在 ' + douReal.length + ' 件：' + douReal.map(x => x.id).join(',') + '）');

}

// ---------- 17. 交情真的开门（trust 有读点，不是只涨不读） ----------
{
  const entry4 = await replay('tt-entry');
  let sq = (await respond({ op: 'choose', state: entry4.st, choice: 'go:loc:tt_mill' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'open:char:tt_quan' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'ask_mill' })).state;
  let c = await respond({ op: 'choices', state: sq });
  ok(!c.choices.some(x => x.id === 'ask_who_fixed_before'), '只问过一句，全叔还不说「上一回是谁立的闸」');
  sq = (await respond({ op: 'choose', state: sq, choice: 'ask_why_stay' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'sit_quan' })).state;
  c = await respond({ op: 'choices', state: sq });
  const v = c.audit.view;
  ok((v.numbers['trust(char:tt_quan)'] ?? 0) >= 2, '问过他为什么不走、又陪他坐过，交情到 2');
  sq = (await respond({ op: 'choose', state: sq, choice: 'ask_start_mill' })).state;
  c = await respond({ op: 'choices', state: sq });
  ok(c.choices.some(x => x.id === 'ask_who_fixed_before'), '交情到 2 以后，他才肯说上一回是谁把闸立起来的');
}

// ---------- 18. 手上的东西有读点（该在的断言，不只是「不该在」） ----------
{
  // 全叔：拿到横木以后，那一项该出现
  const gate = await replay('tt-gate');
  let s = (await respond({ op: 'choose', state: gate.st, choice: 'back' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'go:loc:three_trees' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'go:loc:tt_mill' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'open:char:tt_quan' })).state;
  let c = await respond({ op: 'choices', state: s });
  ok(c.choices.some(x => x.id === 'show_plank'), '手上有横木时，「把它给他看」该出现');

  // 磨面拿到面以后，倒面那一项该出现（并真的把面交出去）
  const mill = await replay('tt-mill');
  let m2 = (await respond({ op: 'choose', state: mill.st, choice: 'back' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'go:loc:three_trees' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'go:loc:tt_mill' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'open:loc:tt_mill' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'mill_grain', outcome: 'success' })).state;
  c = await respond({ op: 'choices', state: m2 });
  ok(c.choices.some(x => x.id === 'pour_flour'), '磨出来一袋面以后，「倒进斗里」该出现');
  const pour = await respond({ op: 'choose', state: m2, choice: 'pour_flour' });
  const inv = await respond({ op: 'inventory', state: pour.state });
  ok(!inv.items.some(i => i.id === 'item:tt_flour'), '倒完以后面不在手上');

  // 第三向：还没拿到的时候，这些项都不该在
  const plain = await replay('tt-entry');
  let q0 = (await respond({ op: 'choose', state: plain.st, choice: 'go:loc:tt_mill' })).state;
  q0 = (await respond({ op: 'choose', state: q0, choice: 'open:char:tt_quan' })).state;
  let c0 = await respond({ op: 'choices', state: q0 });
  ok(!c0.choices.some(x => x.id === 'show_plank'), '还没拆木头，「把它给他看」不该出现');
  let r0 = (await respond({ op: 'choose', state: plain.st, choice: 'go:loc:tt_head' })).state;
  r0 = (await respond({ op: 'choose', state: r0, choice: 'open:char:tt_ran' })).state;
  c0 = await respond({ op: 'choices', state: r0 });
  ok(!c0.choices.some(x => x.id === 'show_beans'), '还没拿到豆种，「给她看」不该出现');
  // 冉婆：水给地以后手上有豆种，给她看那一项该出现
  const gate2 = await replay('tt-gate');
  let f2 = (await respond({ op: 'choose', state: gate2.st, choice: 'make_gate', outcome: 'success' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'divide_water' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'give_field' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'back' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'open:char:tt_ran' })).state;
  c = await respond({ op: 'choices', state: f2 });
  ok(c.choices.some(x => x.id === 'show_beans'), '手上有豆种时，「给她看」该出现');
}

// ---------- 19. 反事实三段式：基线成立 → 拿掉真门通过 → 装饰仍是装饰（a22 的做法） ----------
{
  const model = await import('../content/model.mjs');
  const src5 = JSON.parse(await fs.readFile('content/parts/a18-three-trees.json', 'utf8'));
  const cond = src5.menus.find(m => m.id === 'menu:tt_quan').options.find(o => o.id === 'ask_mill').shown_when;
  // facts / knownThings 用数组（model.mjs 认数组或 Set）
  const onlySeen = { facts: [], knownThings: ['appearance:char:tt_quan'], knownNames: [], numbers: {}, holders: {}, places: {}, memory: {} };
  const spoke = { facts: ['tt_quan_spoke'], knownThings: ['appearance:char:tt_quan'], knownNames: [], numbers: {}, holders: {}, places: {}, memory: {} };
  ok(model.testCondition(cond, onlySeen) === true, '反事实·基线：只打量过时原条件本来就成立（不然「红」不能当信号）');
  ok(model.testCondition(cond, spoke) === true, '反事实·基线二：他开过口时原条件也成立');
  const orBranches = cond.and[0].or;
  const noSeenBranch = { and: [orBranches[1], ...cond.and.slice(1)] };
  const noSpokeBranch = { and: [orBranches[0], ...cond.and.slice(1)] };
  ok(model.testCondition(noSpokeBranch, onlySeen) === true, '反事实（只打量过的局面）：拿掉「他开过口」那支仍然通过——它在这个局面里没在挡');
  ok(model.testCondition(noSeenBranch, onlySeen) === false, '反事实（只打量过的局面）：拿掉「打量过」那支就不通过——它在这个局面里在挡');
}

// ---------- 20. 看不见的地方也得有说法（三层尺子第三层） ----------
{
  // 磨石被抬走以后，冉婆那边问得到（她当时在堤上，看见了）
  const sold2 = await replay('tt-sold');
  let s = (await respond({ op: 'choose', state: sold2.st, choice: 'go:loc:tt_head' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'open:char:tt_ran' })).state;
  let c = await respond({ op: 'choices', state: s });
  ok(c.choices.some(x => x.id === 'ran_heard_mill_gone'), '磨石被抬走以后，冉婆那边问得到这件事（她当时在堤上看见了）');
  const heard = await respond({ op: 'choose', state: s, choice: 'ran_heard_mill_gone' });
  ok((heard.text ?? '').includes('半上午') || (heard.text ?? '').includes('六个人'), '问下去真有话说，不是空过一拍');

  // 磨转起来那一局，斗八空手走以后全叔说得出来
  const mill2 = await replay('tt-mill');
  let m = mill2.st;
  for (let i = 0; i < 3; i++) { const b = await respond({ op: 'choose', state: m, choice: 'back' }); if (b.error) break; m = b.state; }
  let leftAt = null;
  for (let i = 0; i < 20 && !leftAt; i++) {
    const w = await respond({ op: 'choose', state: m, choice: 'go:loc:three_trees' });
    if (w.error) break;
    m = w.state;
    const f = (await respond({ op: 'choices', state: m })).audit.view.facts;
    if (f.includes('tt_dou_left')) { leftAt = i; break; }
    m = (await respond({ op: 'choose', state: m, choice: 'go:loc:tt_mill' })).state;
  }
  ok(leftAt !== null, '磨转起来以后走够拍数，斗八真的空手走了（tt_dou_left）');
  let mq = (await respond({ op: 'choose', state: m, choice: 'go:loc:tt_mill' })).state;
  mq = (await respond({ op: 'choose', state: mq, choice: 'open:char:tt_quan' })).state;
  c = await respond({ op: 'choices', state: mq });
  ok(c.choices.some(x => x.id === 'quan_saw_dou_go'), '斗八被磨声劝走以后，全叔说得出来');

  // 第三向：那两件事还没发生的时候，这两项都不该在
  const early = await replay('tt-entry');
  let e = (await respond({ op: 'choose', state: early.st, choice: 'go:loc:tt_head' })).state;
  e = (await respond({ op: 'choose', state: e, choice: 'open:char:tt_ran' })).state;
  c = await respond({ op: 'choices', state: e });
  ok(!c.choices.some(x => x.id === 'ran_heard_mill_gone'), '磨石还在的时候，冉婆那边问不到「磨坊出了什么事」');
}

  // 痕迹层：不只是「有人能说」，还要「有东西能被看」
  {
    // 斗八走后：树底下的绑痕
    const w2 = await replay('tt-mill');
    let q = w2.st;
    for (let i = 0; i < 3; i++) { const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    let leftNow = false;
    for (let i = 0; i < 24 && !leftNow; i++) {
      const w = await respond({ op: 'choose', state: q, choice: 'go:loc:three_trees' });
      if (w.error) break;
      q = w.state;
      const f = (await respond({ op: 'choices', state: q })).audit.view.facts;
      if (f.includes('tt_dou_left')) { leftNow = true; break; }
      q = (await respond({ op: 'choose', state: q, choice: 'go:loc:tt_mill' })).state;
    }
    const pm = (await respond({ op: 'choose', state: q, choice: 'open:loc:three_trees' })).state;
    let cm = await respond({ op: 'choices', state: pm });
    ok(cm.choices.some(x => x.id === 'look_dou_gone'), '斗八走后，树底下留着一处能被看见的痕迹（绑痕与蹄印）');
    // 第三向：他还没走的时候，那处痕迹不该在
    const early2 = await replay('tt-entry');
    const pm2 = (await respond({ op: 'choose', state: early2.st, choice: 'open:loc:three_trees' })).state;
    const cm2 = await respond({ op: 'choices', state: pm2 });
    ok(!cm2.choices.some(x => x.id === 'look_dou_gone'), '斗八还在的时候，那处痕迹不该出现');
  }
  {
    // 磨石抬走后：地上那几道压痕
    const s3 = await replay('tt-sold');
    let q = (await respond({ op: 'choose', state: s3.st, choice: 'go:loc:tt_mill' })).state;
    q = (await respond({ op: 'choose', state: q, choice: 'open:loc:tt_mill' })).state;
    let c3 = await respond({ op: 'choices', state: q });
    if (!c3.choices.some(x => x.id === 'look_haul_marks')) {
      const skip = c3.choices.find(x => x.id === 'look_mill_empty');
      if (skip) { q = (await respond({ op: 'choose', state: q, choice: skip.id })).state; c3 = await respond({ op: 'choices', state: q }); }
    }
    ok(c3.choices.some(x => x.id === 'look_haul_marks'), '磨石被抬走以后，地上留着滚木的压痕');
  }

// ---------- 21. 收场之后世界还在动（周期事件） ----------
{
  const loop = async (startId, keys, rounds) => {
    const s0 = await replay(startId);
    let q = s0.st;
    let g = 0;
    while (g++ < 8) { const c = await respond({ op: 'choices', state: q }); if (c.mode === 'walk') break; const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    let steps = 0; const hits = new Set();
    for (let i = 0; i < rounds; i++) {
      const c = await respond({ op: 'choices', state: q });
      const here = c.audit.view.places.player;
      const want = here === 'loc:tt_mill' ? 'go:loc:three_trees' : here === 'loc:three_trees' ? 'go:loc:tt_mill' : 'go:loc:three_trees';
      const opt = (c.choices || []).find(x => x.id === want);
      if (!opt) break;
      const r = await respond({ op: 'choose', state: q, choice: opt.id });
      if (r.error) break;
      if (r.step) steps++;
      q = r.state;
      for (const k of keys) if ((r.text || '').includes(k)) hits.add(k);
    }
    return { steps, hits: [...hits] };
  };

  const ran = await loop('tt-mill', ['面又下去了一截', '盆'], 170);
  ok(ran.steps >= 96, '磨转起来以后能来回走到 96 拍以上（走了 ' + ran.steps + ' 拍）');
  ok(ran.hits.includes('面又下去了一截'), '收场以后磨坊还在过时间：斗里的面又下去了一截');
  ok(ran.hits.includes('盆'), '磨坊顶上的漏有人接住了：底下放了一只盆');

  const dead = await loop('tt-sold', ['面又下去了一截', '土垄'], 170);
  ok(!dead.hits.includes('面又下去了一截'), '石头被抬走那一局，不会再有「面又下去了一截」');

  const wet2 = await loop('tt-field', ['土垄'], 170);
  ok(wet2.hits.includes('土垄'), '水给了坡下那一局，地里后来长出了土垄');
}

// ---------- 22. 规则／事件写收场事实时，block 必须是支线块 ----------
{
  const src6 = JSON.parse(await fs.readFile('content/parts/a18-three-trees.json', 'utf8'));
  const branch = src6.blocks.find(b => b.id === 'branch:three_trees');
  const facts = new Set((branch.closures || []).map(c => c.fact));
  const fileBlock = src6.block;
  let checked = 0, wrong = 0, ruleHits = 0, eventHits = 0;
  for (const it of [...(src6.rules || []), ...(src6.events || [])]) {
    const writes = [];
    const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walk); return; } if (typeof o.now === 'string') writes.push(o.now.replace(/^not /, '')); for (const k of Object.keys(o)) walk(o[k]); };
    walk(it.then);
    const hit = writes.filter(w => facts.has(w));
    if (!hit.length) continue;
    checked++;
    if ((src6.rules || []).includes(it)) ruleHits++; else eventHits++;
    const eff = it.block ?? fileBlock;
    if (eff !== 'branch:three_trees') { wrong++; console.log('（错） ' + it.id + ' 写收场 ' + hit.join(',') + '，但有效 block 是 ' + eff); }
  }
  ok(checked > 0, '扫了写收场事实的条目：' + checked + ' 条（规则 ' + ruleHits + '／事件 ' + eventHits + '）');
  ok(ruleHits === 0, '规则侧「未覆盖」：我这片 ' + ruleHits + ' 条规则写支线收场（0 条不是「通过」，是没东西可验）');
  ok(wrong === 0, '这些条目全部挂在 branch:three_trees 上（错的 ' + wrong + ' 条）');
}

const total = okCount + problems;
console.log(problems
  ? '\n不通 ' + problems + ' 条（断言 ' + total + ' 次）。'
  : '\na18 三棵树检查通过：三条水法加一条被动的收场各写各的、判定失败不写收场、留白没被说破、a5 的键只读不写（重放 6 条登记起点 + 3 条实走路线 / 断言 ' + total + ' 次）。');
process.exit(problems ? 1 : 0);