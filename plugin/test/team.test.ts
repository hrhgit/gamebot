import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { DEFAULT_TEAM_OPTIONS, OWNER, TOOL_TEXT, Team, charter, createFallback, lineOf } from '../src/team/index.ts'
import type { Member, MemberState, TeamHost, TeamModels, TeamOptions } from '../src/team/index.ts'
import { ModelPool } from '../src/team/pool.ts'

class FakeHost implements TeamHost {
  delivered: Array<{ to: string; text: string }> = []
  notes: Array<{ to: string; text: string }> = []
  halted: string[] = []
  states = new Map<string, MemberState>()
  dead = new Set<string>()
  available = true
  anyModel?: () => boolean
  async ready(): Promise<boolean> { return this.available }
  async create(id: string): Promise<string> { this.states.set(id, 'idle'); return `s-${id}` }
  async revive(member: Member): Promise<boolean> { return !this.dead.has(member.id) }
  deliver(member: Member, text: string): void { this.delivered.push({ to: member.id, text }) }
  note(member: Member, text: string): void { this.notes.push({ to: member.id, text }) }
  halt(member: Member): void { this.halted.push(member.id) }
  state(member: Member): MemberState { return this.states.get(member.id) ?? 'idle' }
  to(id: string): string[] { return this.delivered.filter(item => item.to === id).map(item => item.text) }
}

class FakeModels implements TeamModels {
  digests: Array<{ system: string; prompt: string }> = []
  players: string[] = []
  failPlayer = false
  failDigest = false
  async summarize(system: string, prompt: string): Promise<string> {
    this.digests.push({ system, prompt })
    if (this.failDigest) throw new Error('busy')
    return `当前：在做第 ${this.digests.length} 件事\n已经做完的事\n写了 engine/world.py`
  }
  async player(prompt: string): Promise<string> {
    this.players.push(prompt)
    if (this.failPlayer && this.players.length % 2 === 0) throw new Error('busy')
    return `reply ${this.players.length}`
  }
}

function setup(overrides: Partial<TeamOptions> = {}, dir = mkdtempSync(join(tmpdir(), 'gamebot-team-'))) {
  const host = new FakeHost()
  const models = new FakeModels()
  const options: TeamOptions = { ...DEFAULT_TEAM_OPTIONS, dir, workDir: join(dir, 'world'), nudgeSeconds: 3600, nudgeMaxSeconds: 7200, ...overrides }
  return { host, models, options, dir, team: new Team(options, host, models) }
}

let seq = 0
const event = (type: string, data: Record<string, unknown>) => ({ type, seq: seq++, time: new Date().toISOString(), data })
const said = (text: string) => event('assistant/message', { message: { content: [{ type: 'text', text }] } })
const heard = (text: string) => event('user/message', { content: [{ type: 'text', text }] })
const called = (name: string, args: unknown) => event('tool/call', { name, arguments: JSON.stringify(args) })

test('starting creates the initial members and tells each who the others are', async () => {
  const { team, host, dir } = setup()
  await team.start()
  const status = team.status()
  assert.equal(status.running, true)
  assert.deepEqual(status.members.map(member => member.id), ['a1', 'a2', 'a3'])
  assert.match(host.to('a2')[0]!, /你是 a2，另外还有 a1、a3/)
  assert.match(host.to('a2')[0]!, /DIRECTION\.md/)
  const saved = JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8'))
  assert.equal(saved.members.length, 3)
  assert.equal(saved.next, 4)
  team.dispose()
})

