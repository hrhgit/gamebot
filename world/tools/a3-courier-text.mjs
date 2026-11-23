import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const courier = file.characters.find(person => person.id === 'char:king_courier')
if (!courier) throw new Error('找不到披斗篷的人')
// "鞋底干净"这个特征要留给柳渡那条线里的"城里来的人"，否则玩家会把两个人叠成一个。
courier.text = '斗篷下摆有一处被泥溅过，已经干了。斗篷里面那层比外面新，领口是硬的。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(courier.text)
