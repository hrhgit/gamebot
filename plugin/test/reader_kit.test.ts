/*
 * 验证批量公开路线工具，以及验收结论可独立于阅读工具提交。
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { applyRuling, archivedRuling, readerVerdict } from '../src/team/reader_verdict.ts'
import { Team } from '../src/team/team.ts'
import { DEFAULT_TEAM_OPTIONS, type BranchIssue, type BranchRecord, type TeamHost } from '../src/team/types.ts'

const cli = fileURLToPath(new URL('../seed/checks/kit/cli.mjs', import.meta.url))
const kit = fileURLToPath(new URL('../seed/checks/kit/host.mjs', import.meta.url))
const run = (world: string, command: string, input: unknown) => JSON.parse(execFileSync(process.execPath,
  [cli, command, JSON.stringify(input), '--world', world, '--json'], { encoding: 'utf8' }))
const verify = (world: string, routes: unknown[]) => JSON.parse(execFileSync(process.execPath,
  [kit, 'verify', world, JSON.stringify({ routes })], { encoding: 'utf8' }))

test('the five stateless commands share public actions, report coverage, and export a registered route', t => {
  const world = mkdtempSync(join(tmpdir(), 'gamebot-kit-stateless-'))
  t.after(() => rmSync(world, { recursive: true, force: true }))
  cpSync(new URL('../seed/records/examples/sample/', import.meta.url), world, { recursive: true })
  cpSync(new URL('../seed/content/', import.meta.url), join(world, 'content'), { recursive: true })
  const walk = run(world, 'walk', { startId: 'ferry', actions: ['ask', 'board'] })
  assert.equal(walk.screens.at(-1).position.ending.id, 'crossed')
  assert.match(walk.screens.find((row: { choice: string }) => row.choice === 'ask').text.join('\n'), /船回来了/)
  const tree = run(world, 'expand', { startId: 'ferry', depth: 2, limit: 1 })
  assert.equal(tree.rows.length, 2)
  assert.ok(tree.omitted > 0)
  const found = run(world, 'find', { startId: 'ferry', ending: 'crossed' })
  assert.equal(found.status, '找到')
  assert.deepEqual(found.routes[0].route.actions.map((row: { choice: string }) => row.choice).slice(-2), ['ask', 'board'])
  assert.equal(run(world, 'find', { startId: 'ferry', ending: 'crossed', moves: 1 }).status, '未证实')
  assert.equal(run(world, 'find', { startId: 'ferry', choice: 'missing' }).status, '未证实')
  assert.match(run(world, 'find', { startId: 'ferry', choice: 'board' }).routes[0].choiceStatus, /可执行/)
  const print = (command: string, input: unknown) => execFileSync(process.execPath,
    [cli, command, JSON.stringify(input), '--world', world], { encoding: 'utf8' })
  assert.match(print('walk', { startId: 'ferry', actions: ['ask'] }), /范围.*只重放[\s\S]*走法 \{"seed":/)
  assert.match(print('expand', { startId: 'ferry', depth: 1 }), /已到深度上限/)
  assert.match(print('compare', { startId: 'ferry', choices: ['ask', 'leave'] }), /静态声明，后续可达性未核对/)
  assert.match(print('refs', { key: 'asked' }), /只查内容声明/)
  const compared = run(world, 'compare', { startId: 'ferry', choices: ['ask', 'leave'] })
  assert.deepEqual(compared.cases.map((row: { writes: string[] }) => row.writes), [['fact:asked'], ['fact:left', 'ending']])
  assert.ok(compared.cases[0].readLater[0].readers.some((row: { id: string }) => row.id === 'return/board'))
  const refs = run(world, 'refs', { key: 'asked' })
  assert.ok(refs.rows.some((row: { id: string; file: string }) => row.id === 'return/board' && row.file === 'api.mjs'))
  const exported = run(world, 'export', { startId: 'ferry', actions: ['ask', 'board'], id: 'worked',
    author: 'a2', name: '渡口', why: '试收场', expect: '已过河', file: join(world, 'records/starts/worked.json') })
  assert.equal(exported.author, 'a2')
  assert.equal(run(world, 'walk', { startId: 'worked' }).screens.at(-1).position.ending.id, 'crossed')
})

test('find distinguishes a disabled target and text output discloses unknown dependencies', t => {
  const world = mkdtempSync(join(tmpdir(), 'gamebot-find-disabled-'))
  t.after(() => rmSync(world, { recursive: true, force: true }))
  cpSync(new URL('../seed/records/examples/sample/', import.meta.url), world, { recursive: true })
  cpSync(new URL('../seed/content/', import.meta.url), join(world, 'content'), { recursive: true })
  renameSync(join(world, 'api.mjs'), join(world, 'original.mjs'))
  writeFileSync(join(world, 'api.mjs'), `
    import { createApi as create } from './original.mjs';
    export function createApi() { return request => {
      const result = create().respond(request);
      if (request.op === 'choices') result.choices = result.choices.map(row =>
        row.id === 'board' ? { ...row, disabled: true, reason: '船尚未停稳' } : row);
      if (request.op === 'content') result.menus[1].options[0].needs = { custom: 'unlisted' };
      return result;
    }; }`)
  const found = run(world, 'find', { startId: 'ferry', choice: 'return/board' })
  assert.equal(found.status, '未证实')
  assert.deepEqual(found.routes, [])
  const route = { startId: 'ferry', actions: ['ask'] }, action = { choice: 'board' }
  assert.match(verify(world, [{ route, action }])[0].error, /没有可执行/)
  assert.match(verify(world, [{ route, action, arrival: true }])[0].actionUnavailable, /没有可执行/)
  const refs = execFileSync(process.execPath, [cli, 'refs', '{"key":"asked"}', '--world', world], { encoding: 'utf8' })
  assert.match(refs, /依赖未知.*未声明 reads.*return\/board/)
})

test('a reader can finish without opening an optional tool, and broken hard evidence is rejected', async t => {
  const world = mkdtempSync(join(tmpdir(), 'gamebot-reader-verdict-'))
  t.after(() => rmSync(world, { recursive: true, force: true }))
  cpSync(new URL('../seed/records/examples/sample/', import.meta.url), world, { recursive: true })
  cpSync(new URL('../seed/content/', import.meta.url), join(world, 'content'), { recursive: true })
  const previous: BranchIssue[] = [{ id: 'r1-h5', text: '目标不可到达', kind: 'hard', required: true }]
  const options = { attempt: 7, recheck: true, previous, verify: async (routes: unknown[]) => verify(world, routes) }
  const answer = { walkable: true, complete: true, rich: true, text: '审读通过。',
    observation: JSON.stringify({ route: { startId: 'ferry', actions: ['ask', 'board'] }, text: '问过后能登船并收场。' }) }
  await assert.rejects(readerVerdict({ ...answer, rich: false }, options), /验收未完成/)
  await assert.rejects(readerVerdict({ ...answer, observation: undefined }, options), /通过须附/)
  await assert.rejects(readerVerdict({ ...answer, text: '' }, options), /验收未完成/)
  const result = await readerVerdict(answer, options)
  assert.equal(result.pass, true)
  assert.deepEqual(result.issues?.map(row => [row.id, row.verification, row.required]), [['r1-h5', '未核实', false]])
  await assert.rejects(readerVerdict({ ...answer, hard: [
    JSON.stringify({ text: '走不通', route: { startId: 'ferry', actions: [] }, action: { choice: '不存在' },
      expected: '进入新菜单', observed: '没有新菜单' }),
  ] }, options), /路线不能重放.*不存在/)
  const effectHard = JSON.stringify({ effect: true, text: '这次选择没有在后续被承认',
    route: { startId: 'ferry', actions: ['ask'] }, action: { choice: 'board' },
    expected: '后续承认先前等待', observed: '没有提到等待' })
  const negative = await readerVerdict({ ...answer, rich: false, hard: [effectHard] },
    { ...options, recheck: false, requireEffectEvidence: true })
  assert.equal(negative.pass, false)
  assert.equal(negative.rich, false)
  const reachable = await readerVerdict(answer, { ...options, reachable: new Set(['r1-h5']) })
  assert.equal(reachable.pass, false)
  assert.equal(reachable.issues?.[0].required, true)
  assert.equal(applyRuling(reachable, { ...result, resolved: ['r1-h5'], ruling: 'pass' }).pass, false)
  assert.equal(applyRuling(reachable, { ...result, issues: [], resolved: ['r1-h5'], resolvedEvidence: { 'r1-h5': '观察了收场' }, ruling: 'pass' }).pass, true)
  const resolved = await readerVerdict({ ...answer, resolved: ['r1-h5 船位在后续选择中被读取。'] }, options)
  assert.deepEqual(resolved.issues, [])
})

test('hard evidence distinguishes deterministic API failures, transient ones and the visited public scene', async t => {
  const world = mkdtempSync(join(tmpdir(), 'gamebot-fault-evidence-'))
  t.after(() => rmSync(world, { recursive: true, force: true }))
  cpSync(new URL('../seed/records/examples/sample/', import.meta.url), world, { recursive: true })
  cpSync(new URL('../seed/content/', import.meta.url), join(world, 'content'), { recursive: true })
  renameSync(join(world, 'api.mjs'), join(world, 'original.mjs'))
  const wrap = (failure: string) => writeFileSync(join(world, 'api.mjs'),
    `import { createApi as create } from './original.mjs'; export async function createApi() {
      const api = await create(); let attempts = 0;
      return request => request.op === 'choose' && request.choice === 'board' && (${failure})
        ? { error: '船闸打不开' } : (typeof api === 'function' ? api(request) : api.respond(request));
    }`)
  const route = { startId: 'ferry', actions: ['ask'] }
  const action = { choice: 'board' }
  wrap('true')
  const [fault, proofScene, empty] = verify(world, [{ route, action }, route, { seed: 1, actions: [] }])
  assert.match(fault.fault, /船闸打不开/)
  assert.equal(fault.before, proofScene.mainId)
  assert.match(empty.error, /至少/)
  const answer = { walkable: true, complete: true, rich: true, text: '实查',
    hard: [JSON.stringify({ text: '船闸打不开', route, action, expected: '登船', observed: '接口拒绝' })] }
  const verdict = await readerVerdict(answer, { attempt: 2, recheck: true, previous: [],
    main: [proofScene.mainId], verify: async () => [fault] })
  assert.equal(verdict.issues?.[0]?.required, true)
  wrap('++attempts === 1')
  assert.match(verify(world, [{ route, action }])[0].error, /未能重复/)
})

if (process.env.GAMEBOT_TRIAL3) test('trial3 b2 preflight sees the stolen prescription unlock a choice in the healer block', () => {
  const world = join(process.env.GAMEBOT_TRIAL3!, 'team/branch-reviews/b2/2/world')
  const result = JSON.parse(execFileSync(process.execPath, [kit, 'preflight', world,
    JSON.stringify({ startId: 'capital', proofId: 'capital-proof', blockId: 'branch:capital_gate' })], { encoding: 'utf8' }))
  assert.equal(result.meaningful, true)
  assert.equal(result.gates, true)
  const steal = result.proof.find((scene: { route: { actions: Array<{ choice: string }> } }) => scene.route.actions.at(-1)?.choice === 'heal_steal')
  assert.ok(steal)
  assert.ok(result.proof.some((scene: { choices: Array<{ id: string; disabled?: boolean }> }) =>
    scene.choices.some(option => option.id === 'heal_show_prescription' && !option.disabled)))
})

if (process.env.GAMEBOT_TRIAL3) test('trial3 archived adjudication cancels queued attempt 8 and leaves the side issue for review', async t => {
  const root = process.env.GAMEBOT_TRIAL3!
  const branch = (JSON.parse(readFileSync(join(root, 'team/state.json'), 'utf8')).branches as BranchRecord[]).find(row => row.id === 'b1')!
  const dir = join(root, 'team/branch-reviews/b1/7')
  const ruling = JSON.parse(readFileSync(join(dir, 'arbiter/verdict.json'), 'utf8'))
  const history = JSON.parse(readFileSync(join(dir, 'player/session.json'), 'utf8'))
  const revised = archivedRuling(branch, ruling, history)
  assert.equal(revised.attempts, 7)
  assert.equal(revised.conclusion, 'passed')
  assert.ok(!revised.verdict?.issues?.some(row => row.id === 'r1-h5'))
  const side = revised.pendingIssues?.find(row => row.id === 'r7-judge')
  assert.equal(side?.required, false)
  assert.ok(side?.route)
  assert.equal(verify(join(dir, 'world'), [side.route])[0].error, undefined)
  assert.deepEqual(run(join(dir, 'world'), 'walk', side.route).screens.at(-1).choices.map((row: { kind: string }) => row.kind), ['cancel'])
  assert.equal(side.text, '偷包卖给阿桂后没有收场')
  const temp = mkdtempSync(join(tmpdir(), 'gamebot-trial3-migration-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const attempt = join(temp, 'team/branch-reviews/b1/7')
  mkdirSync(join(attempt, 'arbiter'), { recursive: true })
  mkdirSync(join(attempt, 'player'))
  mkdirSync(join(temp, 'world'))
  for (const file of ['arbiter/verdict.json', 'player/session.json']) cpSync(join(dir, file), join(attempt, file))
  cpSync(join(root, 'team/state.json'), join(temp, 'team/state.json'))
  const old = JSON.parse(readFileSync(join(temp, 'team/state.json'), 'utf8'))
  assert.ok(old.queue.some((job: { branchId: string }) => job.branchId === 'b1'))
  const team = new Team({ ...DEFAULT_TEAM_OPTIONS, dir: join(temp, 'team'), workDir: join(temp, 'world') },
    { state: () => 'idle' } as unknown as TeamHost, { summarize: async () => '', player: async () => '' })
  const status = team.status()
  assert.ok(!status.queue.some(job => job.branchId === 'b1'))
  const migrated = status.branches.find(row => row.id === 'b1')
  assert.equal(migrated?.conclusion, 'passed')
  assert.equal(migrated.attempts, 7)
  assert.ok(migrated.pendingIssues?.some(row => row.id === 'r7-judge'))
})
