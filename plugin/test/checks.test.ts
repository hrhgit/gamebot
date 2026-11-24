import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { test, type TestContext } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { ReviewGate } from '../src/review/gate.ts'
import { writeFile, writeJSON } from '../src/review/files.ts'
import { TeamChecks } from '../src/team/checks.ts'
import { sandboxedChecks } from '../src/dsh/check_runner.ts'
import type { RunCheckProcess } from '../src/team/checks.ts'
import { DEFAULT_TEAM_OPTIONS, Team, type TeamHost } from '../src/team/index.ts'

const seed = new URL('../seed/', import.meta.url)
const base = fileURLToPath(new URL('checks/base.mjs', seed))
const fixtureApi = readFileSync(new URL('fixtures/check_world.mjs', import.meta.url), 'utf8')
const checkNames = [
  'api', 'grammar', 'replay', 'talk_slots', 'talk_replies', 'rules', 'map', 'kit',
  'menu_flow', 'inventory', 'dialogue', 'action_feedback', 'clock_text', 'crossing', 'retreat', 'ending_flow',
]
const execute = promisify(execFile)

function world(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'gamebot-checks-'))
  const cleanups: (() => void)[] = []
  t.after(() => {
    for (const cleanup of cleanups) cleanup()
    rmSync(root, { recursive: true, force: true })
  })
  const cwd = join(root, 'world')
  cpSync(new URL('grammar/', seed), join(cwd, 'grammar'), { recursive: true })
  mkdirSync(join(cwd, 'checks/kit'), { recursive: true })
  writeFileSync(join(cwd, 'checks/kit/selftest.mjs'), `const config = {}\n${fixtureApi}`)
  return { cwd, dir: join(root, 'team'), cleanups }
}

function api(cwd: string, config: {
  slots?: number; words?: number; sameReply?: boolean; random?: boolean; badRule?: boolean; ruleProblems?: string[]; output?: string
  mapMissing?: boolean; map?: unknown
  brokenNew?: boolean; rulesUnavailable?: boolean
} = {}) {
  writeFileSync(join(cwd, 'api.mjs'), `const config = ${JSON.stringify(config)}\n${fixtureApi}`)
}

async function inspect(cwd: string, args: string[] = []) {
  const { stdout } = await execute(process.execPath, [base, '--world', cwd, '--json', ...args], { timeout: 8000 })
  const result = JSON.parse(stdout)
  return { ...result, checks: Object.fromEntries(result.checks.map((row: { name: string }) => [row.name, row])) }
}

test('all checks pass, map is seventh and example rules are excluded from counted', async t => {
  const { cwd } = world(t)
  api(cwd)
  const result = await inspect(cwd)
  assert.equal(result.ok, true, JSON.stringify(result.checks))
  assert.deepEqual(Object.keys(result.checks), checkNames)
  assert.deepEqual(result.checks.map, { name: 'map', title: '地图', ok: true, problems: [], total: 0 })
  assert.deepEqual(result.rules, { count: 3, counted: 2 })
})

test('rules-only mode requests only the rule list and returns the same valid counts', async t => {
  const { cwd } = world(t)
  api(cwd, { badRule: true })
  const full = await inspect(cwd)
  const rules = full.rules
  assert.equal(full.checks.rules.ok, false)
  writeFileSync(join(cwd, 'api.mjs'), `
    import { appendFileSync } from 'node:fs'
    import { createInterface } from 'node:readline'
    for await (const line of createInterface({ input: process.stdin })) {
      appendFileSync(new URL('./requests.log', import.meta.url), line + '\\n')
      if (JSON.parse(line).op !== 'rules') process.exit(1)
      console.log(JSON.stringify({ rules: [
        { id: 'ferryman_gives_oar_when_paid', problems: [] },
        { id: 'valid', problems: [] },
        { id: 'invalid', problems: ['缺少条件'] },
      ] }))
    }
  `)
  const { stdout } = await execute(process.execPath, [base, '--world', cwd, '--rules-only'], { timeout: 8000 })
  assert.deepEqual(JSON.parse(stdout), { count: 2, counted: 1 })
  assert.deepEqual(readFileSync(join(cwd, 'requests.log'), 'utf8').trim().split('\n').map(line => JSON.parse(line).op), ['rules'])
  api(cwd, { badRule: true })
  const same = await execute(process.execPath, [base, '--world', cwd, '--rules-only'], { timeout: 8000 })
  assert.deepEqual(JSON.parse(same.stdout), rules)
})

