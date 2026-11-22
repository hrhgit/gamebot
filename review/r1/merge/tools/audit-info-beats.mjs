// 报告：“这句话是在给信息节点打拍子吗”。
//
// a3 的试玩发现：神父那句「中间停过两次」「说到第三次封楼的时候」「我信了一半」——
// **三个节拍，每一句都在传一条信息，而没有一句是人在那种时候会说的。**
//
// 这类句子语法通顺、语义正确、信息完整，**任何硬伤检查都不会响**。
// 这里不判错，只把候选按“信息密度”排出来，**判给人**。
//
//   node tools/audit-info-beats.mjs [条数]
import { readFileSync } from 'node:fs'

const rules = [
  ...JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules,
  ...JSON.parse(readFileSync(new URL('../rules/talk_fallback.json', import.meta.url), 'utf8')).rules,
]

// 一条台词里塞了好几件事的迹象
const SIGNALS = [
  { name: '数量/序数', test: text => (text.match(/\d+|[一二三四五六七八九十百]+(?=次|回|天|年|个月|个|遍|处)/g) ?? []).length },
  { name: '列举', test: text => (text.match(/、/g) ?? []).length },
  { name: '总结腔', test: text => (text.match(/所以|总之|这就是|说明|意思是|也就是说/g) ?? []).length },
  { name: '立场句', test: text => (text.match(/我(信|猜|觉|认为|知道|记得)/g) ?? []).length },
  { name: '长句', test: text => (text.length >= 60 ? 1 : 0) },
]

const rows = []
for (const rule of rules) {
  for (const effect of rule.then ?? []) {
    const text = typeof effect.text === 'string' ? effect.text : ''
    if (!text) continue
    const hits = SIGNALS.map(signal => ({ name: signal.name, count: signal.test(text) })).filter(item => item.count > 0)
    // 只报“三件以上”的：一段话里塞了三件事，才像在打拍子
    const total = hits.reduce((sum, item) => sum + Math.min(item.count, 1), 0)
    if (total < 3) continue
    rows.push({ id: rule.id, text, hits, total })
  }
}

// 同一句可能挂在几条规则上（手写的那条 + 生成的那条），按正文去重，只看一遍。
const seen = new Map()
for (const row of rows) {
  const key = row.text
  const kept = seen.get(key)
  if (!kept) seen.set(key, { ...row, ids: [row.id] })
  else kept.ids.push(row.id)
}
const unique = [...seen.values()].map(row => ({ ...row, ids: row.ids ?? [row.id] }))
unique.sort((a, b) => b.total - a.total)
rows.length = 0
rows.push(...unique)
const limit = Number(process.argv[2] ?? 15)
console.log(`“一句话里塞了三件以上”的台词：${rows.length} 条（只列前 ${Math.min(limit, rows.length)} 条）`)
for (const row of rows.slice(0, limit)) {
  const kinds = row.hits.map(item => `${item.name}×${item.count}`).join(' ')
  console.log(`\n· ${row.id}（${kinds}）`)
  console.log(`  ${row.text.slice(0, 120)}`)
}
if (!rows.length) console.log('没有：台词都很短，一句只说一件事。')
console.log('\n这只是报告。判据是“人这时候会不会这么说”，机器判不了。')
