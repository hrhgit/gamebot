import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
data.actions.talk_way_in.outcomes.failure.text = '门洞里那个人盯着你看了很久，最后把横杆推开，往旁边挪了半步。"……行吧。"（说完，眼睛落回门洞深处。）"进去。但别让我在里头看见你第二次。"'
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('failure 档也改成"门洞里的人"')
