// a2 自己的检查：不启动子进程，直接在同一个进程里跑引擎，把基础检查（base.mjs）里
// “能重放”“说话时的空和选项”“不同的话有不同的回答”三项的逻辑照做一遍，再加上回答的形状。
//
// 为什么要另写一份：基础检查在沙箱里会 spawn 子进程，本机跑不了；这里 import 引擎直接驱动，
// 改完引擎先在本地过一遍，再看运行环境写进 records/checks.md 的结果。
//
// 退出码 0 表示没问题。

// 这条检查自己挂掉（变量名、空引用、逻辑错）的时候要说清楚：**是脚本坏了，不是世界坏了。**
// 退出码：0 = 都过了，1 = 世界坏了，2 = 检查自己坏了。
process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  console.log(String(error?.stack ?? '').split('\n').slice(0, 4).join('\n'))
  process.exit(2)
})
process.on('unhandledRejection', error => {
  console.log('这条检查自己坏了（不是世界坏了）：' + (error?.message ?? error))
  process.exit(2)
})

import { isDeepStrictEqual } from 'node:util'
import { createGame } from '../engine/game.mjs'
import { choose, compileRules, indexFacts } from '../engine/rules.mjs'
import { addFact, setValueFact, whereIs } from '../engine/model.mjs'

const problems = []
const warnings = []
// 每条检查“看了多少东西”：打印出来，人一眼能看出它有没有真的跑到。
const coverage = {}
const problem = (where, text) => problems.push(`${where}：${text}`)
const MAX_SLOTS = 4
const BUDGET = 4000

let used = 0
const choicesOf = (game, state) => game.handle({ op: 'choices', state })
const chooseOf = (game, state, choice) => {
  if (++used > BUDGET) throw new Error('选择次数用完了')
  return game.handle({ op: 'choose', state, choice })
}
const words = answer => answer.choices.filter(choice => choice.kind !== 'cancel')

// 选一项时**先按 id，再按动作名，最后才按标签**。
// 标签是给人改的（改文案就会动它），按标签找的后果是“改文案的人替检查背锅”，
// 而且报出来的错常落到下游（a3 改了「跟门房说一声」，基础检查报到塞维尔头上）。
const resolveChoice = (choices, wanted) => {
  const key = String(wanted)
  return choices.find(item => String(item.id) === key)
    ?? choices.find(item => String(item.action) === key)
    ?? choices.find(item => String(item.label) === key)
}
function checkShapes(answer, where) {
  if (!answer || typeof answer !== 'object') return problem(where, '回答不是对象')
  if ('error' in answer) return problem(where, `回答是错误：${answer.error}`)
  if (answer.mode !== undefined) {
    if (!['walk', 'menu', 'talk'].includes(answer.mode)) problem(where, `mode 不对：${answer.mode}`)
    if (new Set(answer.choices.map(choice => choice.id)).size !== answer.choices.length) problem(where, '选项 id 重复')
    if (answer.mode === 'talk' && !answer.slot) problem(where, 'talk 缺 slot')
  }
  if ('said' in answer || 'replies' in answer) {
    if (typeof answer.said !== 'string') problem(where, `said 不是字符串：${JSON.stringify(answer.said)}`)
    if (!Array.isArray(answer.replies)) problem(where, 'replies 不是数组')
    for (const reply of answer.replies ?? []) {
      if (typeof reply?.by !== 'string' || typeof reply?.sentence !== 'string') problem(where, `replies 里有一项不成样子：${JSON.stringify(reply)}`)
    }
  }
}

// ---- 能重放 ----

function replay(gameA, gameB, seed) {
  let x = gameA.newGame(seed)
  let y = gameB.newGame(seed)
  let random = seed >>> 0
  for (let i = 1; i <= 41; i++) {
    const left = choicesOf(gameA, x)
    const right = choicesOf(gameB, y)
    if (!isDeepStrictEqual(left, right)) { problem('replay', `第 ${i} 步的 choices 不同`); return }
    const options = words(left)
    if (i === 41 || !options.length) return
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const choice = options[Math.floor((random / 2 ** 32) * options.length)].id
    const first = chooseOf(gameA, x, choice)
    const second = chooseOf(gameB, y, choice)
    for (const field of ['text', 'said', 'replies', 'step']) {
      if (!isDeepStrictEqual(first[field], second[field])) problem('replay', `第 ${i} 步的 ${field} 不同`)
    }
    x = first.state
    y = second.state
  }
}

// ---- 说话 ----

function fill(game, state, first, slots) {
  let answer = choicesOf(game, state)
  while (answer.mode === 'talk') {
    const options = words(answer)
    if (!options.length) throw new Error(`第 ${answer.slot.index + 1} 个空没有词可选`)
    const choice = first ?? options[0].id
    first = undefined
    slots.push({ state, options, slot: answer.slot })
    const result = chooseOf(game, state, choice)
    checkShapes(result, 'choose')
    if (result.said !== undefined) return result
    state = result.state
    const next = choicesOf(game, state)
    if (next.mode !== 'talk' || next.slot.index <= answer.slot.index) throw new Error('选词结束时缺少 said 和 replies')
    answer = next
  }
  throw new Error('说话状态已改变')
}

function sampleTalk(game, state, entry, slots) {
  const baseline = fill(game, state, undefined, slots)
  for (const [i, slot] of slots.entries()) {
    if (slot.options.length < 3) problem('talk_slots', `入口 ${entry} 第 ${i + 1} 个空（${slot.slot.name}）只有 ${slot.options.length} 个词`)
  }
  if (slots.length < 3) problem('talk_slots', `入口 ${entry} 一句话只填了 ${slots.length} 个空`)
  for (const [i, slot] of slots.entries()) {
    const variants = [baseline]
    for (const option of slot.options.slice(1, 5)) {
      const alternate = fill(game, slot.state, option.id, [])
      for (const earlier of variants) {
        if (earlier.said !== alternate.said && isDeepStrictEqual(earlier.replies, alternate.replies)) {
          const replies = earlier.replies.map(reply => `${reply.by}：${reply.sentence}`).join('；') || '（无人回答）'
          problem('talk_replies', `入口 ${entry} 第 ${i + 1} 个空：「${earlier.said}」和「${alternate.said}」的回答相同：${replies}`)
        }
      }
      variants.push(alternate)
    }
  }
}

function talk(game) {
  const root = game.newGame(1)
  const queue = [{ state: root }]
  let found = 0
  for (let i = 0; i < queue.length && found < 5; i++) {
    const item = queue[i]
    const state = item.choice === undefined ? item.state : chooseOf(game, item.state, item.choice).state
    const answer = choicesOf(game, state)
    checkShapes(answer, 'choices')
    if (answer.mode === 'talk') {
      const slots = []
      try { sampleTalk(game, state, ++found, slots) } catch (error) { problem('talk_slots', `入口 ${found}：${error.message}`) }
      continue
    }
    for (const choice of words(answer)) {
      if (queue.length > BUDGET * 0.8) break
      queue.push({ state, choice: choice.id })
    }
  }
  if (!found) problem('talk_slots', '从开局出发没找到能说话的人')
  return found
}

// ---- 网页用的那份打包 ----

async function webBundle() {
  try {
    // 先重新打包，免得检查用上一版的数据（a3 改完世界不一定记得重打包）。
    const { buildBundle } = await import('../build/bundle.mjs')
    await buildBundle()
    const { parts } = await import('../web/world-data.js')
    const { Game } = await import('../engine/game.mjs')
    const game = new Game(parts)
    await game.useExternalTalk()
    let state = game.newGame(1)
    for (let i = 0; i < 12; i++) {
      const answer = game.handle({ op: 'choices', state })
      const options = words(answer)
      if (!options.length) break
      const result = game.handle({ op: 'choose', state, choice: options[0].id })
      if (result.error) return problem('web', `网页打包后的引擎出错：${result.error}`)
      state = result.state
    }
    return 'ok'
  } catch (error) {
    problem('web', `web/world-data.js 不能用（改完世界要 node build/bundle.mjs）：${error.message}`)
  }
}

// ---- 规则 ----

function rules(game) {
  const listed = game.handle({ op: 'rules' }).rules
  let bad = 0
  for (const rule of listed) if (rule.problems.length) { problem('rules', `${rule.id}：${rule.problems.join('；')}`); bad += 1 }
  // 定时检查会正好撞上 `content/build.mjs` 写文件的那几毫秒——那时世界只写了一半。
  // 所以报规则错的时候顺手给一句：先确认不是“正在写”，再去看规则。
  if (bad) {
    console.log('· 如果这些错刚好出现在重跑 content/build.mjs 的那几秒里，先等它写完再看一遍——世界可能只写了一半（今天已经中过两次）。')
  }
  return listed.length
}

// ---- 规则里的 do：参数可以是特殊词（player）也可以是东西 ----

function specialTermInDo(game) {
  const { holderOf } = { holderOf: null }
  const state = game.get(game.handle({ op: 'new', seed: 1 }).state)
  const item = game.world.items.find(thing => thing.traits?.includes('portable'))?.id
  if (!item) return
  const ctx = { lines: [], replies: [], remember: () => {}, listeners: new Set() }
  const giver = 'char:child_ti'
  game.takeEffect(state, { kind: 'do', event: `${giver}: give(to=player, thing=${item})` }, giver, ctx)
  const holder = state.facts.find(fact => fact.startsWith(`holder(${item}, `))
  if (!holder) problem('do', `规则里 ${giver}: give(to=player, thing=${item}) 没有生效`)
  else if (holder !== `holder(${item}, player)`) problem('do', `规则里 give(to=player) 交出去的东西落在了「${holder}」手里`)
}

