/*
 * 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
 */
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { runPlaytestPlayer } from '../src/dsh/playtest_player.ts'
import { readerLifecycle } from './reader_lifecycle_fixture.ts'
import { DEFAULT_TEAM_OPTIONS, Team, TOOL_TEXT } from '../src/team/index.ts'
import type { PlaytestRequest, ReviewRunner, TeamHost, TeamOptions } from '../src/team/index.ts'

const models = { summarize: async () => '', player: async () => '' }
const hold = (signal: AbortSignal) => sleep(60_000, undefined, { signal })
const outcome = { feedbackPath: 'records/review.md', deliveries: {} }

async function until(predicate: () => boolean) {
  for (let index = 0; index < 500 && !predicate(); index++) await sleep(5)
  assert.ok(predicate(), 'the expected state was reached')
}

function fixture(t: TestContext, play: NonNullable<TeamHost['playtest']>, overrides: Partial<TeamOptions> = {}, review?: ReviewRunner) {
  const workDir = mkdtempSync(join(realpathSync(tmpdir()), 'gamebot-playtest-'))
  const dir = join(workDir, 'team')
  const root = join(dir, 'playtests')
  const options = { ...DEFAULT_TEAM_OPTIONS, dir, workDir, nudgeSeconds: 3600, ...overrides }
  const delivered: Array<{ id: string; text: string }> = []
  const requests: PlaytestRequest[] = []
  const cleaned: string[] = []
  const host: TeamHost = {
    async create(id) { return id },
    async revive() { return true },
    deliver(member, text) { delivered.push({ id: member.id, text }) },
    note() {}, halt() {}, state: () => 'idle',
    async playtest(request) {
      requests.push(request)
      await play(request)
    },
    async cleanupPlaytest(attemptDir) {
      assert.ok(existsSync(attemptDir))
      cleaned.push(basename(attemptDir))
    },
  }
  const teams: Team[] = []
  const create = () => {
    const team = new Team(options, host, models, undefined, review)
    teams.push(team)
    return team
  }
  t.after(async () => {
    for (const team of teams) team.dispose()
    await until(() => teams.every(team => team.status().playtestsInProgress === 0))
    const target = realpathSync(workDir)
    assert.equal(dirname(target), realpathSync(tmpdir()))
    assert.match(basename(target), /^gamebot-playtest-/)
    rmSync(target, { recursive: true, force: true })
  })
  return { team: create(), create, delivered, requests, cleaned, options, root }
}

function report(request: PlaytestRequest, body = '我走到了船边。') {
  writeFileSync(join(request.dir, 'report.md'), body)
  writeFileSync(join(request.dir, 'transcript.txt'), '玩家看到了旧铃。')
}

test('team_playtest returns before playing, snapshots the world, and returns one message to the idle requester', async t => {
  const release = Promise.withResolvers<void>()
  const { team, options, requests, delivered, root } = fixture(t, async request => {
    await release.promise
    report(request, `看到了旧铃，玩家 ${basename(request.dir)}`)
  })
  t.after(() => release.resolve())
  for (const name of ['data/light', 'node_modules', '.git']) mkdirSync(join(options.workDir, name), { recursive: true })
  writeFileSync(join(options.workDir, 'scene.txt'), '渡口')
  await team.start()
  delivered.length = 0
  assert.equal(team.playtest('a1', '看看渡口', 99), TOOL_TEXT.playtestStarted(3, 1))
  assert.equal(requests.length, 0)
  assert.equal(team.status().playtestsInProgress, 1)
  assert.equal(team.playtest('a1'), TOOL_TEXT.playtestPending)
  team.onEvent('a1', { seq: 1, type: 'tool/call', data: { name: 'team_playtest', arguments: { focus: '看看渡口' } } })
  assert.match(await team.look('a2', 'a1'), /调用：team_playtest/)
  try {
    await until(() => requests.length === 3)
    assert.equal(team.status().playtestPlayers, 3)
    const world = join(root, 'pt-1', 'world')
    assert.equal(readFileSync(join(world, 'scene.txt'), 'utf8'), '渡口')
    assert.equal(JSON.parse(readFileSync(join(root, 'pt-1', 'snapshot.json'), 'utf8')).consistent, true)
    for (const excluded of ['data/light', 'node_modules', '.git', 'team']) assert.equal(existsSync(join(world, excluded)), false)
    assert.equal(new Set(requests.map(request => request.dir)).size, 3)
    for (const request of requests) {
      assert.equal(request.worldDir, world)
      assert.match(request.prompt, /看看渡口/)
      assert.ok(existsSync(join(request.dir, 'player')))
    }
    assert.equal(delivered.length, 0)
  } finally { release.resolve() }
  await until(() => team.status().playtestsInProgress === 0)
  assert.ok(existsSync(join(root, 'pt-1', 'done.json')))
  assert.ok(!existsSync(join(root, 'pt-1', 'world')))
  assert.equal(delivered.length, 1)
  assert.equal(delivered[0]!.id, 'a1')
  assert.match(delivered[0]!.text, /第 1 次试玩，3 位玩家，副本取自 \d{4}-\d\d-\d\dT/)
  assert.ok(delivered[0]!.text.includes(join(root, 'pt-1')))
  for (const request of requests) {
    const summary = `看到了旧铃，玩家 ${basename(request.dir)}`
    assert.ok(delivered[0]!.text.includes(summary))
    assert.equal(readFileSync(join(request.dir, 'report.md'), 'utf8'), summary)
    assert.ok(!existsSync(join(request.dir, 'transcript.txt')))
    assert.ok(!existsSync(join(request.dir, 'player')))
  }
})

