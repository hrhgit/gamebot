// 知道得越多，说得出的不能越少。
//
//   node checks/a1-know-pool.mjs
//
// 这一条是给今天两个叠在一起的洞做回归的（a1-347）：
//   · 「说她知不知情」有两条构造，一条被 `CAP.secret`（10）截、一条被 `MAX_WORDS`（40）截；
//   · 而且两个都是**协议层**截的，网页那层本来就 9 个一批分页——等于砍了两遍。
// 结果是：玩家知道一两件内情之后，同一句问法能选的内情从 40 个掉到 10 个，
// 「马厩里空着的那一格」永远排在第 24 位，玩家明明知道那件事，却说不出口。
//
// 判据：**词池里"能说的"不许因为"已经知道的"变少。** 知道得多是进度，不是惩罚。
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

// 给玩家塞一堆已知内情（模拟"玩到中后期"），再看两个不同的中间人能不能问到同一件事。
const KNOWN = [
  'secret:kings_sleep', 'secret:lake_bargain', 'secret:seven_witnesses', 'secret:well_dry',
  'secret:border_counts', 'secret:priest_changed', 'secret:flag_taken', 'secret:village_notice_lies',
  'secret:ritual_cure', 'secret:missing_records', 'secret:caravan_lost', 'secret:river_night',
]

function askPool(whoLabel, place, idPart) {
  const state = game.newGame(401 + idPart.length)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  for (const secret of KNOWN) addFact(fresh, `knows(player, ${secret})`)
  let current = game.add(fresh)
  current = choose(current, whoLabel).state
  for (const step of ['说话', '问一问', 'p:ask.know']) current = choose(current, step).state
  const person = choices(current).find(choice => String(choice.id).includes(idPart))
  if (person) current = choose(current, person.id).state
  return choices(current).map(choice => String(choice.label)).filter(label => label !== '取消' && !label.startsWith('直接问'))
}

// 一、贝恩：那件他确实知道、玩家也确实可能还不知道的内情，必须还在池子里
{
  const pool = askPool('open:char:stable_hand', 'loc:castle_stables', 'stable_hand')
  if (pool.length < 20) problem(`一：知道 ${KNOWN.length} 件内情之后，问贝恩的内情只剩 ${pool.length} 项（以前是 10，修过之后应该接近全表）`)
  if (!pool.some(label => label.includes('马厩里空着的那一格'))) problem(`一：池子里没有「马厩里空着的那一格」——玩家明明知道、也问得出，却被截掉了：${pool.join(' / ')}`)
  else say(`一、问贝恩「知道什么」：${pool.length} 项，「马厩里空着的那一格」在里面。`)
}

// 二、换一个中间人，池子的宽窄不该差好几倍
{
  const pool = askPool('open:char:watchman', 'loc:castle_outer', 'watchman')
  if (pool.length < 20) problem(`二：同一句问法换洛恩只有 ${pool.length} 项——两条构造的宽窄又不一样了`)
  else say(`二、问洛恩：${pool.length} 项（换个人不该差一倍以上）。`)
}

// 三、玩家知道的每一件，自身都必须说得出口（这是那条不变量最强的一版）
{
  const names = JSON.parse(JSON.stringify((await import('node:fs')).readFileSync(new URL('../content/names.json', import.meta.url), 'utf8')))
  const table = JSON.parse(names)
  const label = secret => table[secret] ?? null
  const pool = askPool('open:char:stable_hand', 'loc:castle_stables', 'stable_hand')
  const missing = KNOWN.map(secret => label(secret)).filter(name => name && !pool.some(item => item.includes(name)))
  if (missing.length) problem(`三：玩家知道的这几件在菜单里说不出来：${missing.join('、')}`)
  else say(`三、玩家知道的 ${KNOWN.length} 件内情，菜单里每一件都说得出口。`)
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n知道得再多，能问的还是那些——词池不缩。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
