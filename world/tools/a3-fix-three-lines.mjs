import { readFileSync, writeFileSync } from 'node:fs'

// 1) 布兰那句"肯给"像任务保证：改成他自己会说的话（有称呼、有面子话、有不确定）。
const paperPath = 'rules/story_paper_hint.json'
const paper = JSON.parse(readFileSync(paperPath, 'utf8'))
const rule = paper.rules.find(item => item.id === 'the_priest_says_where_dry_paper_is')
rule.then[0].text = '（他看了看你手里那张泡糊的纸，没有伸手接。）这个我这儿补不了。纸一湿就烂，硬补也是糟蹋。（他把念珠绕回手上。）城里教堂管年志的那位修士手边常放着纸。你拿给他看看，就说我这儿补不了——他嘴上不好听，未必不肯通融一张。'
writeFileSync(paperPath, JSON.stringify(paper, null, 2) + '\n', 'utf8')

// 2) 漩涡：把"水底下有什么东西绊着它"（结论）换成"拉不动"（手上的感觉）。
const behaviorPath = 'behaviors/story_riverbank_down.json'
const behavior = JSON.parse(readFileSync(behaviorPath, 'utf8'))
behavior.actions.reach_into_the_whirlpool.text = '（你找了根树枝，探进旋涡里。）布很软，一挑就散开，底下连着一截——不是布头，是一整件衣服的袖子。你往回拉，拉不动。（树枝一松，那片布又转回原来的地方。）'
writeFileSync(behaviorPath, JSON.stringify(behavior, null, 2) + '\n', 'utf8')

// 3) 恩德"没进村"是在替世界判断：改成他真知道的那点事。
const flagPath = 'rules/story_flag.json'
const flag = JSON.parse(readFileSync(flagPath, 'utf8'))
const echo = flag.rules.find(item => item.id === 'cooper_says_the_man_never_came_back')
echo.then[0].text = '（他手里的活没停。）他没来。（停了一下。）至少没上我这儿来。那人的鞋太干净，村里走两步谁都看得出来。'
writeFileSync(flagPath, JSON.stringify(flag, null, 2) + '\n', 'utf8')
console.log('三处都改了')
