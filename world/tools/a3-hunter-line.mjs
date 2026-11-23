import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_roster_hint.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'hunter_points_at_the_hollow')
// 我自己按那条判据扫出来的：这句"北坡底下有个洼地……那边有火"正是三要素齐全的路标。
// 改成林子里的人会说的话：他看见了，也当没看见——地点还在，方向不从他嘴里发出来。
rule.then[0].text = '（他看了一眼你手里那张纸，没有伸手。）北坡底下有火，可很少有烟。（他把弓往肩上挪了挪。）我看见了，也当没看见。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
