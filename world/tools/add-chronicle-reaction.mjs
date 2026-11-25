// 旧年志是一处**主线线索**（"大旱第三年，王祷于静湖，归而雨" + 少了三页），
// 而全库没有一条规则提到它——玩家读完它，世界一点反应也没有。
//
// 布兰是撕那三页的人（设计里写着）。所以他在这里的反应不该解释文字，
// 只该是「他看见了你在读」这件事本身。
//
//   node tools/add-chronicle-reaction.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rule = {
  id: 'priest_sees_you_reading_the_old_chronicle',
  meaning: '在教堂读旧年志：布兰看见你翻到缺页的地方——他不解释，只说别看了',
  who: 'char:old_priest',
  when: { saw: '$who: read(on=item:old_chronicle)' },
  if: [{ fact: 'not spoke_about_chronicle(char:old_priest)' }],
  then: [
    {
      say: '{tell: at($self, $where)}',
      to: '$who',
      text: '（他手里的念珠停了，人没有走过来。）你别看那三个月。（停了一下。）我不会说为什么。',
      narration: true,
    },
    { now: 'spoke_about_chronicle(char:old_priest)' },
  ],
}

const index = doc.rules.findIndex(item => item.id === rule.id)
if (index >= 0) doc.rules[index] = rule
else doc.rules.push(rule)

writeJsonAtomic(path, doc)
console.log(`旧年志有人反应了（共 ${doc.rules.length} 条）`)
