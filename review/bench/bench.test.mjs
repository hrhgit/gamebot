import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { actionSpec, alternatives, execute, groupResults, resultRecord } from './actions.mjs'
import { openWorld } from './adapter.mjs'
import { appendLine, readJSON, readLines, writeJSON } from './files.mjs'
import { route, travel } from './navigation.mjs'
import { branchNote, flushBranches, roundRecords } from './records.mjs'
import { initSession, loadPosition, recordStep, replay, saveSession } from './session.mjs'

const bench = dirname(fileURLToPath(import.meta.url))
const play = join(bench, '..', 'r1', 'play')
const fix = join(bench, '..', 'r1', 'fix')
const merge = join(bench, '..', 'r1', 'merge')
const worlds = [play, fix, merge]
const temp = mkdtempSync(join(tmpdir(), 'bench-test-'))
const fixtures = new Map()

function testWorlds(title, body, versions = worlds) {
  test(title, async () => {
    for (const directory of versions) {
      try { await body(fixtures.get(directory)) } catch (error) {
        throw new Error(`${basename(directory)}：${error.message}`, { cause: error })
      }
    }
  })
}

function run(cwd, entry, ...args) {
  if (!existsSync(cwd)) mkdirSync(cwd, { recursive: true })
  return spawnSync(process.execPath, [join(bench, entry + '.mjs'), ...args], {
    cwd, encoding: 'utf8', timeout: 90000, windowsHide: true, maxBuffer: 4 * 1024 * 1024,
  })
}
const call = (cwd, ...args) => ok(run(cwd, 'bench', ...args))
function ok(result) {
  assert.equal(result.status, 0, String(result.error ?? result.stderr))
  assert.equal(result.stderr, '')
  return result.stdout
}
function optionIn(output, label) {
  const row = output.split(/\r?\n/).find(line => line.trim().split(/ +/).slice(1).join(' ').startsWith(label))
  const id = row?.trim().split(' ')[0]
  assert.match(id ?? '', /^[a-f0-9]{8}-[\da-z]+$/, output)
  return id
}
function optionOf(world, state, label) {
  const choice = world.choices(state).choices.find(choice => choice.label === label)
  assert.ok(choice, label)
  return actionSpec([choice])
}

function walkTo(world, to, state = world.start(1).state) {
  for (const edge of route(world, world.view(state).location, to)) {
    const choice = world.choices(state).choices.find(choice => choice.direction === edge.dir)
    state = execute(world, state, actionSpec([choice])).state
    assert.equal(world.view(state).location, edge.id)
  }
  return state
}

function chooseLabel(world, state, label) {
  const choice = world.choices(state).choices.find(choice => choice.label === label)
  assert.ok(choice, label)
  return execute(world, state, actionSpec([choice])).state
}

function wolfPick(world) {
  const start = world.start(1).state
  const toward = world.locate(start, 'char:grey_wolf')
  const edges = route(world, world.view(start).location, toward)
  const edge = edges.at(-1)
  const nearby = walkTo(world, edge.from, start)
  const move = world.choices(nearby).choices.find(choice => choice.direction === edge.dir)
  const blocked = execute(world, nearby, actionSpec([move])).state
  assert.equal(world.view(blocked).encounter, true)
  return chooseLabel(world, blocked, '扔点吃的引开它')
}

before(async () => {
  for (const directory of worlds) {
    const engine = await openWorld(directory)
    const southBridge = walkTo(engine, 'loc:bridge_span_s')
    const option = (state, label) => optionOf(engine, state, label)
    const encounter = execute(engine, southBridge, option(southBridge, '往北走')).state
    assert.equal(engine.view(encounter).encounterTarget?.id, 'char:bridge_troll')
    const output = join(temp, basename(directory))
    mkdirSync(output)
    fixtures.set(directory, { directory, engine, southBridge, encounter, option, temp: output })
  }
})
after(() => {
  const actual = realpathSync(temp)
  const leaf = relative(realpathSync(tmpdir()), actual)
  assert.ok(leaf.startsWith('bench-test-') && !leaf.includes(sep))
  rmSync(actual, { recursive: true, force: true })
})

testWorlds('三个版本的持物子菜单和半句对话快照可原样载入和继续', async ({ engine: original, directory, temp }) => {
  const fresh = await openWorld(directory)
  const picked = wolfPick(original)
  const talk = chooseLabel(original, chooseLabel(original, original.start(42).state, '小蒂'), '说话')
  const draft = execute(original, talk, actionSpec([original.choices(talk).choices[0]])).state
  assert.equal(original.choices(draft).mode, 'talk')
  for (const state of [picked, draft]) {
    const saved = join(temp, 'roundtrip.json')
    writeJSON(saved, state)
    const restored = fresh.restore(readJSON(saved))
    assert.deepEqual(fresh.choices(restored), original.choices(state))
    const follow = actionSpec([original.choices(state).choices[0]])
    assert.deepEqual(execute(fresh, restored, follow), execute(original, state, follow))
  }
})

