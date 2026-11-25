// `can_ask_after_a_name(player)` 得有人读——不然它就是一笔没人翻的账（`a1-facts` 报的就是这个）。
//
// 读它的那条：**老柯教过你怎么问名字之后，你问别人在哪儿，他就答得具体。**
// 拿洛恩（城堡守卫，西关值夜）当例子——而这个名字是莉那边给过的。
//
//   node tools/add-ask-by-name-reader.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rule = {
  id: 'old_soldier_tells_you_where_loren_is_when_asked',
  meaning: '老柯教过你怎么问名字之后，你问"洛恩在哪儿"，他就答得具体——**"能问得更准"落到实处**',
  who: 'char:old_soldier',
  when: { heard: '{ask: at(char:watchman, $where)}' },
  if: [
    { fact: 'can_ask_after_a_name(player)' },
    { fact: 'not told_where_loren_is(char:old_soldier)' },
  ],
  then: [
    {
      say: '{answer: at(char:watchman, $where)}',
      text: '洛恩？他在西关值夜。（他把酒壶放下。）天一黑就去，天亮才回。你要找他，赶在他换班前到。',
    },
    { now: 'told_where_loren_is(char:old_soldier)' },
  ],
}

const index = doc.rules.findIndex(item => item.id === rule.id)
if (index >= 0) doc.rules[index] = rule
else doc.rules.push(rule)

writeJsonAtomic(path, doc)
console.log(`can_ask_after_a_name 有读者了（共 ${doc.rules.length} 条）`)
