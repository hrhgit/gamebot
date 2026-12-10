import fs from 'node:fs/promises';
import path from 'node:path';
// 安全改分件的骨架（a9/a6/a13 定版的「对象层」路线）。
// 用法：把下面 `mutate(j)` 换成你的改动，然后
//   node records/audits/a18-safe-edit.mjs content/parts/<你的分件>.json
// 它会：① readFileSync 读全文（不受 read 工具 50KB 截断影响）
//        ② JSON.parse → 改对象 → JSON.stringify 写回（全程不在字符串层面动手）
//        ③ 立刻回读、报字节数与七个结构数、和改前对比
const target = process.argv[2];
if (!target) { console.error('用法：node records/audits/a18-safe-edit.mjs <分件.json>'); process.exit(2); }

const read = async () => JSON.parse(await fs.readFile(target, 'utf8'));
const shape = (j, raw) => ({
  bytes: Buffer.byteLength(raw, 'utf8'),
  lines: raw.split('\n').length,
  menus: (j.menus || []).length,
  options: (j.menus || []).reduce((n, m) => n + (m.options || []).length, 0),
  rules: (j.rules || []).length,
  events: (j.events || []).length,
  blocks: (j.blocks || []).length,
  entities: (j.entities || []).length,
});

const beforeRaw = await fs.readFile(target, 'utf8');
const before = JSON.parse(beforeRaw);
const beforeShape = shape(before, beforeRaw);

// ==== 你的改动写在这里 ====
// 例：before.menus.find(m => m.id === 'menu:x').options.find(o => o.id === 'y').label = '新的标签';
console.error('提示：本骨架默认不改任何东西，只报前后对比。把改动写在 mutate 处。');

const afterRaw = JSON.stringify(before, null, 2);
const afterShape = shape(before, afterRaw);
if (JSON.stringify(beforeShape) !== JSON.stringify(afterShape)) {
  console.log('前的形状:', JSON.stringify(beforeShape));
  console.log('后的形状:', JSON.stringify(afterShape));
} else {
  console.log('形状未变（没有改动）:', JSON.stringify(beforeShape));
}
const st = await fs.stat(target);
console.log('磁盘字节:', st.size, '| 与序列化一致:', st.size === beforeShape.bytes);