import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const witch = file.characters.find(person => person.id === 'char:witch')
if (!witch) throw new Error('找不到莫尔佳')
witch.text = '剥豆子的时候把豆子和荚分成两堆，两堆大小几乎一样。手边放着一截新剪的灯芯，剪得很齐。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(witch.text)
