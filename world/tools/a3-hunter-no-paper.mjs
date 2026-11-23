import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_roster_hint.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'hunter_points_at_the_hollow')
// 最后一条判据：NPC 不谈玩家手里那件东西。让他先听林子，再说话——条件仍然藏在他开口的前提里。
rule.then[0].text = '（他没有接话，先往林子那边听了一会儿。）北坡底下有火，可很少有烟。（他把弓往肩上挪了挪。）我看见了，也当没看见。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
