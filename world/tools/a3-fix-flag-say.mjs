import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/story_flag.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const rule of data.rules) {
  for (const effect of rule.then ?? []) {
    if (typeof effect.say === 'string' && effect.say.includes('?')) {
      effect.say = '{tell: fears($self, char:steward)}'
    }
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('改掉带 ? 的 say')
