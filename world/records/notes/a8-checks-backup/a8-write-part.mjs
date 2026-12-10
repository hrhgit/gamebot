#!/usr/bin/env node
// **写 content/parts 的唯一入口** —— 把「探针不能放 content/parts」这条规矩**从记忆变成一个会说不的脚本**。
//
// 为什么有它：**我这一夜被 a11 和 a6 各报过一次同一个错误**（探针写进 content/parts，引擎把那儿每一份 .json
//   都当成世界的一部分载入 → `new` 直接抛 → 全库开不了局），**而我还为此加了第 136 节 —— 而它是事后清理。**
//   **事后清理挡不住「清理前的那几十秒」**，而那几十秒正是别人撞上的那几十秒。
//   所以：**把这条规矩从「我记得」变成「这个脚本拒绝」。**
//
// 用法：node records/notes/a8-write-part.mjs <目标文件名> <内容临时文件>
//   · 目标文件名必须以 `a8-` 开头、以 `.json` 结尾、且不含 tmp/copy/backup 之类
//   · 内容临时文件放 records/audits/ 或根目录（**不进 content/parts**）
//
// 而它自己的存在理由也写在这儿：**「一个会说不的脚本」比「一条我记得的规矩」可靠** ——
//   因为规矩会在我忙的时候被忘掉，而脚本不会。

import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const [name, src] = process.argv.slice(2)
const OK = /^a8-[a-z0-9-]+\.json$/
const BAD = /tmp|copy|backup|bak|~|副本|备份/i

if (!name || !src) {
  console.error('用法: node records/notes/a8-write-part.mjs <a8-*.json> <内容临时文件>')
  process.exit(2)
}
if (!OK.test(name) || BAD.test(name)) {
  console.error('✗ **拒绝写入 content/parts/' + name + '**')
  console.error('  —— 那不是正式分件的名字（必须是 `a8-名字.json`，且不含 tmp/copy/backup/副本）')
  console.error('  —— **探针要放 records/audits/ 或根目录：那两处不被引擎载入**（a11 / a6 那两起）')
  console.error('  —— 而如果这是正式内容，那就该叫 `a8-' + name.replace(/^.*a8-?/, '').replace(/\.json$/, '') + '.json` 那样的名字')
  process.exit(1)
}
if (!existsSync(src)) { console.error('✗ 内容文件不存在: ' + src); process.exit(2) }
if (src.includes('content/parts') || src.includes('content\\parts')) {
  console.error('✗ **内容临时文件不能放在 content/parts 里** —— 它在写入之前就已经被引擎载入了（同样的病）')
  process.exit(1)
}
const text = readFileSync(src, 'utf8')
try { JSON.parse(text) } catch (e) {
  console.error('✗ **内容不是合法 JSON** —— 写进去会让全库载入失败：' + e.message)
  process.exit(1)
}
writeFileSync('content/parts/' + name, text)
console.log('✓ 写入了 content/parts/' + name + '（' + text.length + ' 字节）')
console.log('  —— 而这条路径是**唯一**该写 content/parts 的入口；别的路径都绕过了这些检查')
