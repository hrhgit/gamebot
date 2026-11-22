// JSON result: { ok, at (ISO), checks: [{ name, title, ok, problems (up to 20), total }],
// rules: { count (without problems), counted (also excludes bundled example ids) } }.
// Check order: api, grammar, replay, talk_slots, talk_replies, rules.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { isDeepStrictEqual, parseArgs } from 'node:util'

const names = ['api', 'grammar', 'replay', 'talk_slots', 'talk_replies', 'rules']
const titles = ['出口', '沟通语法', '能重放', '说话时的空和选项', '不同的话有不同的回答', '规则']
const checks = Object.fromEntries(names.map((name, i) => [name, { name, title: titles[i], ok: true, problems: [], total: 0 }]))
const rules = { count: 0, counted: 0 }
const at = new Date().toISOString()
const deadline = Date.now() + 120_000
const unavailable = '没法检查：api.mjs 不可用'
const lineLimit = 512 * 1024
const problem = (name, text) => {
  const check = checks[name]
  check.ok = false
  check.total++
  if (check.problems.length < 20) check.problems.push(text.length > 1000 ? `${text.slice(0, 1000)}…` : text)
}
const detail = error => error instanceof Error ? error.message : String(error)
const attempt = async (name, run) => {
  try { await run() } catch (error) { problem(name, detail(error)) }
}
const fields = (object, keys) => Object.fromEntries(keys.map(key => [key, object[key]]))
const string = value => typeof value === 'string'
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const words = answer => answer.choices.filter(choice => choice.kind !== 'cancel')
const kinds = { walk: ['move', 'open'], menu: ['pick', 'cancel'], talk: ['word', 'cancel'] }

function validate(op, answer) {
  if (!object(answer)) throw new Error('回答应当是 JSON 对象')
  if ('error' in answer) throw new Error('请求收到错误回答')
  if (op === 'new') {
    if (!string(answer.state)) throw new Error('开局回答缺少字符串 state')
    return answer
  }
  if (op === 'choices') {
    const { mode, slot, choices } = answer
    if (!string(mode) || !Object.hasOwn(kinds, mode)) throw new Error('mode 应当是 walk、menu 或 talk')
    if (!Array.isArray(choices) || !choices.every(choice => object(choice) && string(choice.id)
      && string(choice.label) && kinds[mode].includes(choice.kind))) throw new Error('choices 的 id、label 或 kind 格式有误')
    if (new Set(choices.map(choice => choice.id)).size !== choices.length) throw new Error('同一状态的选项 id 重复')
    if (mode !== 'walk' && (choices.at(-1)?.kind !== 'cancel' || choices.slice(0, -1).some(choice => choice.kind === 'cancel'))) {
      throw new Error('菜单或说话的最后一项应当是唯一的取消选项')
    }
    if (mode === 'talk' && (!object(slot) || !Number.isSafeInteger(slot.index) || slot.index < 0 || !string(slot.name))) {
      throw new Error('说话状态的 slot.index 或 slot.name 格式有误')
    }
    return { mode, slot: mode === 'talk' ? fields(slot, ['index', 'name']) : undefined, choices: choices.map(choice => fields(choice, ['id', 'label', 'kind'])) }
  }
  if (op === 'choose') {
    if (!string(answer.state) || typeof answer.step !== 'boolean' || !string(answer.text)) {
      throw new Error('选择回答的 state、step 或 text 格式有误')
    }
    if ('said' in answer || 'replies' in answer) {
      if (!string(answer.said) || !Array.isArray(answer.replies) || !answer.replies.every(reply => object(reply)
        && string(reply.by) && string(reply.sentence))) throw new Error('说完一句话后的 said 或 replies 格式有误')
      return { ...fields(answer, ['state', 'step', 'text', 'said']), replies: answer.replies.map(reply => fields(reply, ['by', 'sentence'])) }
    }
    return fields(answer, ['state', 'step', 'text'])
  }
  if (!Array.isArray(answer.rules) || !answer.rules.every(rule => object(rule) && string(rule.id)
    && Array.isArray(rule.problems) && rule.problems.every(string))) throw new Error('rules 的 id 或 problems 格式有误')
  return answer
}