testWorlds('三个版本的三种指定骰子结果都写入会话并原样重放', ({ directory, engine, encounter, temp }) => {
  const source = join(temp, 'encounter.json')
  writeJSON(source, encounter)
  for (const want of ['success', 'partial', 'failure']) {
    const root = join(temp, 'dice', want)
    const screen = call(root, 'start', '--world', directory, '--from', source)
    call(root, 'do', optionIn(screen, '硬闯'), '--want', want)
    const session = readJSON(join(root, 'session.json'))
    assert.equal(session.forcedDice, true)
    assert.equal(session.interactions, 1)
    const [step] = session.steps
    assert.equal(step.forced, true)
    const roll = step.rolls.find(roll => roll.player)
    assert.equal(roll.outcome, want)
    assert.equal(roll.inferred, undefined)
    assert.ok(Number.isInteger(roll.dice))
    const again = replay(engine, engine.restore(readJSON(source)), session.steps)
    assert.deepEqual(again.results[0].rolls, step.rolls)
    assert.equal(again.results[0].text, step.text)
    assert.deepEqual(JSON.parse(JSON.stringify(again.state)), readJSON(join(root, 'checkpoints', '1.json')))
  }
})

testWorlds('三个真实引擎重排行号仍按标识重放，替换策略或改出口会拒绝', async ({ directory, engine, encounter, option }) => {
  const target = 'char:bridge_troll'
  const hard = option(encounter, '硬闯')
  const reordered = await openWorld(directory, { testChanges: { reverseStrategies: target } })
  const original = engine.choices(encounter).choices.find(choice => choice.label === '硬闯')
  const moved = reordered.choices(encounter).choices.find(choice => choice.label === '硬闯')
  assert.notEqual(moved.engineId, original.engineId)
  assert.equal(moved.id, original.id)
  const natural = execute(engine, encounter, hard)
  const evidence = resultRecord(engine, encounter, natural)
  const steps = [{ option: hard, ...evidence, proof: engine.proof(natural.state) }]
  assert.deepEqual(replay(reordered, encounter, steps), replay(engine, encounter, steps))
  const withSibling = await openWorld(directory, { testChanges: {
    duplicateStrategy: { target, label: '硬闯', newLabel: '另一个硬闯办法' },
  } })
  const kept = withSibling.choices(encounter).choices.find(choice => choice.label === '硬闯')
  assert.notEqual(kept.engineId, original.engineId)
  assert.equal(kept.id, original.id)
  assert.deepEqual(replay(engine, encounter, [{ option: actionSpec([kept]) }]), replay(engine, encounter, steps))
  const replaced = await openWorld(directory, { testChanges: { removeStrategy: { target, label: '硬闯', replace: '从桥上撞过去' } } })
  assert.throws(() => replay(replaced, encounter, steps, 24), /第 25 步对不上.*硬闯.*当前选项.*从桥上撞过去/)
  const start = engine.start(1).state
  const north = option(start, '往北走')
  const redirected = await openWorld(directory, { testChanges: {
    redirect: { from: engine.view(start).location, dir: 'north', to: 'loc:village_road' },
  } })
  assert.throws(() => replay(redirected, start, [{ option: north }]), /第 1 步对不上.*往北走/)
  assert.throws(() => replay(engine, encounter, [{ option: hard, ...evidence, proof: '另一个局面' }]), /反馈、局面或菜单已变/)
})

testWorlds('三个版本的展开按相同反馈归组，谈话忽略玩家自己说的话', ({ directory, engine, temp }) => {
  const row = (text, reply, diff) => ({ result: { reply }, record: { text, diff }, empty: false })
  const unchanged = { time: [3, 4] }
  const rows = [
    row('一样', undefined, unchanged), row('一样', undefined, unchanged),
    row('一样', undefined, { ...unchanged, health: [8, 7] }), row('不一样', undefined, unchanged),
    row('我问甲。\n他摇头。', '他摇头。', unchanged), row('我问乙。\n他摇头。', '他摇头。', unchanged),
    { ...row('一样', undefined, unchanged), record: { text: '一样', diff: unchanged, prefixes: ['她先打招呼。'] } },
  ]
  assert.deepEqual(groupResults(rows).map(group => group.length), [2, 1, 1, 2, 1])
  const root = join(temp, 'talk')
  call(root, 'start', '--world', directory)
  const before = readJSON(join(root, 'checkpoints', '0.json'))
  assert.match(call(root, 'expand', '小蒂', 'talk'), /问某人在哪儿/)
  const rendered = call(root, 'expand', '小蒂', 'talk', '说某人想要什么')
  assert.match(rendered, /共 \d+ 种，试了 40 种（均匀抽样）/)
  assert.equal(readJSON(join(root, 'session.json')).steps.length, 0)
  const after = readJSON(join(root, 'checkpoints', '0.json'))
  assert.deepEqual(after, before)
  assert.deepEqual(engine.choices(after), engine.choices(before))
})

