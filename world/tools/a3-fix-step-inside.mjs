import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const action = file.actions.step_inside
if (!action) throw new Error('没有 step_inside')
action.changes = [{ move: 'loc:queen_chamber' }]
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('changes 改成 move 字段')
