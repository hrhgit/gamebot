import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/items.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const lamp = file.items.find(item => item.id === 'item:wreck_lantern')
if (!lamp) throw new Error('找不到那盏灯')
lamp.traits = Array.from(new Set([...(lamp.traits ?? []), 'lamp']))
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('traits: ' + JSON.stringify(lamp.traits))
