import { readFileSync, writeFileSync } from 'node:fs'

// 1) 沉船：舱口看得进去，梯子也能踩一脚——但踩不住。给"进不去"第二个理由，别让动词断在半路。
const wreckPath = 'behaviors/story_wreck.json'
const wreck = JSON.parse(readFileSync(wreckPath, 'utf8'))
if (!wreck.actions.try_the_ladder_in_the_wreck) {
  wreck.traits.wreck_hull.menu = [
    { label: '探身进舱口', does: 'lean_into_the_wreck' },
    { label: '扶住舱口，踩上那截梯子', does: 'try_the_ladder_in_the_wreck' },
    { label: '打量', does: 'look' }
  ]
  wreck.actions.try_the_ladder_in_the_wreck = {
    meaning: '踩上泡在水里的那截梯子（踩不住，木头是软的）',
    needs: [],
    changes: [],
    text: '（你扶住舱口边，一只脚踩上梯子。）梯级在脚下一歪，水从缝里冒上来，凉。最下面两截泡在水里，一按就陷，木头软得像湿纸。（你退回来，把脚在干的地方蹭了蹭。）舱底比舱口看着深。'
  }
  writeFileSync(wreckPath, JSON.stringify(wreck, null, 2) + '\n', 'utf8')
}

// 2) 南街·哭声：地名和夜里的字对不上。这名字比这条街老，把来处写清楚。
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const lane = places.places.find(place => place.id === 'loc:south_lane_upper')
if (!lane) throw new Error('找不到南街·哭声')
const desc = typeof lane.desc === 'string' ? { first: lane.desc } : { ...(lane.desc ?? {}) }
desc.history = '“哭声”这名字比这条街老。早先这里住过一户人家，男人出去跑船没回来，女人夜里哭，哭了一个月。后来哭的人走了，名字留下了。现在住在这户人家里的人，不知道这名字是怎么来的。'
desc.night = '南街夜里只有你自己的脚步。两边的窗都关着，有几扇后面有人在低声说话，声音压得比白天低。靠街心那户人家没有声音，门缝底下是黑的。'
lane.desc = desc
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')
console.log('沉船多了一个动词；南街·哭声补了来历和夜景')
