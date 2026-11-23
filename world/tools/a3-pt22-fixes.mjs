import { readFileSync, writeFileSync } from 'node:fs'

// 1) 沉船：站在舱口就能看见水面上那道油花（玩家 1、2 都说"要主动探身才看见"）。
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const wreck = places.places.find(place => place.id === 'loc:swamp_wreck')
if (!wreck) throw new Error('找不到沉船')
const oilLine = '船身外侧的水面上有一道油花，细的，从船底下往外走。'
if (!Array.isArray(wreck.wait)) wreck.wait = []
if (wreck.wait.length >= 4) wreck.wait[3] = oilLine
else wreck.wait.push(oilLine)
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

// 2) 捞铜板：给铜板要用 add:held（set:holder 会把叠着的数量当成 1，玩家看不出变化）。
const behaviorPath = 'behaviors/story_high_places.json'
const behavior = JSON.parse(readFileSync(behaviorPath, 'utf8'))
behavior.actions.fish_a_coin_out.changes = [
  { add: 'held', of: 'item:coin', to: 'player', by: 1 },
  { now: 'you_took_a_coin(player)' }
]
writeFileSync(behaviorPath, JSON.stringify(behavior, null, 2) + '\n', 'utf8')

// 3) 王后门：被赶开过一次之后，除了硬掷，还能坐下来等她自己开门。
const propsPath = 'behaviors/world_props.json'
const props = JSON.parse(readFileSync(propsPath, 'utf8'))
const doorMenu = props.traits.queen_door.menu
if (!doorMenu.some(item => item.does === 'sit_and_wait_at_the_queen_door')) {
  doorMenu.push({
    label: '在门外坐下',
    does: 'sit_and_wait_at_the_queen_door',
    shown_when: {
      all: [
        { fact: 'queen_had_you_watched($actor)' },
        { fact: 'not queen_lets_you_in($actor)' }
      ]
    }
  })
}
props.actions.sit_and_wait_at_the_queen_door = {
  meaning: '不敲也不求，坐在门外等（她被赶走过，但门没关死）',
  needs: [],
  changes: [{ now: 'queen_lets_you_in(player)' }],
  text: '（你在门边坐下，背靠着墙。）门里没有声音。走廊很长，风从下面上来，吹得火把往一边歪。（过了很久，门里响起一声椅子挪动的声音。门开了一条缝，只够一个人侧身。）「……进来。别说话。」'
}
writeFileSync(propsPath, JSON.stringify(props, null, 2) + '\n', 'utf8')
console.log('三处都改了')
