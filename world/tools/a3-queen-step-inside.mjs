import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const trait = file.traits.queen_door
if (!trait.menu.some(item => item.does === 'step_inside')) {
  trait.menu.push({
    label: '推门进去',
    does: 'step_inside',
    shown_when: { fact: 'queen_lets_you_in($actor)' }
  })
}
if (!file.actions.step_inside) {
  file.actions.step_inside = {
    meaning: '她让开了，把门推开走进去',
    needs: [],
    changes: [{ do: '$actor: move(to=loc:queen_chamber)' }],
    text: '（你伸手推门，门比想的轻。）'
  }
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('queen_door 多了「推门进去」')
