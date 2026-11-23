import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/story_wreck.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
// 读者两次指出：结尾"他不在舱里——在船外面，水里"是把箭头画在地上；
// "你想再往里"是把想法塞进玩家脑子。两句都换成看得见的东西。
file.actions.lean_into_the_wreck.text = '（你一只手撑在舱口边上，另一只手探进去。）舱里是半舱水，水面上浮着一层油花，一起一伏——不是风，是船身在动。水声不是水在流，是水在船板底下晃，撞着隔板，一下，一下，很慢。（舱口的边硌着胸口，再往里够不着。舱底那截梯子泡在水里。）（你往舱口外看。油花从船身那边过来，一道一道，往水里去。）'
file.actions.try_the_ladder_in_the_wreck.text = '（你扶住舱口边，一只脚踩上梯子。）梯级在脚下一歪，水从缝里冒上来，凉。最下面两截泡在水里，一按就陷，木头软得像湿纸。（你退回来，把脚在干的地方蹭了蹭。）舱底比舱口看着深。（舱里只有水，没有别的。）'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('done')
