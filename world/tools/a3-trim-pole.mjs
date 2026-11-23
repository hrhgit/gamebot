import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/items.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const pole = file.items.find(item => item.id === 'item:village_flagpole')
if (!pole) throw new Error('找不到旗杆')
pole.desc = '一根插在路口的高杆子，比屋顶还高。杆中段有一圈绳子勒出来的亮痕，勒得很深。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(pole.desc)
