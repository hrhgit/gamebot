import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const raw = readFileSync(path, 'utf8')
const before = '"night": "两条路都黑着。风在这里分开吹，往北的带着河味。"'
const after = '"night": "两条路都黑着。往东那条小路的草被压得比白天低，走过去的东西不小。风在这里分开吹，往北的带着河味。"'
if (!raw.includes(before)) throw new Error('找不到那句夜里的字')
if (raw.includes(after)) { console.log('已经改过了'); process.exit(0) }
writeFileSync(path, raw.replace(before, after), 'utf8')
console.log('改好：官道·岔口 的夜景')