// ---- 旧状态不会被后来的选择改掉（快照必须是快照） ----

function oldStatesStayPut(game) {
  // 引擎现在手写复制状态（比 structuredClone 快三倍），这里盯住它：走一步之后，
  // 上一步的状态必须一个字都没变。变了就是浅拷贝漏了一处，旧状态会跟着新状态一起漂。
  let state = game.handle({ op: 'new', seed: 1 }).state
  const before = JSON.stringify(game.get(state))
  for (let round = 0; round < 12; round++) {
    const answer = game.handle({ op: 'choices', state })
    const choice = answer.choices.find(item => item.kind === 'move') ?? answer.choices[0]
    if (!choice) break
    const snapshot = JSON.stringify(game.get(state))
    const next = game.handle({ op: 'choose', state, choice: choice.id })
    if (next.error) { problem('快照', `第 ${round + 1} 步选择出错：${next.error}`); break }
    if (JSON.stringify(game.get(state)) !== snapshot) {
      problem('快照', `第 ${round + 1} 步之后，上一步的状态被改了（旧状态不再可用，重放会错）`)
      break
    }
    state = next.state
  }
  if (JSON.stringify(game.get(state)) === before && state === 's0') problem('快照', '一步都没走成')
}

// ---- 规则匹配：传不传事实索引，结果必须一样 ----

function ruleMatchingWithAndWithoutIndex(game) {
  // 自定义谓词（ending(...)、left_on_the_altar(...) 这种语法里没有的）最容易在这里翻车：
  // 条件里的谓词名拿去索引里查，不传索引时如果不退回“扫全表”，条件就静默地一律不成立。
  const state = game.get(game.handle({ op: 'new', seed: 1 }).state)
  addFact(state, 'left_on_the_altar(item:coin)')
  const probe = [{
    id: 'a2_probe_custom_predicate',
    who: 'trait:person',
    when: { heard: '{greet: $what}' },
    if: [{ fact: 'left_on_the_altar(item:coin)' }],
    then: [{ say: '{tell: at($self, loc:bridge_mid)}' }],
  }]
  const { rules } = compileRules(probe, game.world.grammar)
  const world = {
    traits: { 'char:child_ti': ['person'] },
    facts: state.facts,
    numbers: state.numbers,
    memory: state.memory,
  }
  const trigger = { kind: 'heard', by: 'player', line: '{greet: at(player, loc:bridge_mid)}' }
  const indexed = choose(rules, 'char:child_ti', trigger, world, game.world.grammar, indexFacts(state.facts, game.world.grammar))
  const plain = choose(rules, 'char:child_ti', trigger, world, game.world.grammar)
  if (!indexed) problem('规则', '传了事实索引，自定义谓词的条件也匹配不上')
  if (!plain) problem('规则', '不传事实索引就匹配不上自定义谓词——检查工具看到的世界和玩家看到的不一样')
  if (indexed && plain && indexed.id !== plain.id) problem('规则', `传不传索引选中的规则不一样：${indexed.id} / ${plain.id}`)
}

// ---- 叙述里的人称：主语是说话人本人的时候，谁都该说“我” ----

function tellPerson(game) {
  const render = game.render
  const say = (line, speaker, listener) => {
    const sentence = render.readLine(line, { speaker, listener })
    return sentence ? render.sentenceText(sentence, speaker, listener) : ''
  }

  // 角色说自己的事：引号里应该是“我”，不是他的名字。
  const aboutSelf = say('{tell: likes(char:smith, char:ferryman)}', 'char:smith', 'player')
  if (!aboutSelf.includes('我')) problem('人称', `角色说自己的事没有用“我”：${aboutSelf}`)
  if (aboutSelf.includes('阿尔玛喜欢')) problem('人称', `角色说自己的事念了自己的名字：${aboutSelf}`)

  // 玩家说自己的事：外面是“你跟X说…”，正文该是“你”。
  const playerTells = say('{tell: knows(player, secret:kings_sleep)}', 'player', 'char:queen')
  if (!playerTells.includes('你')) problem('人称', `玩家说自己的事没有用“你”：${playerTells}`)
  if (playerTells.includes('我知道')) problem('人称', `玩家说自己的事用了“我”：${playerTells}`)

  // 角色回答（answer）一直是对的，钉住它。
  const answers = say('{answer: not fears(char:smith, dread:son_unrecognized)}', 'char:smith', 'player')
  if (!answers.includes('我不怕')) problem('人称', `角色回答自己的事没有用“我不…”：${answers}`)
}

// ---- 说完一句话就回角色菜单（不要再停在句型列表上）----

function talkClosesAfterSaying(game) {
  let state = game.newGame(4)
  const opened = chooseOf(game, state, 'open:char:child_ti')
  if (opened.error) { problem('talk_close', `打不开小蒂：${opened.error}`); return }
  state = opened.state
  const say = choicesOf(game, state).choices.find(choice => choice.label === '说话')
  if (!say) { problem('talk_close', '小蒂的菜单里没有“说话”'); return }
  const entered = chooseOf(game, state, say.id)
  state = entered.state
  const said = fill(game, state, undefined, [])
  if (said.said === undefined) { problem('talk_close', '这句话没说完'); return }
  const after = choicesOf(game, said.state)
  if (after.mode !== 'menu') {
    problem('talk_close', `说完一句话之后没有回到角色菜单，模式是 ${after.mode}`)
    return
  }
  const labels = after.choices.map(choice => choice.label)
  for (const label of ['说话', '给东西', '打量']) {
    if (!labels.includes(label)) problem('talk_close', `说完之后少了「${label}」，实有：${labels.join('、')}`)
  }
  const cancel = after.choices[after.choices.length - 1]
  if (!cancel || cancel.kind !== 'cancel') { problem('talk_close', '说完之后菜单最后一项不是取消'); return }
  const back = chooseOf(game, said.state, cancel.id)
  const walk = choicesOf(game, back.state)
  if (walk.mode !== 'walk') problem('talk_close', `说完之后按一次取消还在 ${walk.mode} 里，要按两次才能走路`)
}

// ---- remembers：earlier 只算这一拍之前 ----

async function remembersEarlier() {
  const { Game } = await import('../engine/game.mjs')
  const { loadAll } = await import('../engine/load.mjs')
  const line = '{ask: knows(char:child_ti, secret:lake_bargain)}'
  // 一次问两次，返回两次之后的事实，两条规则各测各的（不然同分时只有一条能生效）。
  const askTwice = async extra => {
    const parts = await loadAll()
    parts.rules.push({ id: 'check_remembers', who: 'char:child_ti', when: { heard: line }, if: [extra], then: [{ now: 'remembered(char:child_ti)' }] })
    const local = await new Game(parts).useExternalTalk()
    let state = local.newGame(7)
    local.get(state).facts.push('knows(player, secret:lake_bargain)')
    const choices = () => local.handle({ op: 'choices', state })
    const pick = id => { state = local.handle({ op: 'choose', state, choice: id }).state }
    const ask = () => {
      pick('open:char:child_ti')
      pick(choices().choices.find(choice => choice.label === '说话').id)
      pick('t:ask')
      pick('p:ask.know')
      pick(choices().choices.find(choice => String(choice.id).endsWith('char:child_ti')).id)
      pick(choices().choices.find(choice => String(choice.id).includes('secret:lake_bargain')).id)
      for (let guard = 0; guard < 3 && choices().mode !== 'walk'; guard++) pick(choices().choices.at(-1).id)
    }
    ask()
    const first = local.get(state).facts.includes('remembered(char:child_ti)')
    ask()
    const second = local.get(state).facts.includes('remembered(char:child_ti)')
    return { first, second }
  }

  const plain = await askTwice({ remembers: line })
  if (!plain.first) problem('remembers', '不带 earlier：同一拍里刚说的话居然不算“记得”（老行为变了）')

  const early = await askTwice({ remembers: line, earlier: true })
  if (early.first) problem('remembers', 'earlier:true 把这一拍刚说的话也算成了“之前”')
  if (!early.second) problem('remembers', 'earlier:true 第二拍还没命中')
}

// ---- 玩家自己说的每一类句子都能正常渲染（不生 id、不露谓词、不空、不兜底）----