testWorlds('三个版本的 go 首次被戈姆拦下，重复 find 不再尝试走动', ({ directory, engine, southBridge, temp }) => {
  const source = join(temp, 'south.json')
  writeJSON(source, southBridge)
  const root = join(temp, 'blocked')
  call(root, 'start', '--world', directory, '--from', source)
  const arrived = call(root, 'go', '石桥·中段')
  assert.match(arrived, /停下（被拦住、进入遭遇）。走了 1 步，过了 0 拍/)
  assert.match(arrived, /硬闯/)
  assert.match(arrived, /遭遇 · 戈姆（挡路）/)
  const session = readJSON(join(root, 'session.json'))
  assert.equal(session.interactions, 0)
  assert.equal(session.steps.length, 1)
  assert.equal(session.steps[0].rolls.length, 0)
  assert.equal(session.steps[0].from, session.steps[0].to)
  const checkpoint = join(root, 'checkpoints', '1.json')
  const saved = readJSON(checkpoint)
  const found = call(root, 'find', '戈姆')
  assert.match(found, /已在「戈姆」面前.*走了 0 步，过了 0 拍/)
  assert.equal(optionIn(found, '硬闯'), optionIn(arrived, '硬闯'))
  assert.deepEqual(readJSON(join(root, 'session.json')).steps, session.steps)
  assert.deepEqual(readJSON(checkpoint), saved)
  assert.ok(engine.view(saved).encounterTarget.blocking)
})

testWorlds('三个版本的旧编号失效和体验模式限制', ({ directory, temp }) => {
  const root = join(temp, 'stale')
  const start = call(root, 'start', '--world', directory, '--mode', 'experience')
  assert.doesNotMatch(start, /［事实|［换地/)
  const id = optionIn(start, '看看自己')
  for (const args of [['expand', '小蒂'], ['do', id, '--want', 'failure'],
    ['go', '石桥·中段'], ['find', '渡船']]) assert.equal(run(root, 'bench', ...args).status, 1)
  call(root, 'do', id)
  const stale = run(root, 'bench', 'do', id)
  assert.equal(stale.status, 1)
  assert.match(stale.stderr, /已失效.*先用 scene/)
  assert.equal(readJSON(join(root, 'session.json')).interactions, 1)
})

testWorlds('三个版本的遭遇可展开全菜单或一个短编号，保留原快照', ({ directory, encounter, temp }) => {
  const root = join(temp, 'expand-encounter')
  const source = join(temp, 'expand-encounter.json')
  writeJSON(source, encounter)
  const screen = call(root, 'start', '--world', directory, '--from', source)
  const hard = optionIn(screen, '硬闯')
  const all = call(root, 'expand')
  assert.match(all, /展开 · 戈姆的遭遇菜单/)
  assert.match(all, /付过桥费 \/ .*铜币/)
  assert.match(all, /猜它的谜语 · 成功 \d/)
  const one = call(root, 'expand', hard)
  assert.match(one, /^展开 · 硬闯/)
  for (const outcome of ['成功', '勉强', '失败']) {
    assert.match(one, new RegExp(`硬闯 · ${outcome} [\\d.]+%`))
  }
  assert.doesNotMatch(one, /猜它的谜语|付过桥费/)
  assert.deepEqual(readJSON(join(root, 'checkpoints', '0.json')), readJSON(source))
  assert.equal(readJSON(join(root, 'session.json')).steps.length, 0)
  call(root, 'do', optionIn(one, '硬闯 · 失败'))
  assert.match(run(root, 'bench', 'expand', hard).stderr, /已失效/)
})

testWorlds('三个版本都保留第 25 步快照，缺少最新快照时续放', ({ engine, option, temp }) => {
  const root = join(temp, 'checkpoints')
  const { context } = initSession(root, engine, { mode: 'inspect', board: { skipped: [], delivered: [] } })
  saveSession(context)
  for (let i = 0; i < 28; i++) {
    const selected = option(context.state, '看看自己')
    recordStep(context, selected, execute(engine, context.state, selected), 'do')
    if (i % 2 === 1) saveSession(context)
  }
  const session = readJSON(join(root, 'session.json'))
  const saves = join(root, 'checkpoints')
  assert.deepEqual(readdirSync(saves).sort(), ['0.json', '25.json', '28.json'])
  rmSync(join(saves, '28.json'))
  assert.deepEqual(loadPosition(root, session, engine), context.state)
})

testWorlds('verify 报出 play 与 fix、merge 的文字差异和无法载入的快照', ({ directory, temp }) => {
  const round = join(temp, 'verification')
  const root = join(round, 'players', 'reviewer')
  const screen = call(root, 'start', '--world', play)
  call(root, 'note', 'issue', optionIn(screen, '在这儿站一会儿'), '主线替玩家站着', '进入上路阶段时写了多余的停步。')
  const issues = join(root, 'issues.jsonl')
  const [issue] = readLines(issues)
  assert.match(issue.result.text, /你站了一会儿才动/)
  assert.equal(issue.recent.length, 1)
  writeJSON(join(root, 'snapshots', 'broken.json'), { format: 'broken' })
  appendLine(issues, { ...issue, id: 'broken', title: '损坏快照', snapshot: 'snapshots/broken.json' })
  const output = ok(run(round, 'verify', '--round', round, '--world', directory))
  assert.match(output, /不同 1 条.*无法对比 1 条/)
  const [changed, unavailable] = readJSON(join(round, 'verify.json')).issues
  const report = readJSON(join(round, 'verify.json'))
  assert.ok(readFileSync(join(round, 'verify.md'), 'utf8').includes(`报告编号 ${report.run}`))
  assert.equal(changed.status, '不同')
  assert.doesNotMatch(changed.after.text, /你站了一会儿才动/)
  assert.equal(unavailable.status, '无法对比')
  assert.match(unavailable.reason, /快照格式/)
}, [fix, merge])