test('turning cleanup off keeps a member playtest workspace for diagnosis', async t => {
  const f = fixture(t, async request => {
    mkdirSync(join(request.dir, 'scratch'))
    report(request)
  }, { cleanupReviewWorkspaces: false })
  await f.team.start()
  f.team.playtest('a1')
  await until(() => f.team.status().playtestsInProgress === 0)
  assert.ok(existsSync(join(f.root, 'pt-1/world')))
  assert.ok(existsSync(join(f.root, 'pt-1/players/1/scratch')))
  assert.ok(existsSync(join(f.root, 'pt-1/players/1/report.md')))
})

test('a member can assign a registered start as a free review scope', async t => {
  const { team, requests, delivered } = fixture(t, async request => {
    assert.equal(request.startId, 'dock')
    assert.match(request.prompt, /范围从登记起点 dock/)
    await report(request)
  })
  await team.start()
  assert.match(team.playtest('a1', '查看渡口', 1, 'dock'), /已派|会发/)
  await until(() => requests.length === 1 && delivered.some(row => row.id === 'a1'))
})

test('team_playtest has a rolling hourly limit per member and can deliver through team_wait', async t => {
  const { team, requests } = fixture(t, async request => report(request), { playtestPerHour: 1 })
  await team.start()
  assert.equal(team.playtest('a1'), TOOL_TEXT.playtestStarted(1, 1))
  const result = await team.wait('a1', 'all', 1, t.signal)
  assert.match(result, /我走到了船边/)
  await until(() => team.status().playtestsInProgress === 0)
  assert.equal(team.playtest('a1'), TOOL_TEXT.playtestExhausted)
  assert.equal(team.playtest('a2'), TOOL_TEXT.playtestStarted(1, 2))
  assert.doesNotMatch(requests[0]!.prompt, /特别留意/)
  await until(() => team.status().playtestsInProgress === 0)
  const now = Date.now()
  t.mock.method(Date, 'now', () => now + 60 * 60_000 + 1)
  assert.equal(team.playtest('a1'), TOOL_TEXT.playtestStarted(1, 3))
  await until(() => team.status().playtestsInProgress === 0)
})

test('team_playtest relays a transcript when the player times out without a report', async t => {
  const { team, delivered, requests } = fixture(t, async request => {
    try { await hold(request.signal) }
    finally { writeFileSync(join(request.dir, 'transcript.txt'), '会话记录\n- 走到了船边。\n') }
  }, { playtestMinutes: 0.001 })
  await team.start()
  team.playtest('a2')
  await until(() => team.status().playtestsInProgress === 0)
  assert.ok(requests[0]!.signal.aborted)
  assert.match(delivered.at(-1)!.text, /没交报告，只有记录。\s+- 走到了船边。/)
  assert.equal(delivered.at(-1)!.id, 'a2')
  assert.match(readFileSync(join(requests[0]!.dir, 'report.md'), 'utf8'), /走到了船边/)
})

test('team_playtest preserves the stuck step and report when relaying it to the member', async t => {
  const { team, delivered } = fixture(t, async request => report(request, '玩家走不下去了。\n\n开局没有显示选项。'))
  await team.start()
  team.playtest('a2')
  await until(() => team.status().playtestsInProgress === 0)
  assert.equal(delivered.at(-1)!.id, 'a2')
  assert.match(delivered.at(-1)!.text, /玩家走不下去了。\s+开局没有显示选项。/)
})