function everySentenceTypeRenders(game) {
  let state = game.newGame(5)
  const choicesOfLocal = local => game.handle({ op: 'choices', state: local })
  const pickOn = (local, id) => game.handle({ op: 'choose', state: local, choice: id })
  const opened = pickOn(state, 'open:char:child_ti')
  if (opened.error) { problem('句型', `打不开小蒂：${opened.error}`); return }
  state = opened.state
  const say = choicesOfLocal(state).choices.find(choice => choice.label === '说话')
  if (!say) { problem('句型', '小蒂的菜单里没有“说话”'); return }
  const entered = pickOn(state, say.id)
  if (entered.error) { problem('句型', `进不了说话：${entered.error}`); return }
  state = entered.state
  const types = choicesOfLocal(state).choices.filter(choice => String(choice.id).startsWith('t:'))
  coverage['句型'] = types.length
  if (types.length < 3) problem('句型', `说话的句型只有 ${types.length} 种`)
  for (const type of types) {
    let local = state
    let answer = null
    const first = pickOn(local, type.id)
    if (first.error) { problem('句型', `${type.label} 一选就错：${first.error}`); continue }
    local = first.state
    for (let slot = 0; slot < 6; slot++) {
      const list = choicesOfLocal(local)
      if (list.mode !== 'talk') break
      const target = list.choices.find(choice => choice.kind !== 'cancel')
      if (!target) break
      const step = pickOn(local, target.id)
      if (step.error) { problem('句型', `${type.label} 填到第 ${slot + 1} 个空出错：${step.error}`); break }
      local = step.state
      if (step.said !== undefined) { answer = step; break }
    }
    if (!answer) { problem('句型', `${type.label} 填了 6 个空还没说完`); continue }
    const text = String(answer.text ?? '')
    const line = text.split('\n')[0]
    if (!line) problem('句型', `${type.label} 说出口是空的`)
    if (/[a-z_]{2,}\(/.test(text)) problem('句型', `${type.label} 露了谓词：${line}`)
    if (/\$\w+|undefined|\[object/.test(text)) problem('句型', `${type.label} 没渲染好：${line}`)
    if (/那个地方|那样东西|那个了断/.test(text)) problem('句型', `${type.label} 用了兜底词：${line}`)
    // 说“一件做过的事”：正文已经是「你把…」，外层再拼一次「把」就成了「你把你把…」。
    if (/你把你把/.test(text)) problem('句型', `${type.label} 把一件事说了两遍「把」：${line}`)
    if (/(把[^。，]{0,8}给了[^。]{0,6})的事.*\1/.test(text)) problem('句型', `${type.label} 同一件事重复了：${line}`)
  }
}

// ---- 每个人自己知道的那几条 secret，在他的“问知不知道”候选里（先记成提醒）----

function ownSecretsAreAskable(game) {
  const baseFacts = game.get(game.newGame(1)).facts
  // 走一遍所有“知道点内情”的人：这条探针要能抓住任何一个被挤出池子的人。
  const people = game.world.people
    .filter(person => person.id !== 'player' && (person.traits ?? []).includes('person'))
    .filter(person => baseFacts.some(fact => fact.startsWith(`knows(${person.id}, secret:`)))
  if (!people.length) problem('ask 候选', '世界里没有一个“知道自己内情”的人——这条检查什么也没测到')
  coverage['问出内情'] = people.length
  for (const person of people) {
    const hisSecrets = baseFacts
      .filter(fact => fact.startsWith(`knows(${person.id}, secret:`))
      .map(fact => fact.slice(fact.indexOf('secret:'), -1))
    if (!hisSecrets.length) continue
    let state = game.newGame(1)
    game.rememberNames(game.get(state), hisSecrets.map(game.world.word).join('。'))
    setValueFact(game.get(state), 'at', 'player', person.at)
    state = game.add(game.get(state))
    const localChoices = () => game.handle({ op: 'choices', state })
    const step = id => { const answer = game.handle({ op: 'choose', state, choice: id }); if (answer.error) return null; state = answer.state; return answer }
    if (!step(`open:${person.id}`)) continue
    const say = localChoices().choices.find(choice => choice.label === '说话')
    if (!say) continue
    step(say.id)
    step('t:ask')
    // 一定要挑“问对方知道什么”那一句（p:ask.know）——`tell.know` 也在池子里，但它的词是给玩家说的。
    const know = localChoices().choices.find(choice => String(choice.id) === 'p:ask.know')
    if (!know) { problem('ask 候选', `${person.name} 面前问不到已听过的内情`); continue }
    step(know.id)
    const who = localChoices().choices.find(choice => String(choice.id).endsWith(person.id))
    if (who) step(who.id)
    const ids = localChoices().choices.map(choice => String(choice.id).replace(/^w\d+:/, ''))
    const missing = hisSecrets.filter(secret => !ids.includes(secret))
    if (missing.length) problem('ask 候选', `${game.world.name(person.id)} 自己知道的 ${missing.join('、')} 不在他的 ask 候选里（池子上限按顺序切，懂的进不来）`)
  }
}

// ---- 每个人“想要的那件东西”，在他的“问他想要什么”候选里吗 ----

function ownWantsAreAskable(game) {
  const baseFacts = game.get(game.newGame(1)).facts
  const people = game.world.people
    .filter(person => person.id !== 'player' && (person.traits ?? []).includes('person'))
    .filter(person => baseFacts.some(fact => fact.startsWith(`wants(${person.id}, item:`)))
  if (!people.length) problem('want 候选', '世界里没有一个“想要东西”的人——这条检查什么也没测到')
  coverage['问出想要的'] = people.length
  for (const person of people) {
    const wants = baseFacts.filter(fact => fact.startsWith(`wants(${person.id}, item:`))
      .map(fact => fact.slice(fact.indexOf('item:'), -1))
    let state = game.newGame(1)
    game.rememberNames(game.get(state), wants.map(game.world.name).join('。'))
    setValueFact(game.get(state), 'at', 'player', person.at)
    state = game.add(game.get(state))
    const localChoices = () => game.handle({ op: 'choices', state })
    const step = id => { const answer = game.handle({ op: 'choose', state, choice: id }); if (answer.error) return null; state = answer.state; return answer }
    if (!step(`open:${person.id}`)) continue
    const say = localChoices().choices.find(choice => choice.label === '说话')
    if (!say) continue
    step(say.id)
    step('t:ask')
    if (!step('p:ask.want')) continue
    const who = localChoices().choices.find(choice => String(choice.id).endsWith(person.id))
    if (who) step(who.id)
    const ids = localChoices().choices.map(choice => String(choice.id).replace(/^w\d+:/, ''))
    const missing = wants.filter(item => !ids.includes(item))
    if (missing.length) problem('want 候选', `${game.world.name(person.id)} 想要的 ${missing.join('、')} 不在他的候选里（池子按顺序切，想要的进不来）`)
  }
}

// ---- 每个人自己的怕，在他的“问他怕不怕”候选里吗 ----

function ownFearsAreAskable(game) {
  const baseFacts = game.get(game.newGame(1)).facts
  const people = game.world.people
    .filter(person => person.id !== 'player' && (person.traits ?? []).includes('person'))
    .filter(person => baseFacts.some(fact => fact.startsWith(`fears(${person.id}, dread:`)))
  if (!people.length) problem('fear 候选', '世界里没有一个“有怕的事”的人——这条检查什么也没测到')
  coverage['问出怕的'] = people.length
  for (const person of people) {
    const fears = baseFacts.filter(fact => fact.startsWith(`fears(${person.id}, dread:`))
      .map(fact => fact.slice(fact.indexOf('dread:'), -1))
    let state = game.newGame(1)
    game.rememberNames(game.get(state), fears.map(game.world.word).join('。'))
    setValueFact(game.get(state), 'at', 'player', person.at)
    state = game.add(game.get(state))
    const localChoices = () => game.handle({ op: 'choices', state })
    const step = id => { const answer = game.handle({ op: 'choose', state, choice: id }); if (answer.error) return null; state = answer.state; return answer }
    if (!step(`open:${person.id}`)) continue
    const say = localChoices().choices.find(choice => choice.label === '说话')
    if (!say) continue
    step(say.id)
    step('t:ask')
    if (!step('p:ask.fear') || !step(`w0:${person.id}`)) {
      problem('fear 候选', `${game.world.name(person.id)} 的开放恐惧问句选不到`)
      continue
    }
    const ids = localChoices().choices.map(choice => String(choice.id).replace(/^w\d+:/, ''))
    const missing = fears.filter(item => item !== 'dread:nothing_at_all' && !ids.includes(item))
    if (missing.length) problem('fear 候选', `${game.world.name(person.id)} 自己怕的 ${missing.join('、')} 不在他的候选里（确认式的问题问不出来）`)
    if (ids.includes('dread:nothing_at_all')) problem('fear 候选', `${game.world.name(person.id)} 把「什么都没有」列为害怕对象`)
    const open = step('w1:?')
    if (!open?.replies?.length) problem('fear 候选', `${game.world.name(person.id)} 的开放恐惧问句没有回复`)
  }
}

// ---- 同一个菜单里，两个选项不能落到同一个动作（那会让两个按钮说同一句话）----

function noDuplicateMenuActions(game) {
  let checked = 0
  for (const thing of game.world.things.values()) {
    const id = thing.id
    if (id === 'player' || !thing.at) continue
    const state = game.newGame(1)
    const current = game.get(state)
    setValueFact(current, 'at', 'player', thing.at)
    game.add(current)
    let entries = []
    try { entries = game.menuEntries(game.get(state), id) } catch { continue }
    const seen = new Map()
    for (const entry of entries) {
      if (!entry.does) continue
      const previous = seen.get(entry.does)
      if (previous) {
        problem('菜单', `${game.world.name(id)} 的菜单里「${previous}」和「${entry.label}」落到同一个动作 ${entry.does}——两个按钮会说同一句话`)
      } else seen.set(entry.does, entry.label)
    }
    checked += 1
  }
  coverage['菜单'] = checked
  if (!checked) problem('菜单', '一个能打开菜单的东西都没找到——这条检查什么也没测到')
}


// ---- 挂在“东西”上的 read 规则：读一遍，规则必须响 ----
// 一条写在物品上的规则（`who: item:X` + `saw: player: read(on=$self)`）如果引擎不把东西算作见证者，
// 它会永远不响——文件合法、解析成功、所有检查都过。这里每件这样的东西都真的读一遍。
function readableItemsAreWitnessed(game) {
  const rules = (game.rules ?? []).filter(rule => String(rule.who ?? '').startsWith('item:')
    && JSON.stringify(rule.when ?? {}).includes('read('))
  if (!rules.length) return
  let checked = 0
  let skipped = 0
  for (const rule of rules) {
    const item = String(rule.who)
    const thing = game.world.things.get(item)
    if (!thing) { problem('读物', `${item} 上挂着规则，可世界里没有这件东西`); continue }
    const expected = (rule.then ?? [])
      .filter(effect => effect.now && !String(effect.now).startsWith('not '))
      .map(effect => String(effect.now))
    if (!expected.length) continue
    // 有前提的规则不能这样硬读一遍就断言：它要等世界先走到那一步
    // （比如“总管已经承认过”“已经看过那一页”）。把这类规则算成红是**假红**，
    // 会让人去改一条没坏的规则——只验“除了手里拿着、人就站在这儿之外没有正面前提”的那些。
    const factsOf = condition => (condition?.fact ? [String(condition.fact)] : [])
    const preconditions = (rule.if ?? []).flatMap(condition => {
      if (condition.all) return condition.all.flatMap(factsOf)
      if (condition.any) return condition.any.flatMap(factsOf)
      return factsOf(condition)
    }).filter(fact => !/^not /.test(fact))
      .filter(fact => !/^(read|holder|at|been)\(/.test(fact))
    if (preconditions.length) { skipped += 1; continue }
    const state = game.newGame(1)
    const current = game.get(state)
    if (thing.at) setValueFact(current, 'at', item, thing.at)
    addFact(current, `holder(${item}, player)`)
    if (thing.at) setValueFact(current, 'at', 'player', thing.at)
    game.add(current)
    let current2 = state
    const open = () => game.handle({ op: 'choices', state: current2 })
    const pick = id => { const answer = game.handle({ op: 'choose', state: current2, choice: id }); if (answer.error) return null; current2 = answer.state; return answer }
    const openPlayer = open().choices.find(choice => String(choice.id) === 'open:player')
    if (!openPlayer) { problem('读物', `在 ${game.world.name(thing.at)} 打不开自己手上的东西`); continue }
    pick(openPlayer.id)
    const held = open().choices.find(choice => String(choice.id).includes(item))
    if (!held) { problem('读物', `手上拿着 ${game.world.name(item)}，可“你手上”里没有它`); continue }
    pick(held.id)
    const read = open().choices.find(choice => /读|看/.test(choice.label))
    if (!read) { problem('读物', `${game.world.name(item)} 上没有“读”这一项`); continue }
    pick(read.id)
    const facts = game.get(current2).facts
    const missing = expected.filter(fact => !facts.includes(fact))
    if (missing.length) {
      problem('读物', `读完 ${game.world.name(item)}，它身上的规则没响（少了 ${missing.join('、')}）——东西不是见证者`)
    }
    checked += 1
  }
  coverage['读物'] = checked
  if (skipped) coverage['读物有前提'] = skipped
}


// ---- 长局不会越玩越大（快照和记忆都得有天花板）----
// 主人要“第一次玩的人走很久”。所以要能回答：走很久之后，一局的状态会不会一直长？
// facts 有上限（世界的事实是有限集）、记忆每个人有上限（MEMORY_LIMIT）、
// 快照也只留最近 MAX_STATES 个。这里跑 1200 拍看它是不是平的。
function longGameStaysBounded(game) {
  let state = game.newGame(1)
  const memoryCount = snapshot => Object.values(snapshot.memory ?? {}).reduce((sum, list) => sum + (list?.length ?? 0), 0)
  const samples = []
  for (let step = 1; step <= 1200; step++) {
    const choices = game.handle({ op: 'choices', state }).choices
    const moves = choices.filter(choice => choice.kind === 'move')
    const pick = moves.length ? moves[(step * 5) % moves.length] : choices[0]
    const answer = game.handle({ op: 'choose', state, choice: pick.id })
    if (!answer || answer.error) { problem(`长局第 ${step} 拍出错：${answer?.error ?? '没有回答'}`); return }
    state = answer.state
    if (step % 400 === 0) {
      const snapshot = game.get(state)
      samples.push({ step, bytes: JSON.stringify(snapshot).length, facts: snapshot.facts.length, memory: memoryCount(snapshot) })
    }
  }
  coverage['长局抽样'] = samples.length
  const first = samples[0]
  const last = samples.at(-1)
  if (!first || !last) return
  // 事实是有限集：不该一路上涨。
  if (last.facts > first.facts + 40) problem('长局', `事实从 ${first.facts} 涨到 ${last.facts}——事实应该是有限集，不是流水账`)
  // 记忆每个人有上限：总量不该超过 人数 × MEMORY_LIMIT。
  const ceiling = (game.world.people?.length ?? 50) * 60
  if (last.memory > ceiling) problem('长局', `记忆涨到 ${last.memory} 条，超过上限 ${ceiling}——MEMORY_LIMIT 没挡住`)
  // 快照该趋于平稳：后半段不该比前半段再大一半。
  if (last.bytes > first.bytes * 1.5) problem('长局', `快照从 ${first.bytes} 字节涨到 ${last.bytes}——它没有趋于平稳`)
  console.log(`长局 1200 拍：快照 ${first.bytes} → ${last.bytes} 字节、事实 ${first.facts} → ${last.facts}、记忆 ${first.memory} → ${last.memory}`)
}


// ---- 地图请求说的是不是真话（协议见 records/base-checks.md 第 7 项）----
// 基础检查只看格式和方向一致性；“这张地图和世界对不对得上”没有别人看，所以在这里看。
// 一条谎话的例子：某个出口没列进去（玩家走得到、地图上没有），或者列了一条不存在的路。
function mapIsTruthful(game) {
  const map = game.handle({ op: 'map' })
  if (!map || map.error) { problem('map', 'map 请求没有回答或答错了：' + (map?.error ?? '空')); return }
  const ids = new Set(map.places.map(place => place.id))
  if (!ids.has(map.start)) problem('map', `start ${map.start} 不在地图上`)
  const real = new Set(game.world.places.map(place => place.id))
  const missing = [...real].filter(id => !ids.has(id))
  const extra = [...ids].filter(id => !real.has(id))
  if (missing.length) problem('map', `地图上少了 ${missing.length} 个地方（${missing.slice(0, 3).join('、')}）`)
  if (extra.length) problem('map', `地图上多了 ${extra.length} 个不存在的地方（${extra.slice(0, 3).join('、')}）`)
  for (const place of map.places) if (!place.area) problem('map', `${place.id} 没有区（area）`)
  for (const way of map.ways) {
    if (!ids.has(way.from) || !ids.has(way.to)) problem('map', `一条路的两头不在地图上：${way.from} → ${way.to}`)
    if (!way.dir) problem('map', `${way.from} → ${way.to} 没有方向`)
    if (!['walk', 'action'].includes(way.how)) problem('map', `${way.from} → ${way.to} 的 how 是 ${way.how}`)
  }
  // 世界的每一条出口都得在地图上
  const walkWays = new Set(map.ways.filter(way => way.how === 'walk').map(way => `${way.from}|${way.to}|${way.dir}`))
  for (const place of game.world.places) {
    for (const [dir, raw] of Object.entries(place.exits ?? {})) {
      const to = typeof raw === 'string' ? raw : raw?.to
      if (!to || !real.has(to)) continue
      if (!walkWays.has(`${place.id}|${to}|${dir}`)) problem('map', `世界里有出口 ${place.id} 往${dir}→${to}，地图上没有`)
    }
  }
  // 靠动作过去的路也得在（翻墙那种）
  const actionWays = new Set(map.ways.filter(way => way.how === 'action').map(way => `${way.from}|${way.to}`))
  for (const [name, action] of Object.entries(game.world.behaviors.actions ?? {})) {
    const targets = new Set()
    for (const plan of Object.values(action?.outcomes ?? {})) {
      for (const change of plan?.changes ?? []) if (typeof change?.move === 'string' && real.has(change.move)) targets.add(change.move)
    }
    if (!targets.size) continue
    for (const place of game.world.places) {
      const hasAction = (place.traits ?? []).some(trait => (game.world.behaviors.traits?.[trait]?.menu ?? []).some(entry => entry.does === name))
      if (!hasAction) continue
      for (const to of targets) if (!actionWays.has(`${place.id}|${to}`)) problem('map', `${place.id} 能做「${name}」把自己挪到 ${to}，地图上没有这条路`)
    }
  }
  coverage['地图'] = map.ways.length
}


// ---- 玩家什么都不做，世界自己也会发生（新 DIRECTION 要的那一条）----
// “不再把玩家拉回主线，让主线的故事自己在发生：不等玩家，人们在议论，消息在变。”
// 那就得能回答一个问题：站在岔口什么都不做，120 拍之后，世界有没有变？
// 这里比的是事实的增减、人的走动和主线的阶段——不看文字（文字是 a1-text 的事）。
function worldHappensOnItsOwn(game) {
  let state = game.newGame(1)
  const before = new Set(game.get(state).facts)
  const stageBefore = game.get(state).stage
  const positionsBefore = new Map(game.world.people.map(person => [person.id, whereIs(game.get(state), person.id)]))
  for (let tick = 0; tick < 120; tick++) {
    const answer = game.handle({ op: 'choose', state, choice: 'wait' })
    if (!answer || answer.error) { problem('世界自己发生', `等待第 ${tick} 拍出错：${answer?.error ?? '没有回答'}`); return }
    state = answer.state
  }
  const after = new Set(game.get(state).facts)
  const added = [...after].filter(fact => !before.has(fact))
  const removed = [...before].filter(fact => !after.has(fact))
  const stageAfter = game.get(state).stage
  const moved = game.world.people.filter(person => whereIs(game.get(state), person.id) !== positionsBefore.get(person.id))
  coverage['等 120 拍'] = added.length + removed.length + moved.length
  if (!added.length && !removed.length) problem('世界自己发生', '玩家等着的时候，世界一条事实都没变——世界在等玩家动')
  if (!moved.length) problem('世界自己发生', '玩家等着的时候，没有一个人走动——世界是静止的布景')
  if (stageAfter === stageBefore) {
    console.log(`· 玩家等着的时候主线停在 ${stageBefore}——新 DIRECTION 要“主线自己往前走”，如果这是故意的就没问题`)
  }
  console.log(`等 120 拍：新事实 ${added.length}、消失 ${removed.length}、走动的人 ${moved.length}、主线 ${stageBefore} → ${stageAfter}`)
}


// ---- 读过一样东西，世界要记住（`read(player, item)`）----
// “读过了”是玩家身上的一种状态。没有它，“你后来再见他、他提起你读过”做不了——
// 当时不在场的人永远不知道。这里把每样写着字的都读一遍，看那个事实有没有落。
function readingLeavesATrace(game) {
  const items = [...game.world.things.values()].filter(thing =>
    thing.kind === 'item' && typeof thing.text === 'string' && thing.text.trim() && thing.at)
  let checked = 0
  let compared = 0
  for (const item of items.slice(0, 12)) {
    const state = game.newGame(1)
    const current = game.get(state)
    setValueFact(current, 'at', 'player', item.at)
    game.add(current)
    let live = state
    const choices = () => game.handle({ op: 'choices', state: live }).choices
    const pick = id => { const answer = game.handle({ op: 'choose', state: live, choice: id }); if (!answer || answer.error) return null; live = answer.state; return answer }
    const open = choices().find(choice => choice.id === `open:${item.id}`)
    if (!open) continue
    pick(open.id)
    const read = choices().find(choice => /读|字/.test(String(choice.label)))
    if (!read) { pick(choices().find(choice => choice.kind === 'cancel')?.id); continue }
    const look = choices().find(choice => choice.label === '打量')
    if (look && game.world.hasTrait(item.id, 'readable')) {
      compared += 1
      const looked = chooseOf(game, live, look.id)
      if (!looked?.state || looked.error || looked.text.includes(item.text) || game.get(looked.state).facts.includes(`read(player, ${item.id})`)) {
        problem('读与打量', `打量${game.world.name(item.id)}时读到了正文`)
      }
    }
    pick(read.id)
    checked += 1
    if (!game.get(live).facts.includes(`read(player, ${item.id})`)) {
      problem('读', `读了${game.world.name(item.id)}，世界没记住（少了 read(player, ${item.id})）——当时不在场的人永远不会知道`)
    }
  }
  coverage['读过的东西'] = checked
  coverage['区分阅读与打量的物品'] = compared
  if (!compared) problem('读与打量', '没有找到同时能读和能打量的物品')
}

// ---- 同一拍里，跟玩家说着话的人不能走开（review 第 20、111 行）----
// 洛可刚开口就说要走、老柯刚请你坐下就起身：那两句话玩家接不住。
// 判据：一个人在这一拍**真的说出一句话**，这一拍就不能再「走开了」；下一拍可以。
// 不靠碰运气：把 `step` 直接推到「他这一拍该挪窝」的每一个点，各等一拍；
//   说话与走开同拍 = 红（乙）；这些拍里他确实会走 = 走动没被挡死（甲）。
// 只有乙，一个把所有 NPC 冻住的世界也能过；只有甲，那个 bug 就还在。
function nobodyLeavesWhileTalking(game) {
  const spots = [
    { who: 'char:minstrel', at: 'loc:inn' },
    { who: 'char:old_soldier', at: 'loc:inn_back' },
  ]
  let spoken = 0
  let walked = 0
  for (const spot of spots) {
    const person = game.world.things.get(spot.who)
    const stops = person?.wander ?? []
    if (!person || !stops.length) continue
    const every = Number(person.wanderEvery ?? 6) || 6
    const name = person.name ?? game.world.name(spot.who)
    for (let k = 1; k <= stops.length * 2; k++) {
      const targetStep = k * every
      const live = game.get(game.newGame(1))
      setValueFact(live, 'at', 'player', spot.at)
      setValueFact(live, 'at', spot.who, spot.at)
      live.step = targetStep - 1
      const answer = game.handle({ op: 'choose', state: game.add(live), choice: 'wait' })
      if (!answer || answer.error) { problem('说走就', `step ${targetStep} 等待出错：${answer?.error ?? '没有回答'}`); continue }
      const text = String(answer.text ?? '')
      const line = `${name}：`
      const spoke = text.includes(line)
      const moved = new RegExp(`${name}(走开了|走了过来)`).test(text) ||
        !game.get(answer.state).facts.includes(`at(${spot.who}, ${spot.at})`)
      if (spoke) spoken += 1
      if (moved) walked += 1
      if (spoke && moved) {
        problem('说走就', `${name} 在 step ${targetStep} 这一拍说了话又走开——玩家接不住（${text.split('\n').filter(Boolean).filter(item => item.includes(name)).join(' / ').slice(0, 90)}）`)
      }
    }
  }
  coverage['说走就'] = spoken + walked
  if (!spoken) problem('说走就', '客栈里那两个人一句话都没说——这条检查没测到“说着话”的那一面')
  if (!walked) problem('说走就', '这些该走的拍里他们一步都没走——走动被挡死了')
}

// ---- 说完那句话人就走：菜单不能锁在一个不在场的人身上（b1 的真玩家走查撞到的软锁）----
// 作者在 `heard` 反应里把正在说话的人搬走（比如他答完就下湖），这一屏还挂着「说话 / 给东西 / 打量 / 取消」，
// 可房间出口不在这一层——玩家退不出去，scene/go/find 全报“他已离开当前场景”。
function speakingToSomeoneWhoLeavesHimself(game) {
  const live = game.get(game.newGame(3))
  const here = whereIs(live, 'player')
  if (whereIs(live, 'char:child_ti') !== here) {
    problem('说完话人走了', '开局小蒂不在岔口，这条测不了')
    return
  }
  game.openMenu(live, 'char:child_ti')
  if (!live.ui?.frames?.length || live.ui.mode === 'walk') {
    problem('说完话人走了', '打不开小蒂的对象菜单，这条测不了')
    return
  }
  // 模拟“她在 heard 反应里被搬走”：改她的 at，再让世界走一拍。
  setValueFact(live, 'at', 'char:child_ti', 'loc:lake_shingle')
  game.advance(live, { noClock: true })
  if (live.ui.mode !== 'walk' || live.ui.frames?.length) {
    problem('说完话人走了', '被谈话的人离开后菜单还挂在他身上——玩家会锁在这一屏，走不出去')
  }
  coverage['说完话人走了'] = 1
}

// ---- 同一个「往下看」三遍：desc → text → 兜底，不能三遍同一段（a3 的试玩 14）----
function lookingDownShowsThreeLayers(game) {
  const live = game.get(game.newGame(3))
  setValueFact(live, 'at', 'player', 'loc:square_well')
  const opened = game.handle({ op: 'choose', state: game.add(live), choice: 'open:item:village_well' })
  if (!opened || opened.error) {
    problem('往下看', `打不开村里的井：${opened?.error ?? '没有回答'}`)
    return
  }
  const choices = state => game.handle({ op: 'choices', state }).choices
  const down = state => choices(state).find(choice => /往下看/.test(choice.label))
  const first = down(opened.state)
  if (!first) {
    problem('往下看', '井的菜单里没有「往下看」')
    return
  }
  const one = game.handle({ op: 'choose', state: opened.state, choice: first.id })
  const two = game.handle({ op: 'choose', state: one.state, choice: down(one.state)?.id ?? first.id })
  const three = game.handle({ op: 'choose', state: two.state, choice: down(two.state)?.id ?? first.id })
  const text = answer => String(answer?.text ?? '').trim()
  if (text(one) === text(two)) problem('往下看', `第二次往下看还是同一段：「${text(one).slice(0, 30)}」`)
  if (text(two) === text(three)) problem('往下看', '第三次往下看还是同一句')
  coverage['往下看'] = 3
}

// ---- 空容器第二次“看里面”不能还是同一句（a3 的试玩 14：井桶连点两次，两次一字不差）----
function emptyContainerSaysSomethingNew(game) {
  const live = game.get(game.newGame(3))
  const bucket = game.world.things.get('item:well_bucket')
  if (!bucket) {
    problem('空容器', '找不到井桶，这条测不了')
    return
  }
  setValueFact(live, 'at', 'player', whereIs(live, 'item:well_bucket') ?? 'loc:square_well')
  const opened = game.handle({ op: 'choose', state: game.add(live), choice: 'open:item:well_bucket' })
  if (!opened || opened.error) {
    problem('空容器', `打不开井桶：${opened?.error ?? '没有回答'}`)
    return
  }
  const choices = () => game.handle({ op: 'choices', state: opened.state }).choices
  const look = () => choices().find(choice => /看里面/.test(choice.label))
  const first = look()
  if (!first) {
    problem('空容器', '井桶的菜单里没有「看里面」')
    return
  }
  const one = game.handle({ op: 'choose', state: opened.state, choice: first.id })
  const two = game.handle({ op: 'choose', state: one.state, choice: first.id })
  const text = answer => String(answer?.text ?? '').trim()
  if (text(one) && text(one) === text(two)) problem('空容器', `空容器第二次“看里面”还是同一句：「${text(one).slice(0, 30)}」`)
  coverage['空容器'] = 2
}

// ---- 看到第三、第四眼：兜底句不能每眼一模一样，但名字要留着（a1 的试玩 18）----
function lookingAgainDoesNotEchoItself(game) {
  const live = game.get(game.newGame(3))
  const who = game.world.things.get('char:child_ti')
  if (!who) {
    problem('再看一眼', '找不到小蒂，这条测不了')
    return
  }
  game.openMenu(live, 'char:child_ti')
  const choices = state => game.handle({ op: 'choices', state }).choices
  const look = state => choices(state).find(choice => choice.action === 'look')
  let state = game.add(live)
  const texts = []
  for (let i = 0; i < 4; i++) {
    const slot = look(state)
    if (!slot) {
      problem('再看一眼', '小蒂的菜单里没有「打量」')
      return
    }
    const answer = game.handle({ op: 'choose', state, choice: slot.id })
    state = answer.state
    texts.push(String(answer.text ?? '').trim())
  }
  const name = game.world.name('char:child_ti')
  const third = texts[2]
  const fourth = texts[3]
  if (third === fourth) problem('再看一眼', `第三眼和第四眼还是同一句：「${fourth.slice(0, 30)}」`)
  for (const [index, text] of [third, fourth].entries()) {
    if (!text.includes(name)) problem('再看一眼', `第 ${index + 3} 眼里没有她的名字：「${text.slice(0, 30)}」`)
  }
  coverage['再看一眼'] = 4
}

// ---- needs 不满足时的兜底句子不能念 id（b6 撞到「你手上没有item:tally_stone。」）----
// 玩家看不懂 id；这不是“文风”，是漏了 `world.name()`。这里直接调 humanNeed，几种形状各来一条。
function needFallbackNeverShowsIds(game) {
  const item = game.world.items.find(thing => String(thing.id).startsWith('item:'))
  const person = game.world.people[0]
  const place = game.world.places[0]
  if (!item || !person || !place) { problem('需要的兜底', '世界太小，找不到东西/人/地方来试'); return }
  const samples = [
    { fact: `holder(${item.id}, player)` },
    { fact: `holder(${item.id}, ${person.id})` },
    { fact: `at(player, ${place.id})` },
    { fact: `at(${item.id}, ${place.id})` },
    { fact: `locked(${item.id})` },
    'player 拿着 面包',
  ]
  let checked = 0
  for (const need of samples) {
    const text = game.humanNeed(need, {})
    if (!text) continue
    checked += 1
    if (/(?:item|char|loc):[a-z_0-9]+/.test(text)) problem('需要的兜底', `这句话把 id 念给玩家了：「${text}」`)
    if (String(text).length > 32) problem('需要的兜底', `这句兜底太长，不像人话：「${text}」`)
  }
  coverage['需要的兜底'] = checked
  if (checked < 4) problem('需要的兜底', `只测到 ${checked} 种需要——这条检查没走到东西`)
}

// ---- 玩家看到的字里不许出现内部 id（b6 撞到「你手上没有item:tally_stone。」的同族问题）----
// 走一圈，沿路打开人和东西的菜单、看/读一下，把每一段玩家能看到的字都扫一遍。
// 判据只有一条：`(item|char|loc|secret|fact|trait|story|ending):xxx` 不该出现在屏幕上。
function noInternalIdsOnScreen(game) {
  const ID = /(?:item|char|loc|secret|fact|trait|story|ending):[a-z0-9_]+/
  const seen = []
  const watch = text => { if (text && ID.test(String(text))) seen.push(String(text).slice(0, 120)) }
  let state = game.handle({ op: 'new', seed: 4 }).state
  const order = ['往北走', '往西走', '往西走', '往北走', '往南走', '往东走', '往东走', '往南走']
  let opened = 0
  for (let round = 0; round < 3; round++) {
    for (const label of order) {
      const choices = game.handle({ op: 'choices', state }).choices
      const move = choices.find(choice => String(choice.label) === label)
      if (!move) continue
      const walked = game.handle({ op: 'choose', state, choice: move.id })
      state = walked.state
      watch(walked.text)
      // 到了就打开这一格的人 / 东西，看一眼。
      const here = game.handle({ op: 'choices', state }).choices
        .filter(choice => String(choice.id).startsWith('open:')).slice(0, 3)
      for (const target of here) {
        const menu = game.handle({ op: 'choose', state, choice: target.id })
        state = menu.state
        watch(menu.text)
        const look = game.handle({ op: 'choices', state }).choices
          .find(choice => /打量|看看|读/.test(String(choice.label)))
        if (look) {
          const looked = game.handle({ op: 'choose', state, choice: look.id })
          state = looked.state
          watch(looked.text)
          opened += 1
        }
        const back = game.handle({ op: 'choices', state }).choices.find(choice => String(choice.label) === '取消')
        if (back) state = game.handle({ op: 'choose', state, choice: back.id }).state
      }
      // 屏幕上所有能按的字也要扫（标签里同样可能漏 id）。
      for (const choice of game.handle({ op: 'choices', state }).choices) watch(choice.label)
    }
  }
  coverage['屏幕上的 id'] = opened
  if (opened < 4) problem('屏幕上的 id', `只看了 ${opened} 处——这条检查没走到东西`)
  if (seen.length) problem('屏幕上的 id', `玩家看到了内部 id：${seen[0]}`)
}

// ---- 传错的选项 id 要能认出来（b6 两次、b2 一次把 label 当 id 传）----
// `a3-play` 收的是 id（`open:item:x` / `place:N`），传中文 label 进去，引擎回「这个选项现在没用了。」
// ——看起来像世界坏了。引擎现在给这种答案打 `error: 'unknown-choice'`，工具和检查就能分清
// “世界拒绝了我”和“我把参数传错了”。
function unknownChoicesSaySo(game) {
  const state = game.handle({ op: 'new', seed: 3 }).state
  const list = game.handle({ op: 'choices', state }).choices
  const real = list.find(choice => choice.label === '往北走')
  if (!real) { problem('传错的选项', '开局没有「往北走」'); return }
  const good = game.handle({ op: 'choose', state, choice: real.id })
  if (good.error) problem('传错的选项', `真 id 也被标成 ${good.error} 了——这个标记不能用`)
  const label = game.handle({ op: 'choose', state, choice: '往北走' })
  if (label.error !== 'unknown-choice') problem('传错的选项', `把 label 当 id 传，没被标出来（error=${label.error}）——工具会以为世界坏了`)
  coverage['传错的选项'] = 2
}

// ---- 走路那一步不许夹台词（review 第 2 轮：赶路时混进不在场的人的话 / 上一条的残留）----
// 判据（a3 定的）：移动反馈只该有这一格、这条路、这个世界——别人**说的字**留到下一拍，
// 旁白/动作（他抬头看了一眼）可以留下。走四十步，出现「某人的名字：「……」」就是红。
function movingDoesNotCarrySpeech(game) {
  let state = game.handle({ op: 'new', seed: 5 }).state
  const order = ['往北走', '往西走', '往西走', '往北走', '往南走', '往东走', '往东走', '往南走']
  // 在场的人对“你走进来”的招呼**可以**在到达那一拍（第 3 次试玩：把它压到下一拍，
  // 玩家会看到“我在看钥匙，铁匠突然跟我要打东西”）。其它台词仍然不许进走路那一步。
  const greetings = new Set()
  for (const person of game.world.people ?? []) if (person.greeting) greetings.add(`${person.name}：「${person.greeting}」`)
  let steps = 0
  const offenders = []
  for (let round = 0; round < 8; round++) {
    for (const label of order) {
      const choices = game.handle({ op: 'choices', state }).choices
      const move = choices.find(choice => String(choice.label) === label)
      if (!move) continue
      const answer = game.handle({ op: 'choose', state, choice: move.id })
      if (!answer || answer.error) { problem('走路夹台词', `第 ${steps + 1} 步出错：${answer?.error ?? '没有回答'}`); return }
      state = answer.state
      steps += 1
      for (const line of String(answer.text ?? '').split('\n')) {
        if (!/：「/.test(line)) continue
        if ([...greetings].some(greeting => line.includes(greeting))) continue
        offenders.push(line)
      }
    }
  }
  coverage['走路夹台词'] = steps
  if (steps < 20) problem('走路夹台词', `只走了 ${steps} 步——这条检查没走到东西`)
  if (offenders.length) {
    problem('走路夹台词', `走路那一步里出现了 ${offenders.length} 次台词（例：${offenders[0].slice(0, 50)}）——讲话该留到下一拍`)
  }
}

// ---- 重复观察不花时间（review 第 2 轮：「重复查看已读信息却消耗一小时」）----
// 判据：同一处、同一个观察动作，**世界没有为它变**（和玩家/这一处有关的事实、数字都没动），
// 第二遍就不该再吃掉一个时辰。第一遍必须照常走一拍——不然就是把观察变成了免费。
// ---- 付一枚就扣一枚（owner 报的「选一枚还是两枚，都只扣 1 枚」）----
// 挑东西那一步的标签必须是「一样」的量（铜币×1），而不是整叠（铜币×3）——
// 玩家看到 ×3 会以为要给三枚，实际只扣一枚，账单和字对不上。
// ---- 地方不会说话（b1 的东岸那条：`静湖·东岸：「他从对岸过来……」`）----
// 规则可以挂在地方上（`who: loc:…`），但那句话里的人不是地方。挂名字时只能挂人：
// 出现「<某个地方名>：「……」」就是引擎把地方当地主了。
function placesNeverSpeak(game) {
  const placeNames = new Set((game.world.places ?? []).map(place => String(place.name)))
  // 直接把玩家摆到东岸：b1 在 `loc:lake_east_shore` 上挂了一条“守湖人过河”的规则，
  // 不摆过去的话，这条检查走一年也碰不到“地方开口”。
  const snapshot = structuredClone(game.get(game.newGame(3)))
  snapshot.facts = snapshot.facts.filter(fact => !fact.startsWith('at(player, '))
  snapshot.facts.push('at(player, loc:lake_east_shore)')
  let state = game.add(snapshot)
  let heard = 0
  for (let i = 0; i < 4; i++) {
    const wait = game.handle({ op: 'choices', state }).choices.find(item => String(item.label) === '在这儿站一会儿')
    if (!wait) break
    const answer = game.handle({ op: 'choose', state, choice: wait.id })
    state = answer.state
    for (const line of String(answer.text ?? '').split('\n')) {
      const match = /^([^：\n]{1,14})：「/.exec(line)
      if (match && placeNames.has(match[1])) problem('地方不说话', `有个地方开口说话了：${line.slice(0, 40)}`)
    }
    if (/踩|过来|别自己下/.test(String(answer.text))) heard += 1
  }
  coverage['地方不说话'] = heard
  if (!heard) problem('地方不说话', '东岸站了四拍，守湖人一句都没开口——这条检查没碰到“地方开口”的场面')
}

// ---- 新闻别落在不相干的动作上（第 3 次试玩：连点两次打量旗杆，小蒂突然讲王上）----
// 一句话该在什么时候说，和它说什么一样重要。`tick` 上的话落在哪个动作上都算数——
// 那不是“自动推进”，是话自己找上门。这里用两条路把它钉住：
//   1. 打量旗杆（两次）**不许**冒出那条新闻；
//   2. 跟她打招呼**必须**能听到那条新闻（不然第一条就变成了“什么都不响”的假绿）。
// ---- 一句接一句的话，按顺序各说一次（2026-11-23，南门「站这儿听我说两句」）----
// 内容把"说第几句"交给状态（一次性锁），引擎不靠取模排话。这条守的是**顺序**和**不重不漏**：
// 站三拍，三句按 1→2→3 出现，而且第二遍不会把第一句再说一次。
// ---- 这一拍没人说话时，“站一会儿会看见什么”仍然要出现（我的填充句让位改动的护栏）----
// 南门那种“有人说话”的拍要清掉填充句；但**没人说话的拍**，地方自己写的 wait 文案必须还在，
// 否则这次改动会把所有地方的等待文案一起吃光。
function waitTextStillShowsUp(game) {
  const snapshot = structuredClone(game.get(game.newGame(3)))
  snapshot.facts = snapshot.facts.filter(fact => !fact.startsWith('at(player, '))
  snapshot.facts.push('at(player, loc:square_well)')
  let state = game.add(snapshot)
  const wait = game.handle({ op: 'choices', state }).choices.find(item => String(item.id) === 'wait')
  if (!wait) { problem('等待文案还在', '井台没有“等”的选项'); return }
  const answer = game.handle({ op: 'choose', state, choice: wait.id })
  coverage['等待文案还在'] = 1
  const text = String(answer.text)
  if (!/脚印|井台边/.test(text)) problem('等待文案还在', `井台等一拍，地方写的文案没出现：${text.split('\n').slice(0, 3).join(' / ')}`)
}
function sequentialSpeechKeepsOrder(game) {
  // 直接把玩家摆到南门（走过去要过桥、还要收过桥费，太脆），再连站三拍。
  const snapshot = structuredClone(game.get(game.newGame(3)))
  snapshot.facts = snapshot.facts.filter(fact => !fact.startsWith('at(player, '))
  snapshot.facts.push('at(player, loc:city_gate_south)')
  let state = game.add(snapshot)
  const list = () => game.handle({ op: 'choices', state }).choices
  const said = []
  for (let round = 0; round < 3; round++) {
    const wait = list().find(item => String(item.id) === 'wait')
    if (!wait) { problem('一句接一句', '南门没有“等”的选项'); return }
    const answer = game.handle({ op: 'choose', state, choice: wait.id })
    state = answer.state
    const text = String(answer.text)
    if (/打个比方/.test(text)) said.push(1)
    else if (/我在这儿坐了两年/.test(text)) said.push(2)
    else if (/就别只在门口站着/.test(text)) said.push(3)
  }
  coverage['一句接一句'] = said.length
  if (said.length !== 3) { problem('一句接一句', `站了三拍只说了 ${said.length} 句（${said.join('→') || '一句都没有'}）`); return }
  if (said.join(',') !== '1,2,3') problem('一句接一句', `三句的顺序是 ${said.join('→')}，不是 1→2→3`)
}
function newsDoesNotDropInOnOtherActions(game) {
  const list = () => game.handle({ op: 'choices', state }).choices
  const pick = label => resolveChoice(list(), label)
  const choose = label => {
    const choice = pick(label)
    if (!choice) return null
    const answer = game.handle({ op: 'choose', state, choice: choice.id })
    state = answer.state
    return answer
  }
  let state = game.handle({ op: 'new', seed: 3 }).state
  if (!choose('open:item:village_flagpole')) { problem('新闻别乱插', '旗杆打不开'); return }
  for (let round = 0; round < 2; round++) {
    const answer = choose('look')
    if (!answer) break
    if (/王上睡着了/.test(String(answer.text))) {
      problem('新闻别乱插', '打量旗杆的时候，小蒂把“王上睡着了”讲出来了——这句话不该落在这个动作上')
    }
  }
  choose('取消')
  if (!choose('open:char:child_ti')) { problem('新闻别乱插', '小蒂打不开'); return }
  if (!choose('说话')) { problem('新闻别乱插', '说不了话'); return }
  let answer = choose('打招呼')
  for (let round = 0; round < 5 && answer && answer.said === undefined; round++) {
    const next = list().find(item => String(item.label) !== '取消')
    if (!next) break
    const choice = next
    answer = game.handle({ op: 'choose', state, choice: choice.id })
    state = answer.state
  }
  coverage['新闻别乱插'] = 1
  if (!answer || !/王上睡着了/.test(String(answer.text))) {
    problem('新闻别乱插', '跟小蒂打了招呼，也没听到“王上睡着了”——两条路都不响了')
  }
}
function payingOneOfAStackTakesOne(game) {
  const strategy = game.world.behaviors.encounters?.['char:bridge_troll']?.[0]
  if (!strategy) { problem('付一枚', '找不到过桥费那条遭遇策略'); return }
  const state = game.get(game.newGame(3))
  const before = Number(state.numbers['held(item:coin, player)'] ?? 0)
  if (before < 2) { problem('付一枚', `开局只有 ${before} 枚铜币，测不出“整叠里拿一枚”`); return }
  game.executeAction(state, 'player', 'pay_toll', { target: 'char:bridge_troll', picked: 'item:coin', strategy })
  const after = Number(state.numbers['held(item:coin, player)'] ?? 0)
  if (before - after !== 1) problem('付一枚', `付一次扣了 ${before - after} 枚（${before} → ${after}），应该只扣一枚`)
  const label = String(game.giftLabel('item:coin'))
  if (!/×1$/.test(label)) problem('付一枚', `递给巨魔时显示「${label}」——整叠的数字会让人以为要全给`)
  coverage['付一枚'] = 1
}

// ---- 招呼迟到一拍，但不丢 ----
// 走路那一步如果就念招呼，玩家会把「到了 + 他说话 + 你回应」读成同一拍，所以招呼压到下一拍。
// **压可以，丢不行**：下一拍只要玩家动一下（哪怕只是站一会儿），在场的人必须开口。
// ---- 招呼跟你一起到（不压到下一拍）----
// 走路那一步别人**说的话**不进来，但**在场的人对“你走进来”的招呼**是这一格的动静，和到达同拍。
// 以前压到下一拍，玩家看到的是「我在看钥匙，铁匠突然跟我要打东西」（第 3 次试玩，真玩家报的）。
function greetingsArriveOneBeatLater(game) {
  let state = game.handle({ op: 'new', seed: 3 }).state
  const list = () => game.handle({ op: 'choices', state }).choices
  const walk = label => {
    const choice = resolveChoice(list(), label)
    if (!choice) return null
    const answer = game.handle({ op: 'choose', state, choice: choice.id })
    state = answer.state
    return answer
  }
  for (const step of ['往北走', '往西走']) if (!walk(step)) return
  const arrival = walk('往西走')
  if (!arrival) return
  const greeted = String(arrival.text).split('\n').some(line => /：.*「/.test(line))
  coverage['招呼跟你一起到'] = 1
  if (!greeted) {
    problem('招呼跟你一起到', '走进有人、又没见过的地方，到达那一拍没有人开口——招呼被压掉了')
  }
  // 下一拍不该再冒一遍同一句（那会让玩家以为他又说话了）。
  const wait = list().find(item => String(item.label) === '在这儿站一会儿')
  if (!wait) return
  const stepped = game.handle({ op: 'choose', state, choice: wait.id })
  state = stepped.state
  if (/：.*「/.test(String(stepped.text))) {
    problem('招呼跟你一起到', '招呼在到达那一拍说过一次，下一拍又说了一遍')
  }
}

function repeatingAnObservationIsFree(game) {
  let state = game.handle({ op: 'new', seed: 3 }).state
  const list = () => game.handle({ op: 'choices', state }).choices
  const step = () => game.get(state).step
  const pick = label => {
    const found = resolveChoice(list(), label)
    if (!found) { problem('重复观察', `菜单里没有「${label}」：${list().map(c => c.label).join(' / ')}`); return null }
    return found
  }
  const choose = label => {
    const choice = pick(label)
    if (!choice) return null
    const answer = game.handle({ op: 'choose', state, choice: choice.id })
    state = answer.state
    return answer
  }
  for (const direction of ['往北走', '往西走', '往西走']) if (!choose(direction)) return
  if (!choose('open:item:village_notice')) return
  const before = step()
  if (!choose('read')) return
  if (step() === before) problem('重复观察', '第一次读告示就没花时间——那观察变成免费的了')
  const readOnce = step()
  const reread = choose('read')
  if (!reread) return
  const notice = game.world.things.get('item:village_notice')
  if (!reread.text.includes(notice.text)) problem('重复观察', '第二次读告示没有显示告示原文')
  if (step() !== readOnce) problem('重复观察', '同一段字读第二遍又吃了一拍——review 第 2 轮点名的那件事')
  if (!choose('look')) return
  const looked = step()
  if (looked === readOnce) problem('重复观察', '第一次打量也没走一拍——第一次观察必须照常计时')
  if (!choose('look')) return
  if (step() !== looked) problem('重复观察', '同一处打量第二遍又走了一拍')
  // 内容自己写的看/翻（不是 look/read 那些观察动作）：**文字一模一样**才算重复。
  // 试玩里玩家连着点「看看下面」两遍、字完全相同，时辰却走了一小时，就是从这儿漏的。
  const probe = game.get(game.newGame(3))
  const firstRepeat = game.noteObservation(probe, 'look_under', 'item:stall_table', '底下那层是干的。')
  const secondRepeat = game.noteObservation(probe, 'look_under', 'item:stall_table', '底下那层是干的。')
  const thirdRepeat = game.noteObservation(probe, 'look_under', 'item:stall_table', '底下还有一张纸。')
  if (firstRepeat !== false) problem('重复观察', '第一次翻就当成重复了')
  if (secondRepeat !== true) problem('重复观察', '同样的字翻第二遍没被认成重复——这一遍会白吃一拍')
  if (thirdRepeat !== false) problem('重复观察', '翻出了新东西却被当成重复——那一眼就白看了')
  coverage['重复观察'] = 7
}

// ---- 取消不该说「你把手收了回来」（review 第 2 轮）----
// 「收回手」是给“正要递东西、又缩回来”写的；在“看完一样东西、退出菜单”里说它，
// 玩家会以为自己做了一个动作。取消也不该吃时间。
function cancellingSaysTheRightThing(game) {
  let state = game.handle({ op: 'new', seed: 3 }).state
  const list = () => game.handle({ op: 'choices', state }).choices
  const choose = label => {
    const choice = resolveChoice(list(), label)
    if (!choice) { problem('取消说了什么', `菜单里没有「${label}」`); return null }
    const answer = game.handle({ op: 'choose', state, choice: choice.id })
    state = answer.state
    return answer
  }
  if (!choose('open:char:child_ti')) return
  const stepBefore = game.get(state).step
  const menuCancel = choose('取消')
  if (!menuCancel) return
  const text = String(menuCancel.text ?? '')
  if (/把手收了回来/.test(text)) problem('取消说了什么', `退出人物菜单时说「${text}」——玩家没有伸手，会以为自己做了一个动作`)
  if (game.get(state).step !== stepBefore) problem('取消说了什么', '取消退出菜单也吃了时间')
  // 给东西那一层退出，才该是「收回手」。
  if (!choose('open:char:child_ti')) return
  if (!choose('给东西')) return
  const handCancel = choose('取消')
  if (!handCancel) return
  if (!/把手收了回来/.test(String(handCancel.text ?? ''))) {
    problem('取消说了什么', `从“给东西”那一层退出，该说收回手，实际是「${String(handCancel.text ?? '').slice(0, 40)}」`)
  }
  coverage['取消说了什么'] = 2
}

function adjacentBlockerKeepsEncounter(game) {
  const start = game.get(game.newGame(1))
  setValueFact(start, 'at', 'player', 'loc:pinewood_old')
  const approach = chooseOf(game, game.add(start), 'move:east')
  let state = approach.state
  let checked = 0
  const strategies = game.world.behaviors.encounters['char:grey_wolf']
  const label = action => strategies.find(strategy => strategy.does === action)?.label
  for (const action of ['stare_down', 'grapple']) {
    const choice = resolveChoice(choicesOf(game, state).choices, label(action))
    if (!choice) {
      problem('相邻遭遇', `挡路的灰狼没有给出 ${action}`)
      break
    }
    const before = structuredClone(game.get(state))
    before.dice = 1
    const attempt = chooseOf(game, game.add(before), choice.id)
    state = attempt.state
    checked++
    const menu = choicesOf(game, state)
    if (!attempt.text.includes('没成') || attempt.text.includes('灰狼走开了。') ||
        menu.mode !== 'menu' || !resolveChoice(menu.choices, label('grapple'))) {
      problem('相邻遭遇', `${action} 的失败档没有让玩家继续面对灰狼`)
    }
  }
  coverage['相邻遭遇失败'] = checked
  if (checked !== 2) return

  const retreat = resolveChoice(choicesOf(game, state).choices, label('back_away'))
  if (!retreat) { problem('灰狼撤退', '灰狼扑过来后没有撤退选项'); return }
  for (const [dice, result] of [[2, '成了'], [1, '勉强']]) {
    const before = structuredClone(game.get(state))
    before.dice = dice
    const escaped = chooseOf(game, game.add(before), retreat.id)
    const escapedState = game.get(escaped.state)
    if (!escaped.text.includes(result) || escaped.text.includes('灰狼走开了。') ||
        whereIs(escapedState, 'player') !== 'loc:pinewood_mouth' ||
        escapedState.facts.includes('wolf_charged(player)')) {
      problem('灰狼撤退', `${result}后应退回林口并结束本次扑击`)
      continue
    }

    const returned = chooseOf(game, escaped.state, 'move:south')
    const legacy = structuredClone(game.get(returned.state))
    addFact(legacy, 'wolf_charged(player)')
    for (const returnState of [returned.state, game.add(legacy)]) {
      const retry = chooseOf(game, returnState, 'move:east')
      const menu = choicesOf(game, retry.state)
      if (whereIs(game.get(retry.state), 'player') !== 'loc:pinewood_old' ||
          !resolveChoice(menu.choices, label('stare_down')) || resolveChoice(menu.choices, label('grapple'))) {
        problem('灰狼撤退', `${result}后折返应重新对峙，旧存档也应清掉上一次扑击`)
      }
    }
  }
}

// ---- 跑 ----

const gameA = await createGame()
const gameB = await createGame()
replay(gameA, gameB, 1)
ruleMatchingWithAndWithoutIndex(gameA)
tellPerson(gameA)
talkClosesAfterSaying(gameA)
await remembersEarlier()
everySentenceTypeRenders(gameA)
ownSecretsAreAskable(gameA)
ownWantsAreAskable(gameA)
ownFearsAreAskable(gameA)
readableItemsAreWitnessed(gameA)
longGameStaysBounded(gameA)
mapIsTruthful(gameA)
worldHappensOnItsOwn(gameA)
nobodyLeavesWhileTalking(gameA)
speakingToSomeoneWhoLeavesHimself(gameA)
emptyContainerSaysSomethingNew(gameA)
lookingDownShowsThreeLayers(gameA)
lookingAgainDoesNotEchoItself(gameA)
noInternalIdsOnScreen(gameA)
unknownChoicesSaySo(gameA)
needFallbackNeverShowsIds(gameA)
movingDoesNotCarrySpeech(gameA)
placesNeverSpeak(gameA)
waitTextStillShowsUp(gameA)
sequentialSpeechKeepsOrder(gameA)
newsDoesNotDropInOnOtherActions(gameA)
payingOneOfAStackTakesOne(gameA)
greetingsArriveOneBeatLater(gameA)
repeatingAnObservationIsFree(gameA)
adjacentBlockerKeepsEncounter(gameA)
cancellingSaysTheRightThing(gameA)
readingLeavesATrace(gameA)
noDuplicateMenuActions(gameA)
oldStatesStayPut(gameA)
specialTermInDo(gameA)
const entries = talk(gameA)
const ruleCount = rules(gameA)
const web = await webBundle()

const covered = Object.entries(coverage).map(([name, count]) => `${name} ${count}`).join('、')
console.log(`重放 41 步、说话入口 ${entries} 个、规则 ${ruleCount} 条、网页打包 ${web ?? '不可用'}；看过的：${covered}。`)
for (const text of warnings.slice(0, 20)) console.log(`· ${text}`)
for (const text of problems.slice(0, 40)) console.log(`- ${text}`)
if (problems.length > 40) console.log(`另有 ${problems.length - 40} 条`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0



















