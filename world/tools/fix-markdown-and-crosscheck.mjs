// 两件都是 a2 报的：
//
// 1. **Markdown 星号**：游戏不渲染 Markdown，`**` 会原样出现在玩家眼前（复核第 69 条记过，还在）。
//    删掉星号就行——**里面本来就是重点，不需要记号**。
// 2. **`cross_check` 的"勉强"和"没成"世界后果一模一样**（都只设 `saw_the_pattern`）——
//    新 DIRECTION 要"结果要往后留下影响"。给"没成"一档加一个不一样的、能被读到的后果：
//    **你看得太久，被人注意到了。**
//
//   node tools/fix-markdown-and-crosscheck.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../behaviors/world_props.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 1) 去掉所有文本里的 **（保留里面的字）
let cleaned = 0
const strip = node => {
  if (Array.isArray(node)) return node.forEach(strip)
  if (!node || typeof node !== 'object') return
  for (const [key, value] of Object.entries(node)) {
    if (typeof value === 'string' && value.includes('**')) {
      node[key] = value.replace(/\*\*/g, '')
      cleaned++
    } else {
      strip(value)
    }
  }
}
strip(doc)

// 2) cross_check 的"没成"档：留一个不一样的后果
const cross = doc.actions?.cross_check
if (cross?.outcomes?.failure) {
  const already = JSON.stringify(cross.outcomes.failure).includes('noticed_you_copying')
  if (!already) {
    cross.outcomes.failure.changes = [
      ...(cross.outcomes.failure.changes ?? []),
      { now: 'noticed_you_copying(player)' },
    ]
    cleaned++
    console.log('cross_check 的“没成”：加了 noticed_you_copying(player)——你看得太久，被人注意到了')
  }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`清掉 ${cleaned} 处（星号 / 新事实）。`)
