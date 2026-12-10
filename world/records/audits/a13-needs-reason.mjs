const fs = await import('node:fs/promises');
const files = ['content/world.json', ...((await fs.readdir('content/parts')).map(f=>'content/parts/'+f))];
let needsCount = 0, noReason = 0;
const missing = [];
const walk = (o, file, where) => {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { o.forEach((x,i)=>walk(x,file,where+'['+i+']')); return; }
  if (o.needs && typeof o.id === 'string') {
    needsCount++;
    if (typeof o.reason !== 'string' || !o.reason.trim()) { noReason++; missing.push(file.replace('content/parts/','')+' · '+o.id); }
  }
  for (const [k,v] of Object.entries(o)) if (k !== 'needs') walk(v, file, where+'.'+k);
};
for (const f of files) { const j = JSON.parse(await fs.readFile(f,'utf8')); walk(j, f, ''); }
console.log('扫了 ' + files.length + ' 个文件；带 needs 的选项 ' + needsCount + ' 个，其中没写 reason 的 ' + noReason + ' 个');
for (const m of missing.slice(0,10)) console.log('  ✗ ' + m);
if (noReason) process.exitCode = 1;  // a4 第 53 条：不写 reason 是缺陷，不是文案问题