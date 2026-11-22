// 报告：**把“问句”原样念回去的回答**——`?` 会被绑成 `unknown`，念出来就是“在不知道手上”。
//
// a3 的判据：**`unknown` 只能出现在谓词里，不能出现在句子里。**
// 机器能查的那一半：一条规则的 `when` 里有 `?`（空位），而它的 `then` 又把整句 `$what` 念回去——
// **那个空位没有任何人填，它会变成“不知道”，然后被当成一个人或一样东西。**
//
// 有假阳（“我不知道他在想什么”是人话），所以这是报告。
//
//   node tools/audit-unknown-echo.mjs
import { readFileSync } from 'node:fs'

const rules = [
  ...JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules,
  ...JSON.parse(readFileSync(new URL('../rules/talk_fallback.json', import.meta.url), 'utf8')).rules,
]

const rows = []
for (const rule of rules) {
  const heard = typeof rule.when?.heard === 'string' ? rule.when.heard : ''
  const openSlot = /\?\s*[,)]/.test(heard)
  if (!openSlot) continue
  for (const effect of rule.then ?? []) {
    const say = typeof effect.say === 'string' ? effect.say : ''
    // 念回整句（$what）或者直接写了 unknown —— 两种都会把空位带进句子
    // 条件把那个空位绑上了（`if: [{fact: "wants($who, $what)"}]`）→ 那不是空位，是真事
    const bound = (rule.if ?? []).some(condition => {
      const facts = [condition?.fact, ...(condition?.any ?? []).map(inner => inner?.fact)].filter(Boolean)
      return facts.some(fact => /\$\w+/.test(String(fact)))
    })
    if (bound) continue
    const echoes = /\$what/.test(say) || /unknown/.test(say)
    if (!echoes) continue
    rows.push({ id: rule.id, heard, say, hasText: typeof effect.text === 'string' })
  }
}

console.log(`“问句里有空位、回答又把整句念回去”的规则：${rows.length} 条`)
for (const row of rows) {
  console.log(`\n· ${row.id}${row.hasText ? '（有 text，覆盖住了）' : '（**没有 text**，玩家会看到空位变成“不知道”）'}`)
  console.log(`  问：${row.heard}`)
  console.log(`  答：${row.say}`)
}
if (!rows.length) console.log('没有：凡是空位的问句，回答都没把整句念回去。')
console.log('\n报告而已。判据是“这句话像不像人”，机器判不了。')