testWorlds('三个版本的黑板增量、查重和附议', ({ directory, temp }) => {
  const round = join(temp, 'board')
  const alpha = join(round, 'players', 'alpha')
  const beta = join(round, 'players', 'beta')
  const late = join(round, 'players', 'late')
  mkdirSync(round)
  appendLine(join(round, 'confirmed.jsonl'), { id: 'confirmed-1', title: '已确认的例子', place: '柳渡' })
  const intro = call(alpha, 'start', '--world', directory)
  assert.match(intro, /已确认问题[\s\S]*已确认的例子/)
  const betaIntro = call(beta, 'start', '--world', directory)
  const betaWait = optionIn(betaIntro, '在这儿站一会儿')
  call(alpha, 'note', 'issue', optionIn(intro, '在这儿站一会儿'), '同类问题示例', '开局反馈')
  const [issue] = readLines(join(alpha, 'issues.jsonl'))
  call(late, 'start', '--world', directory)
  assert.doesNotMatch(call(late, 'scene'), /黑板新增/)
  call(late, 'note', 'same', issue.id)
  assert.equal(readLines(join(late, 'issues.jsonl'))[0].shownOnBoard, false)
  assert.match(call(beta, 'scene'), new RegExp(`黑板新增[\\s\\S]*${issue.id}`))
  assert.doesNotMatch(call(beta, 'scene'), /黑板新增/)
  const duplicate = run(beta, 'bench', 'note', 'issue', betaWait, '新标题', '同动作')
  assert.equal(duplicate.status, 1)
  assert.match(duplicate.stderr, /note same/)
  call(beta, 'note', 'same', issue.id, '我也看到了')
  assert.equal(readLines(join(beta, 'issues.jsonl'))[0].shownOnBoard, true)
  call(beta, 'note', 'issue', betaWait, '另一情况', '条件不同', '--new')
  assert.equal(readLines(join(beta, 'issues.jsonl')).length, 2)
})

testWorlds('三个版本的戈姆硬闯结果各占一项，按标识派发，覆盖区分走过与展开', ({ directory, engine, encounter, option, temp }) => {
  const round = join(temp, 'frontier')
  const root = join(round, 'players', 'reviewer')
  const source = join(temp, 'encounter.json')
  writeJSON(source, encounter)
  const screen = call(root, 'start', '--world', directory, '--from', source)
  const expanded = call(root, 'expand', '戈姆')
  const failed = optionIn(expanded, '硬闯 · 失败')
  call(root, 'note', 'branch', failed, '测试失败后的台词')
  call(root, 'note', 'branch', failed, '同一结果')
  call(root, 'do', optionIn(screen, '硬闯'), '--want', 'failure')
  assert.equal(readLines(join(root, 'branches.jsonl')).filter(row => row.automatic).length, 2)
  const queue = ok(run(round, 'frontier', '--round', round))
  assert.match(queue, /^待派 3 个局面.*\nF[\da-f]{16}.*失败.*2 条同局面记录/m)
  const success = /^\s*(F[\da-f]{16}).*桥头·北岸.*硬闯 · 成功.*生命 10/m.exec(queue)?.[1]
  const partial = /^\s*(F[\da-f]{16}).*桥头·北岸.*硬闯 · 勉强.*生命 7/m.exec(queue)?.[1]
  assert.ok(success && partial && success !== partial)
  assert.equal(run(round, 'frontier', '--round', round, '--assign', '1', 'wrong').status, 1)
  const newBranch = initSession(join(round, 'players', 'extra'), engine, { mode: 'inspect', state: encounter }).context
  const otherAction = option(encounter, '跟它讲道理')
  branchNote(newBranch, { option: otherAction, want: 'failure' }, '列出局面后才新增的失败',
    execute(engine, encounter, otherAction, { want: 'failure' }))
  appendLine(join(round, 'confirmed.jsonl'), { id: 'confirmed-2', title: '派发前的确认' })
  assert.match(ok(run(round, 'frontier', '--round', round, '--assign', partial, 'next')), /已把局面.*派给 next/)
  const pending = ok(run(round, 'frontier', '--round', round))
  assert.match(pending, /待派 3 个局面，已派 1 个/)
  assert.match(pending, new RegExp(success))
  assert.doesNotMatch(pending, new RegExp(partial))
  const next = readJSON(join(round, 'players', 'next', 'session.json'))
  assert.equal(next.interactions, 0)
  assert.equal(next.origin.forcedDice, true)
  assert.equal(engine.view(engine.restore(readJSON(join(round, 'players', 'next', 'checkpoints', '0.json')))).health, 7)
  assert.match(call(join(round, 'players', 'next'), 'scene'), /已确认问题[\s\S]*派发前的确认/)
  assert.doesNotMatch(call(join(round, 'players', 'next'), 'scene'), /已确认问题/)
  const savedNext = join(round, 'players', 'next', 'session.json')
  const migrated = readJSON(savedNext)
  const old = { ...migrated.origin, branchKey: 'old-key', situationVersion: undefined }
  writeJSON(savedNext, { ...migrated, origin: old })
  writeJSON(join(round, 'assigned.json'), { 'old-key': old })
  assert.doesNotMatch(ok(run(round, 'frontier', '--round', round)), new RegExp(partial))
  assert.match(ok(run(round, 'coverage', '--round', round)), /硬闯 · 成功 0\/1、勉强 0\/1、失败 1\/1/)
})

