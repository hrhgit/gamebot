import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_paper_hint.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'the_priest_says_where_dry_paper_is')
// 三位试读者三次都指出"本地没有 → 城里有"这个结构像路标。
// 那就只给他的世界里的那一半：村里没有纸。城里有没有，让玩家自己想到。
rule.then[0].text = '（他看了看你手里那张泡糊的纸，没有伸手接。）纸一湿就烂。（他把念珠绕回手上。）这一村没有干纸——村里写字的地方，也就我这一张桌子。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
