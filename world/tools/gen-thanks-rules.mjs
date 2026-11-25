// 把 a3 写的 `thanks`（每个人道谢的方式）接进规则。
//
// 触发是“看见有人把东西给了自己”：结构照旧记事实（`{thank: ... give(...)}`，进记忆、给检查比对），
// **玩家看到的措辞来自 `text`**——道谢的方式本身就是这个人的性格：
// 船夫会把硬币翻过来看反面，神父会把东西还回来，巨魔立刻兑现承诺。
//
// 一句话有两种写法：
//   "char:ferryman": "……嗯。（他没有马上收起来，先在手心里掂了掂。）"
//   "char:ferryman": { "text": "……够了。", "when": { "fact": "holder(item:coin, char:ferryman)" } }
// 对象写法多一道 `when`（照规则里的条件写），用来分开“送礼”和“付钱”——
// 同一个动作对同一个人可以是两种意思，一枚铜币在船夫手里既是礼物也是船钱（r5 的 I72cadf54）。
// `when` 亦可是条件数组。人自己的心意会变，所以生成出来的规则照样进 `characters.json`。
//
//   node tools/gen-thanks-rules.mjs            写回 rules/characters.json
//   node tools/gen-thanks-rules.mjs --dry      只报会改几条，不写文件
//   node tools/gen-thanks-rules.mjs char:ferryman   只重算一个人

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const args = process.argv.slice(2)
const dry = args.includes('--dry')
const selected = args.find(arg => !arg.startsWith('--'))

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const thanks = examples.thanks ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))
const { items } = JSON.parse(readFileSync(new URL('../content/items.json', import.meta.url), 'utf8'))
const food = items.filter(item => item.traits?.includes('food')).map(item => item.id)
const foodThanks = new Set(['char:child_ti', 'char:message_runner', 'char:patient'])
const asList = value => (value === undefined || value === null ? [] : Array.isArray(value) ? value : [value])

let added = 0
let updated = 0
let skipped = 0
for (const [id, raw] of Object.entries(thanks)) {
  if (!id.startsWith('char:') || !raw || (selected && selected !== id)) continue
  // 字符串 = 一句话；对象 = 一句话 + 它成立的条件（这是“什么时候这样说”，不是“说什么”）。
  const line = typeof raw === 'string' ? raw : raw.text
  if (!line) { skipped += 1; continue }
  // witch 那条老规矩留着：她派的活还没应下之前，收到东西先不道谢。
  const guard = [
    ...(id === 'char:witch' ? [{ fact: 'not witch_set_you_a_task(player)' }] : []),
    ...asList(typeof raw === 'object' ? raw.when : undefined),
  ]
  const short = id.split(':')[1]
  const baseId = `thanks_${short}_in_own_words`
  const things = id === 'char:witch' ? ['item:coin'] : foodThanks.has(id) ? food : ['$thing']
  for (const [index, thing] of things.entries()) {
    const event = `$who: give(to=$self, thing=${thing})`
    const rule = {
      id: index === 0 ? baseId : `${baseId}_${thing.split(':')[1]}`,
      meaning: `收到东西时怎么道谢：${line}`,
      who: id,
      when: { saw: event },
      ...(guard.length ? { if: guard } : {}),
      // `then`（对象写法才有的第二样）：道谢顺带记一笔世界事实。
      // 以前这种效果是手工加在 `characters.json` 里的，重跑生成器会被整条覆盖掉
      // （`thanks_waiting_woman_in_own_words` 就丢过一条 `helped(char:waiting_woman)`）。
      then: [{ say: `{thank smile: ${event}}`, to: '$who', text: line }, ...asList(typeof raw === 'object' ? raw.then : undefined)],
    }
    const existing = doc.rules.findIndex(item => item.id === rule.id)
    if (existing >= 0) { doc.rules[existing] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

if (!dry) writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`
  + (skipped ? `跳过 ${skipped} 条（没写 text）。` : '')
  + (dry ? '（--dry：没有写文件）' : ''))