testWorlds('stages 在三个版本自行找到全部起点，每条路线可逐步重放', ({ directory, engine: world, temp }) => {
  const out = join(temp, 'stages')
  ok(run(temp, 'stages', '--world', directory, '--out', out))
  const manifest = readJSON(join(out, 'stages.json'))
  assert.deepEqual(manifest.stages.filter(stage => stage.status === '找到').map(stage => stage.stage),
    world.story.map(stage => stage.id))
  for (const stage of manifest.stages) {
    const entry = readJSON(join(out, stage.file))
    const fromNew = replay(world, world.start(entry.seed).state, entry.steps)
    assert.deepEqual(JSON.parse(JSON.stringify(fromNew.state)), entry.snapshot)
    assert.equal(world.view(fromNew.state).stage, stage.stage)
  }
})

testWorlds('guard 对照 play 与 fix、merge，核对生成一致性和被删的原句', ({ directory, temp }) => {
  const root = join(temp, 'guard')
  assert.match(ok(run(root, 'guard', '--base', play, '--world', directory)), /生成一致性通过/)
  const report = readJSON(join(root, 'guard.json'))
  assert.ok(readFileSync(join(root, 'guard.md'), 'utf8').includes(`报告编号 ${report.run}`))
  assert.equal(report.generation.consistent, true)
  assert.deepEqual(report.generation.differences, [])
  assert.deepEqual(report.generation.runs.map(run => run.exitCode), [0, 0])
  assert.ok(report.text.changed.some(row => row.file === 'story/base.json' && row.change === '删除' &&
    row.before === '你站了一会儿才动。' && row.after === null))
  assert.ok(report.files.some(row => row.file === 'checks/base.mjs' && !row.outsideLogicScope))
  const texts = [...report.text.changed, ...report.text.added]
  assert.ok(texts.some(row => row.field.endsWith('afterFirstNight') && row.after.includes('烟斗已经不在了')))
  assert.ok(texts.every(row => row.file !== 'content/voice_examples.json'))
}, [fix, merge])

testWorlds('verify 在 fix 和 merge 重建旧持物菜单并排除铜币', ({ engine: targetWorld, directory, temp }) => {
  const round = join(temp, 'wolf-verify')
  const root = join(round, 'players', 'reviewer')
  const state = wolfPick(fixtures.get(play).engine)
  const source = join(round, 'wolf-pick.json')
  writeJSON(source, state)
  const screen = call(root, 'start', '--world', play, '--from', source)
  const id = optionIn(screen, '铜币')
  call(root, 'note', 'issue', id, '铜币也能引狼', '记录在持物子菜单里。')
  const targetMenu = targetWorld.choices(wolfPick(targetWorld)).choices
  assert.ok(targetMenu.some(choice => choice.label.includes('面包')))
  assert.ok(!targetMenu.some(choice => choice.label.includes('铜币')))
  assert.match(ok(run(round, 'verify', '--round', round, '--world', play)), /相同 1 条/)
  assert.match(ok(run(round, 'verify', '--round', round, '--world', directory)), /无法对比 1 条/)
  const [row] = readJSON(join(round, 'verify.json')).issues
  assert.match(row.reason, /这一步对不上.*原来选「铜币.*当前选项.*黑面包/)
  assert.equal(row.after, undefined)
  // 沿用旧版文件中只有引擎菜单的快照时也会补齐新版限制。
  const { origins: _, ...oldSnapshot } = state
  assert.deepEqual(targetWorld.choices(targetWorld.restore(oldSnapshot)), targetWorld.choices(targetWorld.restore(state)))
}, [fix, merge])

testWorlds('三个版本的 verify 分别检测菜单变化和分项骰点变化', ({ directory, encounter, temp }) => {
  const round = join(temp, 'verify-structured')
  const root = join(round, 'players', 'reviewer')
  const source = join(round, 'encounter.json')
  writeJSON(source, encounter)
  const screen = call(root, 'start', '--world', directory, '--from', source)
  const expanded = call(root, 'expand', optionIn(screen, '硬闯'))
  call(root, 'note', 'issue', optionIn(expanded, '硬闯 · 勉强'), '原记录', '用实际判定和菜单建立基准。')
  const file = join(root, 'issues.jsonl')
  const [original] = readLines(file)
  const menuOnly = structuredClone(original)
  menuOnly.id = 'menu-test'
  menuOnly.result.menu.choices.pop()
  appendLine(file, menuOnly)
  const rollOnly = structuredClone(original)
  rollOnly.id = 'roll-test'
  const values = rollOnly.result.rolls.find(roll => roll.player).rolls
  const shift = values[0] < 6 && values[1] > 1 ? 1 : -1
  values[0] += shift
  values[1] -= shift
  assert.ok(values.every(value => value >= 1 && value <= 6))
  appendLine(file, rollOnly)
  assert.match(ok(run(round, 'verify', '--round', round, '--world', directory)), /不同 2 条 · 相同 1 条/)
  const [, menu, roll] = readJSON(join(round, 'verify.json')).issues
  assert.deepEqual([menu.textChanged, menu.stateChanged, menu.menuChanged, menu.rollChanged], [false, false, true, false])
  assert.deepEqual([roll.textChanged, roll.stateChanged, roll.menuChanged, roll.rollChanged], [false, false, false, true])
})