test('kit is eighth and reports missing, failed and passing selftests', async t => {
  const { cwd } = world(t)
  api(cwd)
  const file = join(cwd, 'checks/kit/selftest.mjs')
  let result = await inspect(cwd)
  assert.equal(Object.keys(result.checks)[7], 'kit')
  assert.deepEqual(result.checks.kit, { name: 'kit', title: '检查工具', ok: true, problems: [], total: 0 })
  unlinkSync(file)
  result = await inspect(cwd)
  assert.deepEqual(result.checks.kit.problems, ['还没有 checks/kit（它是什么、要提供什么，见 records/base-checks.md）'])
  writeFileSync(file, `const config = { kitFailure: '引擎入口坏了' }\n${fixtureApi}`)
  result = await inspect(cwd)
  assert.equal(result.checks.kit.ok, false)
  assert.match(result.checks.kit.problems[0], /引擎入口坏了/)
})

test('missing API leaves the grammar check independent', async t => {
  const { cwd } = world(t)
  const { checks } = await inspect(cwd)
  assert.equal(checks.grammar.ok, true)
  assert.match(checks.api.problems[0], /没有 api\.mjs/)
  for (const name of ['api', 'replay', 'talk_slots', 'talk_replies', 'rules', 'map']) assert.equal(checks[name].ok, false)
})

const places = [
  { id: 'loc:a', name: '南头', area: '对岸' },
  { id: 'loc:b', name: '东门', area: '银冠城' },
  { id: 'loc:c', name: '驿馆', area: '柳渡' },
]
const walk = (from: string, to: string, dir: string) => ({ from: `loc:${from}`, to: `loc:${to}`, dir, how: 'walk' })
const mapWith = (ways: Array<ReturnType<typeof walk> & { bend?: boolean }>, listed = places) =>
  ({ start: 'loc:a', places: listed, ways })

test('an API without the map request fails only the map check', async t => {
  const { cwd } = world(t)
  api(cwd, { mapMissing: true })
  const result = await inspect(cwd)
  assert.equal(result.ok, false)
  assert.deepEqual(Object.values(result.checks).filter(check => !(check as { ok: boolean }).ok).length, 1)
  assert.deepEqual(result.checks.map.problems, ['api.mjs 还不回答 map 请求（格式见 records/base-checks.md）'])
})

for (const [name, map, problem] of [
  ['wrong response shape', { start: 'loc:a', places: [], ways: {} }, /起点 start、地方数组 places 和道路数组 ways/],
  ['a place without an area', mapWith([], [{ ...places[0]!, area: '' }]), /所属区 area/],
  ['a road with an unknown endpoint', mapWith([walk('a', 'missing', 'east')]), /一端不在 places/],
  ['an unknown start', { ...mapWith([]), start: 'loc:missing' }, /起点 .* 不在 places/],
] as const) {
  test(`map reports ${name}`, async t => {
    const { cwd } = world(t)
    api(cwd, { map })
    const { checks } = await inspect(cwd)
    assert.equal(checks.api.ok, true)
    assert.equal(checks.map.ok, false)
    assert.match(checks.map.problems[0], problem)
  })
}

test('map reports same-direction return roads by place name just once', async t => {
  const { cwd } = world(t)
  api(cwd, { map: mapWith([walk('a', 'b', 'east'), walk('b', 'a', 'east'), walk('a', 'b', 'east')]) })
  const { checks } = await inspect(cwd)
  assert.equal(checks.map.ok, false)
  assert.equal(checks.map.total, 1)
  assert.deepEqual(checks.map.problems, ['对岸·南头 往东到 银冠城·东门，银冠城·东门 往东又回到 对岸·南头'])
})

