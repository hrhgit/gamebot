import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/story_high_places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
if (!file.traits.coin_pool.menu.some(item => item.does === 'fish_a_coin_out')) {
  file.traits.coin_pool.menu.push({
    label: '伸手捞一枚',
    does: 'fish_a_coin_out',
    shown_when: { fact: 'not you_took_a_coin($actor)' }
  })
  file.actions.fish_a_coin_out = {
    meaning: '从池底捞一枚铜板（没有人拦你）',
    needs: [],
    changes: [
      { set: 'holder', of: 'item:coin', to: 'player' },
      { now: 'you_took_a_coin(player)' }
    ],
    text: '（你把手伸进水里，捞起一枚。）铜板是凉的，边缘被水磨圆了。池底那一层没有动，只是缺了一个角。'
  }
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')

const rulesPath = 'rules/story_coins.json'
const rules = { about: '喷泉池底的铜板：捞走一枚之后，广场上有人看见了。', rules: [] }
rules.rules.push({
  id: 'tim_sees_you_took_a_coin',
  meaning: '从喷泉里捞过铜板之后打量提姆：他不指责，只问一句',
  who: 'char:city_child',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'at($self, loc:city_fountain)' },
    { fact: 'you_took_a_coin(player)' },
    { fact: 'not told_about_the_coin($self)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:city_fountain)}',
      to: 'player',
      text: '你捞了池子里的钱。（他看了一眼你的手，又往水里看。）那是给谁的？'
    },
    { now: 'told_about_the_coin($self)' }
  ]
})
writeFileSync(rulesPath, JSON.stringify(rules, null, 2) + '\n', 'utf8')
console.log('喷泉多了「伸手捞一枚」，提姆会问一句')
