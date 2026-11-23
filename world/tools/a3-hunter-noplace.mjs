import { readFileSync, writeFileSync } from 'node:fs'
// 1) 猎人只说"林子里的火烟细"，不带地名——方向交给林子里的痕迹。
const rulesPath = 'rules/story_roster_hint.json'
const rules = JSON.parse(readFileSync(rulesPath, 'utf8'))
const rule = rules.rules.find(item => item.id === 'hunter_points_at_the_hollow')
rule.then[0].text = '（他没有接话，先往林子那边听了一会儿。）林子里的火，烟都细。（他把弓往肩上挪了挪。）我看见了，也当没看见。'
writeFileSync(rulesPath, JSON.stringify(rules, null, 2) + '\n', 'utf8')

// 2) 营地往西那一片有别人钉的木片：方向由这一格的字给，不由人的嘴给。
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const camp = places.places.find(place => place.id === 'loc:pinewood_camp')
if (!camp) throw new Error('找不到猎人营地')
const line = '营地西边那一片，树皮上钉着木片，钉得很低——低了才不显眼。'
if (!Array.isArray(camp.wait)) camp.wait = []
if (!camp.wait.includes(line)) camp.wait.push(line)
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')
console.log('猎人不再报地名；营地多了一条往西的痕迹')
