// JSON result: { ok, at (ISO), checks: [{ name, title, ok, problems, total }],
// rules: { count (without problems), counted (also excludes bundled example ids) } }.
// New checks also report seen, the number of observations made.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { isDeepStrictEqual, parseArgs } from 'node:util'

const names = ['api', 'grammar', 'replay', 'talk_slots', 'talk_replies', 'rules', 'map', 'kit']
const titles = ['出口', '沟通语法', '能重放', '说话时的空和选项', '不同的话有不同的回答', '规则', '地图', '检查工具']
const checks = Object.fromEntries(names.map((name, i) => [name, { name, title: titles[i], ok: true, problems: [], total: 0 }]))
const interactionChecks = {
  menu_flow: '菜单入口、选项与取消',
  inventory: '物品数量与转交',
  dialogue: '说话选词与回应',
  action_feedback: '动作结果与时间',
  clock_text: '昼夜交界与停留描写',
  crossing: '渡河动作与到达场景',
  retreat: '遭遇退场与后续场景',
  ending_flow: '结局切换与可见结算',
}
for (const [name, title] of Object.entries(interactionChecks)) {
  names.push(name)
  checks[name] = { name, title, ok: true, problems: [], total: 0, seen: 0 }
}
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
    if (op === 'map') return value
    try { return validate(op, value) } catch (error) {
      problem('api', `${op}：${detail(error)}`)
      throw new Error(unavailable)
    }
  }
  return {
    async start(seedOverride = seed) { return (await ask('new', { seed: seedOverride })).state },
    choices: state => ask('choices', { state }),
    choose(state, choice) { select(); return ask('choose', { state, choice }) },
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
    places.set(id, name === area || name.startsWith(`${area}·`) ? name : `${area}·${name}`)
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
      paired.add(pairKey(from, to))
      if ([...directions].some(dir => reverse.has(opposite[dir]))) continue
      const dir = [...directions].sort()[0]
      const back = [...reverse].sort()[0]
      problem('map', `${places.get(from)} 往${directionName[dir]}到 ${places.get(to)}，${places.get(to)} 往${directionName[back]}又回到 ${places.get(from)}`)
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
        const route = stack.slice(begin, begin + 5).map(entry => places.get(entry.id))
        route.push(count > 5 ? '…' : places.get(next))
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

const observe = (name, correct, message) => {
  checks[name].seen++
  if (!correct) problem(name, message)
}

async function selectOption(api, state, key) {
  const answer = await api.choices(state)
  const option = answer.choices.find(choice => choice.id === key || choice.label === key)
  if (!option) throw new Error(`走查路线缺少选项 ${key}`)
  return api.choose(state, option.id)
}

async function walkTo(api, directions, state) {
  state ??= await api.start()
  for (const direction of directions) state = (await selectOption(api, state, `move:${direction}`)).state
  return state
}

async function leaveMenus(api, state) {
  for (let i = 0; i < 8; i++) {
    const answer = await api.choices(state)
    if (answer.mode === 'walk') return state
    const next = await api.choose(state, 'cancel')
    observe('menu_flow', !next.step, '取消居然推进时间')
    state = next.state
  }
  observe('menu_flow', false, '连续取消八次仍停在交互菜单')
  throw new Error('无法回到走路菜单')
}

const chapelRoute = ['south', 'south', 'south']
const wharfRoute = ['east', 'east', 'east', 'south']
const amountOf = label => Number(/×(\d+)$/.exec(label)?.[1] ?? 1)
const nameOf = label => label.replace(/×\d+$/, '')

async function hands(api, state) {
  const surface = await api.choices(state)
  const opener = surface.choices.find(choice => choice.id === 'open:player')
  if (!opener) return new Map()
  const opened = await api.choose(state, opener.id)
  const items = new Map(words(await api.choices(opened.state)).map(choice => [nameOf(choice.label), amountOf(choice.label)]))
  const heading = Number(/（(\d+) 件）/.exec(opener.label)?.[1])
  const sum = [...items.values()].reduce((left, right) => left + right, 0)
  observe('inventory', heading === sum, `${opener.label}的数量与清单 ${sum} 件不一致`)
  return items
}

async function sampleObjects(api, state) {
  for (const entry of (await api.choices(state)).choices.filter(choice => choice.kind === 'open')) {
    const opened = await api.choose(state, entry.id)
    const menu = await api.choices(opened.state)
    observe('menu_flow', words(menu).length > 0, `${entry.label}打开后只剩取消`)
    for (const choice of words(menu)) {
      if (choice.label === '说话') continue
      const result = await api.choose(opened.state, choice.id)
      const next = await api.choices(result.state)
      const path = `${entry.label} → ${choice.label}`
      observe('menu_flow', next.mode === 'walk' || words(next).length > 0, `${path}之后只剩取消`)
      observe('menu_flow', !/选项(?:现在没用|没)了|办法现在用不了|\[object Object\]/.test(result.text), `${path}返回无效选项或对象占位`)
      if (next.mode !== 'walk') await leaveMenus(api, result.state)
      if (/打.桶水|烤.{0,2}手|拨.{0,2}火|点着/.test(choice.label)) {
        const first = result.text.split('\n')[0]
        observe('action_feedback', !result.step || first !== `你${choice.label}。` || !isDeepStrictEqual(menu, next),
          `${path}没有可见结果却推进时间`)
        if (choice.label === '点着') observe('action_feedback', !next.choices.some(item => item.label === choice.label),
          `${path}之后还能再次点着同一件东西`)
      }
      if (choice.label === '摸一摸') {
        observe('action_feedback', result.text.includes(entry.label), `${path}的反馈没说摸的是谁`)
      }
    }
  }
}

async function sampleGifts(api, state) {
  const before = await hands(api, state)
  for (const receiver of (await api.choices(state)).choices.filter(choice => choice.id.startsWith('open:char:'))) {
    const facing = await api.choose(state, receiver.id)
    const give = (await api.choices(facing.state)).choices.find(choice => choice.label === '给东西')
    if (!give) continue
    const picked = await api.choose(facing.state, give.id)
    for (const choice of words(await api.choices(picked.state))) {
      const name = nameOf(choice.label)
      const given = await api.choose(picked.state, choice.id)
      const after = await hands(api, await leaveMenus(api, given.state))
      const refused = /留着吧|还在你手里|没有接|不收/.test(given.text)
      const expected = refused ? 0 : amountOf(choice.label)
      const actual = (before.get(name) ?? 0) - (after.get(name) ?? 0)
      observe('inventory', actual === expected, `${receiver.label} / ${choice.label}：清单少 ${actual}，这次应少 ${expected}`)
      if (refused) observe('inventory', !/用不上钱/.test(given.text) || /币|钱/.test(name),
        `${receiver.label}把退回的「${name}」当成钱`)
      if (!refused) {
        observe('inventory', given.text.split('\n')[0].includes(choice.label), `${receiver.label} / ${choice.label}：反馈没有转交数量`)
      }
    }
  }
}

async function sampleHeldActions(api, state) {
  const before = await hands(api, state)
  const opener = await selectOption(api, state, 'open:player')
  for (const choice of words(await api.choices(opener.state))) {
    const item = await api.choose(opener.state, choice.id)
    for (const action of words(await api.choices(item.state))) {
      if (!/^(数一数|吃一点|吃掉|放下)$/.test(action.label)) continue
      const result = await api.choose(item.state, action.id)
      const name = nameOf(choice.label)
      const initial = before.get(name)
      if (action.label === '数一数') {
        observe('action_feedback', !result.step && result.text.includes(`${name}×${initial}`), `${name}：数一数应报数量且不走拍`)
      } else if (action.label.startsWith('吃')) {
        const after = await hands(api, await leaveMenus(api, result.state))
        observe('inventory', (after.get(name) ?? 0) === initial - 1, `${name}：吃掉后数量不符`)
      } else if (action.label === '放下') {
        const ground = await leaveMenus(api, result.state)
        const opened = await selectOption(api, ground, `open:${choice.id.slice(5)}`)
        const retaken = await selectOption(api, opened.state, '拿起')
        const after = await hands(api, await leaveMenus(api, retaken.state))
        observe('inventory', after.get(name) === initial, `${name}：放下再拿起后数量不符`)
      }
    }
  }
}

async function sampleDialogue(api, state, listener) {
  const facing = await selectOption(api, state, listener)
  const speech = await selectOption(api, facing.state, '说话')
  const types = words(await api.choices(speech.state))
    .filter(choice => ['t:ask', 't:threaten', 't:insult', 't:promise', 't:request', 't:bargain'].includes(choice.id))
  let forceChoices = 0
  for (const type of types) {
    const entered = await api.choose(speech.state, type.id)
    const templates = words(await api.choices(entered.state)).slice(0, 9)
    for (const template of templates) {
      let result = await api.choose(entered.state, template.id)
      while (result.said === undefined) {
        const answer = await api.choices(result.state)
        if (answer.mode !== 'talk') break
        const choices = words(answer)
        if (!choices.length) throw new Error(`${template.label}无法填完`)
        for (const choice of choices) {
          const label = choice.label
          const explicitQuestion = !choice.id.endsWith(':?') || label.startsWith('直接问「')
          const valid = explicitQuestion && !/^(?:某个地方|那个地方|那个人|那样东西|谁|什么|哪一件内情)$/.test(label)
            && !/\[object Object\]|^(?:char|item|loc):[a-z_0-9]+$/.test(label)
          observe('dialogue', valid, `${template.label} / ${answer.slot.name}出现占位「${label}」`)
          if (/撞开|硬来/.test(template.label)) {
            forceChoices++
            observe('dialogue', /门|闸|箱|暗格|盖|笼|桶|罐|锅/.test(label), `${template.label}的目标「${label}」看不出可以撞开`)
          }
        }
        if (type.id === 't:request') {
          for (const alternative of choices.slice(1)) {
            const request = await api.choose(result.state, alternative.id)
            if (request.said !== undefined) await checkConfirmation(api, request)
          }
        }
        result = await api.choose(result.state, choices[0].id)
      }
      if (!result.said) continue
      if (/德性/.test(template.label)) observe('dialogue', !/\bfeels\(/.test(result.said), '用一般心情拼成了对人的责骂')
      if (type.id === 't:request') await checkConfirmation(api, result)
      if (type.id === 't:promise' || type.id === 't:bargain') {
        observe('dialogue', !/把[^。？\n]*(?:给了|交给了)/.test(result.text), `${template.label}被说成了已经交付`)
      }
    }
  }
  if (forceChoices === 0) problem('dialogue', '没有观察到可选的撞开目标')
  const ask = await selectOption(api, speech.state, 't:ask')
  const fear = await selectOption(api, ask.state, 'p:ask.fear')
  const subject = await selectOption(api, fear.state, 'w0:player')
  const open = await selectOption(api, subject.state, 'w1:?')
  observe('dialogue', open.text.split('\n').slice(1).some(line => /回答|「.*」/.test(line)),
    '开放问句问了一个没有记录的事实，听不到回答')
  if (words(await api.choices(speech.state)).some(choice => choice.id === 't:thank')) {
    const thanks = await selectOption(api, speech.state, 't:thank')
    observe('dialogue', !words(await api.choices(thanks.state)).some(choice => choice.id === 'p:thank.give'),
      '还没收到过对方的物品，却可以感谢对方赠物')
  }
}

async function checkConfirmation(api, result) {
  const menu = await api.choices(result.state)
  observe('dialogue', !/你确定你要听[？?]/.test(result.text) || words(menu).some(choice => /继续听|确定|愿意听/.test(choice.label)),
    '回复要求确认，却没有可选的确认项')
}

async function sampleClock(api) {
  let state = await api.start()
  for (let tick = 1; tick <= 22; tick++) {
    const answer = await api.choices(state)
    if (tick <= 4 || tick === 12 || tick === 22) {
      for (const move of answer.choices.filter(choice => choice.id.startsWith('move:'))) {
        const result = await api.choose(state, move.id)
        if (!result.step) continue
        const lines = result.text.split('\n')
        const contradicts = lines.includes('天亮了。') && /天黑着|在夜里|水面是黑的|夜色/.test(lines[0])
        observe('clock_text', !contradicts, `${move.label}同时报告天亮和夜景`)
        observe('clock_text', !/你站了一会儿才/.test(result.text), `${move.label}替玩家停留`)
      }
    }
    state = (await selectOption(api, state, 'wait')).state
  }
}

async function sampleCrossing(api) {
  const dock = await walkTo(api, [...wharfRoute, 'south'])
  const opened = await selectOption(api, dock, 'open:item:ferry_boat')
  let state = opened.state
  for (let i = 0; i < 8; i++) {
    const result = await selectOption(api, state, '自己划过去')
    state = result.state
    if (!/但你过去了|你划过去了/.test(result.text)) continue
    const atBank = await crossingResult(api, dock, result, '划船')
    state = await leaveMenus(api, state)
    if (!atBank) state = (await selectOption(api, state, 'move:east')).state
    const shore = await walkTo(api, ['south', 'south', 'east', 'east', 'east'], state)
    let crossing = shore
    for (let trial = 0; trial < 8; trial++) {
      const wade = await selectOption(api, crossing, '蹚过去')
      if (/踏上干地|蹚过去了/.test(wade.text)) {
        await crossingResult(api, crossing, wade, '蹚水')
        return
      }
      crossing = wade.state
    }
    throw new Error('八次尝试里没有观察到蹚水成功或过水的勉强结果')
  }
}

async function crossingResult(api, from, result, action) {
  const menu = await api.choices(result.state)
  const arrived = /你到了[^。]+。/.test(result.text) && menu.mode === 'walk' &&
    !isDeepStrictEqual(await api.choices(from), menu)
  observe('crossing', arrived, `${action}报告到达对岸，场景却没有切换`)
  return arrived
}

async function sampleRetreat(api, seed) {
  const root = await api.start(seed)
  const camp = await walkTo(api, ['north', 'west', 'west', 'north', 'north', 'north', 'east', 'east', 'east', 'east', 'south', 'south', 'south'], root)
  const torch = await selectOption(api, camp, 'open:item:torch')
  const taken = await selectOption(api, torch.state, '拿起')
  const approach = await walkTo(api, ['north', 'north', 'north', 'west'], taken.state)
  const encounter = await selectOption(api, approach, 'move:south')
  const strategies = words(await api.choices(encounter.state))
  const foe = /被([^挡]+)挡住了/.exec(encounter.text)?.[1]
  if (!foe) return
  for (const option of strategies.filter(choice => /吓退|硬打|等它先动/.test(choice.label))) {
    const result = await api.choose(encounter.state, option.id)
    if (!/跑出视线|转身(?:进了|走了)|赶走了|爬起来就逃/.test(result.text)) continue
    const arrival = await selectOption(api, result.state, 'move:south')
    const menu = await api.choices(arrival.state)
    observe('retreat', arrival.step && !menu.choices.some(choice => choice.label === foe), `${foe}已退场却仍在原地`)
  }
}

async function sampleEndings(api) {
  // Take the public ferry route, walk out at the boundary, then return
  // and resolve a different outcome. The initial ending remains playable.
  let state = await walkTo(api, ['south', 'south', 'east', 'east', 'east'])
  for (const key of ['open:char:ferryman', '给东西', 'pick:item:coin', 'cancel']) {
    state = (await selectOption(api, state, key)).state
  }
  const toBoundary = 'east south south south south south east south west west west west south'.split(' ')
  state = await walkTo(api, toBoundary, state)
  const first = await selectOption(api, state, 'move:south')
  observe('ending_flow', /界碑在这儿/.test(first.text), '到界碑后缺少第一个结局的正文')
  const toPriest = 'north north east north east east east east north north north north north west south west west west'.split(' ')
  state = await walkTo(api, toPriest, first.state)
  const askPriest = (await api.choices(state)).choices.find(choice => choice.label === '请他开口')
  if (askPriest) {
    for (let trial = 0; trial < 8; trial++) {
      const asked = await api.choose(state, askPriest.id)
      state = asked.state
      if (/难度 \d+：成了/.test(asked.text)) break
    }
  }
  for (const key of ['open:char:old_priest', '说话', 't:ask', 'p:ask.know', 'w0:char:old_priest', 'w1:secret:lake_bargain']) {
    state = (await selectOption(api, state, key)).state
  }
  state = await leaveMenus(api, state)
  const toGate = 'north east east east east south south south south south east north west west north west'.split(' ')
  state = await walkTo(api, toGate, state)
  const gate = (await api.choices(state)).choices.find(choice => choice.label === '跟门房说一声')
  if (gate) state = (await api.choose(state, gate.id)).state
  state = await walkTo(api, ['north', 'north'], state)
  const before = await hands(api, state)
  for (const key of ['open:char:steward', '说话', 't:tell', 'p:tell.know', 'w0:player']) {
    state = (await selectOption(api, state, key)).state
  }
  const settled = await selectOption(api, state, 'w1:secret:kings_sleep')
  observe('ending_flow', /手上多了一袋钱/.test(settled.text) && !/界碑在这儿/.test(settled.text),
    '后续结局缺少自己的正文，或又显示了之前的结局')
  const walk = await leaveMenus(api, settled.state)
  const after = await hands(api, walk)
  const total = hand => [...hand.values()].reduce((sum, count) => sum + count, 0)
  observe('ending_flow', total(after) > total(before), '交易已结算，清单里却没有到账')
  const wait = await selectOption(api, walk, 'wait')
  observe('ending_flow', !/手上多了一袋钱|界碑在这儿/.test(wait.text), '下一拍又重复结局正文')
}

async function interactions(api) {
  const root = await api.start()
  const chapel = await walkTo(api, chapelRoute, root)
  const well = await walkTo(api, ['south'], root)
  const wharf = await walkTo(api, wharfRoute, root)
  const rooms = [root, well, chapel, wharf, await walkTo(api, ['west'], chapel)]
  for (const state of rooms) await attempt('menu_flow', () => sampleObjects(api, state))
  for (const state of [root, chapel]) await attempt('inventory', () => sampleGifts(api, state))
  await attempt('inventory', () => sampleHeldActions(api, root))
  await attempt('dialogue', () => sampleDialogue(api, root, 'open:char:child_ti'))
  await attempt('dialogue', () => sampleDialogue(api, chapel, 'open:char:old_priest'))
  await attempt('clock_text', () => sampleClock(api))
  await attempt('crossing', () => sampleCrossing(api))
  await attempt('retreat', async () => {
    await sampleRetreat(api)
    // The supplied seed may roll only unsuccessful attempts. Preserve a
    // deterministic positive control, while treating zero samples as failure.
    if (checks.retreat.seen === 0) await sampleRetreat(api, 1)
  })
  await attempt('ending_flow', () => sampleEndings(api))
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
      for (const name of ['replay', 'talk_slots', 'talk_replies', 'rules', 'map']) problem(name, unavailable)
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
        const replayBudget = Math.floor(budget / 2)
        try { await replay(api, other, seed, () => replayBudget - used) } finally { other.close() }
      })
      try { await talk(api, remaining) } catch (error) {
        for (const name of ['talk_slots', 'talk_replies']) problem(name, detail(error))
      }
      await attempt('menu_flow', () => interactions(api))
    } finally { api.close() }
    const mapApi = connect(transport, 2, timeout, seed, select)
    try { await attempt('map', () => checkMap(mapApi)) } finally { mapApi.close() }
  } finally { await Promise.all([grammar, kit]); transport.close() }
}

