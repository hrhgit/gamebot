import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_paper_hint.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'the_priest_says_dont_peel_it')
// 两位读者都指出"烂了就别揭了 / 揭它，字也跟着走"是在预告玩家会做什么——
// 那是作者在拦人。改成只说他自己碰不碰湿东西的习惯。
rule.then[0].text = '（他看了看你手里那张泡糊的纸，摇了摇头，没有伸手接。）湿的东西我不碰。（他把念珠绕回手上。）油沾上去，纸就废了。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
