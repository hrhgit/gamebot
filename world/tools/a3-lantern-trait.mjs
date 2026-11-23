import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/items.json'
const raw = readFileSync(path, 'utf8')
const old = '"traits": [\n      "light",\n      "portable"\n    ],'
if (raw.includes('"lamp"')) { console.log('已经有 lamp 了'); process.exit(0) }
if (!raw.includes(old)) throw new Error('找不到那盏灯的 traits 块')
const next = '"traits": [\n      "light",\n      "lamp",\n      "portable"\n    ],'
writeFileSync(path, raw.replace(old, next), 'utf8')
const check = JSON.parse(readFileSync(path, 'utf8'))
const lamp = check.items.find(item => item.id === 'item:wreck_lantern')
console.log('traits: ' + JSON.stringify(lamp.traits))