test('a member can speak to one member or to all the others, and working members are not restarted', async () => {
  const { team, host, dir } = setup()
  await team.start()
  host.delivered.length = 0
  host.states.set('a2', 'working')
  assert.match(team.tell('a1', 'a2', '我来做世界表示，你看 records/decisions.md'), /a2（正在工作，下一步之前会看到）/)
  assert.equal(host.to('a2')[0], '【a1 对你说】\n我来做世界表示，你看 records/decisions.md')
  assert.match(team.tell('a3', 'all', '规则文件改名了'), /a1（停着，已被叫起）、a2（正在工作/)
  assert.equal(host.to('a3').length, 0)
  assert.equal(host.to('a1')[0], '【a3 对所有人说】\n规则文件改名了')
  assert.match(team.tell('a1', 'a9', 'x'), /没有叫 a9 的成员/)
  assert.match(team.tell('a1', 'a1', 'x'), /你自己的编号/)
  assert.match(team.tell('a1', 'a2', '   '), /没有内容/)
  assert.match(team.tell(OWNER, 'a1', '先把世界做大'), /a1/)
  assert.equal(host.to('a1').at(-1), '【主人 对你说】\n先把世界做大')
  assert.equal(team.status().messages.length, 3)
  assert.equal(readFileSync(join(dir, 'messages.jsonl'), 'utf8').trim().split('\n').length, 3)
  team.stop()
  host.delivered.length = 0
  assert.match(team.tell('a1', 'a2', '停着的时候留的话'), /队伍停着/)
  assert.equal(host.delivered.length, 0)
  assert.equal(host.notes.at(-1)!.text, '【a1 对你说】\n停着的时候留的话')
  team.dispose()
})

test('looking at a member shows its latest moves, and long activity is folded into a digest', async () => {
  const { team, models } = setup({ digestChars: 600, keepLines: 3 })
  await team.start()
  team.onEvent('s-a1', heard('【系统】队伍刚刚启动。'))
  team.onEvent('s-a1', said('我先读方向说明'))
  team.onEvent('s-a1', called('read_file', { path: 'DIRECTION.md' }))
  const early = await team.look('a2', 'a1')
  assert.match(early, /还没有工作摘要/)
  assert.match(early, /说：我先读方向说明/)
  assert.match(early, /调用：read_file/)
  assert.doesNotMatch(early, /队伍刚刚启动/)
  assert.equal(models.digests.length, 0)
  for (let index = 0; index < 12; index++) team.onEvent('s-a1', said(`第 ${index} 步：${'写规则'.repeat(30)}`))
  const later = await team.look('a2', 'a1')
  assert.ok(models.digests.length >= 1)
  assert.match(models.digests[0]!.prompt, /旧摘要：\n（还没有）/)
  assert.match(models.digests[0]!.prompt, /我先读方向说明/)
  assert.match(later, /工作摘要/)
  assert.match(later, /engine\/world\.py/)
  assert.match(later, /第 11 步/)
  assert.doesNotMatch(later, /说：我先读方向说明/)
  assert.match(team.list('a2'), /a1｜.*当前：在做第 \d+ 件事/)
  assert.match(team.list('a2'), /a2（你）/)
  for (let index = 0; index < 12; index++) team.onEvent('s-a1', said(`后来第 ${index} 步：${'改语法'.repeat(30)}`))
  await team.look('a2', 'a1')
  assert.match(models.digests.at(-1)!.prompt, /旧摘要：\n当前：在做第/)
  assert.match(await team.look('a2', 'a7'), /没有叫 a7 的成员/)
  team.dispose()
})

test('the digest follows a member through a long turn, and a failing digest call is not repeated for every move', async () => {
  const { team, models } = setup({ digestChars: 600, keepLines: 3 })
  await team.start()
  const settle = () => new Promise(resolve => setTimeout(resolve, 5))
  for (let index = 0; index < 12; index++) team.onEvent('s-a1', said(`第 ${index} 步：${'写规则'.repeat(30)}`))
  await settle()
  assert.ok(models.digests.length >= 1)
  assert.match(team.list('a2'), /a1｜.*当前：在做第 \d+ 件事/)

  models.failDigest = true
  const before = models.digests.length
  for (let index = 0; index < 12; index++) team.onEvent('s-a1', said(`后来第 ${index} 步：${'改语法'.repeat(30)}`))
  await settle()
  assert.equal(models.digests.length, before + 1)
  for (let index = 0; index < 12; index++) team.onEvent('s-a1', said(`再后来第 ${index} 步：${'改语法'.repeat(30)}`))
  await settle()
  assert.equal(models.digests.length, before + 1)
  models.failDigest = false
  assert.match(await team.look('a2', 'a1'), /工作摘要/)
  assert.ok(models.digests.length > before + 1)
  team.dispose()
})

