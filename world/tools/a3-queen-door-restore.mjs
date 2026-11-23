import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const door = file.traits.queen_door
const sit = door.menu.find(item => item.does === 'sit_and_wait_at_the_queen_door')
sit.shown_when = {
  all: [
    { fact: 'queen_had_you_watched($actor)' },
    { fact: 'not queen_lets_you_in($actor)' }
  ]
}
const step = door.menu.find(item => item.does === 'step_inside')
step.shown_when = { fact: 'queen_lets_you_in($actor)' }
file.actions.sit_and_wait_at_the_queen_door.changes = [{ now: 'queen_lets_you_in(player)' }]
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('回到 b4 检查所认的那条路：坐下 = 她让你进')
