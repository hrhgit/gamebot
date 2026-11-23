import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_paper_hint.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const rule = file.rules.find(item => item.id === 'the_priest_says_where_dry_paper_is')
// 三位试读者都说"地点+人+资源+保证成功"这一整套像任务日志。砍到只剩世界的一条事实。
rule.then[0].text = '（他看了看你手里那张泡糊的纸，没有伸手接。）我这儿没有干纸。这一村都没有。（他把念珠绕回手上。）城里写字的人多，纸也多。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(rule.then[0].text)
