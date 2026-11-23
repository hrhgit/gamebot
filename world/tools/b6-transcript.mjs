// 把这条线从开局走到底，只打印每一拍玩家看到的**第一句**——用来看连贯性，不看细节。
import { createGame } from '../engine/game.mjs'
import { readFileSync } from 'node:fs'

const world = JSON.parse(readFileSync('data/world/10_locations.json', 'utf8'))
const game = await createGame()
let id = game.handle({ op: 'new', seed: 5 }).state
const state = () => game.get(id)
const choices = () => game.handle({ op: 'choices', state: id }).choices ?? []
const pick = label => {
  const list = choices()
  const choice = list.find(x => x.label === label) ?? list.find(x => String(x.label).includes(label))
  if (!choice) throw new Error('没有 ' + label + '：' + list.map(x => x.label).join(' | '))
  const answer = game.handle({ op: 'choose', state: id, choice: choice.id })
  id = answer.state ?? id
  return answer
}
const back = () => { for (let i = 0; i < 4 && choices().some(c => c.id === 'cancel'); i++) pick('取消') }
const log = []
const act = label => {
  const answer = pick(label)
  back()
  const lines = String(answer.text ?? '').split('\n').filter(line => line.trim())
  log.push(`${label}  →  ${lines[0] ?? '(没有字)'}`)
  for (const extra of lines.slice(1)) if (!/^(掷出|天|一个披斗篷)/.test(extra.trim())) log.push('        ' + extra)
  return answer
}
const has = label => choices().some(c => c.label === label)

// 走到乱葬
const dirs = { north: '往北走', south: '往南走', east: '往东走', west: '往西走' }
const q = [['loc:village_road_fork', []]]
const seen = new Set(['loc:village_road_fork'])
let route = []
while (q.length) {
  const [cur, moves] = q.shift()
  if (cur === 'loc:barrow_graves') { route = moves; break }
  for (const [dir, raw] of Object.entries(world.locations[cur]?.exits ?? {})) {
    const next = typeof raw === 'string' ? raw : raw?.to
    if (next && !seen.has(next) && world.locations[next]) { seen.add(next); q.push([next, [...moves, dir]]) }
  }
}
for (const dir of route) pick(dirs[dir])
log.push('—— 到了荒丘·乱葬 ——')

pick('记数石'); act('读上面的字'); back()   // 先看见：横杠、最后一道刻了一半
act('蹲下来，陪那个兵')
for (let i = 0; i < 12 && !state().facts.includes('counted_with_him_twice(player)'); i++) if (has('蹲下来，陪那个兵')) act('蹲下来，陪那个兵')
for (let i = 0; i < 12 && !state().facts.includes('knows_third_company_count(player)'); i++) if (has('问他那道刻了一半的')) act('问他那道刻了一半的')
for (let i = 0; i < 16 && !state().facts.includes('you_finished_his_mark(player)'); i++) if (has('在石头上刻一道')) act('在石头上刻一道')
if (!state().facts.includes('holder(item:tally_stone, player)')) act('把石头搬起来')
if (has('把刻完的石头递给他')) act('把刻完的石头递给他')
if (has('在石头背面刻一行字')) act('在石头背面刻一行字')

console.log(log.join('\n'))
console.log('\n结局事实：' + state().facts.filter(f => /counted_to_twentyone|you_named_him|kept_the_mark|you_finished/.test(f)).join('、'))
