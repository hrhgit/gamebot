import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag_echo.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const shadow = file.rules.find(rule => rule.id === 'the_flag_throws_its_shadow_on_the_fork')
if (!shadow.if.some(item => item.fact === 'not the_pole_comes_down(player)')) {
  shadow.if.push({ fact: 'not the_pole_comes_down(player)' })
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(JSON.stringify(shadow.if))