test('a member can wait for an answer; the words end the wait instead of being put into its conversation', async () => {
  const { team, host } = setup()
  await team.start()
  host.delivered.length = 0
  host.states.set('a1', 'working')
  const signal = new AbortController().signal
  const waiting = team.wait('a1', 'a2', undefined, signal)
  assert.match(team.list('a3'), /a1｜在等 a2 回话（最多再等约 40 分钟）/)
  assert.equal(team.status().members[0]!.waitingFor, 'a2')
  assert.match(await team.wait('a1', 'a2', undefined, signal), /已经在等了/)
  assert.match(team.tell('a2', 'a1', '表结构定了，见 records/decisions.md D3'), /a1（正在等回话，马上会看到）/)
  assert.equal(await waiting, '【a2 对你说】\n表结构定了，见 records/decisions.md D3')
  assert.equal(host.to('a1').length, 0)
  assert.equal(team.status().members[0]!.waitingFor, null)
  assert.equal(team.status().messages.length, 1)
  // After the wait, words go the usual way again.
  team.tell('a2', 'a1', '再补一句')
  assert.equal(host.to('a1').length, 1)
  team.onEvent('s-a1', heard('【a2 对你说】\n再补一句'))

  // Someone else speaking first also ends the wait, and the member is told who it was.
  const other = team.wait('a1', 'a2', undefined, signal)
  team.tell(OWNER, 'a1', '先把世界做大')
  assert.match(await other, /你在等 a2 ，先送到的是 主人 的话：\n【主人 对你说】\n先把世界做大/)
  team.dispose()
})

test('a wait ends when the time is up, when it is cancelled, or when the team stops', async () => {
  const { team } = setup({ waitMaxMinutes: 0.001 })
  await team.start()
  const signal = new AbortController().signal
  assert.match(await team.wait('a1', 'all', 30, signal), /等了 0 分钟，没有等到任何人的话/)
  const cancel = new AbortController()
  const cancelled = team.wait('a1', 'a2', undefined, cancel.signal)
  cancel.abort()
  assert.match(await cancelled, /等待被打断了/)
  team.stop()
  assert.match(await team.wait('a1', 'a2', undefined, signal), /停止状态/)
  team.dispose()

  const long = setup()
  await long.team.start()
  const stopped = long.team.wait('a2', 'a1', undefined, signal)
  long.team.stop()
  assert.match(await stopped, /队伍停下了/)
  long.team.dispose()
})

test('a wait that could only stall, or that is already answered, returns at once', async () => {
  const { team, host } = setup()
  await team.start()
  const signal = new AbortController().signal
  assert.match(await team.wait('a1', 'a1', undefined, signal), /你自己的编号/)
  assert.match(await team.wait('a1', 'a9', undefined, signal), /没有叫 a9 的成员/)
  const first = team.wait('a2', 'a1', undefined, signal)
  assert.match(await team.wait('a1', 'a2', undefined, signal), /a2 现在也在等回话/)
  team.tell('a1', 'a2', '我这边好了')
  await first
  // Words handed over while the member was working, and not yet seen arriving, mean there is nothing to wait for.
  host.states.set('a3', 'working')
  team.tell('a1', 'a3', '规则文件改名了，看 records')
  assert.match(await team.wait('a3', 'a1', undefined, signal), /已经有话送到你这里了/)
  team.onEvent('s-a3', heard('【a1 对你说】\n规则文件改名了，看 records'))
  const later = team.wait('a3', 'a1', undefined, signal)
  team.tell('a1', 'a3', '好了')
  assert.match(await later, /好了/)
  team.dispose()
})