// The plugin supplies already-confined children via stdio. In a local run the
// checker owns its children directly, with the same JSON-lines checks.
function broker() {
  const children = new Map()
  let grammar
  const send = frame => process.stderr.write(`GAMEBOT_CHECK ${JSON.stringify(frame)}\n`)
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
  input.on('line', line => {
    const frame = JSON.parse(line)
    if (frame.type === 'grammar') { grammar?.(frame); return }
    const child = children.get(frame.id)
    if (frame.type === 'data') child?.data(frame.text)
    if (frame.type === 'end') child?.end(frame.reason)
  })
  input.on('close', () => {
    for (const child of children.values()) child.end('检查进程的通信已关闭')
    grammar?.({ ok: false, text: '检查进程的通信已关闭' })
  })
  return {
    api(id, data, end) {
      children.set(id, { data, end })
      send({ type: 'open', id })
      return {
        write: line => send({ type: 'write', id, line }),
        close() { children.delete(id); send({ type: 'close', id }) },
      }
    },
    grammar(ms) {
      return new Promise(resolve => { grammar = resolve; send({ type: 'grammar', ms }) })
    },
    close() { input.close(); process.stdin.pause() },
  }
}

function local(world) {
  const launch = (file, args, stdio, signal) => spawn(process.execPath, [file, ...args], { cwd: world, stdio, signal, windowsHide: true })
  return {
    api(_id, data, end) {
      const child = launch('api.mjs', [], ['pipe', 'pipe', 'ignore'])
      child.stdout.setEncoding('utf8').on('data', data)
      child.stdin.on('error', () => end('无法向 api.mjs 写入请求'))
      child.on('error', error => end(`无法运行 api.mjs（${error.code ?? '启动失败'}）`))
      child.on('close', code => end(`api.mjs 已退出（退出码 ${code ?? '无'}）`))
      return {
        write: line => child.stdin.write(line),
        close() { child.stdin.end(); child.stdout.destroy(); child.kill() },
      }
    },
    grammar(ms) {
      return new Promise(resolve => {
        const signal = AbortSignal.timeout(ms)
        const child = launch('grammar/parse.mjs', ['--examples'], ['ignore', 'pipe', 'pipe'], signal)
        let text = ''
        const keep = chunk => { text = (text + chunk).slice(-4000) }
        child.stdout.setEncoding('utf8').on('data', keep)
        child.stderr.setEncoding('utf8').on('data', keep)
        child.on('error', error => {
          child.stdout.destroy()
          child.stderr.destroy()
          resolve({ ok: false, text: signal.aborted ? '沟通语法检查超时' : `无法运行解析器（${error.code ?? '启动失败'}）` })
        })
        child.on('close', code => resolve({ ok: code === 0, text: text || `解析器退出码 ${code ?? '无'}` }))
      })
    },
    close() {},
  }
}

function connect(transport, id, timeout, seed, select) {
  let buffer = ''
  let pending
  let failed = false
  const fail = reason => {
    if (failed) return
    failed = true
    problem('api', reason)
    pending?.finish(new Error(unavailable))
  }
  const child = transport.api(id, chunk => {
    if (failed) return
    buffer += chunk
    const end = buffer.indexOf('\n')
    if ((end < 0 ? buffer.length : end) > lineLimit) { fail('api.mjs 的回答超过单行长度限制'); return }
    if (end < 0) return
    if (!pending || end + 1 < buffer.length) { fail('api.mjs 必须按请求逐行回答，每次只回答一行'); return }
    const line = buffer.slice(0, end)
    buffer = ''
    let value
    try { value = JSON.parse(line) } catch { fail(`${pending.op} 的回答不是合法的单行 JSON`); return }
    pending.finish(undefined, value)
  }, fail)
  async function ask(op, args) {
    if (failed) throw new Error(unavailable)
    const left = deadline - Date.now()
    if (left <= 0) { fail('基础检查总时间用完了'); throw new Error(unavailable) }
    const value = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { fail(`${op} 请求超时`); child.close() }, Math.min(left, timeout))
      pending = { op, finish(error, answer) {
        clearTimeout(timer)
        pending = undefined
        if (error) reject(error)
        else resolve(answer)
      } }
      child.write(`${JSON.stringify({ op, ...args })}\n`)
    })
    try { return validate(op, value) } catch (error) {
      problem('api', `${op}：${detail(error)}`)
      throw new Error(unavailable)
    }
  }
  return {
    async start() { return (await ask('new', { seed })).state },
    choices: state => ask('choices', { state }),
    choose(state, choice) { select(); return ask('choose', { state, choice }) },
    rules: () => ask('rules'),
    close() { failed = true; child.close() },
  }
}

