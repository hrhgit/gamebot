import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_paper_hint.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'the_priest_says_where_dry_paper_is')
rule.id = 'the_priest_says_dont_peel_it'
rule.meaning = '手里拿着那张泡糊的告示、打量布兰：他不给方向，只说别揭'
rule.then[0].text = '（他看了看你手里那张泡糊的纸，摇了摇头，没有伸手接。）纸一湿就烂。烂了就别揭了。（他把念珠绕回手上。）揭它，字也跟着走。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
