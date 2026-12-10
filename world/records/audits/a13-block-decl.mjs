// 【器的型】诊断型 —— 它真内容报 1 处（a2 的 char:troll），确认真错——第 ③ 层验过。注意它此前长期报 0，直到 2026-11-30 才第一次命中。
// （a17 的判据：分不清的默认按防守型报，只能进「我布了这道防线」，不进「我验过了」。）
const fs = await import('node:fs/promises');
const files = ['content/world.json', ...((await fs.readdir('content/parts')).map(f=>'content/parts/'+f))];
const decl = new Map();
const refs = new Map();
let filesRead = 0, refCount = 0;
function collect(j, file) {
  filesRead++;
  for (const b of (j.blocks||[])) {
    if (typeof b.id !== 'string') continue;
    if (!decl.has(b.id)) decl.set(b.id, []);
    decl.get(b.id).push(file);
  }
  const used = new Set();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (typeof o.block === 'string') { used.add(o.block); refCount++; }
    for (const v of Object.values(o)) walk(v);
  };
  walk(j);
  refs.set(file, used);
}
for (const f of files) collect(JSON.parse(await fs.readFile(f,'utf8')), f);
if (filesRead === 0 || decl.size === 0) {
  console.log('扫了 ' + filesRead + ' 个文件、' + decl.size + ' 个块声明：未跑（不是通过）。');
  process.exitCode = 1;
} else {
  console.log('扫了 ' + filesRead + ' 个文件 / ' + decl.size + ' 个块声明 / ' + refCount + ' 处 block 引用');
  const dup = [...decl.entries()].filter(([, l]) => l.length > 1);
  console.log('① 同一块 id 在多处声明（会「编号重复」、整库开局失败）: ' + dup.length);
  for (const [id, l] of dup) console.log('   ✗ ' + id + ' ← ' + l.join(' + '));
  const undeclared = new Map();
  for (const [file, used] of refs) for (const id of used) if (!decl.has(id)) {
    if (!undeclared.has(id)) undeclared.set(id, []);
    undeclared.get(id).push(file.replace('content/parts/',''));
  }
  console.log('② 被引用但全库没有任何声明（真错）: ' + undeclared.size);
  for (const [id, l] of undeclared) console.log('   ✗ ' + id + ' ← 引用自 ' + l.join(', '));
  console.log('注：跨分件引用合法（维护者实测）——只有「全库没人声明」才算错。');
  // a8 的自查：「这条器上一次红是什么时候」。真错必须让它红。
  if (dup.length || undeclared.size) process.exitCode = 1;
}