import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const action = data.actions?.wade
if (!action) { console.log('no wade'); process.exit(1) }
const old = action.outcomes.failure.text
action.outcomes.failure.text = '你走到一半就踩不到底了。水往下拽，你退回石滩，坐在那儿喘。（守湖人从小屋那边走到门口，抬手往水里指了一段。）"那一段。看着我的脚，别看水。"（他没有下水。）'
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('旧: ' + old.slice(0, 40))
console.log('新: ' + action.outcomes.failure.text.slice(0, 40))
