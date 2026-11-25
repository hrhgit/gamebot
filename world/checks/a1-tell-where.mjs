// 「说某人/某样东西在哪」：东西也得说得出口；「说自己到哪儿」：去过的地方不能被截掉。
//
//   node checks/a1-tell-where.mjs
//
// 这一条来自两次试玩：
//   · 试玩 47/48 两位玩家的最后一问都是"想把见过的稻草人/那扇门说给附近的人听"，
//     而主语只有人名——东西根本说不出口；
//   · b1 的试玩 49：探索过一圈之后，「三只鸦客栈」从「说自己到哪儿」里消失了（词池被截到 16 个）。
//
// 判据：**玩家见过的东西，就得能说出口。** 词池可以排顺序，不能把"见过的"截掉。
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
const base = (seed, place, ...facts) => {
  const state = game.newGame(seed)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  for (const fact of facts) {
    addFact(fresh, fact)
    const visited = /^been\(player, (.*)\)$/.exec(fact)?.[1]
    if (!visited) continue
    setValueFact(fresh, 'at', PLAYER, visited)
    game.rememberNames(fresh)
  }
  setValueFact(fresh, 'at', PLAYER, place)
  return game.add(fresh)
}

// 一、构造玩家在那两格看到物件的经历，再回客栈说给老柯。
{
  let state = base(361, 'loc:inn_back', 'been(player, loc:west_field_wheat)', 'been(player, loc:south_lane_w1)')
  state = choose(state, 'open:char:old_soldier').state
  for (const step of ['说话', '说一下', 'p:tell.where']) state = choose(state, step).state
  const labels = choices(state).map(choice => String(choice.label))
  if (!labels.some(label => label.includes('稻草人'))) problem(`一：说过的见过的稻草人不在主语里：${labels.join(' / ')}`)
  else if (!labels.some(label => /门/.test(label))) problem(`一：那扇钉死的门也不在主语里：${labels.join(' / ')}`)
  else say('一、主语里有人也有东西：稻草人、那扇门都在（玩家去过西野麦地、南街西头）。')
}

// 二、整句说得出来，对方也接一句
{
  let state = base(362, 'loc:inn_back', 'been(player, loc:west_field_wheat)')
  state = choose(state, 'open:char:old_soldier').state
  for (const step of ['说话', '说一下', 'p:tell.where', 'w0:item:scarecrow']) state = choose(state, step).state
  const place = choices(state).find(choice => /麦地/.test(String(choice.label)))
  if (!place) problem(`二：选完稻草人，地点里没有西野·麦地：${choices(state).map(choice => choice.label).join(' / ')}`)
  else {
    const answer = choose(state, place.id)
    const text = String(answer.text ?? '')
    if (!/稻草人/.test(text) || !/麦地/.test(text)) problem(`二：这句话没说出来：${text.replace(/\n/g, ' ')}`)
    else if (!/老柯：/.test(text)) problem(`二：说出来了，老柯没接话：${text.replace(/\n/g, ' ')}`)
    else say(`二、整句：「${text.split('\n')[0]}」——老柯接了一句。`)
  }
}

// 三、去过的地方不会被截掉（b1 的试玩 49）
{
  const visited = ['loc:inn', 'loc:chapel', 'loc:square_south', 'loc:west_field_wheat', 'loc:south_lane_w1']
  let state = base(363, 'loc:inn_back', ...visited.map(place => `been(player, ${place})`))
  state = choose(state, 'open:char:old_soldier').state
  for (const step of ['说话', '打招呼', '说自己到了哪儿']) state = choose(state, step).state
  const labels = choices(state).map(choice => String(choice.label))
  // 这里只钉 b1 报过的那一处（探索一圈之后「三只鸦客栈」还在）——其余几处要不要出现，
  // 取决于名字表里有没有它们的名字，那一层 a2 还在补。
  const missing = ['三只鸦客栈', '小礼拜堂'].filter(name => !labels.some(label => label.includes(name)))
  if (missing.length) problem(`三：去过的地方里这几处说不出口了：${missing.join('、')}（词池 ${labels.length - 1} 个）`)
  else say(`三、说自己到哪儿：三只鸦客栈和小礼拜堂都在（词池 ${labels.length - 1} 个，去过 ${visited.length} 处）。`)
}

console.log(lines.join('\n'))
console.log(problems.length ? `\n问题 ${problems.length} 条：` : '\n见过的东西说得出口，去过的地方丢不掉。')
for (const text of problems) console.log(`  · ${text}`)
process.exitCode = problems.length ? 1 : 0
