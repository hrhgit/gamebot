import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const man = file.characters.find(item => item.id === 'char:leaving_man')
if (!man) throw new Error('找不到老周')
man.greeting = '（他从车底下抬起头。）让一让。这车轴不听话。……今天得走。天一亮就走。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('改好了：' + man.greeting)