test('a member that stops is woken again, later and later while it does no work', async () => {
  const { team, host } = setup({ nudgeSeconds: 0.04, nudgeMaxSeconds: 10 })
  await team.start()
  host.delivered.length = 0
  team.onEvent('s-a1', called('write_file', { path: 'engine/world.py' }))
  team.onState('s-a1', 'idle')
  await sleep(150)
  assert.equal(host.to('a1').length, 1)
  assert.match(host.to('a1')[0]!, /你停下来有一会儿了/)
  host.delivered.length = 0
  team.onEvent('s-a1', called('team_list', {}))
  team.onState('s-a1', 'idle')
  team.onState('s-a1', 'working')
  team.onState('s-a1', 'idle')
  await sleep(100)
  assert.equal(host.to('a1').length, 0, 'two turns without work: the wait is four times as long')
  await sleep(300)
  assert.equal(host.to('a1').length, 1)
  host.delivered.length = 0
  team.onState('s-a2', 'idle')
  team.stop()
  await sleep(150)
  assert.equal(host.to('a2').length, 0)
  team.dispose()
})

test('disabling scheduled idle nudges still permits a direct wake', async t => {
  const { team, host } = setup({ nudgeIdleMembers: false, nudgeSeconds: 0.01 })
  t.after(() => team.dispose())
  await team.start()
  host.delivered.length = 0
  team.onEvent('s-a1', called('write_file', { path: 'engine/world.py' }))
  team.onState('s-a1', 'idle')
  await sleep(100)
  assert.equal(team.status().nudgeIdleMembers, false)
  assert.deepEqual(host.to('a1'), [])
  assert.match(team.tell(OWNER, 'a1', '请处理这项反馈'), /已被叫起/)
  assert.deepEqual(host.to('a1'), ['【主人 对你说】\n请处理这项反馈'])
})

test('stopping halts every member; starting again brings back the ones that still exist', async () => {
  const { team, host } = setup()
  await team.start()
  team.stop('手动停止')
  assert.deepEqual(host.halted.sort(), ['a1', 'a2', 'a3'])
  assert.equal(team.status().running, false)
  assert.equal(team.status().reason, '手动停止')
  host.delivered.length = 0
  host.dead.add('a2')
  await team.start()
  assert.deepEqual(team.status().members.map(member => member.id), ['a1', 'a3'])
  assert.match(host.to('a1')[0]!, /队伍重新开始运转了/)
  assert.equal(host.to('a2').length, 0)
  team.dispose()
})

test('the roster and the digests survive a restart of the program', async () => {
  const first = setup({ digestChars: 600, keepLines: 3 })
  await first.team.start()
  for (let index = 0; index < 12; index++) first.team.onEvent('s-a1', said(`第 ${index} 步：${'写规则'.repeat(30)}`))
  await first.team.look('a2', 'a1')
  first.team.tell('a1', 'a2', '记得看 records')
  first.team.dispose()
  const second = setup({ digestChars: 600, keepLines: 3 }, first.dir)
  assert.equal(second.team.shouldResume, true)
  assert.equal(second.team.isRunning, false)
  assert.deepEqual(second.team.status().members.map(member => member.id), ['a1', 'a2', 'a3'])
  assert.match(await second.team.look('a2', 'a1'), /engine\/world\.py/)
  assert.equal(second.team.status().messages.length, 1)
  await second.team.start()
  assert.match(second.host.to('a3')[0]!, /队伍重新开始运转了/)
  second.team.stop()
  second.team.dispose()
  assert.equal(setup({}, first.dir).team.shouldResume, false)
})

