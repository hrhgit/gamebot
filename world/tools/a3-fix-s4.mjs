import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const place = file.places.find(item => item.id === 'loc:south_field_s4')
place.desc.after = '踩倒的草有横有竖，还有几处是被压平的。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(place.desc.after)
