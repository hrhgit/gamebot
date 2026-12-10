import fs from 'node:fs/promises';
// 追加式记录：不读全文、不整份写回（a9/a6/a13 定版的安全路径）。
// 用法：node records/audits/a18-append-note.mjs <目标.md> <片段文件>
// 片段文件里写正文；本工具负责：① 前面补一个空行 ② 后面补一个换行 ③ 同名小节已存在则跳过 ④ 回报行数变化。
const [file, chunk] = process.argv.slice(2);
if (!file || !chunk) { console.error('用法：node records/audits/a18-append-note.mjs <目标.md> <片段文件>'); process.exit(2); }
const raw = await fs.readFile(chunk, 'utf8');
const body = raw.replace(/\r\n/g, '\n');
const heading = (body.split('\n').find(l => l.startsWith('## ')) ?? '').trim();
const head = await fs.readFile(file, 'utf8');
if (heading && head.includes(heading)) { console.log('skip：目标里已有同名小节「' + heading + '」'); process.exit(0); }
const block = '\n' + body.replace(/^\n+/, '').replace(/\n+$/, '') + '\n';
await fs.appendFile(file, block);
const after = await fs.readFile(file, 'utf8');
// a21/a16 那条：只追加 = 旧内容必须是新内容的【前缀】。
// 不核这一条的话，「append」和「我误用 writeFile 把旧内容冲了」在结果上分不开。
if (!after.startsWith(head)) {
  console.error('✗ 追加后旧内容不是新内容的前缀——旧内容被冲掉了（' + head.length + ' 字符的旧内容找不回来）');
  process.exit(1);
}
const okTail = after.endsWith('\n');
console.log('追加完成：' + head.split('\n').length + ' 行 → ' + after.split('\n').length + ' 行，末尾换行=' + okTail);