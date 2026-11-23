import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const add = [
  {
    id: 'cooper_says_the_man_came_back_for_the_pole',
    meaning: '旗挂回去之后、库珀说过那个城里人，再打量他：那人回来了，这回要拔杆子',
    who: 'char:cooper',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:cooper)' },
      { fact: 'hoisted_the_flag(player)' },
      { fact: 'knows(player, secret:flag_the_man)' },
      { fact: 'not the_man_asked_to_pull_the_pole(player)' }
    ],
    then: [
      {
        say: '{tell: at($self, loc:cooper)}',
        to: 'player',
        text: '（他把手里的桶箍放下，往岔口那边抬了抬下巴。）那人不光摘旗。他这回带了张纸来，要我把杆子拔了，说立在路口“碍事”。（他把声音压低。）纸上有印。你说，拔不拔？'
      },
      { now: 'the_man_asked_to_pull_the_pole(player)' }
    ]
  },
  {
    id: 'ti_asks_whether_the_pole_will_stay',
    meaning: '杆子顶住了之后，小蒂还是每天抬头看一次',
    who: 'char:child_ti',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:village_road_fork)' },
      { fact: 'the_pole_stays_up(player)' },
      { fact: 'not told_pole_stays($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:village_road_fork)}', to: 'player', text: '杆子还在。（她抬头看了一眼，很快低下来。）那人还来吗？' },
      { now: 'told_pole_stays($self)' }
    ]
  },
  {
    id: 'ti_says_she_does_not_need_to_look_up',
    meaning: '杆子拔了之后，小蒂说以后不用抬头了',
    who: 'char:child_ti',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:village_road_fork)' },
      { fact: 'the_pole_comes_down(player)' },
      { fact: 'not told_pole_down($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:village_road_fork)}', to: 'player', text: '杆子没了。（她往北看了看。）他说以后不用抬头看了。' },
      { now: 'told_pole_down($self)' }
    ]
  },
  {
    id: 'marta_notes_the_pole_is_gone',
    meaning: '杆子拔了之后，玛尔塔说以后车直接开到门口',
    who: 'char:innkeeper',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: 'at($self, loc:inn)' },
      { fact: 'the_pole_comes_down(player)' },
      { fact: 'not told_pole_gone_inn($self)' }
    ],
    then: [
      { say: '{tell: at($self, loc:inn)}', to: 'player', text: '杆子拔了。（她擦着桌子，没有抬头。）以后车来了，就直接开到门口。' },
      { now: 'told_pole_gone_inn($self)' }
    ]
  }
]
const have = new Set(file.rules.map(rule => rule.id))
for (const rule of add) if (!have.has(rule.id)) file.rules.push(rule)
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('story_flag 现在 ' + file.rules.length + ' 条')