test('map accepts a reciprocal pair with any matching opposite among parallel roads', async t => {
  const { cwd } = world(t)
  api(cwd, { map: mapWith([
    walk('a', 'b', 'east'), walk('a', 'b', 'north'),
    walk('b', 'a', 'west'), walk('b', 'a', 'south'), walk('b', 'a', 'east'),
  ]) })
  const { checks } = await inspect(cwd)
  assert.equal(checks.map.ok, true)
  assert.deepEqual(checks.map.problems, [])
})

test('the separate map connection works after a previous request corrupts the API stream', async t => {
  const { cwd } = world(t)
  api(cwd, { brokenNew: true })
  const { checks } = await inspect(cwd)
  assert.equal(checks.api.ok, false)
  assert.ok(checks.api.problems.some((text: string) => text.includes('new 的回答不是合法')))
  assert.equal(checks.map.ok, true)
})

test('map reports a north-south order cycle spanning three places once', async t => {
  const { cwd } = world(t)
  api(cwd, { map: mapWith([walk('a', 'b', 'north'), walk('c', 'b', 'south'), walk('c', 'a', 'north'), walk('b', 'a', 'south')]) })
  const { checks } = await inspect(cwd)
  assert.equal(checks.map.ok, false)
  assert.equal(checks.map.total, 1)
  assert.deepEqual(checks.map.problems, ['南北先后绕回原地：对岸·南头 → 银冠城·东门 → 柳渡·驿馆 → 对岸·南头'])
})

test('map shortens a long east-west order cycle', async t => {
  const { cwd } = world(t)
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  api(cwd, { map: mapWith(
    ids.map((id, index) => walk(id, ids[(index + 1) % ids.length]!, 'east')),
    ids.map((id, index) => ({ id: `loc:${id}`, name: `路口${index + 1}`, area: '测试区' })),
  ) })
  const { checks } = await inspect(cwd)
  assert.equal(checks.map.total, 1)
  assert.equal(checks.map.problems[0], '东西先后绕回原地：测试区·路口1 → 测试区·路口2 → 测试区·路口3 → 测试区·路口4 → 测试区·路口5 → …')
})

test('map permits one-way roads and skips bends, other directions and action routes', async t => {
  const { cwd } = world(t)
  api(cwd, { map: mapWith([
    walk('a', 'b', 'east'),
    { ...walk('b', 'a', 'east'), bend: true },
    walk('b', 'a', 'up'),
    { ...walk('b', 'a', 'east'), how: 'action' },
    walk('c', 'b', 'north'),
  ]) })
  const { checks } = await inspect(cwd)
  assert.equal(checks.map.ok, true)
  assert.equal(checks.map.total, 0)
  assert.deepEqual(checks.map.problems, [])
})

for (const [config, problem] of [[{ slots: 2 }, /只填了 2 个空/], [{ words: 2 }, /只有 2 个词/]] as const) {
  test(`talk slots reports ${problem}`, async t => {
    const { cwd } = world(t)
    api(cwd, config)
    const { checks } = await inspect(cwd)
    assert.equal(checks.api.ok, true)
    assert.equal(checks.talk_slots.ok, false)
    assert.ok(checks.talk_slots.problems.some((text: string) => problem.test(text)))
  })
}

test('one changed word must affect the reply', async t => {
  const { cwd } = world(t)
  api(cwd, { sameReply: true })
  const { checks } = await inspect(cwd)
  assert.equal(checks.talk_slots.ok, true)
  assert.equal(checks.talk_replies.ok, false)
  assert.match(checks.talk_replies.problems[0], /「.*」和「.*」的回答相同/)
})

test('independent launches expose non-replayable choices', async t => {
  const { cwd } = world(t)
  api(cwd, { random: true })
  const { checks } = await inspect(cwd)
  assert.equal(checks.replay.ok, false)
  assert.match(checks.replay.problems[0], /第 1 步的 choices 不同/)
})

test('a rule with problems is reported and excluded from both counts', async t => {
  const { cwd } = world(t)
  api(cwd, { badRule: true })
  const { checks, rules } = await inspect(cwd)
  assert.equal(checks.api.ok, true)
  assert.deepEqual(checks.rules.problems, ['test_rule：缺少条件'])
  assert.deepEqual(rules, { count: 2, counted: 1 })
})

