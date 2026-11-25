// 复核：「打量阿德里安穿着没有具体反馈」——「你打量他穿的是什么。」
//
// `look_clothes` 是个共用动作（对所有人生效），所以细节该落在一条 `saw` 规则上：
// **他看见你在看他的衣服**——而那股"讲究"里有一处不对。
//
//   node tools/add-clothes-reaction.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rule = {
  id: 'noble_notices_you_looking_at_his_clothes',
  meaning: '打量阿德里安的穿着：**讲究是给别人看的，袖口起球是他自己的**——他看见了你在看哪儿',
  who: 'char:noble',
  when: { saw: '$who: look_clothes(on=$self)' },
  if: [{ fact: 'not noticed_his_sleeves(char:noble)' }],
  then: [
    {
      say: '{tell: $who: look_clothes(on=$self)}',
      to: '$who',
      text: '（他把杯子换到另一只手上，袖口那截就缩回去了。）大厅里的人都穿得比我好。（停了一下。）我父亲那会儿不这么站。',
      narration: true,
    },
    { now: 'noticed_his_sleeves(char:noble)' },
  ],
}

const index = doc.rules.findIndex(item => item.id === rule.id)
if (index >= 0) doc.rules[index] = rule
else doc.rules.push(rule)

writeJsonAtomic(path, doc)
console.log(`阿德里安的袖口有反应了（共 ${doc.rules.length} 条）`)
