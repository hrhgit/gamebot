// 扫 a2-* 检查里“断言某句不该出现”的正则，看看那句话在世界里还找不找得到。
//
//   node tools/audit-vacuous-assertions.mjs
//
// 判据（b8 的教训）：**阴性断言会空过**——断言“旧的这句不该再出现”时，如果那句话在世界上
// 已经被删/改掉，断言永远成立，检查全绿而闸门失效。所以要把检查里的字面量拿去世界上对一遍：
// 一个字都对不上，说明这条断言现在空过（要么它守的东西已经不在，要么字被改过）。
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const text = []
const walk = (dir, depth = 0) => {
  if (depth > 3) return
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) { walk(path, depth + 1); continue }
    if (/\.(json|md)$/.test(entry.name)) text.push(readFileSync(path, 'utf8'))
  }
}
for (const dir of ['rules', 'behaviors', 'content', 'story', 'data']) walk(dir)
const world = text.join('\n')

const vacuous = []
for (const name of readdirSync('checks').filter(file => /^a2-.*\.mjs$/.test(file))) {
  const source = readFileSync(join('checks', name), 'utf8')
  for (const [index, line] of source.split('\n').entries()) {
    if (!line.includes('problem(')) continue
    // 只认“干净”的正则字面量：整行里不能有模板插值或字符串里的斜杠，否则抓出来的是别的文字。
    if (line.includes('${') || line.includes('\\/')) continue
    for (const match of line.matchAll(/(?<![\w'"`])\/([^/\n]{4,})\/[gimsuy]*(?![\w'"`])/g)) {
      const body = match[1]
      // 跳过明显的技术正则（只有元字符和短标识）
      if (!/[\u4e00-\u9fa5]/.test(body)) continue
      let hit = false
      try { hit = new RegExp(body.replace(/\\/g, '\\\\')).test(world) } catch { hit = world.includes(body) }
      if (!hit) vacuous.push(`${name}:${index + 1}  /${body}/`)
    }
  }
}
if (!vacuous.length) console.log('检查里所有“中文阴性断言”引用的句子，世界上都还找得到（没有空过的）。')
else {
  console.log(`可能空过的阴性断言 ${vacuous.length} 条（引用的句子在世界里找不到）：`)
  for (const line of vacuous) console.log('  ' + line)
  console.log('\n这些断言现在永远成立。三选一：①它守的东西已经删了（删掉这条断言）；②字被改过（改断言）；③它本来就该“永远不出现”（那是 bug 守卫，不是状态闸门——留着，但别让它冒充闸门）。')
  process.exitCode = 1
}
