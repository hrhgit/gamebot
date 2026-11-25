/*
 * 保存公开动作与可观察证据，从种子重放会话和分叉快照。
 */
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { ChoiceRefused, same, screenKey } from './api.mjs'
import { isDirectory, localFile, readJSON, shortId, writeJSON } from './files.mjs'
import { readStart, replayStart } from '../../seed/checks/lib/starts.mjs'

export const newScreen = () => ({ key: shortId(), refs: {} })
const file = root => localFile(root, 'session.json')

export function readSession(root) {
  const session = readJSON(file(root), null)
  if (!session) throw new Error('当前目录没有会话，请先运行 start --world <游戏目录>')
  if (session.version !== 2 || !Array.isArray(session.steps) || !Array.isArray(session.prefix)) {
    throw new Error('会话不是公开接口格式，请在新目录开局')
  }
  return session
}

export const observed = ({ state, ...answer }, menu) => ({ ...answer, menu })
const comparable = ({ menu, ...answer }) => [JSON.parse(JSON.stringify(answer)), screenKey(menu)]

export function matches(a, b) {
  return same(comparable(a), comparable(b))
}

export async function follow(api, position, option, want) {
  const choice = position.menu.choices.find(row => row.id === option.id && row.kind === option.kind)
  if (!choice) throw new Error(`路线上的选项已不可选 · ${option.label}（${option.id}）`)
  const result = await api.choose(position.state, choice, want)
  const menu = await api.choices(result.state)
  return { state: result.state, menu, record: observed(result, menu) }
}

export async function replay(api, entry, { verify = true } = {}) {
  const { seed, initial, actions } = entry
  if (entry.version !== 2 || !Number.isInteger(seed) || !initial || !Array.isArray(actions)) {
    throw new Error('起点不是公开接口格式，请从该世界重新开局')
  }
  const state = await api.start(seed)
  let position = { state, menu: await api.choices(state) }
  if (verify && screenKey(position.menu) !== screenKey(initial)) throw new Error('开局选项与保存的路线不同')
  for (const { option, want, record } of actions) {
    position = await follow(api, position, option, want)
    if (verify && !matches(position.record, record)) throw new Error(`重放结果与保存证据不同 · ${option.label}`)
  }
  return position
}

export const snapshot = session => ({
  version: 2, seed: session.seed, initial: session.initial, actions: [...session.prefix, ...session.steps],
})

export async function openSession(root, api, session = readSession(root)) {
  const position = await replay(api, snapshot(session))
  return { root, api, session, position }
}

export async function initSession(root, api, { seed, mode = 'inspect', from, origin, start, registered }) {
  if (existsSync(file(root))) throw new Error('当前目录已经有会话，请换一个空目录')
  if (from) {
    const source = resolve(from)
    const previous = isDirectory(source) ? readSession(source) : undefined
    start = previous ? snapshot(previous) : readJSON(source)
    origin = { source, ...origin }
  }
  if (registered !== undefined) {
    if (start || seed !== undefined) throw new Error('登记起点自带种子和走法，请单独使用 --start')
    const entry = readStart(api.root, registered)
    origin = { registered, why: `起点 · ${entry.name}（${registered}）\n值得看 · ${entry.why}\n作者设想 · ${entry.expect}` }
    const route = await replayStart(api, registered, entry, async (position, option, outcome, broken) => {
      try { return await follow(api, position, option, outcome) }
      catch (error) {
        if (error instanceof ChoiceRefused) throw broken(error.message)
        throw error
      }
    })
    start = { seed: entry.seed, ...route }
  }
  if (start && seed !== undefined && seed !== start.seed) throw new Error('指定种子与起点路线不同')
  seed = start?.seed ?? seed ?? 1
  let position, initial
  if (start) {
    position = start.position ?? await replay(api, start)
    initial = start.initial
  } else {
    const state = await api.start(seed)
    initial = await api.choices(state)
    position = { state, menu: initial }
  }
  const prefix = start?.actions ?? []
  const session = {
    version: 2, world: api.root, seed, mode, origin, initial, prefix, steps: [], screen: newScreen(),
    recent: [], pendingBranches: [], examined: {},
    forcedDice: prefix.some(action => action.want !== undefined),
  }
  return { root, api, position, session }
}

export function recordStep(context, option, want, position) {
  const { session } = context
  session.steps.push({ option, want, record: position.record })
  session.forcedDice ||= want !== undefined
  session.screen = newScreen()
  context.position = position
}

export function saveSession({ root, session }) {
  writeJSON(file(root), session)
}

export function token(session, option, want) {
  const refs = session.screen.refs
  const match = Object.entries(refs).find(([, entry]) => entry.option.id === option.id && entry.want === want)
  if (match) return match[0]
  const id = `${session.screen.key}-${(Object.keys(refs).length + 1).toString(36)}`
  refs[id] = { option, want }
  return id
}

export function reference(session, id) {
  const ref = Object.hasOwn(session.screen.refs, id) && session.screen.refs[id]
  if (!ref) throw new Error(`短编号「${id}」已失效或不存在，请先用 scene 查看当前这一屏`)
  return ref
}
