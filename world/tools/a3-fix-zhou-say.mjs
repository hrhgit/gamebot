import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/story_zhou.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const rule of data.rules) {
  for (const effect of rule.then ?? []) {
    if (typeof effect.say !== 'string') continue
    if (effect.say.includes('wants($self, at(')) effect.say = '{tell: fears($self, char:steward)}'
    if (effect.say.includes('?')) effect.say = '{tell: at(char:leaving_man, loc:village_road_north)}'
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
