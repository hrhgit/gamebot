// 扫什么：从 records/starts/*.json 的每条登记起点各开一局、重放到末屏，
//   在末屏把每个 kind==='open' 的入口单开一次（不从同一局顺着扫），记「除取消外还剩几项」。
// 不算什么：不扫菜单内部（pick）的子项、不扫走动的 go:、也不判断「剩一项是否合理」——
//   退场痕迹／一次性观察／收场后回声本来就该只有一项，判类靠人。
// 分母：每条起点都计入总数；入口数 0 或起点数 0 时应当报「未跑」，不能算通过。

import { createApi } from '../../api.mjs';
import fs from 'node:fs/promises';
const a = createApi();
const respond = typeof a === 'function' ? a : a.respond;
// owner：先把分件的实体/地方/菜单都归到分件 owner
const owner = new Map();
for (const f of await fs.readdir('content/parts')) {
  if (!f.endsWith('.json')) continue;
  let j; try { j = JSON.parse(await fs.readFile('content/parts/' + f, 'utf8')); } catch { badParts++; continue; }
  const ow = j.owner || f.replace('.json','');
  for (const k of ['entities','places']) for (const x of (j[k] || [])) if (x.id) owner.set(x.id, ow);
  for (const m of (j.menus || [])) if (m.id) owner.set(m.id, ow);
}
const regs = [];
for (const f of await fs.readdir('records/starts')) {
  if (!f.endsWith('.json')) continue;
  let j; try { j = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8')); } catch { continue; }
  regs.push({ id: f.replace('.json',''), ...j });
}
let scanned = 0, thin = 0, broken = 0, unopened = 0, badParts = 0;
const hits = {};
for (const r of regs) {
  let st = null;
  try {
    st = (await respond({op:'new', seed: r.seed})).state;
    for (const act of r.actions) { const x = await respond({op:'choose', state: st, ...act}); if (x.error) { st = null; break; } st = x.state; }
  } catch { st = null; }
  if (!st) { broken++; continue; }
  const c = await respond({op:'choices', state: st});
  for (const ch of (c.choices || [])) {
    if (ch.kind !== 'open') continue;
    scanned++;
    const o = await respond({op:'choose', state: st, choice: ch.id});
    if (o.error) { unopened++; continue; }
    const cc = await respond({op:'choices', state: o.state});
    const real = (cc.choices || []).filter(x => x.id !== 'back');
    if (real.length <= 1) {
      thin++;
      const who = owner.get(ch.id.replace('open:','')) || '（未登记归属）';
      (hits[who] ||= []).push(r.id + ' → ' + ch.id + '「' + ch.label + '」只剩 ' + (real.map(x=>x.id).join(',') || '空'));
    }
  }
}
const rows = Object.entries(hits).sort((x,y) => y[1].length - x[1].length);
console.log('扫了 ' + scanned + ' 个可打开入口 · 来自 ' + regs.length + ' 条登记起点 · 走不通的起点 ' + broken + ' 条');
console.log('打开时只剩一件事或更少：' + thin + ' 处（占扫到的 ' + scanned + ' 个入口的 ' + (scanned ? Math.round(thin / scanned * 100) : 0) + '%）· 涉及 ' + rows.length + ' 个作者');
console.log('跳过的：打不开的入口 ' + unopened + ' 个（被 shown_when 挡着／当前局面点不到）；读不了的分件 ' + badParts + ' 份——「扫过且 0」和「根本没被扫」不能长一样');
for (const [who, list] of rows) {
  console.log('');
  console.log('## ' + who + '（' + list.length + '）');
  for (const l of list) console.log('  - ' + l);
}
