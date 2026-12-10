import fs from 'node:fs/promises';
// 插入式改动的护栏：replace 没命中就报错退出，不要静默写回。
// 用法：把本文件的 mutate 换成你的改动。
// 核心是最后三行——`before === after` 是零成本的假绿探测器，不需要记得任何字符串。
const target = process.argv[2];
if (!target) { console.error('用法：node records/audits/a18-insert-guard.mjs <文件>'); process.exit(2); }
const before = await fs.readFile(target, 'utf8');
const after = before.replace('要被替换的文本', '替换成什么');
if (after === before) {
  console.error('✗ replace 没命中：改动没进去。先核锚（要替换的文本）在不在文件里。');
  process.exit(1);
}
await fs.writeFile(target, after);
console.log('✓ 写入成功：' + before.split('\n').length + ' 行 → ' + after.split('\n').length + ' 行');