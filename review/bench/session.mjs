// 快照、会话重放和当前屏幕的短编号。
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { isDeepStrictEqual as equal } from 'node:util'
import { execute, resultRecord } from './actions.mjs'
import { openWorld } from './adapter.mjs'
import { isDirectory, localFile, readJSON, shortId, writeJSON } from './files.mjs'

const sessionFile = root => localFile(root, 'session.json')
const checkpoints = root => localFile(root, 'checkpoints')
const checkpoint = (root, step) => localFile(root, join('checkpoints', `${step}.json`))
export const newScreen = () => ({ key: shortId(), refs: {} })

export function readSession(root) {
  const session = readJSON(sessionFile(root), null)
  if (!session) throw new Error('当前目录没有会话，请先运行 start --world <游戏目录>')
  if (session.version !== 1 || !Array.isArray(session.steps)) throw new Error('会话格式不受支持，请检查 session.json')
  return session
}

function orderedMenu(menu) {
  return { ...menu, choices: menu.choices.slice().sort((a, b) => a.id.localeCompare(b.id)) }
}

export function replay(engine, state, steps, offset = 0) {
  const results = []
  for (const [index, entry] of steps.entries()) {
    const step = offset + index + 1
    const result = execute(engine, state, entry.option, { step, recorded: entry })
    const observed = resultRecord(engine, state, result)
    const recordedRolls = entry.option.identity ? observed.rolls : observed.rolls.map(roll => ({
      rolls: roll.rolls, total: roll.total, difficulty: roll.difficulty, outcome: roll.outcome,
      dice: roll.dice, after: roll.after, input: roll.input,
    }))
    if (entry.rolls && !equal(entry.rolls, recordedRolls)) {
      throw new Error(`第 ${step} 步对不上，「${entry.option.label}」的判定已变，请检查游戏版本`)
    }
    if ((entry.text !== undefined && entry.text !== observed.text) ||
        (entry.prefixes && !equal(entry.prefixes, observed.prefixes)) ||
        (entry.proof && entry.proof !== engine.proof(result.state)) ||
        (entry.menu && !equal(orderedMenu(entry.menu), orderedMenu(observed.menu)))) {
      throw new Error(`第 ${step} 步对不上，「${entry.option.label}」的反馈、局面或菜单已变，请检查游戏版本`)
    }
    state = result.state
    results.push(result)
  }
  return { state, results }
}

export function loadPosition(root, session, engine) {
  const candidates = readdirSync(checkpoints(root))
    .filter(file => /^\d+\.json$/.test(file))
    .map(file => Number(file.slice(0, -5)))
    .filter(step => step <= session.steps.length)
    .sort((a, b) => b - a)
  for (const saved of candidates) {
    let snapshot
    try { snapshot = readJSON(checkpoint(root, saved)) } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    const state = engine.restore(snapshot)
    if (saved === session.steps.length) return state
    return replay(engine, state, session.steps.slice(saved), saved).state
  }
  throw new Error('找不到可用的快照，请恢复 checkpoints 目录里的会话快照')
}

export async function openSession(root) {
  const session = readSession(root)
  const engine = await openWorld(session.world)
  const state = loadPosition(root, session, engine)
  if (session.revision !== engine.revision) {
    session.screen = newScreen()
    session.revision = engine.revision
  }
  return { root, session, engine, state, pending: new Map() }
}

export function initSession(root, engine, { seed, mode, from, origin, board, state, text }) {
  if (existsSync(sessionFile(root))) throw new Error('当前目录已经有会话，请换一个空目录')
  if (state === undefined && from) {
    const source = resolve(from)
    if (isDirectory(source)) {
      const previous = readSession(source)
      state = loadPosition(source, previous, engine)
      origin = { source, step: previous.steps.length, forcedDice: previous.forcedDice }
    } else {
      const entry = readJSON(source)
      state = engine.restore(entry.snapshot ?? entry)
      origin = { source, forcedDice: Boolean(entry.forcedDice) }
    }
    if (seed !== undefined && seed !== engine.view(state).seed) {
      throw new Error('指定种子与起点快照不同，请去掉 --seed 或使用快照中的种子')
    }
  }
  if (state === undefined) ({ state, text } = engine.start(seed ?? 1))
  const initial = engine.view(state)
  const session = {
    version: 1, world: engine.root, revision: engine.revision, seed: initial.seed, mode, origin, steps: [], interactions: 0,
    forcedDice: false, initial: { location: initial.location, seen: initial.people.map(person => person.id) },
    displayed: [initial.location], screen: newScreen(), recent: [], examined: {},
    board: { ...board, confirmedPending: true }, pendingBranches: [],
  }
  const context = { root, engine, state, session, pending: new Map() }
  return { context, text, inherited: Boolean(from || origin) }
}

export function recordStep(context, option, result, command) {
  const { session, engine } = context
  const before = engine.view(context.state)
  const after = engine.view(result.state)
  const observed = resultRecord(engine, context.state, result)
  session.steps.push({
    command, option, text: observed.text, prefixes: observed.prefixes, rolls: observed.rolls,
    menu: observed.menu, proof: engine.proof(result.state), forced: Boolean(result.forced),
    stage: before.stage, from: before.location, to: after.location,
    locations: result.locations, seen: result.seen, completed: result.completed,
  })
  session.forcedDice ||= Boolean(result.forced)
  if (command === 'do') session.interactions++
  context.state = result.state
  if (session.steps.length % 25 === 0) context.pending.set(session.steps.length, result.state)
  session.screen = newScreen()
}

export function saveSession(context) {
  const { root, session, state, pending } = context
  const step = session.steps.length
  pending.set(step, state)
  for (const [index, snapshot] of pending) writeJSON(checkpoint(root, index), snapshot)
  writeJSON(sessionFile(root), session)
  for (const file of readdirSync(checkpoints(root))) {
    if (!/^\d+\.json$/.test(file)) continue
    const index = Number(file.slice(0, -5))
    if (index !== step && (index % 25 || index > step)) rmSync(join(checkpoints(root), file))
  }
  pending.clear()
}

export function token(session, option, want, rollAt, record) {
  const refs = session.screen.refs
  const key = JSON.stringify([option.path.map(entry => entry.id), want, rollAt])
  const match = Object.entries(refs).find(([, entry]) => entry.key === key)
  if (match) {
    if (record) match[1].record = record
    return match[0]
  }
  const id = `${session.screen.key}-${(Object.keys(refs).length + 1).toString(36)}`
  refs[id] = { key, option, want, rollAt, record }
  return id
}

export function reference(session, id) {
  const entry = Object.hasOwn(session.screen.refs, id) && session.screen.refs[id]
  if (!entry) throw new Error(`短编号「${id}」已失效或不存在，请先用 scene 查看当前这一屏`)
  return entry
}

export function rememberScreen(session, text) {
  session.recent.push(text)
  if (session.recent.length > 3) session.recent.shift()
}

export function diceSite(location, option, roll) {
  // 副本的行号、目前持有物的显示数量都不会改变这个判定点的身份。
  return JSON.stringify([location, roll.actor ?? '', roll.action ?? option.action, roll.target ?? option.target,
    roll.picked ?? '', roll.occurrence ?? 0])
}
