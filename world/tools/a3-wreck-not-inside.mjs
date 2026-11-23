import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/story_wreck.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
file.actions.try_the_ladder_in_the_wreck.text = '（你扶住舱口边，一只脚踩上梯子。）梯级在脚下一歪，水从缝里冒上来，凉。最下面两截泡在水里，一按就陷，木头软得像湿纸。（你退回来，把脚在干的地方蹭了蹭。）舱底比舱口看着深。（舱里只有水。要是这船上还有谁，他不在舱里——在船外面，水里。）'
file.actions.lean_into_the_wreck.text = '（你一只手撑在舱口边上，另一只手探进去。）舱里是半舱水，水面上浮着一层油花，一起一伏——不是风，是船身在动。水声不是水在流，是水在船板底下晃，撞着隔板，一下，一下，很慢。（你想再往里，胳膊不够长。舱底那截梯子泡在水里，踩上去不知道会怎么样。）（你往水面看。舱里只有水。他不在舱里。）'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('done')
