// 五个结局：每一个都要「有人设、有人读、走到得了、文字不一样」。
//
//   node checks/a1-endings.mjs
//
// story/base.json 里写着五个 ending，但规则里只有四个能设出来——第五个
// （ending:the_bargain_cancelled，玩家照着老规矩自己解约）写在故事里、没有一条规则设它，
// 玩家永远走不到。这条检查盯四件事：
//   1. 每个 ending 都有规则设（`now: ending(...)`）；
//   2. 每个 ending 都有规则读（会后有人提起它）；
//   3. 每个 ending 在 story 里有自己的结算文字；
//   4. 第五个结局真的能走：带戒指、知道解约的规矩、知道旧约，在湖边平石前把戒指放下。
import { readFileSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const problems = []
const story = JSON.parse(readFileSync(new URL('../story/base.json', import.meta.url), 'utf8'))
const endings = []
for (const stage of story.stages ?? []) {
  for (const lead of stage.leads ?? []) {
    for (const m of String(lead.line ?? '').matchAll(/ending\(story:main, (ending:[a-z_]+)\)/g)) endings.push(m[1])
  }
  for (const next of stage.next_when ?? []) {
    for (const m of String(next.fact ?? '').matchAll(/ending\(story:main, (ending:[a-z_]+)\)/g)) endings.push(m[1])
  }
}
const wanted = [...new Set(endings)]

const files = await import('../engine/load.mjs')
const all = await files.loadAll()
const rules = all.rules ?? []
const setters = new Map()
const readers = new Map()
for (const rule of rules) {
  for (const effect of rule.then ?? []) {
    for (const m of JSON.stringify(effect).matchAll(/ending\(story:main, (ending:[a-z_]+)\)/g)) {
      if (!setters.has(m[1])) setters.set(m[1], [])
      setters.get(m[1]).push(rule.id)
    }
  }
  for (const m of JSON.stringify([rule.when ?? {}, rule.if ?? []]).matchAll(/ending\(story:main, (ending:[a-z_]+)\)/g)) {
    if (!readers.has(m[1])) readers.set(m[1], [])
    readers.get(m[1]).push(rule.id)
  }
}

// story 里的结算文字
// 结算文字写在每个阶段入口的 arrive_text 里，按结局 id 分条。
const blurbText = new Map()
for (const stage of story.stages ?? []) {
  for (const [key, text] of Object.entries(stage.arrive_text ?? {})) blurbText.set(key, String(text))
}
const hasBlurb = id => blurbText.has(id.split(':')[1]) && blurbText.get(id.split(':')[1]).trim().length > 0

console.log(`故事里写着 ${wanted.length} 个结局；规则里能设的 ${setters.size} 个`)
for (const id of wanted) {
  const set = setters.get(id) ?? []
  const read = readers.get(id) ?? []
  const blurb = hasBlurb(id)
  console.log(`  ${set.length ? '✓' : '✗'} ${id}｜设它的 ${set.length} 条｜读它的 ${read.length} 条｜结算文字 ${blurb ? '有' : '没有'}`)
  if (!set.length) problems.push(`${id} 没有任何规则能设出来——故事里写着的结局玩家走不到`)
  if (!read.length) problems.push(`${id} 没有任何规则读它——打完结局，世界里没人提起`)
  if (!blurb) problems.push(`${id} 在 story 里没有结算文字`)
}

// 第五个结局走一遍：带戒指、知道解约的规矩和旧约，在湖边的平石前把戒指放下
{
  const game = await createGame()
  const choices = state => game.handle({ op: 'choices', state }).choices ?? []
  const choose = (state, id) => game.handle({ op: 'choose', state, choice: id })
  let state = game.newGame(7)
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:lake_altar')
  fresh.facts.push('holder(item:silver_ring, player)', 'knows(player, secret:ritual_cure)', 'knows(player, secret:lake_bargain)')
  fresh.ui = { mode: 'walk' }
  state = game.add(fresh)
  let answer = choose(state, 'open:player')
  state = answer.state
  const ring = choices(state).find(choice => String(choice.label).includes('戒指'))
  if (!ring) problems.push('手上没有银戒指这一项——第五个结局的走法验证不了')
  else {
    state = choose(state, ring.id).state
    const drop = choices(state).find(choice => String(choice.label).includes('放下'))
    if (!drop) problems.push('拿着戒指时没有「放下」——平石前放不下它')
    else {
      answer = choose(state, drop.id)
      const facts = game.get(answer.state).facts
      if (!facts.includes('ending(story:main, ending:the_bargain_cancelled)'))
        problems.push('在湖边平石前放下戒指，但没有触发 ending:the_bargain_cancelled')
      if (!String(answer.text ?? '').includes('石阶'))
        problems.push('第五个结局触发后没有看见结算文字（「石阶露出来了……」）')
    }
  }
}

// 旧约了结之后，再跪一次：同一个动作现在回你的话不一样（free 动作也会被世界回应）
{
  const game2 = await createGame()
  const choices2 = state => game2.handle({ op: 'choices', state }).choices ?? []
  const choose2 = (state, id) => game2.handle({ op: 'choose', state, choice: id })
  let state = game2.newGame(9)
  const fresh = game2.get(state)
  setValueFact(fresh, 'at', PLAYER, 'loc:lake_altar')
  fresh.facts.push('ending(story:main, ending:the_bargain_cancelled)')
  fresh.ui = { mode: 'walk' }
  state = game2.add(fresh)
  let answer = choose2(state, 'open:item:lake_flat_stone')
  state = answer.state
  answer = choose2(state, choices2(state).find(choice => choice.label === '跪下来').id)
  if (!game2.get(answer.state).facts.some(fact => fact.includes('kneeled_after_the_bargain')))
    problems.push('旧约了结之后再跪一次，平石没有回应——同一个动作在不同状态下应该有不同的回话')
}

// 谁手上有印：新人掌权之后，两个人都说自己有印，原来是两条规则都只判 ending(new_ruler)。
// 交王后之后总管不该说「王印在我这儿」；交总管之后王后不该说「我在文书上用了印」。
{
  const game3 = await createGame()
  const choices3 = state => game3.handle({ op: 'choices', state }).choices ?? []
  const pick = (state, matcher) => {
    const choice = choices3(state).find(matcher)
    return choice ? game3.handle({ op: 'choose', state, choice: choice.id }) : null
  }
  const greet3 = (state, who) => {
    let answer = pick(state, choice => choice.id === `open:${who}`)
    if (!answer) return { state, text: '' }
    state = answer.state
    for (const step of ['说话', 't:greet']) {
      answer = pick(state, choice => choice.id === step || choice.label === step)
      if (!answer) return { state, text: '' }
      state = answer.state
    }
    const template = choices3(state).find(choice => String(choice.id).startsWith('p:'))
    if (template) state = game3.handle({ op: 'choose', state, choice: template.id }).state
    const word = choices3(state).find(choice => String(choice.id).startsWith('w0:') && choice.id !== 'w0:?')
    answer = word ? game3.handle({ op: 'choose', state, choice: word.id }) : null
    if (!answer) return { state, text: '' }
    state = answer.state
    for (let i = 0; i < 6 && choices3(state).some(choice => choice.id === 'cancel'); i++) {
      state = game3.handle({ op: 'choose', state, choice: 'cancel' }).state
    }
    return { state, text: answer.text ?? '' }
  }
  const afterNewRuler = (seed, place, holder) => {
    const started = game3.newGame(seed)
    const fresh = game3.get(started)
    setValueFact(fresh, 'at', PLAYER, place)
    fresh.facts.push('ending(story:main, ending:new_ruler)')
    if (holder) setValueFact(fresh, 'holder', 'item:royal_seal', holder)
    fresh.ui = { mode: 'walk' }
    return game3.add(fresh)
  }
  const toQueen = greet3(afterNewRuler(101, 'loc:castle_hall', 'char:queen'), 'char:steward')
  if (/王印在我这儿/.test(toQueen.text)) problems.push('王印交给了王后，总管还在说「王印在我这儿」——两个人的收场都说印在自己手上')
  if (!/印不在/.test(toQueen.text)) problems.push('王印不在总管手上时，他没有说印在哪儿——玩家读不出交接')
  const toSteward = greet3(afterNewRuler(102, 'loc:castle_hall', 'char:steward'), 'char:steward')
  if (!/王印在我这儿/.test(toSteward.text)) problems.push('王印交给了总管，他反而不说自己手上有印了')
  const queenElsewhere = greet3(afterNewRuler(103, 'loc:queen_chamber_door', 'char:steward'), 'char:queen')
  if (/我在文书上用了印/.test(queenElsewhere.text)) problems.push('王印交给了总管，王后还在说「我在文书上用了印」')
}

for (const problem of problems) console.log(`  问题：${problem}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0
