/*
 * 通过公开 JSON 行接口抽查局面、重放、判定覆盖与世界基础约定。
 */
// JSON result: { ok, at (ISO), checks: [{ name, title, ok, problems, total }],
// rules: { count (without problems), counted (also excludes bundled example ids) } }.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { isDeepStrictEqual, parseArgs } from 'node:util'
import { listStarts, readStart, replayStart, validPosition } from './lib/starts.mjs'

const outcomeChecks = ['option_effects', 'distinct_effects']
const names = ['api', 'grammar', 'replay', ...outcomeChecks, 'rules', 'map', 'kit', 'consequences', 'outcome_override', 'position', 'starts']
const titles = ['出口', '沟通语法', '能重放', '选项有后果', '选项之间后果不同', '规则', '地图', '检查工具', '有影响的选择', '指定判定结果', '公开位置标识', '登记起点可重放']
const checks = Object.fromEntries(names.map((name, i) => [name, { name, title: titles[i], ok: true, problems: [], total: 0 }]))
const rules = { count: null, counted: null }
const at = new Date().toISOString()
const deadline = Date.now() + 120_000
const unavailable = '没法检查：api.mjs 不可用'
const missingMap = 'api.mjs 还不回答 map 请求（格式见 records/base-checks.md）'
const lineLimit = 512 * 1024
const problem = (name, text, items) => {
  const check = checks[name]
  check.ok = false
  check.total++
  if (values.json) {
    check.problems.push(text)
    if (name === 'rules') {
      check.problemItems ??= []
      for (const item of items ?? [text]) check.problemItems.push(item)
    }
  }
  else if (check.problems.length < 20) check.problems.push(text.length > 1000 ? `${text.slice(0, 1000)}…` : text)
}
const detail = error => error instanceof Error ? error.message : String(error)
const attempt = async (name, run) => {
  try { await run() } catch (error) { problem(name, detail(error)) }
}
const fields = (object, keys) => Object.fromEntries(keys.map(key => [key, object[key]]))
const string = value => typeof value === 'string'
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const picks = answer => answer.choices.filter(choice => choice.kind === 'pick')
const kinds = { walk: ['go', 'open'], menu: ['pick', 'cancel'] }

function validate(op, answer) {
  if (!object(answer)) throw new Error('回答应当是 JSON 对象')
  if ('error' in answer) throw new Error('请求收到错误回答')
  if (['new', 'choices', 'choose'].includes(op) && !validPosition(answer.position) &&
      !checks.position.problems.includes(`${op} 的 position 缺少有效的 stage 或 ending`)) {
    problem('position', `${op} 的 position 缺少有效的 stage 或 ending`)
  }
  if (op === 'new') {
    if (!string(answer.state)) throw new Error('开局回答缺少字符串 state')
    return answer
  }
  if (op === 'choices') {
    const { mode, choices } = answer
    if (!string(mode) || !Object.hasOwn(kinds, mode)) throw new Error('mode 应当是 walk 或 menu')
    if (!Array.isArray(choices) || !choices.every(choice => object(choice) && string(choice.id)
      && string(choice.label) && kinds[mode].includes(choice.kind))) throw new Error('choices 的 id、label 或 kind 格式有误')
    if (new Set(choices.map(choice => choice.id)).size !== choices.length) throw new Error('同一状态的选项 id 重复')
    if (mode === 'menu' && (choices.at(-1)?.kind !== 'cancel' || choices.slice(0, -1).some(choice => choice.kind === 'cancel'))) {
      throw new Error('菜单的最后一项应当是唯一的取消选项')
    }
    if ('slot' in answer) throw new Error('choices 的回答不应包含 slot')
    return { mode, choices: choices.map(choice => {
      const row = fields(choice, ['id', 'label', 'kind'])
      if (choice.outcomes !== undefined) {
        const valid = ['go', 'pick'].includes(choice.kind) && Array.isArray(choice.outcomes) && choice.outcomes.length
          && choice.outcomes.every(item => object(item) && nonempty(item.id) && nonempty(item.label))
          && new Set(choice.outcomes.map(item => item.id)).size === choice.outcomes.length
        if (!valid) problem('outcome_override', `「${choice.label}」的 outcomes 格式有误`)
        else row.outcomes = choice.outcomes.map(item => fields(item, ['id', 'label']))
      }
      return row
    }) }
  }
  if (op === 'choose') {
    if (!string(answer.state) || typeof answer.step !== 'boolean' || !string(answer.text)) {
      throw new Error('选择回答的 state、step 或 text 格式有误')
    }
    if (!Array.isArray(answer.changes) || !answer.changes.every(string)) throw new Error('选择回答的 changes 应当是字符串数组')
    if ('said' in answer || 'replies' in answer) {
      if (!string(answer.said) || !Array.isArray(answer.replies) || !answer.replies.every(reply => object(reply)
        && string(reply.by) && string(reply.sentence))) throw new Error('说完一句话后的 said 或 replies 格式有误')
      return { ...fields(answer, ['state', 'step', 'text', 'changes', 'said', 'outcome']), replies: answer.replies.map(reply => fields(reply, ['by', 'sentence'])) }
    }
    return fields(answer, ['state', 'step', 'text', 'changes', 'outcome'])
  }
  if (!Array.isArray(answer.rules) || !answer.rules.every(rule => object(rule) && string(rule.id)
    && Array.isArray(rule.problems) && rule.problems.every(string))) throw new Error('rules 的 id 或 problems 格式有误')
  return answer
}

