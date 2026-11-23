import { readFileSync, writeFileSync } from 'node:fs'
const peopleFile = 'content/people.json'
const people = JSON.parse(readFileSync(peopleFile, 'utf8'))
for (const person of people.characters) {
  if (person.greeting === '站住。外庭不许停留。') person.greeting = '站住。外庭不养闲人。（他把本子合上。）'
  if (person.greeting === '行行好。……要不，坐下听我说两句也行。') person.greeting = '行行好。……你要是愿意，就站这儿听我说两句。'
}
writeFileSync(peopleFile, JSON.stringify(people, null, 2) + '\n', 'utf8')
const propsFile = 'behaviors/world_props.json'
const props = JSON.parse(readFileSync(propsFile, 'utf8'))
for (const action of Object.values(props.actions)) {
  if (typeof action.text === 'string' && action.text.includes('他听完，把横杆抬起来一半')) {
    action.text = action.text.replace('他听完，把横杆抬起来一半', '门洞里有人应了一声，接着横杆被抬起来一半')
  }
}
writeFileSync(propsFile, JSON.stringify(props, null, 2) + '\n', 'utf8')
console.log('三处改完')
