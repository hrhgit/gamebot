import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'laoke_knows_what_a_full_axle_means')
if (!rule) throw new Error('找不到那条')
rule.then[0].text = rule.then[0].text.replace('（老柯把杯子往桌子里推了推。）', '（他把杯子往桌子里推了推。）')
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
