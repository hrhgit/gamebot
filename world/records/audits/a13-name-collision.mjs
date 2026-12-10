// 【器的型】诊断型 —— 它真内容报 13 候选，其中 6 处由 a18 实走一遍确认全是假阳性——第 ③ 层验过。
// （a17 的判据：分不清的默认按防守型报，只能进「我布了这道防线」，不进「我验过了」。）
const fs = await import('node:fs/promises');
const {createApi} = await import('../../api.mjs');
const api = createApi();
const manifest = api.respond({op:'content'}).names || [];
const files = ['content/world.json', ...((await fs.readdir('content/parts')).map(f=>'content/parts/'+f))];

// 【问题】能机器定的：我自己分件里，标签含登记称呼、但既无「认识」条件也不自带 learn/give
// 【候选】其余全部——可能靠「必经那个区」保证，要人走一遍（②.5）

function recognizes(cond, nameId, depth=0) {
  if (!cond || typeof cond !== 'object' || depth > 6) return false;
  if (Array.isArray(cond)) return cond.some(c => recognizes(c, nameId, depth+1));
  if (cond.knows === nameId || cond.has === nameId) return true;
  if (typeof cond.fact === 'string' && cond.fact.includes(nameId)) return true;
  return Object.values(cond).some(v => recognizes(v, nameId, depth+1));
}
const mineProblems = [], candidates = [];
let scanned = 0, hit = 0;
for (const f of files) {
  const j = JSON.parse(await fs.readFile(f,'utf8'));
  const isMine = (j.owner === 'a13');
  const walk = (opts, mid) => {
    for (const o of opts||[]) {
      if (o.options) { walk(o.options, mid+'/'+(o.id||'')); continue; }
      if (typeof o.label !== 'string') continue;
      scanned++;
      for (const n of manifest) {
        if (!n.label || !o.label.includes(n.label)) continue;
        hit++;
        const selfTaught = (o.changes||[]).some(c => c.learn === n.id || c.give === n.id);
        if (recognizes(o.shown_when, n.id) || selfTaught) continue;
        const row = {file:f.replace('content/parts/',''), owner:j.owner||'maintainer', mid, id:o.id, label:o.label, name:n.id, nl:n.label};
        (isMine ? mineProblems : candidates).push(row);
      }
    }
  };
  for (const m of (j.menus||[])) walk(m.options, m.id);
}
console.log('扫了 ' + files.length + ' 个分件、' + scanned + ' 个叶子标签，按 ' + manifest.length + ' 条登记称呼逐个 label.includes 查找；其中命中 ' + hit + ' 处（这 ' + hit + ' 处才是分母）');
console.log('');
console.log('【问题】' + mineProblems.length + ' 处（我的分件，标签用了登记称呼却没有教名的路）');
for (const r of mineProblems) console.log('  ✗ ' + r.file + ' · ' + r.mid+'/'+r.id + ' 「'+r.label+'」 ← 「'+r.nl+'」('+r.name+')');
console.log('');
console.log('【候选】' + candidates.length + ' 处（别人的分件；需人走一遍：②.5 必经那个区吗？）');
for (const r of candidates) console.log('  ? ' + r.owner + ' · ' + r.file + ' · ' + r.mid+'/'+r.id + ' 「'+r.label+'」 ← 「'+r.nl+'」');
if (mineProblems.length) process.exitCode = 1;