async function replay(a, b, seed, remaining) {
  let x = await a.start()
  let y = await b.start()
  let random = seed >>> 0
  for (let i = 1; i <= 41; i++) {
    const left = await a.choices(x)
    const right = await b.choices(y)
    if (!isDeepStrictEqual(left, right)) { problem('replay', `第 ${i} 步的 choices 不同`); return }
    const options = words(left)
    if (i === 41 || options.length === 0 || remaining() < 2) return
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const choice = options[Math.floor(random / 2 ** 32 * options.length)].id
    const first = await a.choose(x, choice)
    const second = await b.choose(y, choice)
    for (const field of ['text', 'said', 'replies', 'step']) {
      if (!isDeepStrictEqual(first[field], second[field])) problem('replay', `第 ${i} 步的 ${field} 不同`)
    }
    if (!checks.replay.ok) return
    x = first.state
    y = second.state
  }
}

async function fill(api, state, first, slots = []) {
  let answer = await api.choices(state)
  while (answer.mode === 'talk') {
    const options = words(answer)
    if (options.length === 0) throw new Error(`第 ${answer.slot.index + 1} 个空没有词可选，无法填完一句话`)
    const choice = first ?? options[0].id
    first = undefined
    slots.push({ state, options })
    const result = await api.choose(state, choice)
    if (result.said !== undefined) return result
    state = result.state
    const next = await api.choices(state)
    if (next.mode !== 'talk' || next.slot.index <= answer.slot.index) {
      problem('api', '选词结束时缺少 said 和 replies')
      throw new Error(unavailable)
    }
    answer = next
  }
  throw new Error('说话状态已改变')
}

async function sampleTalk(api, state, entry, remaining) {
  const slots = []
  let baseline
  await attempt('talk_slots', async () => {
    try { baseline = await fill(api, state, undefined, slots) } finally {
      for (const [i, slot] of slots.entries()) {
        if (slot.options.length < 3) problem('talk_slots', `入口 ${entry} 的第 ${i + 1} 个空只有 ${slot.options.length} 个词`)
      }
    }
    if (slots.length < 3) problem('talk_slots', `入口 ${entry} 的一句话只填了 ${slots.length} 个空`)
  })
  await attempt('talk_replies', async () => {
    if (!baseline) throw new Error(`入口 ${entry} 没能填完基准句`)
    for (const [i, slot] of slots.entries()) {
      const variants = [baseline]
      for (const option of slot.options.slice(1, 5)) {
        if (remaining() === 0) return
        const alternate = await fill(api, slot.state, option.id)
        for (const earlier of variants) {
          if (earlier.said !== alternate.said && isDeepStrictEqual(earlier.replies, alternate.replies)) {
            const replies = earlier.replies.map(reply => `${reply.by}：${reply.sentence}`).join('；') || '（无人回答）'
            problem('talk_replies', `入口 ${entry} 第 ${i + 1} 个空：「${earlier.said}」和「${alternate.said}」的回答相同：${replies}`)
          }
        }
        variants.push(alternate)
      }
    }
  })
}

