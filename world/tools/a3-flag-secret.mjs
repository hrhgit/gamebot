import { readFileSync, writeFileSync } from 'node:fs'

// 1) 一条新的内情：旗是谁摘的。
const namesPath = 'content/names.json'
const names = JSON.parse(readFileSync(namesPath, 'utf8'))
if (!names.names['secret:flag_taken']) names.names['secret:flag_taken'] = '旗是谁摘的'
writeFileSync(namesPath, JSON.stringify(names, null, 2) + '\n', 'utf8')

// 2) 小蒂知道这条。
const peoplePath = 'content/people.json'
const people = JSON.parse(readFileSync(peoplePath, 'utf8'))
const ti = people.characters.find(person => person.id === 'char:child_ti')
if (!ti.knows.includes('secret:flag_taken')) ti.knows.push('secret:flag_taken')
writeFileSync(peoplePath, JSON.stringify(people, null, 2) + '\n', 'utf8')

// 3) 问得出来：她答的那句和她打量时那句不一样（一个是她自己说的，一个是你问出来的）。
const rulesPath = 'rules/story_flag.json'
const rules = JSON.parse(readFileSync(rulesPath, 'utf8'))
if (!rules.rules.some(rule => rule.id === 'ti_answers_who_took_the_flag')) {
  rules.rules.push({
    id: 'ti_answers_who_took_the_flag',
    meaning: '在岔口问小蒂"旗是谁摘的"：她说是恩德，天没亮扛着梯子去的',
    who: 'char:child_ti',
    when: { heard: '{ask: knows(char:child_ti, secret:flag_taken)}' },
    if: [
      { fact: 'at($self, loc:village_road_fork)' },
      { fact: 'not told_who_took_the_flag($self)' }
    ],
    then: [
      {
        say: '{answer: knows(char:child_ti, secret:flag_taken)}',
        to: 'player',
        text: '恩德。（她把手缩进袖子里。）天没亮，他扛着梯子往岔口走——他以为没人看见。（她往路口两头看了看。）你别说是听我说的。'
      },
      { now: 'told_who_took_the_flag($self)' },
      { now: 'knows(player, secret:flag_taken)' }
    ]
  })
}
writeFileSync(rulesPath, JSON.stringify(rules, null, 2) + '\n', 'utf8')
console.log('名字 + 她知道 + 问得出来')
