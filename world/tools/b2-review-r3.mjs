// b2 的第十三轮复查：把评审点名的那几处照着走一遍。
//
//   1) 洼地：问沃身份时，身份那一栏前几个是谁的、哪几个身份
//   2) 藏起来之后：洛德还能不能「听说林子里有人」并问「在哪」
//   3) 藏起来之后：直接把荆丛说给他，他还接不接
//
//   node tools/b2-review-r3.mjs
import { createGame } from '../engine/game.mjs'

const game = await createGame()

function stateAt(place, facts = []) {
  const id = game.newGame(1)
  const state = game.get(id)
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
  return { state: answer.state, text: (answer.text ?? '').trim() }
}

function talkEntries(state) {
  const entries = menu(state)
  const talk = entries.find(one => one.label === '说话') ?? entries.find(one => String(one.id).startsWith('talk'))
  return { talk, entries }
}

// ---------- 一、洼地问沃身份 ----------
{
  console.log('\n=== 一、洼地问沃身份（看「身份」那一栏）')
  const state = stateAt('loc:pinewood_hollow', [])
  const opened = openPerson(state, 'char:deserter')
  let s = opened.state
  const { talk, entries } = talkEntries(s)
  if (!talk) {
    console.log('✗ 打开沃之后没有「说话」：' + entries.map(one => one.label).join(' / '))
  } else {
    s = pick(s, talk.id).state
    const types = menu(s)
    console.log('句型：' + types.map(one => one.label).join(' / '))
    const ask = types.find(one => String(one.id) === 't:ask')
    if (!ask) console.log('✗ 没有「问一问」')
    else {
      s = pick(s, ask.id).state
      console.log('问法：' + menu(s).map(one => one.label).join(' / '))
      const role = menu(s).find(one => String(one.id) === 'p:ask.role')
      if (!role) console.log('✗ 没有「问某人是什么身份」')
      else {
        s = pick(s, role.id).state
        console.log('人物那一栏：' + menu(s).map(one => one.label).join(' / '))
        const first = menu(s)[0]
        s = pick(s, first.id).state
        console.log(`（挑了「${first.label}」之后）身份那一栏：` + menu(s).map(one => one.label).join(' / '))
      }
    }
  }
}

// ---------- 二、藏起来之后洛德还问不问 ----------
function hideRoute(extraFacts = []) {
  // warned_the_deserter + 八拍 → 他自己挪进荆丛，wal_hidden + wal_settled
  const state = stateAt('loc:castle_outer', [
    'captain_told_about_the_roster(player)',
    'holder(item:roster_page, player)',
    'warned_the_deserter(player)',
    'wal_hidden(player)',
    'wal_settled(player)',
    'he_hid_himself(player)',
    'at(char:deserter, loc:pinewood_thicket)',
    ...extraFacts,
  ])
  return state
}

for (const [name, facts] of [
  ['藏起来、从没跟洛德报过', []],
  ['藏起来、报过（他的人搜过林子）', ['captain_asked_the_question(player)', 'someone_is_looking(player)']],
]) {
  console.log(`\n=== 二、${name}：打开洛德`)
  const state = hideRoute(facts)
  const opened = openPerson(state, 'char:captain')
  console.log(opened.text.split('\n')[0])
  console.log('菜单：' + menu(opened.state).map(one => one.label).join(' / '))
}

// ---------- 三、藏起来之后直接把荆丛说给他 ----------
console.log('\n=== 三、藏起来之后：跟洛德说「荆丛那边」')
{
  const state = hideRoute([])
  const opened = openPerson(state, 'char:captain')
  let s = opened.state
  const { talk } = talkEntries(s)
  if (!talk) console.log('✗ 没有「说话」')
  else {
    s = pick(s, talk.id).state
    const tell = menu(s).find(one => String(one.id) === 't:tell')
    if (!tell) console.log('✗ 句型里没有「告诉他」：' + menu(s).map(one => one.label).join(' / '))
    else {
      s = pick(s, tell.id).state
      const at = menu(s).find(one => String(one.id) === 'p:tell.at')
      if (!at) console.log('✗ 没有「说谁在哪儿」：' + menu(s).map(one => one.label).join(' / '))
      else {
        s = pick(s, at.id).state
        console.log('人物：' + menu(s).map(one => one.label).join(' / '))
        const who = menu(s).find(one => one.label.includes('沃')) ?? menu(s)[0]
        s = pick(s, who.id).state
        console.log(`（挑了「${who.label}」）地方：` + menu(s).map(one => one.label).join(' / '))
      }
    }
  }
}
