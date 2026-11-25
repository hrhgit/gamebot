/*
 * 通过世界根目录的 api.mjs 交换 JSON 行。状态编号只在该连接内使用。
 */
import { spawn } from 'node:child_process'
import { lstatSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { isDeepStrictEqual } from 'node:util'
import { localFile } from './files.mjs'
import { StartError, validPosition } from '../../seed/checks/lib/starts.mjs'

export class ChoiceRefused extends Error {}
const positionFields = value => validPosition(value.position) ? { position: value.position } : {}

const lineLimit = 512 * 1024
const timeout = 10_000
const clients = new Map()
let nextId = 0
let input
const brokered = process.env.GAMEBOT_BENCH_BROKER === '1'
const protocol = process.stderr.write.bind(process.stderr)
const send = frame => protocol('GAMEBOT_BENCH_API ' + JSON.stringify(frame) + '\n')

function receiveApiFrame(line) {
  if (!line.startsWith('GAMEBOT_BENCH_API ')) return false
  const frame = JSON.parse(line.slice('GAMEBOT_BENCH_API '.length))
  const receive = clients.get(frame.id)
  if (frame.type === 'data') receive?.data(frame.text)
  if (frame.type === 'end') receive?.end(frame.reason)
  return true
}

export function attachApiInput(reader) {
  reader.on('line', receiveApiFrame)
}

function transport(root, data, end) {
  if (brokered) {
    const id = ++nextId
    clients.set(id, { data, end })
    send({ type: 'open', id, world: root })
    return {
      write: line => send({ type: 'write', id, line }),
      close() { clients.delete(id); send({ type: 'close', id }); if (!clients.size) closeApiInput() },
    }
  }
  const child = spawn(process.execPath, ['api.mjs'], { cwd: root, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true })
  child.stdout.setEncoding('utf8').on('data', data)
  child.stdin.on('error', () => end('无法向 api.mjs 写入请求'))
  child.on('error', () => end('无法启动 api.mjs'))
  child.on('close', code => end(`api.mjs 已退出（退出码 ${code ?? '无'}）`))
  return {
    write: line => child.stdin.write(line),
    close() { child.stdin.end(); child.stdout.destroy(); child.kill() },
  }
}

function closeApiInput() {
  input?.close()
  if (input) process.stdin.pause()
  input = undefined
}

function checkedChoice({ id, kind, label, outcomes }, mode) {
  const kinds = mode === 'walk' ? ['go', 'open'] : ['pick', 'cancel']
  if (typeof id !== 'string' || typeof label !== 'string' || !kinds.includes(kind)) throw new Error('公开选项格式有误')
  if (outcomes === undefined) return { id, kind, label }
  if (!['go', 'pick'].includes(kind) || !Array.isArray(outcomes) || !outcomes.length ||
      outcomes.some(row => typeof row?.id !== 'string' || !row.id.trim() ||
        typeof row.label !== 'string' || !row.label.trim()) ||
      new Set(outcomes.map(row => row.id)).size !== outcomes.length) throw new Error('公开选项的 outcomes 格式有误')
  return { id, kind, label, outcomes: outcomes.map(({ id, label }) => ({ id, label })) }
}

export async function withWorld(world, run, registered) {
  let api
  try { api = openWorld(world) }
  catch (error) {
    if (registered !== undefined) throw new StartError(`起点 ${registered} 无法打开公开接口：${error.message}`, { cause: error })
    throw error
  }
  try { return await run(api) } finally { api.close() }
}

function openWorld(world) {
  const root = realpathSync(world)
  const file = localFile(root, 'api.mjs')
  if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error('游戏目录根上没有 api.mjs')
  if (brokered && !input && !process.argv[1]?.endsWith('serve.mjs')) {
    input = createInterface({ input: process.stdin, crlfDelay: Infinity })
    attachApiInput(input)
  }
  let buffer = '', failed, pending
  function fail(reason) {
    failed ??= new Error(reason)
    pending?.finish(failed)
  }
  const child = transport(root, chunk => {
    if (failed) return
    buffer += chunk
    const newline = buffer.indexOf('\n')
    if ((newline < 0 ? buffer.length : newline) > lineLimit) return fail('api.mjs 回答超过单行长度限制')
    if (newline < 0) return
    if (!pending || newline !== buffer.length - 1) return fail('api.mjs 必须一问一答，每次只回答一行')
    let answer
    try { answer = JSON.parse(buffer) } catch { return fail('api.mjs 的回答不是合法 JSON') }
    buffer = ''
    pending.finish(undefined, answer)
  }, fail)

  async function ask(op, args) {
    if (failed) throw failed
    if (pending) throw new Error('公开接口已有请求正在处理')
    const value = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail(`api.mjs 的 ${op} 请求超时`), timeout)
      pending = { finish(error, answer) {
        clearTimeout(timer)
        pending = undefined
        if (error) reject(error)
        else resolve(answer)
      } }
      child.write(JSON.stringify({ op, ...args }) + '\n')
    })
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('公开接口回答应为 JSON 对象')
    if ('error' in value) throw new (op === 'choose' ? ChoiceRefused : Error)(`公开接口拒绝 ${op} · ${String(value.error)}`)
    return value
  }

  return {
    root,
    close: child.close,
    async start(seed) {
      const { state } = await ask('new', { seed })
      if (typeof state !== 'string') throw new Error('开局回答缺少 state')
      return state
    },
    async choices(state) {
      const answer = await ask('choices', { state })
      const { mode, choices } = answer
      if (!['walk', 'menu'].includes(mode) || !Array.isArray(choices) || choices.some(row => !row)) {
        throw new Error('公开接口的局面格式有误')
      }
      const visible = choices.map(choice => checkedChoice(choice, mode))
      if (new Set(visible.map(choice => choice.id)).size !== visible.length ||
          (mode === 'menu' && (visible.at(-1)?.kind !== 'cancel' || visible.slice(0, -1).some(c => c.kind === 'cancel')))) {
        throw new Error('公开接口的选项编号或取消位置有误')
      }
      return { mode, choices: visible, ...positionFields(answer) }
    },
    async choose(state, choice, want) {
      if (want !== undefined && !choice.outcomes?.some(row => row.id === want)) throw new Error('该选项没有公布这个判定结果')
      const answer = await ask('choose', {
        state, choice: choice.id, ...(want === undefined ? {} : { outcome: want }),
      })
      const { state: next, step, text, changes, said, replies, outcome } = answer
      if (want !== undefined && want !== outcome) throw new ChoiceRefused('公开接口没有执行指定的判定结果')
      if (typeof next !== 'string' || typeof step !== 'boolean' || typeof text !== 'string' ||
          !Array.isArray(changes) || changes.some(value => typeof value !== 'string') ||
          ((said !== undefined || replies !== undefined) && (typeof said !== 'string' ||
            !Array.isArray(replies) || replies.some(row => typeof row?.by !== 'string' || typeof row.sentence !== 'string'))) ||
          (choice.outcomes ? !choice.outcomes.some(row => row.id === outcome) : outcome !== undefined)) {
        throw new Error('公开接口的选择回答或判定结果有误')
      }
      return { state: next, step, text, changes, said, replies, outcome }
    },
  }
}

export const same = (a, b) => isDeepStrictEqual(a, b)
export const screenKey = screen => JSON.stringify([screen.mode,
  [...screen.choices].sort((a, b) => a.id.localeCompare(b.id)),
  ...(screen.position?.ending ? [screen.position.ending.id] : [])])
