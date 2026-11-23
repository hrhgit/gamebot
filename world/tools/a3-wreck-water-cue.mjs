import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/story_wreck.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
// "船身那边"在地图上没有一格可走；把线索指到水面（人就在水里），玩家才跟得住。
file.actions.lean_into_the_wreck.text = '（你一只手撑在舱口边上，另一只手探进去。）舱里是半舱水，水面上浮着一层油花，一起一伏——不是风，是船身在动。水声不是水在流，是水在船板底下晃，撞着隔板，一下，一下，很慢。（舱口的边硌着胸口，再往里够不着。舱底那截梯子泡在水里。）（你往舱口外看。水面上有一道油花，细的，从船身底下往外走。）'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('done')
