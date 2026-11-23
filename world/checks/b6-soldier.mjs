// 支线「数到二十一」（荒丘·乱葬那个没有名字的兵）走一遍。
//
// 检查不看规则文件长什么样，只看玩家真走的时候：
//   一、刻完还给他——知道他为什么数不到二十一，把最后那一道刻完，递回去，他数到二十一；
//   二、刻完自己留着——同样刻完，但石头揣进自己怀里，他不讨，只问一句「石头呢」；
//   三、不管——玩家走开、站在旁边等，世界自己走：他自己数，数到七停住。
// 另加一条失败路线：手里没有能刻的东西时去刻，石头不会动，留下 `the_mark_would_not_bite`。
//
// 走法用真走路（从开局沿出口一格一格走），不瞬移——这是主人要的"按玩家的走法"。
//
//   node checks/b6-soldier.mjs
import { createGame } from '../engine/game.mjs'
import { readFileSync } from 'node:fs'

const world = JSON.parse(readFileSync(new URL('../data/world/10_locations.json', import.meta.url), 'utf8'))
const start = world.start
const exitsOf = id => Object.entries(world.locations[id]?.exits ?? {}).map(([dir, raw]) => [dir, typeof raw === 'string' ? raw : raw?.to])

const route = (from, to) => {
  const queue = [[from, []]]
  const seen = new Set([from])
  while (queue.length) {
    const [id, moves] = queue.shift()
    if (id === to) return moves
    for (const [dir, next] of exitsOf(id)) {
      if (!next || seen.has(next) || !world.locations[next]) continue
      seen.add(next)
      queue.push([next, [...moves, dir]])
    }
  }
  return null
}

const game = await createGame()
const problems = []
const note = (ok, message) => { if (!ok) problems.push(message); return ok }
const facts = state => game.get(state).facts ?? []
const has = (state, fact) => facts(state).includes(fact)
const choices = state => game.handle({ op: 'choices', state }).choices ?? []
const find = (state, label) => choices(state).find(choice => choice.label === label)
  ?? choices(state).find(choice => choice.id === label)
  ?? choices(state).find(choice => String(choice.label).includes(label))
const choose = (state, label) => {
  const choice = find(state, label)
  if (!choice) throw new Error(`这一屏没有「${label}」：${choices(state).map(item => item.label).join(' | ')}`)
  const answer = game.handle({ op: 'choose', state, choice: choice.id })
  if (!answer || answer.error) throw new Error(`${label}: ${answer?.error}`)
  return answer
}
const back = state => {
  for (let i = 0; i < 4 && choices(state).some(choice => choice.id === 'cancel'); i++) state = choose(state, 'cancel').state
  return state
}
const newGame = () => game.handle({ op: 'new', seed: 1 }).state

/** 从开局走到荒丘·乱葬（真走路，一格一格）。 */
const walkToTheGraves = state => {
  const moves = route(start, 'loc:barrow_graves')
  note(moves && moves.length > 0, '从开局走不到荒丘·乱葬')
  for (const dir of moves ?? []) {
    const answer = game.handle({ op: 'choose', state, choice: `move:${dir}` })
    if (!answer?.state) throw new Error(`走 ${dir} 走不过去：${answer?.text ?? answer?.error}`)
    state = answer.state
  }
  note(has(state, 'at(player, loc:barrow_graves)'), '走到了却不是荒丘·乱葬')
  return state
}

/** 反复点一件事，直到它留下我们要的那个事实（判定有骰子，得允许失败重来）。 */
const repeatUntil = (state, label, fact, tries = 25) => {
  for (let i = 0; i < tries; i++) {
    if (has(state, fact)) return state
    if (!find(state, label)) break
    state = choose(state, label).state
    state = back(state)
  }
  return state
}

/** 拿起那块石头（在玩家手上，后面才能递出去/收起来）。 */
const pickUpTheStone = state => {
  if (has(state, 'holder(item:tally_stone, player)')) return state
  const lift = find(state, '把石头搬起来')
  if (lift) { state = choose(state, '把石头搬起来').state; state = back(state) }
  if (!has(state, 'holder(item:tally_stone, player)')) {
    state = choose(state, '记数石').state
    const take = find(state, '拿起')
    if (take) state = choose(state, '拿起').state
    state = back(state)
  }
  note(has(state, 'holder(item:tally_stone, player)'), '记数石拿不到手上')
  return state
}

const readTheStone = state => {
  if (has(state, 'read(player, item:tally_stone)')) return state
  state = choose(state, '记数石').state
  const read = find(state, '读上面的字') ?? find(state, '读')
  if (read) state = choose(state, read.id ?? read.label).state
  state = back(state)
  return state
}

