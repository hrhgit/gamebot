import { readFileSync, writeFileSync } from 'node:fs'
const rulePath = 'rules/branch_deserter.json'
const rules = JSON.parse(readFileSync(rulePath, 'utf8'))
for (const id of ['maid_takes_the_note_to_the_queen']) {
  const rule = rules.rules.find(one => one.id === id)
  rule.then[0].say = '{answer: $who: give(to=$self, thing=item:captain_note)}'
}
writeFileSync(rulePath, JSON.stringify(rules, null, 2) + '\n', 'utf8')

const behavePath = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(behavePath, 'utf8'))
for (const trait of Object.values(doc.traits)) {
  for (const entry of trait.menu) {
    if (entry.does === 'ask_the_captain_to_speak_for_you') entry.label = '请他写一张字条（给寝宫门口的人）'
    if (entry.does === 'ask_him_to_vouch_for_the_returned_man') entry.label = '请他为走回来的那个人写一张字条'
  }
}
writeFileSync(behavePath, JSON.stringify(doc, null, 2) + '\n', 'utf8')

const checkPath = 'checks/b2-deserter.mjs'
let check = readFileSync(checkPath, 'utf8')
check = check.replace("choice.label === '请他替你在门口说一句话'", "String(choice.label).startsWith('请他写一张字条')")
check = check.replace("choice.label === '请他在门口替这个人写一行字'", "String(choice.label).startsWith('请他为走回来的那个人')")
writeFileSync(checkPath, check, 'utf8')
console.log('修好 say 写法 + 两项各自的名字 + 检查跟着改')