test('a failed rules request reports unknown counts and keeps other checks independent', async t => {
  const { cwd } = world(t)
  api(cwd, { rulesUnavailable: true })
  const { checks, rules } = await inspect(cwd)
  assert.equal(checks.rules.ok, false)
  assert.deepEqual(rules, { count: null, counted: null })
  assert.equal(checks.map.ok, true)
})

test('non-JSON output and hung requests fail without hanging the checker', async t => {
  const { cwd } = world(t)
  api(cwd, { output: '日志' })
  assert.match((await inspect(cwd)).checks.api.problems[0], /不是合法的单行 JSON/)
  writeFileSync(join(cwd, 'api.mjs'), 'process.stdin.resume()')
  const result = await inspect(cwd, ['--timeout', '150'])
  assert.match(result.checks.api.problems[0], /超时/)
  assert.equal(result.checks.grammar.ok, true)
})

const runTestProcess: RunCheckProcess = async (args, cwd, timeout, signal) => {
  try {
    const { stdout, stderr } = await execute(process.execPath, args, { cwd, timeout, signal })
    return { code: 0, stdout, stderr, timedOut: false, truncated: false }
  } catch (cause) {
    const error = cause as { code?: number; stdout: string; stderr: string; killed?: boolean }
    return { code: typeof error.code === 'number' ? error.code : null, stdout: error.stdout, stderr: error.stderr, timedOut: !!error.killed, truncated: false }
  }
}

function teamFor({ cwd, dir, cleanups }: ReturnType<typeof world>, maxRules: number) {
  const notices: string[] = []
  const halted: string[] = []
  const remember = (_member: unknown, text: string) => { if (text.includes('records/checks.md')) notices.push(text) }
  const host: TeamHost = {
    create: async id => id, revive: async () => true, state: () => 'idle',
    deliver: remember, note: remember, halt: member => { halted.push(member.id) },
  }
  const team = new Team({ ...DEFAULT_TEAM_OPTIONS, dir, workDir: cwd, initialAgents: 1, maxRules }, host, {
    summarize: async () => '', player: async () => '',
  }, runTestProcess)
  cleanups.push(() => team.dispose())
  return { team, notices, halted }
}

test('manual checks run during generation and when stopped', async t => {
  const fixture = world(t)
  const { cwd, dir } = fixture
  api(cwd)
  mkdirSync(join(cwd, 'checks'), { recursive: true })
  mkdirSync(join(cwd, 'data'))
  writeFileSync(join(cwd, 'checks/base.mjs'), 'throw Error("use the bundled copy")')
  writeFileSync(join(cwd, 'checks/local.mjs'), 'console.log("检查通过")')
  const { team, notices } = teamFor(fixture, 0)
  await team.start()
  assert.equal(team.status().checks, null)
  await team.checkNow()
  assert.equal(team.status().checks?.passed, checkNames.length)
  assert.equal(notices.length, 0)
  const entryCount = () => team.status().log.filter(line => line.includes('检查完成')).length
  const report = readFileSync(join(cwd, 'records/checks.md'), 'utf8')
  assert.match(report, /^<!-- 自动生成，改了会被覆盖 -->/)
  assert.match(report, /检查通过/)
  assert.match(report, /规则条数：3/)
  writeFileSync(join(cwd, 'checks/local.mjs'), 'console.log("检查失败"); process.exitCode = 2')
  team.onModelRequest('a1')
  assert.equal(entryCount(), 1)
  await team.checkNow()
  assert.equal(entryCount(), 2)
  assert.match(notices[0], /^【系统】.*成员的检查有 1 项未通过/)
  await Promise.all([team.checkNow(), team.checkNow()])
  assert.equal(entryCount(), 3)
  assert.equal(notices.length, 1)
  team.stop()
  api(cwd, { badRule: true })
  team.onModelRequest('a1')
  assert.equal(entryCount(), 3)
  await team.checkNow()
  assert.equal(entryCount(), 4)
  assert.equal(notices.length, 2)
  assert.match(notices[1], /基础检查有 1 项未通过（规则）/)
  assert.equal(team.status().running, false)
  assert.equal(JSON.parse(readFileSync(join(dir, 'checks.json'), 'utf8')).members[0].code, 2)
})