for (const end of ['stop'] as const) {
  test(`team_playtest cancels and cleans up active and queued players on ${end}`, async t => {
    const { team, delivered, root, requests, cleaned } = fixture(t, request => hold(request.signal),
      { playtestParallel: 1 }, async request => { await hold(request.signal); return outcome })
    assert.equal(team.playtest('a1'), TOOL_TEXT.playtestStopped)
    await team.start()
    delivered.length = 0
    team.playtest('a1', undefined, 2)
    team.playtest('a2')
    await until(() => requests.length === 1)
    team.stop()
    assert.equal(team.playtest('a3'), TOOL_TEXT.playtestStopped)
    assert.ok(requests[0]!.signal.aborted)
    await until(() => team.status().playtestsInProgress === 0)
    assert.equal(requests.length, 1)
    assert.ok(!existsSync(join(root, 'pt-1')) && !existsSync(join(root, 'pt-2')))
    assert.deepEqual(cleaned.sort(), ['pt-1', 'pt-2'])
    assert.ok(delivered.every(message => !message.text.includes('次试玩')))
  })
}

test('team_playtest shares player slots across requests and starts the timeout after admission', async t => {
  const gates: Array<() => void> = []
  let active = 0
  let peak = 0
  const { team, requests } = fixture(t, async request => {
    const gate = Promise.withResolvers<void>()
    gates.push(gate.resolve)
    peak = Math.max(peak, ++active)
    try {
      await gate.promise
      report(request)
    } finally { active-- }
  }, { playtestParallel: 2 })
  await team.start()
  team.playtest('a1', undefined, 3)
  team.playtest('a2', undefined, 3)
  try {
    for (let count = 2; count <= 6; count++) {
      await until(() => requests.length >= count)
      assert.equal(requests.length, count)
      assert.equal(requests[count - 2]!.signal.aborted, false)
      gates[count - 2]!()
    }
    assert.equal(peak, 2)
  } finally { for (const release of gates) release() }
  await until(() => team.status().playtestsInProgress === 0)
  assert.equal(team.status().playtestPlayers, 6)
})

test('team_playtest prunes to twenty and keeps its sequence after a cancelled request and restart', async t => {
  const release = Promise.withResolvers<void>()
  const { team, create, root, cleaned, requests } = fixture(t, async request => {
    await release.promise
    report(request)
  })
  t.after(() => release.resolve())
  mkdirSync(root)
  for (let number = 1; number <= 25; number++) {
    const dir = join(root, `pt-${number}`)
    mkdirSync(dir)
    if (number !== 25) writeFileSync(join(dir, 'done.json'), '{}')
  }
  await team.start()
  const history = () => readdirSync(root).filter(name => name.startsWith('pt-')).map(name => Number(name.slice(3))).sort((a, b) => a - b)
  assert.deepEqual(history(), Array.from({ length: 20 }, (_, index) => index + 5))
  assert.ok(cleaned.includes('pt-25'))
  assert.ok(cleaned.includes('pt-4'))
  assert.equal(team.playtest('a1'), TOOL_TEXT.playtestStarted(1, 26))
  try {
    await until(() => requests.length === 1)
    assert.equal(history().length, 21)
    assert.equal(existsSync(join(root, 'pt-26', 'done.json')), false)
    cleaned.length = 0
  } finally { release.resolve() }
  await until(() => team.status().playtestsInProgress === 0)
  assert.deepEqual(history(), [...Array.from({ length: 19 }, (_, index) => index + 6), 26])
  assert.deepEqual(cleaned, ['pt-5'])
  assert.equal(team.playtest('a1'), TOOL_TEXT.playtestStarted(1, 27))
  team.stop()
  await until(() => team.status().playtestsInProgress === 0)
  assert.ok(!existsSync(join(root, 'pt-27')))
  const restarted = create()
  await restarted.start()
  assert.equal(restarted.status().playtestPlayers, 0)
  assert.equal(restarted.playtest('a1'), TOOL_TEXT.playtestStarted(1, 28))
  await until(() => restarted.status().playtestsInProgress === 0)
})

for (const ending of ['complete', 'error', 'cancel', 'cancel during create', 'archive error'] as const) {
  test(`member playtest archives before unloading on ${ending}`, async t => {
    const { ctx, request, verify } = await readerLifecycle(t, ending)
    await verify(runPlaytestPlayer(ctx, { ...request, worldDir: request.world }, DEFAULT_TEAM_OPTIONS.reviewPlayer, 'medium'), true)
  })
}
