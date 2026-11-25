// 问「你知道这件内情吗」时，这个空里能有什么。
//
//   node checks/a1-know-pool.mjs
//
// 玩家知道的内情都能点名。单凭听者知道、或者词在名字表里，都不能问出来。
import { readFileSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, addFact } from '../engine/model.mjs'

const game = await createGame()
const problems = []
const lines = []
const say = text => lines.push(text)
const problem = text => problems.push(text)
const choices = state => game.handle({ op: 'choices', state }).choices ?? []
const choose = (state, idOrLabel) => {
  const list = choices(state)
  const choice = list.find(item => item.id === idOrLabel) ?? list.find(item => item.label === idOrLabel)
  if (!choice) throw new Error(`这一屏没有「${idOrLabel}」：${list.map(item => item.label).join(' | ')}`)
  const answer = game.handle({ op: 'choose', state, choice: choice.id })
  if (!answer || answer.error) throw new Error(`${idOrLabel}: ${answer?.error}`)
  return answer
}

// 名字表在 content/names.json 的 names 里（以前这里直接读外层，取到的永远是 undefined——
// 那条断言其实一直是空的，假绿比没检查更坏）。
const NAMES = JSON.parse(readFileSync(new URL('../content/names.json', import.meta.url), 'utf8')).names

const KNOWN = [
  'secret:kings_sleep', 'secret:lake_bargain', 'secret:seven_witnesses', 'secret:well_dry',
  'secret:border_counts', 'secret:priest_changed', 'secret:flag_taken', 'secret:village_notice_lies',
  'secret:ritual_cure', 'secret:missing_records', 'secret:caravan_lost', 'secret:order_book',
]

const askPool = ({ seed, whoLabel, place, idPart, known = [], heard = [] }) => {
  const state = game.newGame(seed)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  for (const secret of known) addFact(fresh, `knows(player, ${secret})`)
  game.rememberNames(fresh, heard.map(id => NAMES[id]).join('。'))
  let current = game.add(fresh)
  current = choose(current, whoLabel).state
  current = choose(current, '说话').state
  current = choose(current, '问一问').state
  // 两边都一件内情都没有时，这一句整个不出现（THIN_POOLS）——那是**对**的，不是错。
  if (!choices(current).some(choice => choice.id === 'p:ask.know')) return null
  current = choose(current, 'p:ask.know').state
  const person = choices(current).find(choice => String(choice.id).includes(idPart))
  if (person) current = choose(current, person.id).state
  return choices(current)
    .map(choice => String(choice.label))
    .filter(label => label !== '取消' && !label.startsWith('直接问'))
}

// 一、他确实知道、玩家也知道的那件，必须还在池子里（a1-347 那条不许退回去）
{
  const pool = askPool({ seed: 401, whoLabel: 'open:char:stable_hand', place: 'loc:castle_stables', idPart: 'stable_hand', known: KNOWN, heard: ['secret:horses_cold'] })
  const barn = NAMES['secret:horses_cold']
  if (!pool?.some(label => label.includes(barn))) problem(`一：池子里没有「${barn}」——玩家明明知道、他也知道，却说不出：${pool?.join(' / ') ?? '无问法'}`)
  else say(`一、问贝恩：${pool.length} 项，「${barn}」在里面。`)
}

// 二、玩家知道的内情一件都不许掉（"知道得多是进度，不是惩罚"）
{
  const pool = askPool({ seed: 402, whoLabel: 'open:char:watchman', place: 'loc:castle_outer', idPart: 'watchman', known: KNOWN })
  const missing = KNOWN.map(secret => NAMES[secret]).filter(name => name && !pool.some(label => label.includes(name)))
  if (missing.length) problem(`二：玩家知道的这几件问不出来：${missing.join('、')}`)
  else say(`二、问洛恩：${pool.length} 项，玩家知道的 ${KNOWN.length} 件都说得出口。`)
}

// 三、贝恩知道的内情不会借他的菜单泄漏。
{
  const pool = askPool({ seed: 403, whoLabel: 'open:char:stable_hand', place: 'loc:castle_stables', idPart: 'stable_hand' })
  if (pool !== null) problem(`三：初见贝恩时出现了点名内情问法：${pool.join(' / ')}`)
  else say('三、初见贝恩，玩家没有内情可点名，问法不出现。')
}

// 四、他一件也不知道、玩家也一件都不知道：这一句整个消失
{
  // 安妮（守住门口的女人）一条内情都不知道：两边都是空的，这句就该不见。
  // （提姆不行——他知道「孩子们在井边玩的那个游戏」，用它验会把"他知道的"当成漏。）
  const pool = askPool({ seed: 404, whoLabel: 'open:char:boot_keeper', place: 'loc:south_lane_w1', idPart: 'boot_keeper' })
  if (pool === null) say('四、安妮（她不说，玩家也不知道）：这一句没有出现。')
  else if (pool.length) problem(`四：安妮一件内情也不知道，菜单里却有 ${pool.length} 项：${pool.join(' / ')}`)
  else say('四、安妮（她不说，玩家也不知道）：这一句没有出现。')
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n空里只有玩家听过或知道的内情。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