testWorlds('fix 和 merge 的展开保留空船桨箱的动作、对象描写和笔记原文', ({ engine: world, directory, temp }) => {
  const start = world.start(1).state
  const box = world.targets.find(target => target.name === '船桨箱')
  const state = walkTo(world, world.locate(start, box.id), start)
  const source = join(temp, 'empty-chest.json')
  writeJSON(source, state)
  const root = join(temp, 'empty-chest')
  call(root, 'start', '--world', directory, '--from', source)
  const shown = call(root, 'expand', '船桨箱')
  assert.match(shown, /共同前置反馈[\s\S]*船桨箱就在你面前/)
  assert.match(shown, /看里面\n里面是空的。/)
  const id = optionIn(shown, '看里面')
  const displayed = readJSON(join(root, 'session.json')).screen.refs[id].record
  call(root, 'note', 'issue', id, '空箱反馈', '用于核对刚才展示的反馈。')
  assert.deepEqual(readLines(join(root, 'issues.jsonl'))[0].result, displayed)
  assert.deepEqual(readJSON(join(root, 'checkpoints', '0.json')), readJSON(source))
}, [fix, merge])

testWorlds('三个版本的 NPC 与玩家分别掷骰，指定与重放仅覆盖对应的判定', async ({ directory }) => {
  const world = await openWorld(directory, { testChanges: { checkBeforeLook: true } })
  const state = world.start(1).state
  const child = world.subject(state, '小蒂')
  const menu = world.objectMenu(state, child.id)
  const look = actionSpec(world.actionPaths(menu.state, menu.path).find(path => path.at(-1).label === '打量'))
  const natural = execute(world, state, look)
  assert.deepEqual(natural.rolls.map(roll => [roll.pathIndex, roll.player]), [[0, false], [1, true]])
  const variants = alternatives(world, state, look)
  assert.equal(variants.length, 3)
  for (const variant of variants) {
    const { result, want } = variant
    assert.deepEqual(result.rolls[0], natural.rolls[0])
    assert.deepEqual(result.rolls.map(roll => roll.forced), [false, true])
    assert.equal(result.rolls[1].outcome, want)
    const evidence = resultRecord(world, state, result)
    assert.equal(replay(world, state, [{ option: look, ...evidence }]).results[0].text, result.text)
  }
})

testWorlds('fix 和 merge 在涉水前停步，旁白可继续，人物开口即停', async ({ engine: world, directory, encounter, option, temp }) => {
  const across = execute(world, encounter, option(encounter, '硬闯'), { want: 'success' }).state
  const state = walkTo(world, 'loc:lake_shingle', across)
  const source = join(temp, 'lake.json')
  writeJSON(source, state)
  const root = join(temp, 'lake')
  call(root, 'start', '--world', directory, '--from', source)
  const output = call(root, 'go', '静湖·湖心岛')
  assert.match(output, /蹚过去.*\n停下（下一步需要掷骰，请用 do 选择）。走了 0 步，过了 0 拍/)
  assert.deepEqual(readJSON(join(root, 'checkpoints', '0.json')), readJSON(source))

  const narrated = await openWorld(directory, { testChanges: { narration: '这是旁白。「引号也是旁白。」' } })
  const { context } = initSession(join(temp, 'narration'), narrated, { mode: 'inspect' })
  const output2 = travel(context, 'go', 'loc:village_road_north')
  assert.match(output2, /这是旁白/)
  assert.match(output2, /停下（有人开口/)
  assert.ok(context.session.steps.length > 1)
  const unmarked = await openWorld(directory, { testChanges: { unmarkedSpeech: '没有引号的角色反馈。' } })
  const unmarkedSession = initSession(join(temp, 'unmarked'), unmarked, { mode: 'inspect' }).context
  const unmarkedOutput = travel(unmarkedSession, 'go', 'loc:village_road_north')
  assert.match(unmarkedOutput, /有未标注的角色反馈，请查看原文/)
  assert.doesNotMatch(unmarkedOutput, /有人开口/)
  assert.equal(unmarkedSession.session.steps.length, 1)
}, [fix, merge])