// The plugin supplies already-confined children via stdio. In a local run the
// checker owns its children directly, with the same JSON-lines checks.
function broker() {
  const children = new Map()
  const checks = new Map()
  const send = frame => process.stderr.write(`GAMEBOT_CHECK ${JSON.stringify(frame)}\n`)
  const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
  input.on('line', line => {
    const frame = JSON.parse(line)
    if (checks.has(frame.type)) { checks.get(frame.type)(frame); return }
    const child = children.get(frame.id)
    if (frame.type === 'data') child?.data(frame.text)
    if (frame.type === 'end') child?.end(frame.reason)
  })
  input.on('close', () => {
    for (const child of children.values()) child.end('检查进程的通信已关闭')
    for (const finish of checks.values()) finish({ ok: false, text: '检查进程的通信已关闭' })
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
    check(type, ms) {
      return new Promise(resolve => { checks.set(type, resolve); send({ type, ms }) })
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
    check(type, ms) {
      return new Promise(resolve => {
        const signal = AbortSignal.timeout(ms)
        const child = type === 'kit'
          ? launch('checks/kit/selftest.mjs', [], ['ignore', 'pipe', 'pipe'], signal)
          : launch('grammar/parse.mjs', ['--examples'], ['ignore', 'pipe', 'pipe'], signal)
        let text = ''
        const keep = chunk => { text = (text + chunk).slice(-4000) }
        child.stdout.setEncoding('utf8').on('data', keep)
        child.stderr.setEncoding('utf8').on('data', keep)
        child.on('error', error => {
          child.stdout.destroy()
          child.stderr.destroy()
          resolve({ ok: false, text: signal.aborted ? '检查运行超时' : `无法运行检查（${error.code ?? '启动失败'}）` })
        })
        child.on('close', code => resolve({ ok: code === 0, text: text || `检查退出码 ${code ?? '无'}` }))
      })
    },
    close() {},
  }
}

function connect(transport, id, timeout, seed, select) {
  let buffer = ''
  let pending
  let failed = false
  const fail = (reason, badAnswer = false) => {
    if (failed) return
    failed = true
    if (pending?.op === 'map') pending.finish(new Error(badAnswer ? reason : missingMap))
    else {
      problem('api', reason)
      pending?.finish(new Error(unavailable))
    }
  }
  const child = transport.api(id, chunk => {
    if (failed) return
    buffer += chunk
    const end = buffer.indexOf('\n')
    if ((end < 0 ? buffer.length : end) > lineLimit) { fail('api.mjs 的回答超过单行长度限制', true); return }
    if (end < 0) return
    if (!pending || end + 1 < buffer.length) { fail('api.mjs 必须按请求逐行回答，每次只回答一行', true); return }
    const line = buffer.slice(0, end)
    buffer = ''
    let value
    try { value = JSON.parse(line) } catch { fail(`${pending.op} 的回答不是合法的单行 JSON`, true); return }
    pending.finish(undefined, value)
  }, fail)
  async function ask(op, args, raw = false) {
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
    if (op === 'map' || raw) return value
    try { return validate(op, value) } catch (error) {
      problem('api', `${op}：${detail(error)}`)
      throw new Error(unavailable)
    }
  }
  return {
    async start(seedOverride = seed) { return (await ask('new', { seed: seedOverride })).state },
    choices: state => ask('choices', { state }),
    choose(state, choice) { select(); return ask('choose', { state, choice }) },
    override(state, choice, outcome) { select(); return ask('choose', { state, choice, outcome }, true) },
    startChoice: (state, choice, outcome) => ask('choose', {
      state, choice, ...(outcome === undefined ? {} : { outcome }),
    }, true),
    rules: () => ask('rules'),
    map: () => ask('map'),
    close() { failed = true; child.close() },
  }
}

const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' }
const directionName = { north: '北', south: '南', east: '东', west: '西' }
const nonempty = value => string(value) && value.trim() !== ''
const pairKey = (a, b) => JSON.stringify(a < b ? [a, b] : [b, a])

async function checkMap(api) {
  const answer = await api.map()
  if (object(answer) && 'error' in answer) throw new Error(missingMap)
  if (!object(answer) || !nonempty(answer.start) || !Array.isArray(answer.places) || !Array.isArray(answer.ways)) {
    throw new Error('map 的回答需要包含起点 start、地方数组 places 和道路数组 ways')
  }
  const places = new Map()
  for (const place of answer.places) {
    if (!object(place) || !nonempty(place.id) || !nonempty(place.name) || !nonempty(place.area)) {
      throw new Error('map 的每个地方都要有编号 id、中文名 name 和所属区 area')
    }
    if (places.has(place.id)) throw new Error(`map 的地方编号重复：${place.id}`)
    const { id, name, area } = place
    places.set(id, { area, title: name === area || name.startsWith(`${area}·`) ? name : `${area}·${name}` })
  }
  if (!places.has(answer.start)) throw new Error(`map 的起点 ${answer.start} 不在 places 里`)

  const straight = new Map()
  const north = new Map()
  const east = new Map()
  for (const way of answer.ways) {
    if (!object(way) || !nonempty(way.from) || !nonempty(way.to) || !nonempty(way.dir)
      || !['walk', 'action'].includes(way.how) || ('bend' in way && typeof way.bend !== 'boolean')) {
      throw new Error('map 的每条路都要有 from、to、dir 和 how（walk 或 action），bend 如果写了须为布尔值')
    }
    const { from, to, dir } = way
    if (!places.has(from) || !places.has(to)) throw new Error(`map 的道路 ${from} → ${to} 有一端不在 places 里`)
    if (places.get(from).area === places.get(to).area) continue
    if (way.how !== 'walk' || way.bend || !Object.hasOwn(opposite, dir)) continue
    if (!straight.has(from)) straight.set(from, new Map())
    if (!straight.get(from).has(to)) straight.get(from).set(to, new Set())
    straight.get(from).get(to).add(dir)
    // A southbound edge makes the same order claim as a northbound edge in reverse.
    const graph = dir === 'north' || dir === 'south' ? north : east
    const [before, after] = dir === 'north' || dir === 'east' ? [from, to] : [to, from]
    if (!graph.has(before)) graph.set(before, new Set())
    graph.get(before).add(after)
  }

  const paired = new Set()
  for (const [from, neighbours] of straight) {
    for (const [to, directions] of neighbours) {
      const reverse = straight.get(to)?.get(from)
      // Handle each unordered pair once. Self-loops are covered by the order check.
      if (from >= to || !reverse) continue
      if ([...directions].some(dir => reverse.has(opposite[dir]))) continue
      paired.add(pairKey(from, to))
      const dir = [...directions].sort()[0]
      const back = [...reverse].sort()[0]
      problem('map', `${places.get(from).title} 往${directionName[dir]}到 ${places.get(to).title}，${places.get(to).title} 往${directionName[back]}又回到 ${places.get(from).title}`)
    }
  }
  checkMapOrder(north, '南北', places, paired)
  checkMapOrder(east, '东西', places, paired)
}

function checkMapOrder(graph, axis, places, paired) {
  const seen = new Set()
  const active = new Map()
  const stack = []
  const push = id => {
    seen.add(id)
    active.set(id, stack.length)
    stack.push({ id, neighbours: (graph.get(id) ?? new Set()).values() })
  }
  for (const id of graph.keys()) {
    if (seen.has(id)) continue
    push(id)
    while (stack.length) {
      const top = stack.at(-1)
      const { value: next, done } = top.neighbours.next()
      if (done) {
        active.delete(top.id)
        stack.pop()
      } else if (!seen.has(next)) push(next)
      else if (active.has(next)) {
        const begin = active.get(next)
        const count = stack.length - begin
        // The reverse-road rule above already decides whether this pair is contradictory.
        if (count === 2 && paired.has(pairKey(next, top.id))) continue
        const route = stack.slice(begin, begin + 5).map(entry => places.get(entry.id).title)
        route.push(count > 5 ? '…' : places.get(next).title)
        problem('map', `${axis}先后绕回原地：${route.join(' → ')}`)
      }
    }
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
    const options = left.choices.filter(choice => choice.kind !== 'cancel')
    if (i === 41 || options.length === 0 || remaining() < 2) return
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0
    const choice = options[Math.floor(random / 2 ** 32 * options.length)].id
    const first = await a.choose(x, choice)
    const second = await b.choose(y, choice)
    for (const field of ['text', 'said', 'replies', 'step', 'changes', 'outcome']) {
      if (!isDeepStrictEqual(first[field], second[field])) problem('replay', `第 ${i} 步的 ${field} 不同`)
    }
    if (!checks.replay.ok) return
    x = first.state
    y = second.state
  }
}

const optionDepthLimit = 12
const choiceName = ({ label, id }) => `${label}（${id}）`
const isNavigation = result => !result.step && !result.changes.length && result.said === undefined
const outcome = result => JSON.stringify([[...result.changes].sort(), result.replies ?? []])
const setKey = signatures => JSON.stringify([...signatures].sort())
const sameMenu = (left, right) => left.mode === 'menu' && right.mode === 'menu'
  && left.choices.length === right.choices.length
  && left.choices.every((choice, index) => choice.kind === right.choices[index].kind && choice.label === right.choices[index].label)

function routeTo(node) {
  const route = []
  for (; node.via; node = node.parent) route.push(node)
  return route.reverse()
}

const menuName = node => ['开局', ...routeTo(node).map(({ via }) => choiceName(via))].join(' → ')

function groupBy(items, key) {
  const groups = new Map()
  for (const item of items) {
    const value = key(item)
    if (!groups.has(value)) groups.set(value, [])
    groups.get(value).push(item)
  }
  return groups
}

async function confirmRepeated(api, groups, remaining, seed) {
  let uncertain = 0
  let limited = 0
  const offset = seed <= Number.MAX_SAFE_INTEGER - 2 ? 1 : -1
  for (const attempt of [1, 2]) {
    if (!groups.length) break
    const allowance = Math.floor(remaining() / (3 - attempt))
    const reserve = remaining() - allowance
    const rootState = await api.start(seed + offset * attempt)
    const visited = new Map()
    const surfaces = new Map()
    async function surface(state) {
      if (!surfaces.has(state)) surfaces.set(state, await api.choices(state))
      return surfaces.get(state)
    }
    async function follow(node) {
      let state = rootState
      let transition
      for (const part of routeTo(node)) {
        if (!visited.has(part)) {
          const answer = await surface(state)
          if (!answer.choices.some(choice => isDeepStrictEqual(choice, part.via))) return
          if (remaining() <= reserve) {
            limited++
            return
          }
          const result = await api.choose(state, part.via.id)
          visited.set(part, { state, result, answer: await surface(result.state) })
        }
        transition = visited.get(part)
        state = transition.result.state
      }
      return transition
    }
    async function read(entry, signatures) {
      const next = await follow(entry.destination)
      if (!next) return false
      const { result, answer } = next
      const submenu = result.state !== next.state && answer.mode === 'menu' && isNavigation(result)
      if (submenu !== Boolean(entry.child)) return false
      if (!entry.child) {
        signatures.add(outcome(result))
        return true
      }
      const expected = new Map(entry.child.entries.map(({ choice }) => [choice.id, choice]))
      const options = picks(answer)
      if (options.length !== expected.size || !options.every(choice => isDeepStrictEqual(choice, expected.get(choice.id)))) return false
      for (const child of entry.child.entries) {
        if (!await read(child, signatures)) return false
      }
      return true
    }
    const matches = []
    for (const group of groups) {
      const signatures = new Map()
      for (const entry of group) {
        const leaves = new Set()
        if (await read(entry, leaves)) signatures.set(entry, setKey(leaves))
        else uncertain++
      }
      for (const match of groupBy(signatures.keys(), entry => signatures.get(entry)).values()) {
        if (match.length > 1) matches.push(match)
      }
    }
    groups = matches
  }
  return { groups, uncertain, limited }
}

async function checkOverrides(api, probes, remaining) {
  let tested = 0
  const check = 'outcome_override'
  const evidence = answer => fields(answer, ['step', 'text', 'changes', 'said', 'replies', 'outcome'])
  for (const { state, choice, natural } of probes.values()) {
    const declared = choice.outcomes ?? []
    if (remaining() < declared.length * 2 + 2) {
      problem(check, '抽样受选择预算限制')
      break
    }
    const label = choiceName(choice)
    const origin = await api.choices(state)
    let unknown = '__unknown__'
    while (declared.some(row => row.id === unknown)) unknown += '_'
    const rejected = await api.override(state, choice.id, unknown)
    const code = declared.length ? 'unknown_outcome' : 'outcome_unsupported'
    if (!nonempty(rejected?.error) || rejected.code !== code || 'state' in rejected) {
      problem(check, `「${label}」指定无效结果应返回 ${code}`)
    }
    for (const { id } of declared) {
      try {
        const a = validate('choose', await api.override(state, choice.id, id))
        const menu = await api.choices(a.state)
        const b = validate('choose', await api.override(state, choice.id, id))
        if (a.outcome !== id || !isDeepStrictEqual(evidence(a), evidence(b)) ||
            !isDeepStrictEqual(menu, await api.choices(b.state))) {
          problem(check, `「${label}」不能稳定重做指定结果 ${id}`)
        }
        if (id === natural.outcome) {
          const naturalMenu = await api.choices(natural.state)
          if (!isDeepStrictEqual(evidence(natural), evidence(a)) || !isDeepStrictEqual(naturalMenu, menu)) {
            problem(check, `「${label}」指定自然结果 ${id} 后的公开局面不同`)
          } else {
            for (const next of menu.choices) {
              if (remaining() < 2) break
              const left = await api.choose(natural.state, next.id)
              const right = await api.choose(a.state, next.id)
              if (!isDeepStrictEqual(evidence(left), evidence(right)) ||
                  !isDeepStrictEqual(await api.choices(left.state), await api.choices(right.state))) {
                problem(check, `「${label}」指定自然结果 ${id} 后，继续「${choiceName(next)}」的结果不同，请检查随机数消耗`)
              }
            }
          }
        }
      } catch (error) { problem(check, `「${label}」不能执行指定结果 ${id}：${detail(error)}`) }
    }
    if (!isDeepStrictEqual(origin, await api.choices(state))) problem(check, `「${label}」试演改变了原来的选项`)
    if (!isDeepStrictEqual(evidence(natural), evidence(await api.choose(state, choice.id)))) {
      problem(check, `「${label}」试演改变了原局面的自然结果`)
    }
    tested++
  }
  checks[check].observation = `核对了 ${tested} 类选项的指定结果。`
}

async function sampleMenus(api, remaining, seed) {
  const menus = []
  const seen = new Set()
  const queues = { go: [], open: [], pick: [], continuation: [] }
  const cursor = { go: 0, open: 0, pick: 0, continuation: 0 }
  const cancellations = new Map()
  const probes = new Map()
  const badOutcomes = new Set()
  const depthSkipped = { menus: 0, options: 0 }
  let cancelledSkipped = 0
  let tried = 0
  // Keep part of the choice budget for replaying suspicious matches.
  const reserve = Math.floor(remaining() / 3)
  const canSample = () => remaining() > reserve

  function enqueue(kind, node, entries) {
    if (entries.length) queues[kind].push({ node, entries: entries.values(), left: entries.length })
  }

  function register(node, answer, menuParent, continuing = false) {
    if (!menuParent && seen.has(node.state)) return
    seen.add(node.state)
    node.answer = answer
    if (answer.mode === 'walk') {
      for (const kind of ['go', 'open']) enqueue(kind, node, answer.choices.filter(choice => choice.kind === kind))
      return
    }
    node.menuParent = menuParent
    node.depth = menuParent ? menuParent.depth + 1 : 0
    node.entries = picks(answer).map(choice => ({ node, choice }))
    menus.push(node)
    enqueue(continuing ? 'continuation' : 'pick', node, node.entries)
    return node
  }

  async function cancel(node, answer) {
    if (cancellations.has(node.state)) return cancellations.get(node.state)
    if (!canSample()) {
      cancelledSkipped++
      return
    }
    const result = await api.choose(node.state, answer.choices.at(-1).id)
    if (result.outcome !== undefined) problem('outcome_override', `取消菜单「${menuName(node)}」不应返回 outcome`)
    if (!isNavigation(result)) problem('api', `取消菜单「${menuName(node)}」推进了时间、改变了世界或说了话`)
    const returned = { state: result.state, answer: await api.choices(result.state) }
    cancellations.set(node.state, returned)
    return returned
  }

  async function explore(node, choice, entry) {
    const result = await api.choose(node.state, choice.id)
    const ids = choice.outcomes?.map(row => row.id)
    if (ids ? !ids.includes(result.outcome) : result.outcome !== undefined) {
      if (!badOutcomes.has(choice.id)) problem('outcome_override', `「${choiceName(choice)}」自然结果不符合公布的 outcomes`)
      badOutcomes.add(choice.id)
    }
    if (ids || ['go', 'pick'].includes(choice.kind)) {
      const key = ids ? JSON.stringify([choice.id, ids]) : 'unsupported'
      if (!probes.has(key)) probes.set(key, { state: node.state, choice, natural: result })
    }
    const next = { state: result.state, parent: node, via: choice }
    const answer = result.state === node.state ? node.answer : await api.choices(next.state)
    if (choice.kind === 'open') {
      if (!isNavigation(result)) problem('api', `打开「${menuName(next)}」推进了时间、改变了世界或说了话`)
      if (answer.mode !== 'menu') {
        problem('api', `打开「${menuName(next)}」后没有进入菜单`)
      } else if ((await cancel(next, answer))?.answer.mode === 'menu') {
        problem('api', `取消第一级菜单「${menuName(next)}」后没有回到走路状态`)
      }
    }
    if (entry) {
      tried++
      entry.destination = next
      if (next.state !== node.state && answer.mode === 'menu') {
        const returned = await cancel(next, answer)
        const backToParent = returned && (returned.state === node.state
          || (!sameMenu(answer, node.answer) && sameMenu(returned.answer, node.answer)))
        if (isNavigation(result) || backToParent) {
          if (ids) problem('outcome_override', `展开「${menuName(next)}」不应声明 outcomes`)
          if (!isNavigation(result)) problem('api', `展开「${menuName(next)}」推进了时间、改变了世界或说了话`)
          if (returned && !backToParent && !sameMenu(returned.answer, node.answer)) {
            problem('api', `取消子菜单「${menuName(next)}」后没有回到上一级菜单`)
          }
          let ancestor = node
          while (ancestor && ancestor.state !== next.state) ancestor = ancestor.menuParent
          if (node.depth + 1 >= optionDepthLimit || ancestor) {
            depthSkipped.menus++
            depthSkipped.options += picks(answer).length
          } else entry.child = register(next, answer, node)
          return
        }
      }
      entry.leaf = { signature: outcome(result), changes: result.changes.length > 0 }
    }
    register(next, answer, undefined, !!entry)
  }

  const root = { state: await api.start() }
  register(root, await api.choices(root.state))
  const pending = kind => cursor[kind] < queues[kind].length
  while (canSample() && Object.keys(queues).some(pending)) {
    // Give new places, different objects and menu options separate turns.
    for (const turn of ['open', 'go', 'menu']) {
      const kind = turn === 'menu' ? (pending('pick') ? 'pick' : 'continuation') : turn
      if (!canSample() || !pending(kind)) continue
      const job = queues[kind][cursor[kind]++]
      const item = job.entries.next().value
      if (--job.left) queues[kind].push(job)
      if (turn === 'menu') await explore(job.node, item.choice, item)
      else await explore(job.node, item)
    }
  }

  const budgetOptions = menus.flatMap(node => node.entries).filter(entry => !entry.destination).length
  const budgetMenus = menus.filter(node => node.entries.length && node.entries.every(entry => !entry.destination)).length
  const pendingEntrances = ['go', 'open'].reduce((count, kind) =>
    count + queues[kind].slice(cursor[kind]).reduce((sum, job) => sum + job.left, 0), 0)
  const sampledMenus = menus.filter(node => node.entries.some(entry => entry.destination)).length
  const coverage = `试了 ${sampledMenus} 个菜单、${tried} 个选项。预算未试 ${budgetMenus} 个菜单、${budgetOptions} 个已知选项、${pendingEntrances} 个走路或打开入口、${cancelledSkipped} 个取消。深度或循环限制未试 ${depthSkipped.menus} 个菜单、${depthSkipped.options} 个已知选项。`
  for (const name of outcomeChecks) {
    checks[name].observation = coverage
    if (!sampledMenus) problem(name, '没有试到含可选项的菜单')
    if (budgetOptions || pendingEntrances || cancelledSkipped) problem(name, '抽样受选择预算限制')
    if (depthSkipped.menus) problem(name, '抽样受菜单深度或循环限制')
  }

  const candidates = []
  // Children are registered after their parent. Fold their leaves into each entry.
  for (let i = menus.length - 1; i >= 0; i--) {
    const node = menus[i]
    for (const entry of node.entries) {
      if (entry.leaf) {
        entry.signatures = new Set([entry.leaf.signature])
        entry.hasChanges = entry.leaf.changes
        entry.complete = true
      } else if (entry.child) {
        const children = entry.child.entries
        entry.signatures = new Set(children.flatMap(child => [...(child.signatures ?? [])]))
        entry.hasChanges = children.some(child => child.hasChanges)
        entry.complete = children.every(child => child.complete)
      }
    }
    const complete = node.entries.filter(entry => entry.complete)
    const empty = complete.filter(entry => !entry.hasChanges)
    if (empty.length > 1) {
      problem('option_effects', `菜单「${menuName(node)}」没有后果的选项：${empty.map(({ choice }) => choiceName(choice)).join('、')}`)
    }
    for (const group of groupBy(complete, entry => setKey(entry.signatures)).values()) {
      if (group.length > 1) candidates.push(group)
    }
  }
  const { groups, uncertain, limited } = await confirmRepeated(api, candidates, remaining, seed)
  await attempt('outcome_override', () => checkOverrides(api, probes, remaining))
  checks.distinct_effects.observation += `换种子后有 ${uncertain} 个待比选项无法复查，其中 ${limited} 个受复查预算限制。`
  if (limited) problem('distinct_effects', '重复后果的复查受选择预算限制')
  for (const group of groups) {
    const { node } = group[0]
    problem('distinct_effects', `菜单「${menuName(node)}」后果和回答相同的选项：${group.map(({ choice }) => choiceName(choice)).join('、')}`)
  }
}

async function countRules(api) {
  const { rules: listed } = await api.rules()
  rules.count = 0
  rules.counted = 0
  let examples = new Set()
  try {
    const base = JSON.parse(readFileSync(values['example-rules'] ?? new URL('../rules/base.json', import.meta.url), 'utf8'))
    examples = new Set(base.rules_example.map(rule => rule.id))
  } catch { /* A standalone copy may not have the example rules. */ }
  for (const rule of listed) {
    if (rule.problems.length) {
      if (values['rules-only']) continue
      const detail = rule.problems.join('；')
      problem('rules', `${rule.id}：${values.json ? detail : detail.slice(0, 1000)}`,
        values.json ? rule.problems.map(item => `${rule.id}：${item}`) : undefined)
    } else {
      rules.count++
      if (!examples.has(rule.id)) rules.counted++
    }
  }
}

function checkConsequences(world) {
  const name = 'consequences'
  const file = 'story/consequences.json'
  let entries
  try { entries = JSON.parse(readFileSync(resolve(world, file), 'utf8')) } catch (error) {
    problem(name, error.code === 'ENOENT' ? `缺少 ${file}` : `无法读取 ${file} 中的 JSON`)
    return
  }
  if (!Array.isArray(entries)) { problem(name, `${file} 应当是数组`); return }
  const insideChecks = (root, path) => {
    const tail = relative(resolve(root, 'checks'), path)
    return tail && tail !== '..' && !tail.startsWith('..' + sep) && !isAbsolute(tail)
  }
  const hasCheck = path => {
    const target = resolve(world, path)
    if (isAbsolute(path) || !insideChecks(world, target)) return false
    try { return insideChecks(realpathSync(world), realpathSync(target)) && statSync(target).isFile() }
    catch { return false }
  }
  for (const [index, entry] of entries.entries()) {
    const label = `${file} 第 ${index + 1} 项`
    if (!object(entry) || !['fact', 'about', 'check'].every(key => string(entry[key]) && entry[key].trim())) {
      problem(name, `${label} 应当有非空的 fact、about 和 check`)
    } else if (!hasCheck(entry.check)) problem(name, `${label} 的 check 找不到 checks/ 下的文件：${entry.check}`)
  }
}

async function run(world, seed, budget, timeout, transport) {
  const grammar = attempt('grammar', async () => {
    const result = await transport.check('grammar', Math.max(1, deadline - Date.now()))
    if (!result.ok) {
      const lines = result.text.trimEnd().split(/\r?\n/).slice(-5).filter(Boolean)
      for (const line of lines.length ? lines : ['沟通语法检查失败']) problem('grammar', line)
    }
  })
  const kit = attempt('kit', async () => {
    if (!existsSync(resolve(world, 'checks/kit/selftest.mjs'))) {
      problem('kit', '还没有 checks/kit（它是什么、要提供什么，见 records/base-checks.md）')
      return
    }
    const result = await transport.check('kit', Math.max(1, deadline - Date.now()))
    if (!result.ok) for (const line of result.text.trim().split(/\r?\n/)) problem('kit', line || '检查工具自测失败')
  })
  try {
    if (!existsSync(resolve(world, 'api.mjs'))) {
      problem('api', '工作目录根上没有 api.mjs')
      for (const name of ['replay', ...outcomeChecks, 'rules', 'map', 'outcome_override', 'position', 'starts']) problem(name, unavailable)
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
      await attempt('rules', () => countRules(api))
      await attempt('replay', async () => {
        const other = connect(transport, 1, timeout, seed, select)
        const replayBudget = Math.floor(budget / 5)
        try { await replay(api, other, seed, () => replayBudget - used) } finally { other.close() }
      })
      try { await sampleMenus(api, remaining, seed) } catch (error) {
        for (const name of outcomeChecks) problem(name, detail(error))
      }
    } finally { api.close() }
    const mapApi = connect(transport, 2, timeout, seed, select)
    try { await attempt('map', () => checkMap(mapApi)) } finally { mapApi.close() }
    await checkStarts(world, transport, seed, timeout)
  } finally { await Promise.all([grammar, kit]); transport.close() }
}

async function checkStarts(world, transport, seed, timeout) {
  await attempt('starts', async () => {
    const ids = listStarts(world)
    for (const id of ids) {
      await attempt('starts', async () => {
        const entry = readStart(world, id)
        const api = connect(transport, 3, timeout, seed, () => {})
        try {
          await replayStart(api, id, entry, async (position, option, want, broken) => {
            const result = await api.startChoice(position.state, option.id, want)
            if (result?.error !== undefined) throw broken(`公开接口拒绝选择：${result.error}`)
            if (want !== undefined && result?.outcome !== want) throw broken('公开接口没有执行指定的判定结果')
            const record = validate('choose', result)
            return { state: record.state, menu: await api.choices(record.state) }
          })
        } finally { api.close() }
      })
    }
    checks.starts.observation = `已检查 ${ids.length} 条登记路线。`
  })
}

const { values } = parseArgs({ options: {
  world: { type: 'string', default: '.' }, json: { type: 'boolean' }, seed: { type: 'string', default: '1' },
  budget: { type: 'string', default: '3000' }, timeout: { type: 'string', default: '10000' },
  'example-rules': { type: 'string' }, 'rules-only': { type: 'boolean' }, 'consequences-only': { type: 'boolean' },
  'starts-and-position-only': { type: 'boolean' },
} })
const [seed, budget, timeout] = [values.seed, values.budget, values.timeout].map(Number)
if (![seed, budget, timeout].every(Number.isSafeInteger) || budget < 1 || timeout < 1
  || [values.seed, values.budget, values.timeout].some(value => !value.trim())) {
  console.error('seed 要是整数，budget 和 timeout 要是正整数。')
  process.exitCode = 2
} else if (values['consequences-only']) {
  checkConsequences(resolve(values.world))
  console.log(JSON.stringify(checks.consequences))
} else {
  const world = resolve(values.world)
  const transport = process.env.GAMEBOT_CHECK_BROKER === '1' ? broker() : local(world)
  if (values['starts-and-position-only']) {
    try {
      const api = connect(transport, 0, timeout, seed, () => {})
      try {
        await attempt('position', async () => {
          const state = await api.start()
          const menu = await api.choices(state)
          for (const choice of menu.choices) await api.choose(state, choice.id)
        })
      } finally { api.close() }
      await checkStarts(world, transport, seed, timeout)
    } finally { transport.close() }
    console.log(JSON.stringify([checks.position, checks.starts]))
  } else if (values['rules-only']) {
    try {
      if (existsSync(resolve(world, 'api.mjs'))) {
        const api = connect(transport, 0, timeout, seed, () => {})
        try { await attempt('rules', () => countRules(api)) } finally { api.close() }
      }
    } finally { transport.close() }
    console.log(JSON.stringify(rules))
  } else {
    checkConsequences(world)
    await attempt('api', () => run(world, seed, budget, timeout, transport))
    const result = { ok: names.every(name => checks[name].ok), at, checks: names.map(name => checks[name]), rules }
    if (values.json) console.log(JSON.stringify(result))
    else {
      console.log(`基础检查 · ${at}`)
      for (const check of result.checks) {
        console.log(`${check.ok ? '通过' : '未通过'} · ${check.title}`)
        if (check.observation) console.log('  ' + check.observation)
        for (const text of check.problems) console.log(`  - ${text}`)
        if (check.total > check.problems.length) console.log(`  另有 ${check.total - check.problems.length} 条问题`)
      }
      console.log(`规则条数：${rules.count ?? '未取得'}`)
    }
  }
}
