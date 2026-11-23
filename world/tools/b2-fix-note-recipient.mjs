// 审查第 12 次的最实缺口：字条没有收件人。
// 王后寝宫门口只有伊瑟和莉，没有"门口的守卫"——我原来写的"守卫看一眼签名就抬门闩"在场上不存在。
// 改成：**把队长的字条递给伊瑟（或莉）**，他们认得那是队长的字，把门让开。
import { readFileSync, writeFileSync } from 'node:fs'

const rulePath = 'rules/branch_deserter.json'
const rules = JSON.parse(readFileSync(rulePath, 'utf8'))
const noteRule = rules.rules.find(one => one.id === 'captain_writes_a_note_for_the_door')

const queenSees = {
  id: 'queen_reads_the_guard_captains_note',
  meaning: '把队长的字条递给王后：她认得自己队长的字，把门让开',
  who: 'char:queen',
  when: { saw: '$who: give(to=$self, thing=item:captain_note)' },
  if: [{ fact: 'not queen_lets_you_in(player)' }],
  then: [
    {
      say: '{answer: $who: give(to=$self, thing=item:captain_note)}',
      to: '$who',
      text: '（她把那张纸接过去，只看了一眼签名，没有看底下那行字。）\n「他写的。」她说。\n（她把纸折好，还给你，手按在门环上停了一会儿。）「他肯写这个，我就该让你进去。别待太久。」',
      narration: true,
    },
    { now: 'queen_lets_you_in(player)' },
  ],
}

const maidSees = {
  id: 'maid_takes_the_note_to_the_queen',
  meaning: '把队长的字条递给莉：她拿进去，王后让门',
  who: 'char:maid',
  when: { saw: '$who: give(to=$self, thing=item:captain_note)' },
  if: [{ fact: 'not queen_lets_you_in(player)' }],
  then: [
    {
      say: '{answer: $who: give(to=$self, thing:item:captain_note)}',
      to: '$who',
      text: '（莉把纸接过去，看了一眼签名，抬脚就往里走，走了两步又回头。）「在这儿等着。」\n（门里有人说了句什么。她回来的时候把门推开一条缝。）「王后说，进去吧。别待太久。」',
      narration: true,
    },
    { now: 'queen_lets_you_in(player)' },
  ],
}

const at = rules.rules.findIndex(one => one.id === 'queen_reads_the_guard_captains_note')
rules.rules[at] = queenSees
rules.rules.splice(at + 1, 0, maidSees)
// 旧的那条"守卫抬门闩"的写法里提到守卫，改一下含义
const noteMeaning = rules.rules.find(one => one.id === 'captain_writes_a_note_for_the_door')
if (noteMeaning) noteMeaning.meaning = '队长写下那张字条：「此人办成了一件事」——它开的是王后守着的门（把纸递给伊瑟或莉）'
writeFileSync(rulePath, JSON.stringify(rules, null, 2) + '\n', 'utf8')

// 洛德那一项的名字要说明它会写字条
const behavePath = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(behavePath, 'utf8'))
for (const trait of Object.values(doc.traits)) {
  for (const entry of trait.menu) {
    if (entry.does === 'ask_the_captain_to_speak_for_you') entry.label = '请他写一张字条（给寝宫门口的人）'
    if (entry.does === 'ask_him_to_vouch_for_the_returned_man') entry.label = '请他写一张字条（给寝宫门口的人）'
  }
}
// 林子里的动作不该跟到院子里
const food = doc.actions.leave_food_with_him
food.shown_when.all.push({ fact: 'not wal_settled(player)' })
writeFileSync(behavePath, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('字条收件人：伊瑟 / 莉；洛德的项改名；喂面包不再跟到院子里')