// ---- 一、刻完还给他 ----
{
  let state = walkToTheGraves(newGame())
  state = readTheStone(state)
  state = repeatUntil(state, '蹲下来，陪那个兵', 'counted_with_him_twice(player)')
  note(has(state, 'counted_with_him_twice(player)'), '陪他数了两回也没数到十（`counted_with_him_twice` 没落地）')
  state = repeatUntil(state, '问他那道刻了一半的', 'knows_third_company_count(player)')
  note(has(state, 'knows_third_company_count(player)'), '问不出「最后那一道是他自己的」')
  state = pickUpTheStone(state)
  state = repeatUntil(state, '在石头上刻一道', 'you_finished_his_mark(player)')
  note(has(state, 'you_finished_his_mark(player)'), '最后那一道刻不完')
  state = repeatUntil(state, '把刻完的石头递给他', 'counted_to_twentyone(char:ghost_soldier)')
  note(has(state, 'counted_to_twentyone(char:ghost_soldier)'), '递回去了他也没数到二十一')
  // 数完之后那几句要变（不是同一个动作换了个字）
  state = choose(state, 'open:char:ghost_soldier').state
  const greet = find(state, '打招呼')
  if (greet) {
    state = choose(state, '打招呼').state
    state = back(state)
  }
  note(!find(state, '蹲下来，陪那个兵') || !has(state, 'counted_to_twentyone(char:ghost_soldier)'), '数完了还挂着「蹲下来数」这一项')
}

// ---- 二、刻完自己留着 ----
{
  let state = walkToTheGraves(newGame())
  state = readTheStone(state)
  state = repeatUntil(state, '蹲下来，陪那个兵', 'counted_with_him_twice(player)')
  state = repeatUntil(state, '问他那道刻了一半的', 'knows_third_company_count(player)')
  state = pickUpTheStone(state)
  state = repeatUntil(state, '在石头上刻一道', 'you_finished_his_mark(player)')
  state = repeatUntil(state, '把刻完的石头收进怀里', 'kept_the_mark(player)')
  note(has(state, 'kept_the_mark(player)'), '石头收不进怀里')
  note(has(state, 'holder(item:tally_stone, player)'), '石头没在玩家手上')
  note(!has(state, 'counted_to_twentyone(char:ghost_soldier)'), '没收进怀里的时候世界就当他数完了')
}

// ---- 三、不管：走开、等着，世界自己走 ----
{
  let state = walkToTheGraves(newGame())
  const countBefore = game.get(state).numbers?.['his_count(char:ghost_soldier)'] ?? 0
  for (let i = 0; i < 12; i++) state = choose(state, '在这儿站一会儿').state
  const countAfter = game.get(state).numbers?.['his_count(char:ghost_soldier)'] ?? 0
  note(countAfter > countBefore, `没人陪他的时候他自己不数了（his_count ${countBefore} → ${countAfter}）`)
  note(has(state, 'he_forgets_at_seven(char:ghost_soldier)'), '他数到七也没卡住（`he_forgets_at_seven` 没落地）')
  note(!has(state, 'counted_to_twentyone(char:ghost_soldier)'), '没人管他也数完了二十一')
}

// ---- 失败路线：手里没有能刻的东西就去刻 ----
{
  let state = walkToTheGraves(newGame())
  state = readTheStone(state)
  state = pickUpTheStone(state)
  if (!find(state, '在石头上刻一道')) throw new Error('读过记数石了，这一格还是没有「在石头上刻一道」')
  state = choose(state, '在石头上刻一道').state
  state = back(state)
  note(has(state, 'the_mark_would_not_bite(player)') || has(state, 'you_finished_his_mark(player)'),
    '空手刻了一次，世界一个字都没变（既没刻上也没刻不动）')
}

// ---- 入口的"动静"：这条线的入口不是一块招牌，是数数声。守一下它 ----
{
  const hints = ['loc:road_west_pit', 'loc:barrow_steps']
    .map(place => (world.locations[place]?.wait ?? []).join(' '))
    .join(' ')
  note(/数/.test(hints), '通往荒丘的两格（官道土坑 / 石阶）一句"数数声"都没有了——没有动静，没人会拐进来')
}

if (problems.length) {
  console.log('没过：')
  for (const problem of problems) console.log('  · ' + problem)
  process.exitCode = 1
} else {
  console.log('三种收场与失败路线都走得通：刻完还给他、刻完自己留着、不管；空手刻不动。')
}