const { values } = parseArgs({ options: {
  world: { type: 'string', default: '.' }, json: { type: 'boolean' }, seed: { type: 'string', default: '1' },
  budget: { type: 'string', default: '3000' }, timeout: { type: 'string', default: '10000' },
  'example-rules': { type: 'string' }, 'rules-only': { type: 'boolean' },
} })
const [seed, budget, timeout] = [values.seed, values.budget, values.timeout].map(Number)
if (![seed, budget, timeout].every(Number.isSafeInteger) || budget < 1 || timeout < 1
  || [values.seed, values.budget, values.timeout].some(value => !value.trim())) {
  console.error('seed 要是整数，budget 和 timeout 要是正整数。')
  process.exitCode = 2
} else {
  const world = resolve(values.world)
  const transport = process.env.GAMEBOT_CHECK_BROKER === '1' ? broker() : local(world)
  if (values['rules-only']) {
    try {
      if (existsSync(resolve(world, 'api.mjs'))) {
        const api = connect(transport, 0, timeout, seed, () => {})
        try { await attempt('rules', () => countRules(api)) } finally { api.close() }
      }
    } finally { transport.close() }
    console.log(JSON.stringify(rules))
  } else {
    await attempt('api', () => run(world, seed, budget, timeout, transport))
    for (const name of Object.keys(interactionChecks)) {
      if (checks[name].seen === 0) problem(name, '看了 0 项，没有样本')
    }
    const result = { ok: names.every(name => checks[name].ok), at, checks: names.map(name => checks[name]), rules }
    if (values.json) console.log(JSON.stringify(result))
    else {
      console.log(`基础检查 · ${at}`)
      for (const check of result.checks) {
        console.log(`${check.ok ? '通过' : '未通过'} · ${check.title}${check.seen === undefined ? '' : `（看了 ${check.seen} 项）`}`)
        for (const text of check.problems) console.log(`  - ${text}`)
        if (check.total > check.problems.length) console.log(`  另有 ${check.total - check.problems.length} 条问题`)
      }
      console.log(`规则条数：${rules.count ?? '未取得'}`)
    }
  }
}