testWorlds('fix 和 merge 只计完成的人物行为，保留同拍昏倒前的到访', async ({ directory, temp }) => {
  const round = join(temp, 'coverage-state')
  const root = join(round, 'players', 'observer')
  const screen = call(root, 'start', '--world', directory)
  const self = call(root, 'do', optionIn(screen, '看看自己'))
  const person = call(root, 'do', optionIn(self, '小蒂'))
  const talk = call(root, 'do', optionIn(person, '说话'))
  call(root, 'do', optionIn(talk, '问一问'))
  suggestNoInteraction(ok(run(round, 'coverage', '--round', round)))
  const world = await openWorld(directory, { testChanges: { placeAndFaint: 'loc:road_1' } })
  const { context } = initSession(join(round, 'players', 'fainted'), world, { mode: 'inspect' })
  const child = world.subject(context.state, '小蒂')
  const menu = world.objectMenu(context.state, child.id)
  const look = actionSpec(world.actionPaths(menu.state, menu.path).find(path => path.at(-1).label === '打量'))
  const result = execute(world, context.state, look)
  assert.equal(world.view(result.state).fainted, true)
  assert.ok(result.locations.includes('loc:road_1'))
  assert.notEqual(world.view(result.state).location, 'loc:road_1')
  recordStep(context, look, result, 'do')
  saveSession(context)
  const report = ok(run(round, 'coverage', '--round', round))
  assert.match(report, /到过的地方（2\//)
  assert.match(report, /小蒂 · 打量 1/)
  function suggestNoInteraction(text) {
    assert.match(text, /人物互动\n  无/)
    assert.doesNotMatch(text, /你 · 看看自己/)
  }
}, [fix, merge])

testWorlds('三个版本的自动分支只在会话提交后可见，补写也只登记一次', ({ engine, encounter, option, temp }) => {
  const round = join(temp, 'commit')
  const root = join(round, 'players', 'reviewer')
  const { context } = initSession(root, engine, { mode: 'inspect', state: encounter })
  saveSession(context)
  const hard = option(encounter, '硬闯')
  const result = execute(engine, encounter, hard, { want: 'success' })
  const id = branchNote(context, { option: hard, want: 'success' }, '待提交的示例', result, true)
  assert.deepEqual(roundRecords(round, 'branches.jsonl'), [])
  recordStep(context, hard, execute(engine, encounter, hard, { want: 'failure' }), 'do')
  saveSession(context)
  assert.equal(roundRecords(round, 'branches.jsonl')[0].entry.id, id)
  assert.equal(existsSync(join(root, 'branches.jsonl')), false)
  const persisted = context.session.pendingBranches
  flushBranches(context)
  context.session.pendingBranches = persisted
  flushBranches(context)
  assert.equal(readLines(join(root, 'branches.jsonl')).length, 1)
})

testWorlds('换到 fix 或 merge 后旧编号失效，并保护游戏路径和外部联接', ({ directory, temp }) => {
  const root = join(temp, 'changed-world')
  const first = call(root, 'start', '--world', play)
  const id = optionIn(first, '往北走')
  const file = join(root, 'session.json')
  writeJSON(file, { ...readJSON(file), world: directory })
  const error = run(root, 'bench', 'do', id)
  assert.equal(error.status, 1)
  assert.match(error.stderr, /短编号.*已失效/)
  assert.notEqual(optionIn(call(root, 'scene'), '往北走'), id)
  for (const command of [
    ['bench', 'start', '--world', play],
    ['verify', '--round', directory, '--world', play],
    ['stages', '--out', directory, '--world', play],
  ]) {
    const result = run(directory, ...command)
    assert.equal(result.status, 1)
    assert.match(result.stderr, /只读游戏|游戏内/)
  }
  const player = join(temp, 'linked')
  const external = join(temp, 'outside')
  mkdirSync(player)
  mkdirSync(external)
  symlinkSync(external, join(player, 'checkpoints'), 'junction')
  const refused = run(player, 'bench', 'start', '--world', play)
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /实际路径|目录联接/)
  assert.deepEqual(readdirSync(external), [])
}, [fix, merge])

testWorlds('guard 在 fix 和 merge 的临时副本发现旧产物和越界文件', ({ directory, temp }) => {
  const copy = join(temp, 'stale-world')
  cpSync(directory, copy, { recursive: true })
  const stale = 'data/world/99_stale.json'
  const generated = 'data/world/10_locations.json'
  writeJSON(join(copy, stale), { names: { 'loc:capital': '旧的地名' } })
  const locations = readJSON(join(copy, generated))
  locations.locations['loc:village_road_fork'].afterFirstNight = '这是直接写入运行时数据的原文。'
  writeJSON(join(copy, generated), locations)
  const sample = join(copy, 'content', 'voice_examples.json')
  writeJSON(sample, { ...readJSON(sample), addedSample: { says: '这句只用作创作样例。' } })
  writeJSON(join(copy, 'checks', 'unused.json'), { test: '新增的检查文件' })
  const root = join(temp, 'stale-report')
  assert.match(ok(run(root, 'guard', '--base', directory, '--world', copy)), /生成一致性有差异/)
  const report = readJSON(join(root, 'guard.json'))
  assert.deepEqual(report.generation.differences, [{ file: generated, change: '修改' }, { file: stale, change: '删除' }])
  assert.ok(report.files.some(row => row.file === 'checks/unused.json' && row.outsideLogicScope))
  assert.ok(report.files.some(row => row.file === 'content/voice_examples.json'))
  assert.ok(report.text.added.every(row => row.after !== '这句只用作创作样例。'))
  assert.ok(report.text.added.some(row => row.file === generated && row.after === '这是直接写入运行时数据的原文。'))
  assert.equal(readJSON(join(copy, stale)).names['loc:capital'], '旧的地名')
}, [fix, merge])

