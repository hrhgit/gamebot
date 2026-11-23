import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const camp = file.places.find(place => place.id === 'loc:pinewood_camp')
// 读者两次点"低了才不显眼"像作者在解释。删掉那半句，只留看得见的。
camp.wait = camp.wait.map(line => line === '营地西边那一片，树皮上钉着木片，钉得很低——低了才不显眼。' ? '营地西边那一片，树皮上钉着木片，钉得很低。' : line)
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(camp.wait.filter(line => line.includes('木片')).join(' / '))
