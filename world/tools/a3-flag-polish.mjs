import { readFileSync, writeFileSync } from 'node:fs'
const itemsFile = 'content/items.json'
const items = JSON.parse(readFileSync(itemsFile, 'utf8'))
for (const item of items.items) {
  if (item.id !== 'item:village_flagpole') continue
  item.name = '路口的旗杆'
  item.desc = '一根插在路口的高杆子，比屋顶还高。杆中段有一圈绳子勒出来的亮痕，说明旗子挂了很多年。'
  item.text = '杆子是整根的杉木，底下垫了石头，石头上长了苔。勒痕一共有两道，一道旧，一道新。'
}
writeFileSync(itemsFile, JSON.stringify(items, null, 2) + '\n', 'utf8')
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const entry of data.traits.flagpole.menu) {
  if (entry.does === 'hoist_the_flag') entry.shown_when = { all: [{ fact: 'knows($actor, secret:flag_taken)' }, { fact: 'not hoisted_the_flag($actor)' }] }
  if (entry.does === 'leave_the_pole_bare') entry.shown_when = { all: [{ fact: 'knows($actor, secret:flag_taken)' }, { fact: 'not left_the_pole_down($actor)' }] }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('旗杆改名、动作做完就收起来')
