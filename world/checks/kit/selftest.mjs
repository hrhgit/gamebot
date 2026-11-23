import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { openGame } from './index.mjs'

function checked(result) {
  assert.ok(!result.unverifiedDice, '有未核实的判定，整步骰子变化无法核对')
  return result
}

function findBlock(game, start) {
  const queue = [start]
  const visited = new Set()
  for (let i = 0; i < queue.length && visited.size < 180; i++) {
    const state = queue[i]
    const view = game.view(state)
    if (visited.has(view.location)) continue
    visited.add(view.location)
    for (const choice of game.choices(state).choices.filter(item => item.direction)) {
      const next = checked(game.select(state, choice.id)).state
      if (game.view(next).encounterTarget?.blocking) return { state, choice, next }
      if (game.view(next).location !== view.location) queue.push(next)
    }
  }
  throw new Error('在搜索范围内没找到拦路的遭遇')
}

function findCheck(game, start) {
  const queue = [start]
  const visited = new Set()
  for (let i = 0; i < queue.length && visited.size < 180; i++) {
    const state = queue[i]
    const view = game.view(state)
    const key = JSON.stringify([view.location, view.encounterTarget?.id])
    if (visited.has(key)) continue
    visited.add(key)
    for (const path of game.actionPaths(state)) {
      const option = game.actionSpec(path)
      const result = checked(game.execute(state, option))
      if (result.rolls.some(roll => roll.player && !roll.inferred)) {
        const alternatives = game.alternatives(state, option)
        const example = alternatives.find(row => row.want === 'failure' && row.result) ??
          alternatives.find(row => row.want && row.result)
        if (example) return { state, option, example }
      }
      if (path[0].direction && (game.view(result.state).location !== view.location || game.view(result.state).encounter)) {
        queue.push(result.state)
      }
    }
  }
  throw new Error('在搜索范围内找不到可指定的玩家判定')
}

let checking = '开局'
let temporary
try {
  const game = await openGame()
  const begun = game.start(1)
  assert.ok(game.view(begun.state).location)
  console.log('通过 · 开局')
  checking = '查看菜单'
  const menu = game.choices(begun.state)
  assert.ok(menu.choices.length)
  console.log('通过 · 查看菜单')
  checking = '选择一项'
  const choice = menu.choices.find(option => option.type === 'measure') ?? menu.choices[0]
  const selected = checked(game.select(begun.state, choice.id))
  assert.notEqual(selected.state, begun.state)
  assert.equal(selected.option.path[0].id, choice.id)
  console.log('通过 · 按稳定标识选择一项')
  checking = '存读局面'
  temporary = mkdtempSync(join(tmpdir(), 'game-check-kit-'))
  const file = join(temporary, 'snapshot.json')
  game.save(selected.state, file)
  const loaded = game.load(file)
  assert.equal(game.proof(loaded), game.proof(selected.state))
  assert.deepEqual(game.choices(loaded), game.choices(selected.state))
  console.log('通过 · 存读局面')
  checking = '整步骰子核对'
  for (const move of menu.choices.filter(item => item.direction)) checked(game.select(begun.state, move.id))
  const block = findBlock(game, begun.state)
  const { state, option, example } = findCheck(game, begun.state)
  const actual = checked(game.execute(state, option, { want: example.want, rollAt: example.rollAt }))
  console.log('通过 · 整步骰子核对')

  checking = '赶路遇拦停步'
  const trip = game.go(block.state, block.choice.target, { allowed: new Set([block.choice.target]) })
  assert.match(trip.reason, /被拦住/)
  assert.equal(game.view(trip.state).location, game.view(block.state).location)
  assert.ok(game.view(trip.state).encounterTarget?.blocking)
  console.log('通过 · 赶路遇拦停步')

  checking = '赶路采用同名的唯一相邻出口'
  const bridgehead = 'loc:road_north_end'
  let onRoad = begun.state
  for (const edge of game.route(game.view(onRoad).location, bridgehead)) {
    const move = game.choices(onRoad).choices.find(choice => choice.direction === edge.dir)
    assert.ok(move)
    onRoad = checked(game.select(onRoad, move.id)).state
    assert.equal(game.view(onRoad).location, edge.id)
  }
  const south = game.exits(bridgehead).find(exit => exit.dir === 'south')
  const byName = game.go(onRoad, south.name)
  assert.equal(byName.target.id, south.id)
  assert.equal(game.view(byName.state).location, south.id)
  console.log('通过 · 赶路采用同名的唯一相邻出口')

  checking = '赶路收起菜单，只显示赶路的反馈'
  const fromChild = game.objectMenu(begun.state, 'char:child_ti').state
  const north = game.exits(game.view(begun.state).location).find(exit => exit.dir === 'north')
  const fromWalk = game.go(begun.state, north.id)
  const fromMenu = game.go(fromChild, north.id)
  const cancel = game.choices(fromChild).choices.find(option => option.type === 'cancel')
  const closed = game.select(fromChild, cancel.id)
  assert.ok(closed.text)
  assert.ok(fromMenu.steps[0].result.prefixes.includes(closed.text))
  assert.deepEqual(fromMenu.lines, fromWalk.lines)
  console.log('通过 · 赶路收起菜单，只显示赶路的反馈')

  checking = '选物子菜单存读'
  const chooser = game.choices(block.next).choices.find(item => item.opens === 'pick_held_item')
  assert.ok(chooser, '这场遭遇没有选物入口')
  const pick = checked(game.select(block.next, chooser.id)).state
  const pickMenu = game.choices(pick)
  assert.ok(pickMenu.choices.some(item => item.picked), '选物菜单没有待选物品')
  game.save(pick, file)
  const pickedLoaded = game.load(file)
  assert.deepEqual(game.choices(pickedLoaded), pickMenu)
  assert.equal(game.proof(pickedLoaded), game.proof(pick))
  console.log('通过 · 选物子菜单存读')

  checking = '指定判定'
  assert.ok(actual.rolls.some(roll => game.sameRoll(roll, example.rollAt) && roll.forced && roll.outcome === example.want))
  console.log(`通过 · 指定判定（${game.outcomes[example.want]}）`)
  checking = '重放一致'
  const step = { option, ...game.resultRecord(state, actual), proof: game.proof(actual.state) }
  assert.equal(game.proof(game.replay(state, [step]).state), game.proof(actual.state))
  console.log('通过 · 重放一致')
} catch (error) {
  console.error(`失败 · ${checking} · ${String(error.message).split(/\r?\n/)[0]}`)
  process.exitCode = 1
} finally {
  if (temporary) {
    const actual = realpathSync(temporary)
    const leaf = relative(realpathSync(tmpdir()), actual)
    if (leaf.startsWith('game-check-kit-') && !leaf.includes(sep)) rmSync(actual, { recursive: true, force: true })
  }
}
