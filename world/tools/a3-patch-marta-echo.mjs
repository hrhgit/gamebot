// 把玛尔塔那句回声从「打量」改成「她一开口就说」——她是个会走动的人，不总在客栈里，
// 挂在「打量 + 在客栈」上就等于有一半时候不响。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'marta_says_he_paid_for_the_cart')
if (!rule) throw new Error('找不到那一条')
rule.when = { heard: '{greet: $what}' }
rule.if = [
  { fact: 'old_zhou_left_the_village(player)' },
  { fact: 'not told_zhou_gone_marta($self)' }
]
rule.then[0].say = '{greet: $what}'
delete rule.then[0].to
writeFileSync('tools/story_flag.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('改好了：' + rule.id)
