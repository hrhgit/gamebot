import { readFileSync, appendFileSync } from "node:fs"
// 用法：node append-decision.mjs <正文文件> —— 追加到 records/decisions/a4.md 末尾，并在同一次执行里回读核对
const text = readFileSync(process.argv[2], "utf8")
if (!/^\s*##\s+a4-\d+/.test(text)) { console.log("拒绝：正文没有以 ## a4-N 开头"); process.exit(1) }
const path = "records/decisions/a4.md"
const before = readFileSync(path, "utf8")
const beforeNums = [...before.matchAll(/^## a4-(\d+)/gm)].map(m => Number(m[1]))
const nextNum = beforeNums.length ? beforeNums[beforeNums.length - 1] + 1 : 1
const declared = Number(text.match(/^\s*##\s+a4-(\d+)/)[1])
if (declared !== nextNum) { console.log("拒绝：编号应为 a4-" + nextNum + "，正文写的是 a4-" + declared); process.exit(1) }
const tail = before.endsWith("\n") ? "" : "\n"
appendFileSync(path, tail + text)
// 同一次执行里回读核对
const after = readFileSync(path, "utf8")
const afterNums = [...after.matchAll(/^## a4-(\d+)/gm)].map(m => Number(m[1]))
const ok = afterNums.length === beforeNums.length + 1 && afterNums[afterNums.length - 1] === declared
console.log(ok ? `已追加 a4-${declared}，现在共 ${afterNums.length} 条，末条正确` : `回读核对失败：期望 ${beforeNums.length + 1} 条、末条 a4-${declared}，实际 ${afterNums.length} 条`)
if (!ok) process.exit(1)