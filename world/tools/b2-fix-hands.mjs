import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))
const bad = doc.rules.findIndex(one => one.id === 'hands_deserter_in_the_yard')
doc.rules[bad] = {
  id: 'hands_deserter_in_the_yard',
  meaning: '他站在外庭的时候：不再削木棍了（林子里那套打量文案在这里不对）',
  who: 'char:deserter',
  when: { saw: '$who: look(on=$self)' },
  if: [{ fact: 'at(char:deserter, loc:castle_outer)' }],
  then: [{
    say: '{tell: feels($self, $mood)}',
    to: '$who',
    text: '（他坐在台阶边上，两只手放在膝盖上，手背上一道绳子勒过的红。他没有在削东西——那截木头不在他手上。）',
    narration: true,
  }],
}
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('外庭打量改成 saw look 的形状')