async function talk(api, remaining) {
  // Each queued edge represents one unique selection path; state ids alone
  // cannot identify paths. Keep the queue bounded even at a wide menu.
  const root = await api.start()
  const queue = [{ state: root }]
  let found = 0
  const searchLimit = Math.ceil(remaining() * 0.8)
  for (let i = 0; i < queue.length && found < 5; i++) {
    const item = queue[i]
    if (item.choice !== undefined && remaining() === 0) break
    const state = item.choice === undefined ? item.state : (await api.choose(item.state, item.choice)).state
    const answer = await api.choices(state)
    if (answer.mode === 'talk') { await sampleTalk(api, state, ++found, remaining); continue }
    for (const choice of words(answer)) {
      if (queue.length > searchLimit) break
      queue.push({ state, choice: choice.id })
    }
  }
  if (found === 0) throw new Error('从开局出发没找到能说话的人')
}

async function run(world, seed, budget, timeout, transport) {
  const grammar = attempt('grammar', async () => {
    const result = await transport.grammar(Math.max(1, deadline - Date.now()))
    if (!result.ok) {
      const lines = result.text.trimEnd().split(/\r?\n/).slice(-5).filter(Boolean)
      for (const line of lines.length ? lines : ['沟通语法检查失败']) problem('grammar', line)
    }
  })
  try {
    if (!existsSync(resolve(world, 'api.mjs'))) {
      problem('api', '工作目录根上没有 api.mjs')
      for (const name of ['replay', 'talk_slots', 'talk_replies', 'rules']) problem(name, unavailable)
      return
    }
    let used = 0
    const remaining = () => budget - used
    const select = () => {
      if (remaining() === 0) throw new Error('基础检查的选择次数用完了')
      used++
    }
    const api = connect(transport, 0, timeout, seed, select)
    try {
      await attempt('rules', async () => {
        const { rules: listed } = await api.rules()
        let examples = new Set()
        try {
          const base = JSON.parse(readFileSync(new URL('../rules/base.json', import.meta.url), 'utf8'))
          examples = new Set(base.rules_example.map(rule => rule.id))
        } catch { /* A standalone copy may not have the example rules. */ }
        for (const rule of listed) {
          if (rule.problems.length) problem('rules', `${rule.id}：${rule.problems.join('；').slice(0, 1000)}`)
          else { rules.count++; if (!examples.has(rule.id)) rules.counted++ }
        }
      })
      await attempt('replay', async () => {
        const other = connect(transport, 1, timeout, seed, select)
        const replayBudget = Math.floor(budget / 2)
        try { await replay(api, other, seed, () => replayBudget - used) } finally { other.close() }
      })
      try { await talk(api, remaining) } catch (error) {
        for (const name of ['talk_slots', 'talk_replies']) problem(name, detail(error))
      }
    } finally { api.close() }
  } finally { await grammar; transport.close() }
}

const { values } = parseArgs({ options: {
  world: { type: 'string', default: '.' }, json: { type: 'boolean' }, seed: { type: 'string', default: '1' },
  budget: { type: 'string', default: '3000' }, timeout: { type: 'string', default: '10000' },
} })
const [seed, budget, timeout] = [values.seed, values.budget, values.timeout].map(Number)
if (![seed, budget, timeout].every(Number.isSafeInteger) || budget < 1 || timeout < 1
  || [values.seed, values.budget, values.timeout].some(value => !value.trim())) {
  console.error('seed 要是整数，budget 和 timeout 要是正整数。')
  process.exitCode = 2
} else {
  const world = resolve(values.world)
  await attempt('api', () => run(world, seed, budget, timeout, process.env.GAMEBOT_CHECK_BROKER === '1' ? broker() : local(world)))
  const result = { ok: names.every(name => checks[name].ok), at, checks: names.map(name => checks[name]), rules }
  if (values.json) console.log(JSON.stringify(result))
  else {
    console.log(`基础检查 · ${at}`)
    for (const check of result.checks) {
      console.log(`${check.ok ? '通过' : '未通过'} · ${check.title}`)
      for (const text of check.problems) console.log(`  - ${text}`)
      if (check.total > check.problems.length) console.log(`  另有 ${check.total - check.problems.length} 条问题`)
    }
    console.log(`规则条数：${rules.count}`)
  }
}
