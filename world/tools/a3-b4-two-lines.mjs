import { readFileSync, writeFileSync } from 'node:fs'
// 1) 进门那一句补上"她没跟进来"：她在门外，人不跟着进屋。
const propsPath = 'behaviors/world_props.json'
const props = JSON.parse(readFileSync(propsPath, 'utf8'))
props.actions.step_inside.text = '（你伸手推门，门比想的轻。她没有跟进来——门在你身后留着一条缝。）'
writeFileSync(propsPath, JSON.stringify(props, null, 2) + '\n', 'utf8')

// 2) 莉的招呼把"里面"改成"门口"：王后实际站在门外。
const peoplePath = 'content/people.json'
const people = JSON.parse(readFileSync(peoplePath, 'utf8'))
const maid = people.characters.find(person => person.id === 'char:maid')
console.log('旧：' + maid.greeting)
maid.greeting = maid.greeting.replace('夫人在里面。', '夫人在门口站着。')
console.log('新：' + maid.greeting)
writeFileSync(peoplePath, JSON.stringify(people, null, 2) + '\n', 'utf8')
