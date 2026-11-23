import { readFileSync, writeFileSync } from 'node:fs'
const file = 'behaviors/world_props.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const menu = data.traits.flagpole.menu
if (!menu.some(entry => entry.does === 'hoist_the_flag')) {
  menu.push({ label: '把旗挂回去', does: 'hoist_the_flag', shown_when: { fact: 'knows($actor, secret:flag_taken)' } })
}
if (!menu.some(entry => entry.does === 'leave_the_pole_bare')) {
  menu.push({ label: '让杆空着，走开', does: 'leave_the_pole_bare', shown_when: { fact: 'knows($actor, secret:flag_taken)' } })
}
data.actions.hoist_the_flag = {
  meaning: '知道旗在谁手里之后，把旗重新挂上去：村子重新表态',
  needs: [],
  changes: [{ now: 'hoisted_the_flag(player)' }],
  text: '（箍桶铺后头那个装酒的木桶里，旗折成四折塞着。你把它抖开——布是干的，边上有一道旧的裂口。）你踩着杆子的横档往上，把它系回去。（布被风撑起来的时候，街上有人停下看了一眼，又低下头走路。）',
}
data.actions.leave_the_pole_bare = {
  meaning: '知道旗在谁手里，还是让它空着：什么都不表态',
  needs: [],
  changes: [{ now: 'left_the_pole_down(player)' }],
  text: '（你抬头看了看空着的杆子，把手里的事放下了。杆子还是那根杆子。）街上有人从你背后走过去，没有抬头。',
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('旗杆多了两个动作')
