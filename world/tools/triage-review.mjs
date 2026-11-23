// 把第 2 轮试玩的 264 条问题按"归谁"分一张表，写到 records/review-r2-triage.md。
// 只按关键词粗分，分错的留一列说明——目的是让别人不用翻 2.7MB 原文，不是代替判断。
import { readFileSync, writeFileSync } from 'node:fs'

const review = readFileSync('records/review-2026-11-22-r2.md', 'utf8').split('\n')
const endOfProblems = review.findIndex(line => line.startsWith('## 写得好的地方'))
const limit = endOfProblems < 0 ? review.length : endOfProblems

const bullets = []
for (let i = 0; i < limit; i++) {
  const m = /^- \*\*([^*]+)\*\*\s*(.*)$/.exec(review[i])
  if (!m) continue
  bullets.push({ line: i + 1, title: m[1].trim(), body: m[2].trim() })
}

const rules = [
  { owner: 'a2 引擎/渲染', why: '取消的反馈与代价', test: /取消|收回手|互动数/ },
  { owner: 'a2 引擎/渲染', why: '移动步骤夹带台词或动作', test: /赶路|移动时|走到.{0,6}时冒出|凭空/ },
  { owner: 'a2 引擎/渲染', why: '重复查看仍吃时间/无新反馈', test: /重复|又一次|再次|无新|没有新|耗一小时|同样/ },
  { owner: 'a2 引擎/渲染', why: '时间/状态陈旧', test: /时辰|时间状态|蜡烛晃|天亮后/ },
  { owner: 'a1 语法/句法', why: '问句变复述/模板与情境脱节', test: /问“谁知道”|问谁|复述|模板|枚举|同义反复|句式|候选/ },
  { owner: 'b1 湖线', why: '静湖/石滩/老鸦/水下东西', test: /静湖|石滩|老鸦|水下|浅湾|湖心|发带|戒指/ },
  { owner: 'b2 逃兵线', why: '沃/洛德/洛恩/名册', test: /沃|洛德|洛恩|名册|林子里/ },
  { owner: 'b4 王后线', why: '伊瑟/外袍/那一夜', test: /王后|伊瑟|外袍|那一夜|寝宫/ },
  { owner: 'b5 药市线', why: '药市/卡西安/苔丝/抱孩子的', test: /药市|卡西安|苔丝|孩子|草药/ },
]

const rows = bullets.map(b => {
  for (const rule of rules) {
    if (rule.test.test(b.title) || rule.test.test(b.body)) return { ...b, owner: rule.owner, why: rule.why }
  }
  return { ...b, owner: 'a3 内容', why: '文字/反应/物件（默认归内容侧）' }
})

const byOwner = new Map()
for (const row of rows) {
  if (!byOwner.has(row.owner)) byOwner.set(row.owner, [])
  byOwner.get(row.owner).push(row)
}

const lines = []
lines.push('# 第 2 轮试玩：264 条按归谁（自动粗分）')
lines.push('')
lines.push('> 这份表是 `tools/triage-review.mjs` 从 `records/review-2026-11-22-r2.md` 的「试玩看到的问题」段抽出来的，')
lines.push('> **只按关键词粗分**：分错的分错，别把它当判决——但至少不用翻 2.7MB 原文。行号指原文行号，点回去看上下文。')
lines.push('')
for (const [owner, list] of [...byOwner.entries()].sort((a, b) => b[1].length - a[1].length)) {
  lines.push(`## ${owner}（${list.length} 条）`)
  lines.push('')
  for (const row of list) {
    const title = row.title.startsWith('I') && row.title.length > 8 ? row.title : row.title
    lines.push(`- line ${row.line} · ${title} — ${row.why}`)
  }
  lines.push('')
}
writeFileSync('records/review-r2-triage.md', lines.join('\n') + '\n', 'utf8')
console.log(`抽出 ${rows.length} 条，按 ${byOwner.size} 个去处分好，写进 records/review-r2-triage.md`)
for (const [owner, list] of [...byOwner.entries()].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`  ${owner}: ${list.length}`)
}
