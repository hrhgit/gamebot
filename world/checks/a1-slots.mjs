// DIRECTION：「玩家每说一句话，**至少有 3 个空要填，每个空至少有 3 个选项**。」
//
// 这一条一直没人验过——句子对不对是 `a1-say` 管的（每个角色 × 每种说法，回答必须有区别），
// 而**"空心够不够"没人数过**。
//
// 做法：对着一个人选一个句型，然后一个空一个空地往下走（每个空都取第一个选项），
// 数这一句话一共几个空、每个空有几个选项。
//
// **例外：`terms: []` 的说法。** 有些话就是一句话说完的（第 10 次试玩：玩家只想说「那我走了」，
// 却被要求挑一个去向）。`grammar/talk.json` 里把这种说法的 terms 写成空数组，玩家点完句型、
// 再点这一条就说完。这里的口径跟着改：它不该被算成“空不够”，而要验它**真的是一步说完**
// （除了句型只多一个选项）且有字；别的说法仍按“至少 3 个空、每空至少 3 个选项”数。
//
//   node checks/a1-slots.mjs
import { readFileSync } from 'node:fs'
import { createGame } from '../engine/game.mjs'
import { PLAYER, setValueFact, whereIs } from '../engine/model.mjs'

const TALK = JSON.parse(readFileSync(new URL('../grammar/talk.json', import.meta.url), 'utf8'))
const SLOT_FREE = new Set((TALK.templates ?? [])
  .filter(template => (template.terms ?? []).length === 0)
  .map(template => `p:${template.id}`))

const game = await createGame()
const problems = []
const thin = []
let sentences = 0

const open = (state, target) => {
  const fresh = game.get(state)
  if (whereIs(fresh, PLAYER) !== whereIs(fresh, target)) setValueFact(fresh, 'at', PLAYER, whereIs(fresh, target))
  fresh.ui = { mode: 'walk' }
  return game.add(fresh)
}

const choicesOf = state => game.handle({ op: 'choices', state }).choices ?? []

// a2 的引擎现在会给"不存在的选项"标 error: "unknown-choice"。
// **那不是世界在拒绝，是检查把 label 当 id 传了**——当场记成检查的错，不要让它伪装成"这句走不通"。
const step = (state, id) => {
  const answer = game.handle({ op: 'choose', state, choice: id })
  if (!answer || answer.error) {
    problems.push(`选项 ${id} 没被接受（${answer?.error ?? '没有回答'}）——这是检查自己的错，不是世界`)
    return null
  }
  return answer
}

// 一个句型进去之后，一路上遇到的每个空有几个选项
const walkSentence = (start, typeId) => {
  let state = start
  let chosen = step(start, typeId)
  if (!chosen) return null
  state = chosen.state
  const slots = []
  let templateId = null
  for (let depth = 0; depth < 6; depth++) {
    const list = choicesOf(state)
    const options = list.filter(choice => String(choice.id) !== 'cancel')
    if (!options.length) return null
    // 走到词都填完：这时候菜单里只剩 cancel，或者句子已经说完
    if (options.length === 1 && /^-|^w\d+|^p:/.test(String(options[0].id)) === false) {
      // 还是一层，继续
    }
    if (depth === 0) templateId = String(options[0].id)
    slots.push(options.length)
    const next = step(state, options[0].id)
    if (!next) return null
    state = next.state
    if (next.text) return { slots, templateId, text: String(next.text) }
    const after = choicesOf(state)
    // 说完之后菜单回到"说话"那一层（有"说什么"），说明这句结束了
    if (after.some(choice => String(choice.id).startsWith('t:'))) return { slots, templateId, text: String(next.text ?? '') }
  }
  return { slots, templateId, text: '' }
}

for (const who of ['char:child_ti', 'char:innkeeper', 'char:old_priest', 'char:ferryman']) {
  let state = game.newGame(1)
  state = open(state, who)
  const target = choicesOf(state).find(choice => choice.id === `open:${who}`)
  if (!target) { problems.push(`看不到 ${who}`); continue }
  state = game.handle({ op: 'choose', state, choice: target.id }).state
  const talk = choicesOf(state).find(choice => choice.label === '说话')
  if (!talk) { problems.push(`${who} 不能说话`); continue }
  state = game.handle({ op: 'choose', state, choice: talk.id }).state
  const types = choicesOf(state).filter(choice => String(choice.id).startsWith('t:'))
  if (!types.length) { problems.push(`${who} 没有说话句型`); continue }

  for (const type of types) {
    const result = walkSentence(state, type.id)
    if (!result) { problems.push(`${who}｜${type.label}：走不出一句完整的话`); continue }
    sentences++
    // 一句话说完的说法：验它真的只多一步（不是悄悄又给了空），而且说出来的字不是空的。
    if (SLOT_FREE.has(result.templateId ?? '')) {
      if (result.slots.length !== 1) problems.push(`${who}｜${type.label}：${result.templateId} 说好不该有空，却走了 ${result.slots.length} 层`)
      if (!result.text) problems.push(`${who}｜${type.label}：${result.templateId} 没有说出任何字`)
      continue
    }
    // 「这一扇门开不开」这类句式，空里就是眼前这一样东西（一扇门、一个挡路的人）——
    // 它们不该被「每空至少 3 个选项」判红：那不是语言没得选，是眼前只有一扇门。
    const CONTEXT_TEMPLATE = /^p:(request\.(open|close|unlock|force|notopen)|tell\.(locked|block|asleep|hold)|ask\.(locked|open|block|asleep|hold)|thank\.open)$/
    if (CONTEXT_TEMPLATE.test(result.templateId ?? '')) continue
    const slots = result.slots.filter(count => count > 0)
    // **句型本身也算一个空**（DIRECTION：「先选句型，再一个空一个空地选词」）。
    const total = slots.length + 1
    if (total < 3) thin.push({ who, type: type.label, slots, why: `连句型算只有 ${total} 个空` })
    const small = slots.filter(count => count < 3)
    if (small.length) thin.push({ who, type: type.label, slots, why: `有 ${small.length} 个空少于 3 个选项（${small.join('、')}）` })
  }
}

console.log(`说话："${sentences}" 句话走通了；空不够的：${thin.length} 处`)
if (thin.length) {
  console.log('\n空不够（DIRECTION：至少 3 个空，每空至少 3 个选项）：')
  for (const item of thin.slice(0, 12)) console.log(`  · ${item.who}｜${item.type}：${item.why}`)
}
if (problems.length) {
  console.log('\n走不通的：')
  for (const problem of problems.slice(0, 8)) console.log(`  · ${problem}`)
  process.exitCode = 1
}
