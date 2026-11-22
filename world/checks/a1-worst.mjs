// **最差玩法**：只走路，不跟任何人说话、不讨好人、不去办支线——
// 看是不是还能走到一个结局，中途不会卡死。
//
// DIRECTION：「哪怕前面的奖励全都错过了，也要有一条失败的路线让游戏继续下去。」
//
// 政策（一个"什么都不懂、只会照着菜单点"的玩家）：
//   1. 有"往X走"就朝界碑走一步（走不动就换方向）；
//   2. 撞上挡路的东西（巨魔）就把菜单上的选项一个一个试；
//   3. 弹出"用哪一样"就挑第一样（他付得出过桥费——那是开局就有的铜币）。
//
// **默认跑三个种子**：一颗种子通过不等于这一类通过——一条"最差也能走完"的路，
// 如果只在种子 1 上成立，那不是世界给的保证，是那颗骰子给的运气。
//
//   node checks/a1-worst.mjs
//   A1_WORST_SEED=2 node checks/a1-worst.mjs
import { createGame } from '../engine/game.mjs'
import { PLAYER } from '../engine/model.mjs'

const LIMIT = 400
const game = await createGame()
const SEEDS = process.env.A1_WORST_SEED ? [Number(process.env.A1_WORST_SEED)] : [1, 2, 3]

const exitTarget = (from, dir) => {
  const raw = game.world.things.get(from)?.exits?.[dir]
  return typeof raw === 'string' ? raw : raw?.to
}

// 每格到界碑还剩几步（按地图算，不管闸门）
const distance = new Map()
{
  const queue = ['loc:west_boundary']
  distance.set('loc:west_boundary', 0)
  while (queue.length) {
    const current = queue.shift()
    for (const raw of Object.values(game.world.things.get(current)?.exits ?? {})) {
      const target = typeof raw === 'string' ? raw : raw?.to
      if (!target || distance.has(target)) continue
      distance.set(target, distance.get(current) + 1)
      queue.push(target)
    }
  }
}

/** 跑一颗种子：返回 { seed, beats, place, ending, stuck, log } */
function runSeed(seed) {
  let state = game.newGame(seed)
  const facts = () => game.get(state).facts
  const here = () => facts().find(fact => fact.startsWith(`at(${PLAYER}, `))?.replace(/^at\(player,\s*/, '').replace(/\)$/, '')
  const choices = () => game.handle({ op: 'choices', state }).choices ?? []
  const choose = id => {
    const choice = choices().find(item => item.id === id)
    if (!choice) return null
    const result = game.handle({ op: 'choose', state, choice: choice.id })
    state = result.state
    return result
  }

  const log = []
  const blockedAt = new Map()
  let spent = 0
  let stuck = null

  for (let beat = 1; beat <= LIMIT; beat++) {
    if (facts().some(fact => fact.startsWith('ending('))) break

    const standing = here()
    const moves = choices()
      .filter(choice => String(choice.id).startsWith('move:') && choice.label.startsWith('往'))
      .map(choice => ({ id: choice.id, dir: String(choice.id).replace('move:', '') }))
      .sort((a, b) => (distance.get(exitTarget(standing, a.dir)) ?? 999) - (distance.get(exitTarget(standing, b.dir)) ?? 999))

    let acted = false

    // 1. 朝界碑走
    for (const move of moves) {
      const before = standing
      const result = choose(move.id)
      if (!result) continue
      const text = String(result.text ?? '')
      if (here() !== before) {
        log.push(`${beat}：${text.split('\n')[0].slice(0, 36)}`)
        acted = true
        break
      }
      if (/挡住了|过不去|还锁着/.test(text)) {
        blockedAt.set(before, (blockedAt.get(before) ?? new Set()).add(text.includes('戈姆') ? 'troll' : 'gate'))
      }
    }
    if (acted) continue

    // 2. 挡路的东西：把菜单上的选项一个一个试（按顺序，不挑）
    const strategies = choices().filter(choice => /^s:\d+$/.test(String(choice.id)))
    if (strategies.length) {
      const attempt = strategies[spent % strategies.length]
      spent++
      const result = choose(attempt.id)
      if (result) {
        log.push(`${beat}：（${attempt.label}）${String(result.text ?? '').split('\n')[0].slice(0, 30)}`)
        continue
      }
    }

    // 3. "用哪一样"：挑第一样（付得出就付）
    const pickOne = choices().find(choice => String(choice.id).startsWith('pick:'))
    if (pickOne) {
      const result = choose(pickOne.id)
      if (result) {
        log.push(`${beat}：（用 ${pickOne.label ?? pickOne.id}）${String(result.text ?? '').split('\n')[0].slice(0, 30)}`)
        continue
      }
    }

    // 4. 还能取消：取消掉这层，下一拍再试
    if (choices().some(choice => String(choice.id) === 'cancel')) {
      choose('cancel')
      continue
    }

    // 5. 退一步：往界碑更远的方向走（绕路）
    for (const move of [...moves].reverse()) {
      const before = standing
      const result = choose(move.id)
      if (result && here() !== before) {
        log.push(`${beat}：绕路 ${String(result.text ?? '').split('\n')[0].slice(0, 30)}`)
        acted = true
        break
      }
    }
    if (acted) continue

    stuck = `第 ${beat} 拍卡死在 ${standing}：走不动，也没有能试的选项（挡路：${[...(blockedAt.get(standing) ?? [])].join('、') || '不知道'}）`
    break
  }

  return {
    seed,
    beats: log.length,
    place: here(),
    ending: facts().find(fact => fact.startsWith('ending(')) ?? null,
    stuck,
    log,
  }
}

const problems = []
for (const seed of SEEDS) {
  const answer = runSeed(seed)
  console.log(`最差玩法（种子 ${answer.seed}）：${answer.beats} 拍，走到 ${answer.place}${answer.ending ? `｜${answer.ending}` : '｜没有结局'}`)
  if (answer.stuck) problems.push(`种子 ${answer.seed}：${answer.stuck}`)
  else if (!answer.ending) problems.push(`种子 ${answer.seed}：走了 ${answer.beats} 拍没走到任何结局（停在 ${answer.place}）`)
}

if (problems.length) {
  console.log('\n问题：')
  for (const problem of problems) console.log(`  · ${problem}`)
  process.exitCode = 1
} else {
  console.log('  不讨好任何人、不办任何支线，也有一条路走到结局。')
}