test('the stand-in player is asked independently, and one failed call does not lose the others', async () => {
  const { team, models } = setup({ maxSamples: 4 })
  const signal = new AbortController().signal
  assert.equal(await team.player('你站在酒馆里', undefined, signal), 'reply 1')
  const several = await team.player('你站在酒馆里', 9, signal)
  assert.equal(models.players.length, 5)
  assert.match(several, /【第 4 次】/)
  assert.doesNotMatch(several, /【第 5 次】/)
  models.failPlayer = true
  assert.match(await team.player('你站在酒馆里', 2, signal), /这一次调用失败/)
  assert.match(await team.player('  ', 2, signal), /prompt 是空的/)
  assert.equal(team.status().playerCalls, 7)
  team.dispose()
})

test('the run stops after its hours, and the clock carries over a restart of the program', async () => {
  const first = setup({ maxHours: 4 })
  await first.team.start()
  const began = Date.parse(first.team.status().startedAt!)
  first.team.dispose()
  const again = setup({ maxHours: 4 }, first.dir)
  await again.team.start()
  assert.equal(Date.parse(again.team.status().startedAt!), began)
  await again.team.checkLimits(began + 4 * 3_600_000 - 1)
  assert.equal(again.team.status().running, true)
  await again.team.checkLimits(began + 4 * 3_600_000)
  assert.equal(again.team.status().running, false)
  assert.match(again.team.status().reason!, /满 4 小时/)
  assert.equal(again.team.status().startedAt, null)
  assert.ok(again.host.delivered.every(item => !/小时/.test(item.text)))
  await again.team.start()
  assert.ok(Date.parse(again.team.status().startedAt!) > began - 1)
  await again.team.checkLimits(Date.now())
  assert.equal(again.team.status().running, true)
  again.team.dispose()
})

test('the run stops when no model in the pool can serve it', async () => {
  const { team, host } = setup()
  let any = true
  host.anyModel = () => any
  await team.start()
  await team.checkLimits()
  assert.equal(team.status().running, true)
  any = false
  await team.checkLimits()
  assert.equal(team.status().running, false)
  assert.match(team.status().reason!, /没有能用的模型/)
  team.dispose()
})

test('the run stops when the work directory has not changed for the stall time', async () => {
  const { team, options } = setup({ stallMinutes: 60 })
  mkdirSync(join(options.workDir, 'records'), { recursive: true })
  writeFileSync(join(options.workDir, 'a.txt'), 'one')
  await team.start()
  const t0 = Date.now()
  await team.checkLimits(t0)
  writeFileSync(join(options.workDir, 'records', 'checks.md'), 'generated')
  await team.checkLimits(t0 + 59 * 60_000)
  assert.equal(team.status().running, true)
  writeFileSync(join(options.workDir, 'b.txt'), 'two')
  await team.checkLimits(t0 + 61 * 60_000)
  await team.checkLimits(t0 + 120 * 60_000)
  assert.equal(team.status().running, true)
  writeFileSync(join(options.workDir, 'records', 'checks.md'), 'generated again')
  await team.checkLimits(t0 + 121 * 60_000)
  assert.equal(team.status().running, false)
  assert.match(team.status().reason!, /60 分钟没有变化/)
  team.dispose()
})

test('an unavailable member waits to be nudged and continues when it can run', async () => {
  const { team, host } = setup({ nudgeSeconds: 0.01, nudgeMaxSeconds: 0.02 })
  await team.start()
  host.available = false
  team.onError('s-a1', 'Weekly usage limit reached for this model')
  team.onState('s-a1', 'idle')
  await sleep(70)
  assert.equal(team.isRunning, true)
  assert.equal(host.to('a1').length, 1)
  host.available = true
  await sleep(70)
  assert.equal(host.to('a1').length, 2)
  assert.match(host.to('a1')[1]!, /接着做/)
  team.dispose()
})

