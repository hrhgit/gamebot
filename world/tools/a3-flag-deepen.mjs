import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/story_flag.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const add = [
  {
    id: 'flag_cooper_names_the_man_from_the_city',
    meaning: '恩德说完理由，再打量他一次：他能说出那个人长什么样',
    who: 'char:cooper',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:cooper)' },
      { fact: 'told_flag_reason($self)' },
      { fact: 'not told_flag_the_man($self)' },
    ],
    then: [
      { say: '{tell: fears($self, char:steward)}', to: 'player', text: '（他把手里的木片翻过来，用指甲刮上面的漆。）那人穿得挺体面，鞋上没有泥——一路骑过来的。（他压低声音。）他说他也是替人办事。办完就走，连水都没喝。' },
      { now: 'told_flag_the_man($self)' },
      { now: 'knows(player, secret:flag_the_man) ' },
    ],
  },
  {
    id: 'flag_marta_saw_the_cart',
    meaning: '玛尔塔说完另一个版本，再打量她一次：后院停过一辆车',
    who: 'char:innkeeper',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:inn)' },
      { fact: 'told_flag_other_version($self)' },
      { fact: 'not told_flag_the_cart($self)' },
    ],
    then: [
      { say: '{tell: fears($self, char:steward)}', to: 'player', text: '（她往后面瞟了一眼。）那天夜里后院停过一辆车。车上的东西盖着布，压得很实。（她把抹布往肩上一搭。）我没去看。看了就得记住，记住了就得说。' },
      { now: 'told_flag_the_cart($self)' },
    ],
  },
]
for (const rule of add) if (!data.rules.some(existing => existing.id === rule.id)) data.rules.push(rule)
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`${data.rules.length} 条`)