test('runtime check guidance comes from the seed and leaves the authors’ checks README intact', async t => {
  const fixture = world(t)
  api(fixture.cwd)
  const memberGuide = join(fixture.cwd, 'checks/README.md')
  const text = '# 作者自己的检查\n跑 checks/local.mjs。\n'
  writeFileSync(memberGuide, text)
  const { team } = teamFor(fixture, 0)
  await team.checkNow()
  const guide = readFileSync(join(fixture.cwd, 'records/base-checks.md'), 'utf8')
  const original = readFileSync(new URL('checks/README.md', seed), 'utf8')
  assert.match(guide, /^<!-- 这份由运行环境生成，改了也会被覆盖；你们自己的检查说明写在 checks\/README.md -->/)
  const expected = original.slice(original.indexOf('## 基础检查怎么看游戏'), original.indexOf('## 检查之外')).trimEnd().replace(/\r\n/g, '\n')
  assert.equal(guide.split(/\r?\n/).slice(2).join('\n').trimEnd(), expected)
  assert.equal(readFileSync(memberGuide, 'utf8'), text)
  assert.match(readFileSync(join(fixture.cwd, 'records/checks.md'), 'utf8'), /基础检查的格式和用法见 \[base-checks\.md\]/)
})

test('counted rules stop the team without giving members the limit', async t => {
  const fixture = world(t)
  const { cwd } = fixture
  api(cwd, { badRule: true })
  mkdirSync(join(cwd, 'checks'), { recursive: true })
  writeFileSync(join(cwd, 'checks/local.mjs'), 'process.exitCode = 2')
  const { team, notices, halted } = teamFor(fixture, 2)
  await team.start()
  assert.equal(team.isRunning, true)
  api(cwd)
  await team.checkNow()
  assert.equal(team.isRunning, false)
  assert.deepEqual(halted, ['a1'])
  assert.match(team.status().reason ?? '', /有效规则 2 条，达到上限 2 条/)
  assert.equal(notices.length, 1)
  assert.doesNotMatch(notices[0], /规则|上限|停止|停下/)
  assert.doesNotMatch(readFileSync(join(cwd, 'records/checks.md'), 'utf8'), /上限|停止|停下/)
})

test('a clean check silences notices and clears deduplication for the same failure after a restart', async t => {
  const fixture = world(t)
  const { cwd, dir } = fixture
  api(cwd, { mapMissing: true })
  const first = teamFor(fixture, 0)
  await first.team.start()
  await first.team.checkNow()
  assert.deepEqual(first.team.status().checks?.failed, ['地图'])
  assert.match(first.notices[0]!, /地图/)
  await first.team.checkNow()
  assert.equal(first.notices.length, 1)

  api(cwd)
  await first.team.checkNow()
  assert.equal(first.notices.length, 1)
  assert.match(readFileSync(join(cwd, 'records/checks.md'), 'utf8'), /通过 · 地图/)
  assert.equal(JSON.parse(readFileSync(join(dir, 'checks.json'), 'utf8')).notified, null)
  first.team.dispose()

  api(cwd, { mapMissing: true })
  const restarted = teamFor(fixture, 0)
  await restarted.team.start()
  await restarted.team.checkNow()
  assert.deepEqual(restarted.notices, first.notices)
})

test('member-check output changes do not repeat notices but a changed exit code does', async t => {
  const fixture = world(t)
  const { cwd } = fixture
  api(cwd)
  mkdirSync(join(cwd, 'checks'), { recursive: true })
  const check = join(cwd, 'checks', 'local.mjs')
  writeFileSync(check, 'console.log("第一次输出"); process.exitCode = 1')
  const { team, notices } = teamFor(fixture, 0)
  await team.start()
  await team.checkNow()
  assert.equal(notices.length, 1)
  writeFileSync(check, 'console.log("第二次输出"); process.exitCode = 1')
  await team.checkNow()
  assert.match(readFileSync(join(cwd, 'records/checks.md'), 'utf8'), /第二次输出/)
  assert.equal(notices.length, 1)
  writeFileSync(check, 'console.log("第二次输出"); process.exitCode = 2')
  await team.checkNow()
  assert.equal(notices.length, 2)
})

