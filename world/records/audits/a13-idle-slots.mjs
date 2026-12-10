// 【器的型】诊断型（零命中）—— 说得出触发条件：有人写出「无 changes/check/outcomes 且无 shown_when/needs」的叶子，且一屏两个。
// 至今真内容命中 0 —— 所以它只能报「今天没有」，不能报「这片没问题」。
// （a17 的判据：型要有据——要么命中过，要么说得出什么内容会让它命中；声明只是记账。）
const fs = await import('node:fs/promises');
const files = ['content/world.json', ...((await fs.readdir('content/parts')).map(f=>'content/parts/'+f))];
const rows = [];
let scanned = 0;
function scan(menu, file, owner, menuId) {
  const leaves = (menu.options||[]).filter(o=>!o.options && !o.menu);
  if (leaves.length) scanned++;
  const idle = leaves.filter(o => !(o.changes&&o.changes.length) && !o.check && !o.outcomes && !o.shown_when && !o.needs);
  if (idle.length > 1) rows.push({menu:menuId, n:idle.length, ids:idle.map(o=>o.id).join(','), file:file.replace('content/parts/',''), owner});
  for (const o of (menu.options||[])) if (o.options) scan({options:o.options}, file, owner, menuId+'/'+o.id);
}
for (const f of files) {
  const j = JSON.parse(await fs.readFile(f,'utf8'));
  for (const m of (j.menus||[])) scan(m, f, j.owner||'maintainer', m.id);
}
if (scanned === 0) {
  console.log('扫了 0 个菜单：未跑（不是通过）。先确认内容能载入、分件没把整库卡住。');
  process.exitCode = 1;
} else {
  console.log('扫了 ' + files.length + ' 个分件、' + scanned + ' 个含叶子选项的菜单，按「无 changes/check/outcomes 且无 shown_when/needs」找闲聊位，命中 ' + rows.length + ' 个菜单（这 ' + rows.length + ' 个才是要判的）');
  console.log('一屏里超过一个「闲聊位」的菜单: ' + rows.length);
  for (const r of rows) console.log('  ' + r.menu + ' 有 ' + r.n + ' 个（' + r.ids + '）· ' + r.owner + ' · ' + r.file);
}