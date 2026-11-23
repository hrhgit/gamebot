import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const lines = [
  '（他往门边挪了挪，给你让出半个位置。）"打个比方说吧。城里的人讲城里的事，城门外的人讲城外的事。你要听真话，得两边都站过。"',
  '（他看着门洞外面。）"我在这儿坐了两年，见的人比城里谁都多。走进去的人急，走出来的人不回头——这中间总有原因。"',
  '（门楼底下的灯被风吹得歪了一下。）"你要是真想知道，就别只在门口站着。进去，再出来。回来时我还在这儿。"',
]
lines.forEach((text, index) => {
  const id = `beggar_says_his_two_lines_${index + 1}`
  if (data.rules.some(rule => rule.id === id)) return
  data.rules.push({
    id,
    meaning: `在南门站着等的时候，他把答应讲的那几句说出来（第 ${index + 1} 句）`,
    who: 'char:beggar',
    when: { saw: 'player: wait(at=loc:city_gate_south)' },
    if: [
      { fact: 'at($self, loc:city_gate_south)' },
      { fact: `not said_south_gate_${index + 1}` },
      ...(index > 0 ? [{ fact: `said_south_gate_${index}` }] : []),
    ],
    then: [
      { say: '{tell: wants($self, patient)}', to: 'player', narration: true, text },
      { now: `said_south_gate_${index + 1}` },
    ],
  })
})
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`现在 ${data.rules.length} 条规则`)
