// **每条支线的回声是不是真的会响**：办完之后去找那个"别处的人"，他有没有把那件事说出来。
//
// 这是 `a1-quests` 的第二段。第一段（收场）验的是"给出去之后 `done(quest:X)` 有没有落"；
// 这一段验的是**"回声不在原地"**——办成之后，**另一个人**会不会提起它。
//
// 判据：`quest_story_X_echo` 那条规则写的 `text`，要在"办完之后去跟他打招呼"的回应里真的出现。
//
//   node checks/a1-quests.mjs
import { readFileSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact } from '../engine/model.mjs'

const design = JSON.parse(readFileSync(new URL('../content/story.json', import.meta.url), 'utf8'))
const items = JSON.parse(readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {}
const rules = JSON.parse(readFileSync(new URL('../rules/characters.json', import.meta.url), 'utf8')).rules
const game = await createGame()

const problems = []
let completed = 0
let echoed = 0
const pending = []

const helpers = (state) => {
  let current = state
  return {
    choices: () => game.handle({ op: 'choices', state: current }).choices ?? [],
    choose: choice => {
      if (!choice) return null
      const answer = game.handle({ op: 'choose', state: current, choice: choice.id })
      current = answer.state
      return answer
    },
    get state() { return current },
  }
}

const teleport = (state, place) => {
  const fresh = game.get(state)
  setValueFact(fresh, 'at', PLAYER, place)
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}

/** 跟一个人打个招呼（走到他那儿、打开、说话、greet、说出"我在哪儿"）。返回回应文字。 */
const greetSomeone = (state, who) => {
  const fresh = game.get(state)
  const where = fresh.facts.find(fact => fact.startsWith(`at(${who}, `))?.replace(/^at\([^,]+, /, '').replace(/\)$/, '')
  if (!where) return null
  let current = teleport(state, where)
  const api = helpers(current)
  const collected = []
  const open = api.choices().find(choice => choice.id === `open:${who}`)
  if (!open) return null
  api.choose(open)
  const talk = api.choices().find(choice => choice.label === '说话')
  if (!talk) return null
  api.choose(talk)
  const greet = api.choices().find(choice => String(choice.id).startsWith('t:greet'))
  if (!greet) return null
  api.choose(greet)
  const slot = api.choices()[0]
  if (!slot) return null
  api.choose(slot)
  for (let depth = 0; depth < 6; depth++) {
    const list = api.choices()
    const next = list.find(choice => String(choice.id) !== 'cancel')
    if (!next) break
    const answer = api.choose(next)
    if (answer?.text) collected.push(String(answer.text))
    // 回到句型那一层（有 t: 开头的）就说明这一句说完了
    if (api.choices().some(choice => String(choice.id).startsWith('t:'))) break
  }
  return collected.join('\n') || null
}

for (const quest of design.side_quests ?? []) {
  const who = String(quest.who ?? '')
  const need = String(quest.needs ?? '')
  if (!who || !need) { problems.push(`${quest.id}：没有 who 或 needs`); continue }

  let state = game.newGame(1)
  const fresh = game.get(state)
  const where = fresh.facts.find(fact => fact.startsWith(`at(${who}, `))?.replace(/^at\([^,]+, /, '').replace(/\)$/, '')
  if (!where) { problems.push(`${quest.id}：找不到 ${who} 在哪`); continue }
  state = teleport(state, where)
  {
    const prepared = game.get(state)
    prepared.facts.push(`holder(${need}, player)`)
    prepared.ui = { mode: 'walk' }
    state = game.add(prepared)
  }

  const api = helpers(state)
  if (!api.choose(api.choices().find(choice => choice.id === `open:${who}`))) {
    problems.push(`${quest.id}：在 ${where} 看不到 ${who}`)
    continue
  }
  const give = api.choose(api.choices().find(choice => /给东西/.test(choice.label)))
  if (!give) { problems.push(`${quest.id}：${who} 的菜单里没有「给东西」`); continue }
  const name = items[need]?.name ?? need
  const pick = api.choose(api.choices().find(choice => String(choice.label).includes(name)))
  if (!pick) {
    problems.push(`${quest.id}：手上拿着 ${name}，而给东西那一层里没有它`)
    continue
  }
  const facts = game.get(api.state).facts
  if (!facts.includes(`done(${quest.id})`)) {
    problems.push(`${quest.id}：把 ${name} 交给 ${who} 之后，done(${quest.id}) 没有落`)
    continue
  }
  completed++

  // 回声：办完之后去找那个人
  const echo = rules.find(rule => rule.id === `quest_story_${String(quest.id).replace('quest:', '')}_echo`)
  if (!echo) { problems.push(`${quest.id}：没有回声规则`); continue }
  const speaker = String(echo.who ?? '')
  const expected = (echo.then ?? []).map(effect => effect.text).filter(Boolean)[0]
  if (!expected) { problems.push(`${quest.id}：回声规则没有 text`); continue }
  // **回声可能排在新闻和招呼后面**：连打几次招呼，任一次里出现就算响。
  // 每次打招呼都从"走路"重新开始（teleport 会把菜单收起来），所以这几轮互不影响。
  let answer = null
  for (let attempt = 0; attempt < 8; attempt++) {
    const said = greetSomeone(api.state, speaker)
    if (said) answer = answer ? answer + String.fromCharCode(10) + said : said
    if (said && said.includes(expected)) break
  }
  if (!answer) { problems.push(`${quest.id}：办完之后找不到 ${speaker}，或者他不会说话`); continue }
  if (!answer.includes(expected)) {
    // **回声没轮到**：它和别的话同触发、条件条数一样多，而文件顺序在后面。
    // 这是排队，不是写错——所以只报，不判红。
    problems.push(`${quest.id}：跟 ${speaker} 打了八次招呼，那句回声没轮到——**回声被压住了**（前面的规则不让位，或者它的 when 不够具体）`)
    continue
  }
  echoed++
}

console.log(`支线能不能收场：${completed}/${(design.side_quests ?? []).length} 条走通`)
console.log(`办完之后回声会不会响：${echoed}/${(design.side_quests ?? []).length} 条走通`)
if (pending.length) {
  console.log('')
  console.log('回声没轮到（报告，不判红）：')
  for (const line of pending) console.log(`  · ${line}`)
}
if (problems.length) {
  console.log('\n问题：')
  for (const problem of problems) console.log(`  · ${problem}`)
  process.exitCode = 1
}