test('the charter, tool text and member results keep routing details private', async () => {
  const { team, host, models } = setup()
  await team.start()
  const privateWords = ['magpie-anthropic', 'zcode/GLM-5.3-Flash', 'magpie', 'opencode-go/deepseek-v4.1-flash', 'wb', 'cn:deepseek-v4.1-flash', '换模型', '额度']
  const detail = privateWords.join(' ')
  team.note(detail)
  team.onError('s-a1', detail)
  models.player = async () => { throw new Error(detail) }
  const toolText = Object.values(TOOL_TEXT).map(text => typeof text === 'function' ? text(8, 1) : text)
  const visible = [
    charter('a1'), ...toolText, ...host.to('a1'), team.list('a1'), await team.look('a2', 'a1'),
    await team.player('场景', 1, new AbortController().signal),
  ].join('\n')
  for (const word of privateWords) assert.equal(visible.includes(word), false, word)
  assert.equal((await team.look(OWNER, 'a1')).includes(detail), true)
  assert.equal(team.status().log.some(line => line.includes(detail)), true)
  team.dispose()
})

test('recorded events become activity lines; what the harness tells an agent about its session is not something it heard', () => {
  const said = lineOf({ type: 'user/message', seq: 11, time: 1795224595782, data: { content: [{ type: 'text', text: '【a1 对你说】先看数据' }], source: { kind: 'user' }, role: 'user' } })
  assert.equal(said?.kind, 'heard')
  assert.equal(said?.text, '【a1 对你说】先看数据')
  const context = lineOf({ type: 'user/message', seq: 12, time: 1795224595784, data: { content: [{ type: 'text', text: '<system-reminder>Current working directory…</system-reminder>' }], source: { kind: 'runtime-context', form: 'snapshot' }, role: 'user' } })
  assert.equal(context, undefined)
  const call = lineOf({ type: 'tool/call', seq: 18, time: 1795224599570, data: { turn: 1, step: 1, callId: 'c', name: 'read', arguments: '{"file_path":"DIRECTION.md"}' } })
  assert.equal(call?.kind, 'call')
  assert.equal(call?.tool, 'read')
  const end = lineOf({ type: 'turn/end', seq: 124, time: 1795224637429, data: { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } } })
  assert.equal(end?.text, 'aborted')
  assert.equal(lineOf({ type: 'step/start', seq: 9, time: 1, data: { turn: 1, step: 1 } }), undefined)
})

test('a helper call goes to the stand-in model while its own model has no allowance left, and returns to it later', async () => {
  let clock = 0
  let free = false
  const rests: string[] = []
  const used: string[] = []
  const primary = { provider: 'one', model: 'small' }
  const standIn = { provider: 'two', model: 'stand-in' }
  const pool = new ModelPool(1000, line => rests.push(line), () => clock)
  pool.entries = [primary, standIn].map(route => ({ route, found: true }))
  const fallback = createFallback(pool, async () => {}, () => {})
  const run = async ({ model }: typeof primary) => {
    used.push(model)
    if (model === 'small' && !free) throw new Error('rate_limit_error: Rate limit exceeded. Please try again later.')
    return `answer from ${model}`
  }
  // Three samples asked for together all fail on the small model; each still gets an answer and the switch is reported once.
  assert.deepEqual(await Promise.all([fallback.call(primary, run), fallback.call(primary, run), fallback.call(primary, run)]), Array(3).fill('answer from stand-in'))
  assert.equal(rests.length, 1)
  // While the small model rests it is not asked at all.
  used.length = 0
  clock = 500
  assert.equal(await fallback.call(primary, run), 'answer from stand-in')
  assert.deepEqual(used, ['stand-in'])
  // After the rest it is tried again, and used once its allowance is back.
  clock = 1600
  free = true
  assert.equal(await fallback.call(primary, run), 'answer from small')
  // A failure that is not about allowance is not covered up.
  await assert.rejects(fallback.call(primary, async () => { throw new Error('the call ended with "aborted"') }), /aborted/)
  // With no stand-in, or when the stand-in is the model itself, the failure comes through.
  free = false
  pool.entries = [{ route: primary, found: true }]
  await assert.rejects(fallback.call(primary, run), /Rate limit/)
  await assert.rejects(fallback.call(primary, run), /No model is available/)
})