test('each new multiple of lightEveryRules asks the members once to compare with LIGHT, also across restarts', async t => {
  const fixture = world(t)
  const { cwd, dir, cleanups } = fixture
  api(cwd)
  const delivered: string[] = []
  const host: TeamHost = {
    create: async id => id, revive: async () => true, state: () => 'idle',
    deliver: (_member, text) => { delivered.push(text) }, note: () => {}, halt: () => {},
  }
  const make = () => {
    const team = new Team({ ...DEFAULT_TEAM_OPTIONS, dir, workDir: cwd, initialAgents: 1, lightEveryRules: 2 }, host, {
      summarize: async () => '', player: async () => '',
    }, runTestProcess)
    cleanups.push(() => team.dispose())
    return team
  }
  const light = () => delivered.filter(text => text.includes('data/light/'))
  const team = make()
  await team.start()
  await team.checkNow()
  assert.equal(light().length, 1)
  assert.match(light()[0]!, /^【系统】有效规则已经有 2 条了/)
  assert.ok(team.status().log.some(line => line.includes('提醒成员对照 LIGHT')))
  await team.checkNow()
  assert.equal(light().length, 1)
  team.dispose()
  const again = make()
  await again.start()
  await again.checkNow()
  assert.equal(light().length, 1)
})

test('sandbox adapter confines the checker, all API processes, the grammar and member checks', async t => {
  const { cwd, dir } = world(t)
  api(cwd)
  const wrapped: string[][] = []
  const wrapper = 'test-sandbox-wrapper'
  const ctx = { get(service: string) {
    if (service === 'sandbox') return { async confine(argv: string[], policy: unknown) {
      assert.deepEqual(policy, { mode: 'workspace-write', workspaceRoot: cwd })
      wrapped.push(argv)
      return { argv: [wrapper, ...argv] }
    } }
    if (service === 'subprocess') return { spawn({ argv, stdio, signal, env }: {
      argv: string[]; stdio: Record<'stdin' | 'stdout' | 'stderr', unknown>; signal: AbortSignal; env: NodeJS.ProcessEnv
    }) {
      assert.equal(argv[0], wrapper)
      const child = spawn(argv[1], argv.slice(2), {
        cwd, env: { ...process.env, ...env }, signal, stdio: [stdio.stdin === 'pipe' ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      })
      const done = new Promise<{ exitCode: number | null }>(resolve => {
        child.on('error', () => { /* A test runner may abort an API worker after the last request. */ })
        child.on('close', exitCode => resolve({ exitCode }))
      })
      const collected = Object.fromEntries((['stdout', 'stderr'] as const).filter(key => stdio[key] !== 'pipe').map(key => {
        let text = ''
        child[key]!.setEncoding('utf8').on('data', value => { text += value })
        return [key, { readFrom: () => ({ text, lossy: false }) }]
      }))
      return { stdin: child.stdin, stdout: child.stdout, stderr: child.stderr, done, collected,
        // The Windows job owner reports EPIPE once its pipe is gone; the runner must not let that escape a timer.
        terminate: () => { child.kill(); throw Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }) },
        waitForExit: async () => { await done; return true } }
    } }
  } } as unknown as Context
  const signal = new AbortController().signal
  const run = sandboxedChecks(ctx)
  const result = await run([base, '--world', cwd, '--json'], cwd, 8000, signal, true)
  assert.equal(JSON.parse(result.stdout).ok, true)
  writeFileSync(join(cwd, 'member.mjs'), 'console.log("成员检查")')
  assert.match((await run(['member.mjs'], cwd, 8000, signal, false)).stdout, /成员检查/)
  assert.deepEqual(wrapped.map(argv => argv[1]).sort(), [base, 'api.mjs', 'api.mjs', 'api.mjs', 'grammar/parse.mjs', 'checks/kit/selftest.mjs', 'member.mjs'].sort())
  wrapped.length = 0
  const checks = new TeamChecks({ ...DEFAULT_TEAM_OPTIONS, dir, workDir: cwd }, run)
  assert.equal(await checks.countRules(signal), 2)
  assert.deepEqual(wrapped.map(argv => argv[1]), [base, 'api.mjs'])
  assert.equal(checks.summary, null)
  await assert.rejects(sandboxedChecks({ get: () => undefined } as unknown as Context)([base], cwd, 8000, signal, true), /沙箱服务不可用/)
})

