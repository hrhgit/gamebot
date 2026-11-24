// b2 的第十三轮复查 · 第二版：把「藏起来之后」洛德那一侧走得再细一点。
//
//   1) 藏起来之后打开洛德：菜单里还有没有「说林子里住着一个人」
//   2) 藏起来之后跟洛德说「沃在荆丛」：他接成什么
//   3) 交出去之后同样两问（对照）
//
//   node tools/b2-review-r3b.mjs
import { createGame } from '../engine/game.mjs'

const game = await createGame()

function stateAt(place, facts = [], met = []) {
  const id = game.newGame(1)
  const state = game.get(id)
  state.met = state.met ?? {}
  for (const who of met) state.met[who] = true
  state.facts = state.facts.filter(fact => !/^at\(player, /.test(fact))
  state.facts.unshift(`at(player, ${place})`)
  for (const fact of facts) state.facts.push(fact)
  return id
}

const menu = state => game.handle({ op: 'choices', state }).choices ?? []
const pick = (state, choice) => game.handle({ op: 'choose', state, choice })

function openPerson(state, who) {
  const entry = menu(state).find(one => String(one.id) === `open:${who}`)
  if (!entry) return { state, text: '(打开不了：' + menu(state).map(one => one.label).join(' / ') + ')' }
  const answer = pick(state, entry.id)
  return { state: answer.state, text: (answer.text ?? '').trim(), answer }
}

const hideFacts = extra => [
  'captain_told_about_the_roster(player)',
  'holder(item:roster_page, player)',
  'been(player, loc:pinewood_hollow)',
  'been(player, loc:pinewood_thicket)',
  'warned_the_deserter(player)',
  'wal_hidden(player)',
  'wal_settled(player)',
  'he_hid_himself(player)',
  'at(char:deserter, loc:pinewood_thicket)',
  ...extra,
]

for (const [name, facts] of [
  ['藏起来、没跟洛德报过', hideFacts([])],
  ['藏起来、报过、他的人搜过林子', hideFacts(['captain_asked_the_question(player)', 'someone_is_looking(player)'])],
  ['交出去之后', ['captain_asked_the_question(player)', 'wal_handed_over(player)', 'wal_settled(player)', 'at(char:deserter, loc:castle_outer)']],
]) {
  console.log(`\n=== ${name}：打开洛德`)
  const opened = openPerson(stateAt('loc:castle_outer', facts, ['char:captain', 'char:deserter']), 'char:captain')
  console.log(opened.text.split('\n')[0])
  console.log('菜单：' + menu(opened.state).map(one => one.label).join(' / '))
}

// ---------- 直接跟洛德说「沃在荆丛」 ----------
function tellWhere(facts, whoLabel, whereLabel) {
  const opened = openPerson(stateAt('loc:castle_outer', facts, ['char:captain', 'char:deserter']), 'char:captain')
  let s = opened.state
  const talk = menu(s).find(one => one.label === '说话')
  if (!talk) return '✗ 没有「说话」'
  s = pick(s, talk.id).state
  const type = menu(s).find(one => String(one.id) === 't:tell')
  if (!type) return '✗ 没有「告诉他」：' + menu(s).map(one => one.label).join(' / ')
  s = pick(s, type.id).state
  const at = menu(s).find(one => String(one.id) === 'p:tell.where')
  if (!at) return '✗ 没有「说谁在哪儿」'
  s = pick(s, at.id).state
  const who = menu(s).find(one => one.label === whoLabel)
  if (!who) return '✗ 人物里没有' + whoLabel + '：' + menu(s).map(one => one.label).join(' / ')
  s = pick(s, who.id).state
  const where = menu(s).find(one => one.label === whereLabel)
  if (!where) return '✗ 地方里没有' + whereLabel + '：' + menu(s).map(one => one.label).join(' / ')
  const answer = pick(s, where.id)
  const replies = (answer.replies ?? []).map(reply => reply.text ?? reply.sentence).join(' / ')
  return [(answer.text ?? '').trim(), replies].filter(Boolean).join('\n回复：')
}

console.log('\n=== 藏起来之后：「沃在荆丛」')
console.log(tellWhere(hideFacts([]), '沃', '黑松林·荆丛'))
console.log('\n=== 藏起来、搜过林子之后：「沃在荆丛」')
console.log(tellWhere(hideFacts(['captain_asked_the_question(player)', 'someone_is_looking(player)']), '沃', '黑松林·荆丛'))
console.log('\n=== 交出去之后：「沃在银冠堡·外庭」')
console.log(tellWhere(['captain_asked_the_question(player)', 'wal_handed_over(player)', 'wal_settled(player)', 'at(char:deserter, loc:castle_outer)'], '沃', '银冠堡·外庭'))
