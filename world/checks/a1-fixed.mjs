// a1 的清单（不判红）：固定文字里"一直／永远／从来不"这类**关于人的断言**。
//
// b6 量过：全库 62 处，大部分是空间描写（「柳条一直垂到地上」「车辙的黑线一直通进沼泽」），合法。
// 要抓的只有**和玩家能做到的事有关**的那些：玩家能改变它，固定文字就不该先把答案锁死
// （「他从来不看我」——玩家把名字还给湖之后，他看不看她？）。
//
// 机器分不出"此刻正在发生"和"这个人向来如此"，所以这条**只列给人看，退出码永远是 0**。
// 判断在写的人手上：主语是人/人体部位、且这件事玩家有可能改变 → 改成"此刻"或交给规则。
//
// `persona` 全部句子都要扫（它是说出来的话，每句都会被读到，没有"第一层"）；`desc` 只扫第一句（第一眼读到的那层）。
//
//   node checks/a1-fixed.mjs
import { readFileSync } from 'node:fs'

const people = JSON.parse(readFileSync(new URL('../content/people.json', import.meta.url), 'utf8')).characters ?? []
const WORDS = /一直|永远|从来不|从没|从不肯/
const SENTENCE = /[^。！？]*[。！？]/

const hits = []
for (const person of people) {
  const texts = []
  if (typeof person.desc === 'string') texts.push(['desc', person.desc])
  else if (person.desc?.first) texts.push(['desc', person.desc.first])
  if (typeof person.persona === 'string') {
    for (const sentence of String(person.persona).split(/(?<=[。！？])/)) {
      if (sentence.trim()) texts.push(['persona', sentence.trim()])
    }
  }
  for (const [field, text] of texts) {
    const sentence = (String(text).match(SENTENCE)?.[0] ?? String(text)).trim()
    if (!WORDS.test(sentence)) continue
    hits.push({ id: person.id, name: person.name, field, sentence })
  }
}
console.log(`固定文字里"一直/永远/从来不"出现在人身上：${hits.length} 处（清单，不判红）`)
for (const hit of hits) console.log(`  · ${hit.name}（${hit.id}）${hit.field}：${hit.sentence}`)
if (hits.length) {
  console.log('\n看一遍：主语是人、玩家又可能改变这件事的，改成"此刻"或交给规则；')
  console.log('习惯/动作（削木片、数念珠、指甲缝）和空间描写（「一直通向官道」）不用动。')
}
