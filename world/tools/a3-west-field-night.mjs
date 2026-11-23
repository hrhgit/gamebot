import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const place = file.places.find(item => item.id === 'loc:west_field_wheat')
if (!place) throw new Error('找不到西野·麦地')
place.desc.night = '麦地在夜里看不出来是麦地，只是一片比夜更黑的东西。风过去的时候它会动，而你看不见它动。地头的稻草人还立着，比麦子高出一头——夜里只有它有个形状。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(place.desc.night)
