// 主线两站的「凭据」和「名字」：每一站都要有至少三种东西能让你往下走。
//
//   node checks/a1-stations.mjs
//
// 这是 a2 提的主线加长方案（a2-）里 a1 这一半：
//   站一「凭据」：御医的三十七天记录 / 王后门外那一夜 / 洛恩门外那一夜 / 地洞里那七道刻痕；
//   站二「名字」：洛德的簿子 / 总管的本子 / 值夜室的排班表。
// 这条检查只验"凭据本身在世界上真的拿得到、而且有人读"——阶段门槛是 story/ 的事（a3 的文件）。
import { readFileSync, readdirSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const problems = []
const rules = []
for (const name of readdirSync(new URL('../rules', import.meta.url)).filter(name => name.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(new URL(`../rules/${name}`, import.meta.url), 'utf8'))
  for (const rule of (Array.isArray(doc) ? doc : doc.rules ?? [])) rules.push(rule)
}
const items = JSON.parse(readFileSync(new URL('../content/items.json', import.meta.url), 'utf8')).items ?? []
const itemOf = id => items.find(item => item.id === id)

// 每一站：名字 → 凭据事实（read(...) 是引擎在读的动作里设的，其余要有规则设）
const stations = [
  {
    name: '站一「凭据」',
    routes: [
      { what: '御医的三十七天记录', fact: 'read(player, item:healer_notes)' },
      { what: '王后门外那一夜', fact: 'queen_told_you_about_the_night(player)' },
      { what: '洛恩门外那一夜', fact: 'watchman_told_you_the_water(player)' },
      { what: '地洞里那七道刻痕', fact: 'knows(player, secret:seven_witnesses)' }
    ]
  },
  {
    name: '站二「名字」',
    routes: [
      { what: '洛德的簿子', fact: 'captain_wrote_down_your_heading(player)' },
      { what: '总管的本子', fact: 'steward_wrote_down_your_name(player)' },
      { what: '值夜室的排班表', fact: 'read(player, item:night_roster)' }
    ]
  }
]

const behaviorFacts = []
for (const name of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(new URL(`../behaviors/${name}`, import.meta.url), 'utf8'))
  for (const action of Object.values(doc.actions ?? {})) {
    for (const outcome of Object.values(action.outcomes ?? {})) {
      for (const change of outcome.changes ?? []) if (typeof change.now === 'string') behaviorFacts.push(change.now)
    }
  }
}
const setBy = fact => rules.filter(rule => (rule.then ?? []).some(effect => typeof effect.now === 'string' && effect.now.split('(')[0] === fact.split('(')[0] && effect.now === fact))
const readBy = fact => rules.filter(rule => JSON.stringify([rule.when ?? {}, rule.if ?? []]).includes(fact))
const isEngineRead = fact => {
  const match = /^read\(player, (item:[a-z_0-9]+)\)$/.exec(fact)
  return Boolean(match && itemOf(match[1]))
}

for (const station of stations) {
  const ok = []
  for (const route of station.routes) {
    const producer = isEngineRead(route.fact) || setBy(route.fact).length > 0 || behaviorFacts.includes(route.fact)
    const reader = readBy(route.fact).length
    if (!producer) problems.push(`${station.name} 的凭据「${route.what}」在世界上拿不到：${route.fact}`)
    if (!reader) problems.push(`${station.name} 的凭据「${route.what}」没人读：${route.fact}`)
    ok.push(`${producer && reader ? '✓' : '✗'} ${route.what}（${producer ? '拿得到' : '拿不到'}、${reader} 条规则读）`)
  }
  console.log(`${station.name}：${station.routes.length} 条路`)
  for (const line of ok) console.log(`  ${line}`)
  if (station.routes.filter(route => isEngineRead(route.fact) || setBy(route.fact).length || behaviorFacts.includes(route.fact)).length < 3)
    problems.push(`${station.name} 能走通的路少于三种——不成其为"多条路"`)
}

// 值夜室那张表是真能读的（引擎 setting `read(player, item:night_roster)`）
{
  const game = await createGame()
  const choices = state => game.handle({ op: 'choices', state }).choices ?? []
  const choose = (state, id) => game.handle({ op: 'choose', state, choice: id })
  let state = game.newGame(6)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:night_room')
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  let answer = choose(state, 'open:item:night_roster')
  state = answer.state
  const read = choices(state).find(choice => String(choice.label).includes('读'))
  if (!read) problems.push('值夜室的排班表没有「读」这一项——站二的第三条路走不通')
  else {
    answer = choose(state, read.id)
    if (!game.get(answer.state).facts.includes('read(player, item:night_roster)'))
      problems.push('读了排班表，但 read(player, item:night_roster) 没有落下——站二第三条路接不上')
  }
}

for (const problem of problems) console.log(`  问题：${problem}`)
console.log(problems.length ? `${problems.length} 个问题。` : '两站各自都有三条以上的路，而且每条都有东西读——等 story/ 把它们接进门里。')
process.exitCode = problems.length ? 1 : 0
