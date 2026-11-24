// 扫 tools/ 里的一次性脚本：引用了世界里已经不存在的 id。
//
//   node tools/audit-dead-scripts.mjs
//
// 判据（a3 的写法）：把 `data/world` + `content` + `behaviors` + `rules` + `story` 里
// 所有 `item:/char:/loc:/secret:/role:/mood:/dread:/story:/ending:` 形状的 id 收成一个集合，
// 再对每个脚本抓同样的形状——差集非空，就说明那个脚本引用的东西已经不在世界里了（跑起来只会报错）。
// 只报告、不删：删之前还要人看一眼它是不是“占位符”。
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const ID = /\b(?:item|char|loc|secret|role|mood|dread|story|ending|number|trait):[a-z0-9_]+/g
const PLACEHOLDERS = new Set(['loc:xxx', 'char:id', 'char:player', 'item:x', 'char:who', 'loc:here', 'char:self', 'loc:x', 'char:y'])

const known = new Set()
const walk = (dir, depth = 0) => {
  if (depth > 3) return
  let entries
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) { walk(path, depth + 1); continue }
    if (!/\.(json|md)$/.test(entry.name)) continue
    const text = readFileSync(path, 'utf8')
    for (const [match] of text.matchAll(ID)) known.add(match)
  }
}
for (const dir of ['data', 'content', 'behaviors', 'rules', 'story']) walk(dir)

const dead = []
for (const name of readdirSync('tools').filter(file => file.endsWith('.mjs'))) {
  if (name === 'audit-dead-scripts.mjs') continue
  // 只扫代码行：用法示例常写在注释里（`node tools/x.mjs '["goto:loc:x","open:char:y"]'`），
  // 那不是“引用了不存在的东西”，把它当废件会误导人。
  const text = readFileSync(join('tools', name), 'utf8')
    .split('\n').filter(line => !/^\s*(\/\/|\*)/.test(line)).join('\n')
  const missing = [...new Set([...text.matchAll(ID)].map(([id]) => id))]
    .filter(id => !known.has(id) && !PLACEHOLDERS.has(id))
  if (missing.length) dead.push([name, missing])
}
if (!dead.length) console.log(`工具目录里没有引用“世界里已不存在”的东西（认得的 id ${known.size} 个）。`)
else {
  console.log(`引用了世界里已经不存在的 id 的脚本：${dead.length} 个`)
  for (const [name, ids] of dead) console.log(`  ${name}  →  ${ids.join('、')}`)
  console.log('\n这些脚本现在跑起来只会报错。删之前确认它不是占位符示例；删完跑一遍 checks/world.mjs。')
  process.exitCode = 1
}
