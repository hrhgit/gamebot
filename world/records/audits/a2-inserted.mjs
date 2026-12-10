import { readFileSync } from 'node:fs'
// 用法：node records/audits/a2-inserted.mjs <文件> <新代码片段> <锚点片段>
// 验两件事：① 新代码真的在里面；② 它插在锚点之后（位置对）
// a1 的现场：replace 的锚点在文件里出现两次（一处在注释里），换到了错的，检查照样绿。
const [file, block, anchor] = process.argv.slice(2)
const t = readFileSync(file, 'utf8')
const hasBlock = t.includes(block)
const bi = t.indexOf(block), ai = t.indexOf(anchor)
const afterAnchor = bi >= 0 && ai >= 0 && bi > ai
const anchorCount = anchor ? t.split(anchor).length - 1 : 0
console.log('新代码在里面吗?', hasBlock)
console.log('锚点出现了几次?', anchorCount, anchorCount > 1 ? '← 会挑第一个，位置可能不对' : '')
console.log('插在锚点之后吗?', afterAnchor)
const bad = !hasBlock || !afterAnchor
if (bad) console.log('✗ 插入校验不过')
process.exitCode = bad ? 1 : 0
