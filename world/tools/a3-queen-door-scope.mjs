import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const door = file.traits.queen_door
// b4 的意思：她让你进的是"她那道门"，不是"国王寝宫那道闸门"。
const sit = door.menu.find(item => item.does === 'sit_and_wait_at_the_queen_door')
sit.shown_when = {
  all: [
    { fact: 'queen_had_you_watched($actor)' },
    { fact: 'not queen_lets_you_in($actor)' },
    { fact: 'not the_queen_opened_her_door($actor)' }
  ]
}
sit.label = '在门外坐下'
const step = door.menu.find(item => item.does === 'step_inside')
step.shown_when = {
  any: [
    { fact: 'queen_lets_you_in($actor)' },
    { fact: 'the_queen_opened_her_door($actor)' }
  ]
}
file.actions.sit_and_wait_at_the_queen_door.changes = [{ now: 'the_queen_opened_her_door(player)' }]
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('坐下改成只开她自己的门')
