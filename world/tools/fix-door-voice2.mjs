import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const action = data.actions.talk_way_in
action.outcomes.success.text = '门洞里有人应了一声，把横杆抬起来一半。"进去吧。别在大厅停留。"（横杆后面没有人露出脸来。）'
action.outcomes.partial.text = '门洞里那个人盯着你看了很久，最后把横杆推开，往旁边挪了半步。"……行吧。""进去。但别让我在里头看见你第二次。"（说完，眼睛落回门洞深处。）'
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('清掉了"他/她"')
