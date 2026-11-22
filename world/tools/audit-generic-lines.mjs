// 报告：**泛化的触发，配上专门的台词。**
//
// 形状：
//
//   { "when": { "heard": "{request: $what}" },        ← 任何请求都会进来
//     "then": [{ "text": "带你去？那你得给我点什么。" }] }   ← 而这句话只对“带路”成立
//
// 结果：玩家向一个孩子要铜币，她回答“带你去？”。
//
// 判据（比“台词里点了名字”准）：**口吻范例里那条 `line` 点的是具体的事**（`item:` / `char:` / `loc:` …），
// **而规则把它的触发写成了 `{request: $what}`**——那就是“专门的话挂在泛化的动作上”。
//
// 这条是 2026-11-22 那次事故之后写的：当时 16 条 `voice_*_request` 全是这个形状，
// 而只有一条被玩家听出来（小蒂那句“带你去”）。
//
//   node tools/audit-generic-lines.mjs
import { readFileSync } from 'node:fs'

const rules = JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules
const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))

const byText = new Map()
const collect = node => {
  if (Array.isArray(node)) return node.forEach(collect)
  if (!node || typeof node !== 'object') return
  if (typeof node.says === 'string') byText.set(node.says, node)
  for (const value of Object.values(node)) collect(value)
}
collect(examples)

const SPECIFIC = /item:|char:|loc:|role:|secret:/

const rows = []
let examined = 0
for (const rule of rules) {
  if (!String(rule.id).startsWith('voice_') || !/_request$/.test(rule.id)) continue
  const heard = String(rule.when?.heard ?? '')
  const text = rule.then?.[0]?.text
  if (!text) continue
  examined++
  if (heard !== '{request: $what}') continue // 已经收窄过
  const source = byText.get(text)
  if (!source) continue
  const line = String(source.line ?? '')
  if (!SPECIFIC.test(line)) continue
  rows.push({ id: rule.id, shape: source.shape, line, text })
}

console.log(`查了 ${examined} 条“被请求”的口吻规则。`)
if (rows.length) {
  console.log(`**专门的话挂在泛化触发上：${rows.length} 条**（跑一次 tools/fix-request-voices.mjs 就收窄了）`)
  for (const row of rows) {
    console.log(`\n· ${row.id}（${row.shape}）`)
    console.log(`  范例里点的是：${row.line}`)
    console.log(`  「${row.text.slice(0, 50)}」`)
  }
  process.exitCode = 1
} else {
  console.log('没有：凡是“被请求”的台词，触发都和它真正对应的事一样窄。')
}
