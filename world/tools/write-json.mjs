// 原子写：先生成同目录下的 `.tmp`，再 rename 过去。
//
// 为什么需要它：生成器以前是 `writeFileSync('rules/characters.json', ...)` 直接覆盖一个
// 850 KB 的文件。写的那几毫秒里，任何读者（检查、试玩、审查台的搜索器）都会拿到半截 JSON——
// 2026-11-24 那一轮全队一起 exit 2 过两次，r5 的「可能卡死」里也混着这种“读不到”。
// 同一卷上的 rename 是原子的：读的人要么看到旧的整份，要么看到新的整份。
//
//   import { writeJsonAtomic } from './write-json.mjs'
//   writeJsonAtomic(path, doc)        // path 可以是字符串，也可以是 file:// URL
//
// 引擎那侧也做了容错（engine/load.mjs 的 readJson：文件变过就立刻再读一次），
// 但那是兜底；写的一侧该保证“读到的永远是完整的一份”。

import { renameSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function writeJsonAtomic(path, doc, { indent = 2, trailingNewline = true } = {}) {
  const file = typeof path === 'string' ? path : fileURLToPath(path)
  const tmp = `${file}.tmp-${process.pid}`
  writeFileSync(tmp, JSON.stringify(doc, null, indent) + (trailingNewline ? '\n' : ''))
  renameSync(tmp, file)
}