test('merge 从种子 1 连续 find 戈姆并指定硬闯成功', () => {
  const root = join(temp, 'merge-natural-find')
  call(root, 'start', '--world', merge, '--seed', '1')
  let screen
  for (let attempt = 0; attempt < 16; attempt++) {
    screen = call(root, 'find', '戈姆')
    if (screen.includes('遭遇 · 戈姆')) break
  }
  assert.match(screen, /遭遇 · 戈姆（挡路）/)
  const before = readJSON(join(root, 'session.json'))
  assert.match(call(root, 'find', '戈姆'), /已在「戈姆」面前.*走了 0 步/)
  assert.deepEqual(readJSON(join(root, 'session.json')).steps, before.steps)
  assert.match(call(root, 'do', optionIn(screen, '硬闯'), '--want', 'success'), /地点 · 桥头·北岸/)
  const last = readJSON(join(root, 'session.json')).steps.at(-1)
  assert.ok(last.rolls.some(roll => roll.player && roll.forced && roll.outcome === 'success' && !roll.inferred))
})

testWorlds('三个版本赶路中的 NPC 判定随本步结算，保留结果和到达位置', async ({ directory, temp }) => {
  const world = await openWorld(directory, { testChanges: { npcCheckOnAdvance: true } })
  const { context } = initSession(join(temp, 'npc-check'), world, { mode: 'inspect' })
  const feedback = travel(context, 'go', 'loc:village_road_north')
  assert.match(feedback, /角色完成判定/)
  assert.equal(context.session.steps.length, 1)
  const step = context.session.steps[0]
  assert.notEqual(step.from, step.to)
  assert.ok(step.rolls.some(roll => !roll.player && !roll.inferred))
})

test('改写临时 merge 的骰子反馈和分档措辞，仍能展开、指定与重放', async () => {
  const copy = join(temp, 'wording-world')
  cpSync(merge, copy, { recursive: true })
  const engineFile = join(copy, 'engine', 'game.mjs')
  const original = readFileSync(engineFile, 'utf8')
  const sentence = '（掷出 ${plan.roll.total}，难度 ${plan.roll.difficulty}：${RESULT_TEXT[outcome]}）'
  const changed = original.replace(sentence, '本回合记录 ${plan.roll.total}/${plan.roll.difficulty} [${outcome}]')
  assert.notEqual(changed, original)
  writeFileSync(engineFile, changed, 'utf8')
  const { encounter, engine, option } = fixtures.get(merge)
  const snapshot = join(temp, 'wording-encounter.json')
  writeJSON(snapshot, encounter)
  const root = join(temp, 'wording-player')
  const screen = call(root, 'start', '--world', copy, '--from', snapshot)
  const hard = optionIn(screen, '硬闯')
  const expanded = call(root, 'expand', hard)
  assert.match(expanded, /本回合记录 \d+\/\d+ \[failure\]/)
  assert.match(call(root, 'do', hard, '--want', 'partial'), /本回合记录 \d+\/\d+ \[partial\]/)
  const session = readJSON(join(root, 'session.json'))
  const altered = await openWorld(copy)
  const result = replay(altered, altered.restore(readJSON(snapshot)), session.steps).results[0]
  const known = execute(engine, encounter, option(encounter, '硬闯'), { want: 'partial' })
  assert.equal(result.text, session.steps[0].text)
  assert.deepEqual(result.rolls, known.rolls)
  assert.ok(result.rolls.every(roll => roll.inferred === undefined))
})

test('临时 merge 缺少可观测的实际分档时，保留自然行动并说明不确定性', () => {
  const copy = join(temp, 'unobserved-roll-world')
  cpSync(merge, copy, { recursive: true })
  const engineFile = join(copy, 'engine', 'game.mjs')
  const original = readFileSync(engineFile, 'utf8')
  const changed = original
    .replace('this.applyChanges(state, plan.changes ?? [], vars)', 'Game.prototype.applyChanges.call(this, state, plan.changes ?? [], vars)')
    .replace('this.fillEvent(definition.event, vars)', 'Game.prototype.fillEvent.call(this, definition.event, vars)')
  assert.notEqual(changed, original)
  writeFileSync(engineFile, changed, 'utf8')
  const source = join(temp, 'unobserved-encounter.json')
  writeJSON(source, fixtures.get(merge).encounter)
  const round = join(temp, 'unobserved-round')
  const root = join(round, 'players', 'reviewer')
  const initial = call(root, 'start', '--world', copy, '--from', source)
  const hard = optionIn(initial, '硬闯')
  const expanded = call(root, 'expand', hard)
  assert.match(expanded, /判定分档仅按骰子与数值推算/)
  assert.doesNotMatch(expanded, /硬闯 · 成功 [\d.]+%/)
  const refused = run(root, 'bench', 'do', hard, '--want', 'failure')
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /请去掉 --want/)
  assert.match(call(root, 'do', hard), /判定分档仅按骰子与数值推算/)
  assert.match(ok(run(round, 'coverage', '--round', round)), /分档待核实 1\/1/)
})
