import { openGame } from '../checks/kit/index.mjs'
const game = await openGame()
let state = game.start(241).state
// 直接挪到厨房（只为看回应，不走路）
const fresh = game.view(state)
console.log('开始', fresh.location)
state = game.place ? game.place(state, 'loc:castle_kitchen') : state
console.log('现在', game.view(state).location)
const menu = game.choices(state).choices.map(c => String(c.label))
console.log('菜单', menu.join(' | '))
const open = game.choices(state).choices.find(c => String(c.label).includes('蓟'))
if (!open) { console.log('没有蓟'); process.exit(0) }
let cur = game.select(state, open.id).state
for (const step of ['说话', '打招呼', '说自己到了哪儿']) {
  const found = game.choices(cur).choices.find(c => String(c.label).includes(step))
  if (!found) { console.log('缺', step, game.choices(cur).choices.map(c => String(c.label)).join(' | ')); process.exit(0) }
  cur = game.select(cur, found.id).state
}
const word = game.choices(cur).choices.find(c => String(c.label) !== '取消')
console.log('词', word && word.label)
const answer = game.select(cur, word.id)
console.log('回话：' + String(answer.text ?? '').slice(0, 200))
console.log('事实', game.view(answer.state).facts.filter(f => f.includes('kitchen') || f.includes('stepping') || f.includes('saving')).join(' ; '))
