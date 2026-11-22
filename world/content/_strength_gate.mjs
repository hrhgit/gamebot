import { readFileSync, writeFileSync } from 'node:fs'

// a2 的表：只看一样属性的门——力量 1、敏捷 3、机智 2、魅力 5。
// 补一道**只有硬来才过得去的门**：地洞前厅往东，塌下来的石头堵着。
// 而旁边留一条绕路（水洼往东那段低矮的湿洞），**这样失败不是死路**，
// 但"用力气过去"和"爬过去"是两条不同的路，代价不同。
//
// 注意：闸门只认 cleared_the_rubble——不是 any[石头, 爬]。后者会让"三种成长方向"
// 变成"同一道门看谁先到"，而 a2 那条计数也就看不见它了。

const propsPath = 'behaviors/world_props.json'
const props = JSON.parse(readFileSync(propsPath, 'utf8'))
props.traits.collapsed_passage = {
  meaning: '一段塌下来的石头。站在这儿能做的事：搬开它',
  menu: [{ label: '搬开那块石头', does: 'heave_rubble' }],
}
props.actions.heave_rubble = {
  meaning: '用力把塌下来的石头推开',
  needs: [],
  changes: [],
  event: '$actor: heave_rubble(on=$target)',
  check: { attribute: 'strength', difficulty: 10, bonus: [] },
  outcomes: {
    success: {
      text: '你蹲下去，把脚蹬在石头上，先试着推了推。（它动了半寸。）然后你把整个背贴上去，一点一点往前顶——石头翻过去，滚进了黑处，声音很久才停。',
      changes: [{ now: 'cleared_the_rubble(player)' }],
    },
    partial: {
      text: '你把它推到一半，石头卡住了，推不动也退不回来。（你从旁边的缝里挤了过去，肩膀蹭掉一层皮。）',
      changes: [{ now: 'cleared_the_rubble(player)' }, { now: 'hurt_shoulder(player)' }],
    },
    failure: {
      text: '你推了三次，它纹丝不动。（手在抖。）这块石头不是一个人能挪的。（水洼那边好像还有一条缝能过去。）',
      changes: [{ now: 'rubble_would_not_budge(player)' }],
    },
  },
}
const propsText = JSON.stringify(props, null, 2)
JSON.parse(propsText)
writeFileSync(propsPath, propsText + '\n', 'utf8')

const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const hall = places.places.find((p) => p.id === 'loc:cave_hall')
const pool = places.places.find((p) => p.id === 'loc:cave_pool')
const deep = places.places.find((p) => p.id === 'loc:cave_deep')
if (!hall || !pool || !deep) throw new Error('找不到地洞的三格')

hall.traits = [...new Set([...(hall.traits ?? []), 'collapsed_passage'])]
hall.links.east = {
  to: 'loc:cave_deep',
  gate: { any: [{ fact: 'cleared_the_rubble(player)' }] },
  blocked: '塌下来的石头把这一段堵死了。底下有缝，但只有一条手臂宽。',
}

// 绕路：水洼往东，一段低矮的湿洞，爬得过去
pool.links = pool.links ?? {}
pool.links.east = { to: 'loc:cave_deep' }
deep.links = deep.links ?? {}
deep.links.west = { to: 'loc:cave_hall' }
deep.links.north = { to: 'loc:cave_pool' }

const placesText = JSON.stringify(places, null, 2)
JSON.parse(placesText)
writeFileSync(placesPath, placesText + '\n', 'utf8')
console.log('地洞：前厅往东要搬石头（力量 10）；水洼往东是一条湿洞，爬得过去')
