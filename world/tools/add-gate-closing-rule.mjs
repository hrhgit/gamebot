import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/characters.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const id = 'beggar_says_nothing_more_after_the_two_lines'
if (!data.rules.some(rule => rule.id === id)) {
  data.rules.push({
    id,
    meaning: '那两句说完之后再等：他不再说了，给"说完"一个边界',
    who: 'char:beggar',
    when: { saw: 'player: wait(at=loc:city_gate_south)' },
    if: [
      { fact: 'at($self, loc:city_gate_south)' },
      { fact: 'told_gate_lines_3($self)' },
      { fact: 'not told_gate_lines_end($self)' },
    ],
    then: [
      { say: '{tell: fears($self, char:steward)}', to: 'player', narration: true, text: '（他把手缩回袖子里，往门框上靠了靠。）"……你要是不想听，我也不说了。（他补了一句）我这儿只有这两句。"' },
      { now: 'told_gate_lines_end($self)' },
    ],
  })
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`${data.rules.length} 条规则`)