test('base JSON compares every problem past twenty, while the CLI and team report keep their original limit', async t => {
  const { cwd: play, dir } = world(t)
  const root = join(play, '..')
  const fix = join(root, 'fix')
  const reports = join(root, 'reports')
  mkdirSync(reports)
  const original = Array.from({ length: 26 }, (_, index) => 'broken exit ' + String(index + 1).padStart(2, '0'))
  writeFile(join(play, 'checks/kit/selftest.mjs'), [
    "import { readFileSync } from 'node:fs'",
    "console.log(JSON.parse(readFileSync('kit-errors.json')).join('\\n'))",
    'process.exitCode = 1',
  ].join('\n'))
  writeJSON(join(play, 'kit-errors.json'), original)
  cpSync(play, fix, { recursive: true })
  const { checks } = await inspect(play)
  assert.deepEqual(checks.kit.problems, original)
  const { stdout } = await execute(process.execPath, [base, '--world', play])
  assert.match(stdout, /broken exit 20/)
  assert.doesNotMatch(stdout, /broken exit 21/)
  assert.match(stdout, /另有 6 条问题/)
  const run: RunCheckProcess = async (args, cwd) => {
    const { stdout, stderr } = await execute(process.execPath, args, { cwd })
    return { code: 0, stdout, stderr, timedOut: false, truncated: false }
  }
  const compare = () => new ReviewGate(root, reports, play, fix, dir, run, run, t.signal, base).compare()
  writeJSON(join(fix, 'kit-errors.json'), [...original].reverse())
  assert.deepEqual(await compare(), [])
  writeJSON(join(fix, 'kit-errors.json'), [...original.slice(0, -1), 'new broken exit'])
  const issues = await compare()
  assert.deepEqual(issues.map(row => row.output), ['new broken exit'])
  mkdirSync(dir, { recursive: true })
  const team = new TeamChecks({ ...DEFAULT_TEAM_OPTIONS, dir, workDir: play }, run)
  await team.run(() => true, () => true)
  const markdown = readFileSync(join(play, 'records/checks.md'), 'utf8')
  assert.match(markdown, /broken exit 20/)
  assert.doesNotMatch(markdown, /broken exit 21/)
  assert.match(markdown, /另有 6 条问题/)
})

test('resolving one problem in a rule preserves the other item and reports only newly introduced diagnostics', async t => {
  const { cwd: play, dir } = world(t)
  const root = join(play, '..'), fix = join(root, 'fix'), reports = join(root, 'reports')
  mkdirSync(reports)
  api(play, { ruleProblems: ['缺少条件', '旧问题；包括细节'] })
  cpSync(play, fix, { recursive: true })
  const parsed = await inspect(play)
  assert.deepEqual(parsed.checks.rules.problemItems, ['test_rule：缺少条件', 'test_rule：旧问题；包括细节'])
  const { stdout } = await execute(process.execPath, [base, '--world', play])
  assert.match(stdout, /test_rule：缺少条件；旧问题；包括细节/)
  const run: RunCheckProcess = async (args, cwd) => {
    const { stdout, stderr } = await execute(process.execPath, args, { cwd })
    return { code: 0, stdout, stderr, timedOut: false, truncated: false }
  }
  const compare = () => new ReviewGate(root, reports, play, fix, dir, run, run, t.signal, base).compare()
  api(fix, { ruleProblems: ['旧问题；包括细节'] })
  assert.deepEqual(await compare(), [])
  api(fix, { ruleProblems: ['旧问题；包括细节', '新问题；保持一条'] })
  const issues = await compare()
  assert.deepEqual(issues.map(row => row.entries), [['test_rule：新问题；保持一条']])
})
