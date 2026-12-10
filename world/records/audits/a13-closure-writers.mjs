// 【器的型】诊断型（零命中）—— 说得出触发条件：某个收场事实没有写入者，或写到不属于它的块上。
// 至今本片四个收场全在 —— 所以它只能报「今天没有」，不能报「这片没问题」。
// （a17 的判据：型要有据——要么命中过，要么说得出什么内容会让它命中；声明只是记账。）
const fs = await import('node:fs/promises');
// 递归整棵对象找 {now}，不枚举字段（a9 定版，a8 改法）
// 用途：核「我这一片每个收场事实落没落在正确的支线块上」
const OWNER = 'a13';
const CLOSURES = ['cloak_stays','cloak_gone','cloak_pledged','cloak_left_alone'];
const files = (await fs.readdir('content/parts')).filter(f=>f.startsWith(OWNER+'-')).map(f=>'content/parts/'+f);
const writers = {};
let scanned = 0, closureHits = 0;
for (const file of files) {
  const j = JSON.parse(await fs.readFile(file,'utf8'));
  (function walk(o, where, block) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach((x,i)=>walk(x, where+'['+i+']', block)); return; }
    const blk = typeof o.block === 'string' ? o.block : block;
    if (typeof o.now === 'string') {
      scanned++;
      const f = o.now.replace(/^not /, '');
      if (CLOSURES.includes(f)) { closureHits++; (writers[f] ||= []).push({where, block: blk || '(无)'}); }
    }
    for (const [k,v] of Object.entries(o)) walk(v, where+'.'+k, blk);
  })(j, file.replace('content/parts/',''), null);
}
console.log('扫了 ' + files.length + ' 个分件，递归找到 ' + scanned + ' 处 now 写入，其中写收场的 ' + closureHits + ' 处（这 ' + closureHits + ' 处才是分母）');
let bad = 0;
for (const f of CLOSURES) {
  const w = writers[f] || [];
  if (!w.length) { console.log('  ✗ ' + f + '：无写入者'); bad++; continue; }
  const wrong = w.filter(x => !x.block.includes('cloak'));
  if (wrong.length) { console.log('  ✗ ' + f + '：' + wrong.length + ' 处落错块（' + wrong.map(x=>x.block).join(',') + '）'); bad++; }
  else console.log('  ✓ ' + f + '：' + w.length + ' 处，全在 ' + [...new Set(w.map(x=>x.block))].join(','));
}
if (bad) process.exitCode = 1;