// 【器的型】诊断型 —— 它在真内容上命中 23 处，而且这 23 处被人逐条看过——属于第 ③ 层（响对了）。
// （a17 的判据：分不清的默认按防守型报，只能进「我布了这道防线」，不进「我验过了」。）
const fs = await import('node:fs/promises');
const files = ['content/world.json', ...((await fs.readdir('content/parts')).map(f=>'content/parts/'+f))];
const hits = [];
let scannedMenus = 0, scannedLabels = 0, scannedNames = 0;
for (const f of files) {
  const j = JSON.parse(await fs.readFile(f,'utf8'));
  for (const n of (j.names||[])) scannedNames++;
  for (const m of (j.menus||[])) scannedMenus++;
}
const allNames = [];
for (const f of files) {
  const j = JSON.parse(await fs.readFile(f,'utf8'));
  for (const n of (j.names||[])) allNames.push(n);
}
for (const f of files) {
  const j = JSON.parse(await fs.readFile(f,'utf8'));
  const walk = (opts, menuId) => {
    for (const o of opts||[]) {
      if (o.options) { walk(o.options, menuId+'/'+(o.id||'')); continue; }
      if (typeof o.label !== 'string') continue;
      scannedLabels++;
      for (const n of allNames) {
        if (n.label && o.label.includes(n.label)) hits.push({menu:menuId, opt:o.id, label:o.label, name:n.id, file:f.replace('content/parts/',''), owner:j.owner||'maintainer'});
      }
    }
  };
  for (const m of (j.menus||[])) walk(m.options, m.id);
}
if (scannedLabels === 0 || scannedNames === 0) {
  console.log('扫了 ' + scannedLabels + ' 个叶子选项、' + scannedNames + ' 个登记名：未跑（不是通过）。');
  process.exitCode = 1;
} else {
  console.log('扫了 ' + files.length + ' 个分件、' + scannedMenus + ' 个菜单、' + scannedLabels + ' 个叶子选项，按 ' + scannedNames + ' 条登记名逐个 label.includes 查找');
  console.log('选项标签里出现已登记 names 的: ' + hits.length + ' 处（这些选项要求玩家先认识那个名字）');
  for (const h of hits) console.log('  ' + h.menu + ' / ' + h.opt + ' 「' + h.label + '」 → ' + h.name + ' · ' + h.owner + ' · ' + h.file);
}