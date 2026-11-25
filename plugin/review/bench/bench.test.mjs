import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { after, before, test } from 'node:test'
import { alternatives, branchEffect, execute, groupResults, makeRow, resultRecord, situation } from './actions.mjs'
import { openWorld } from './kit-loader.mjs'
import { actionSpec } from '../kit/index.mjs'
import { installKit } from '../kit-install.mjs'
import { appendLine, readJSON, readLines, writeJSON } from './files.mjs'
import { travel } from './navigation.mjs'
import { branchNote, flushBranches, roundRecords } from './records.mjs'
import { initSession, loadPosition, recordStep, replay, saveSession } from './session.mjs'

const bench = dirname(fileURLToPath(import.meta.url))
const temp = mkdtempSync(join(tmpdir(), 'bench-test-'))
const source = resolve(process.env.BENCH_WORLD_ROOT ?? join(bench, '../../../review/r1'))
const [play, fix, merge] = ['play', 'fix', 'merge'].map(name => join(temp, 'worlds', name))
const worlds = [play, fix, merge]
const available = directory => existsSync(join(source, basename(directory), 'engine', 'game.mjs'))
const missing = directory => available(directory) ? false : `找不到游戏目录 ${join(source, basename(directory))}`
const fixtures = new Map()

function testWorlds(title, body, versions = worlds, dependencies = []) {
  const selected = versions.filter(available)
  const absent = dependencies.find(directory => !available(directory))
  test(title, { skip: absent ? missing(absent) : !selected.length && '没有对应的游戏目录' }, async context => {
    for (const directory of versions) {
      if (!available(directory)) {
        context.diagnostic(`跳过 ${basename(directory)}（游戏目录缺失）`)
        continue
      }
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

function serve(cwd, nodeFlags = [], limit = 64 * 1024, engineLimit = 32) {
  const child = spawn(process.execPath, [...nodeFlags, join(bench, 'serve.mjs'), String(limit), String(engineLimit)], {
    cwd, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
  })
  let stderr = ''
  child.stderr.setEncoding('utf8').on('data', chunk => { stderr += chunk })
  const wire = createInterface({ input: child.stdout, crlfDelay: Infinity })
  const lines = wire[Symbol.asyncIterator]()
  const done = new Promise((resolve, reject) => {
    child.on('error', reject)
    child.once('close', code => resolve(code))
  })
  let id = 0
  async function request(cwd, frame) {
    child.stdin.write(JSON.stringify({ id: ++id, cwd, ...frame }) + '\n')
    const line = await lines.next()
    assert.equal(line.done, false, stderr)
    const { id: returned, ...result } = JSON.parse(line.value)
    assert.equal(returned, id)
    return result
  }
  return {
    run: (cwd, ...args) => request(cwd, { args }),
    drop: cwd => request(cwd, { type: 'drop' }),
    async close({ kill = false } = {}) {
      if (kill) child.kill()
      else child.stdin.end()
      const code = await done
      assert.equal(stderr, '')
      if (!kill) assert.equal(code, 0)
    },
  }
}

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
  for (const edge of world.route(world.view(state).location, to)) {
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
  const edges = world.route(world.view(start).location, toward)
  const edge = edges.at(-1)
  const nearby = walkTo(world, edge.from, start)
  const move = world.choices(nearby).choices.find(choice => choice.direction === edge.dir)
  const blocked = execute(world, nearby, actionSpec([move])).state
  assert.equal(world.view(blocked).encounter, true)
  return chooseLabel(world, blocked, '扔点吃的引开它')
}

before(async () => {
  for (const directory of worlds.filter(available)) {
    cpSync(join(source, basename(directory)), directory, { recursive: true })
    installKit(directory, { force: true })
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

testWorlds('常驻协议与逐条 CLI 输出一致，支持相对路径、换目录和杀掉后从磁盘继续', async ({ directory, engine, temp }) => {
  const cliDir = join(temp, 'serve-cli')
  const player = join(temp, 'serve-player')
  const other = join(temp, 'serve-other')
  const snapshot = join(temp, 'serve-start.json')
  for (const dir of [cliDir, player, other]) mkdirSync(dir)
  writeJSON(snapshot, engine.start(1).state)
  const flags = ['--permission', ...[temp, directory, bench].map(dir => `--allow-fs-read=${dir}`),
    `--allow-fs-write=${player}`, `--allow-fs-write=${other}`]
  let worker = serve(other, flags)
  // Screen IDs are random in both entry points, while the index and all text must match.
  const screen = text => text.replace(/^  [a-f0-9]{8}(-[a-z0-9]+  )/gm, '  <screen>$1')
  async function compare(args, workerArgs = args, cwd = player, cliCwd = cliDir) {
    const cli = run(cliCwd, 'bench', ...args)
    assert.ifError(cli.error)
    const result = await worker.run(cwd, ...workerArgs)
    assert.deepEqual({ ...result, stdout: screen(result.stdout) },
      { code: cli.status, stdout: screen(cli.stdout), stderr: cli.stderr })
    return [cli.stdout, result.stdout]
  }
  try {
    const [first, second] = await compare(['start', '--world', relative(player, directory),
      '--from', relative(player, snapshot), '--mode', 'experience'])
    await compare(['scene'], ['scene'], other, other)
    await compare(['scene'])
    await worker.close({ kill: true })
    worker = serve(other, flags)
    await compare(['scene'])
    await compare(['do', optionIn(first, '小蒂')], ['do', optionIn(second, '小蒂')])
    assert.deepEqual(readJSON(join(player, 'checkpoints', '1.json')), readJSON(join(cliDir, 'checkpoints', '1.json')))
    await compare(['note', 'done', '已经走过一遍。'])
    await compare(['do', 'bad-id'])
    await compare(['scene'])
    assert.equal(readFileSync(join(player, 'summary.md'), 'utf8'), '已经走过一遍。\n')
  } finally { await worker.close() }
}, [play])

testWorlds('常驻路径检查在一条命令内复用目录解析，并在下条命令重新拒绝联接', async ({ directory, temp }) => {
  const home = join(temp, 'serve-paths')
  const player = join(home, 'player')
  const moved = join(temp, 'serve-paths-moved')
  const calls = join(temp, 'serve-native-paths.jsonl')
  mkdirSync(player, { recursive: true })
  const preload = `
    import fs from 'node:fs'
    import { syncBuiltinESMExports } from 'node:module'
    import { resolve } from 'node:path'
    const realpath = fs.realpathSync
    fs.realpathSync = Object.assign((path, ...args) => {
      if (resolve(path) === ${JSON.stringify(player)}) fs.appendFileSync(${JSON.stringify(calls)}, '"player"\\n')
      return realpath(path, ...args)
    }, { native: realpath.native })
    syncBuiltinESMExports()
  `
  const worker = serve(home, ['--import', 'data:text/javascript;base64,' + Buffer.from(preload).toString('base64')])
  try {
    const first = await worker.run(player, 'start', '--world', directory, '--mode', 'experience')
    assert.equal(first.code, 0, first.stderr)
    assert.deepEqual(readLines(calls), ['player'])
    const second = await worker.run(player, 'scene')
    assert.equal(second.code, 0, second.stderr)
    assert.deepEqual(readLines(calls), ['player', 'player'])
    renameSync(player, moved)
    const saved = readFileSync(join(moved, 'session.json'), 'utf8')
    symlinkSync(moved, player, 'junction')
    const refused = await worker.run(player, 'scene')
    assert.equal(refused.code, 1)
    assert.match(refused.stderr, /符号链接|目录联接/)
    assert.equal(readFileSync(join(moved, 'session.json'), 'utf8'), saved)
    // 直接运行时，当前目录本身是联接仍照旧可用。
    call(player, 'scene')
  } finally { await worker.close() }
}, [play])

testWorlds('常驻协议按目录隔离引擎，支持丢弃和 LRU，并在每条命令后恢复启动目录', async ({ directory, temp }) => {
  const [a, b, c, home] = ['serve-a', 'serve-b', 'serve-c', 'serve-home'].map(name => join(temp, name))
  const kit = join(temp, 'serve-kit')
  for (const dir of [a, b, c, home, kit]) mkdirSync(dir)
  const cwdLog = join(temp, 'serve-cwd.jsonl')
  const preload = `
    import { appendFileSync } from 'node:fs'
    const chdir = process.chdir
    process.chdir = dir => {
      chdir(dir)
      appendFileSync(${JSON.stringify(cwdLog)}, JSON.stringify(process.cwd()) + '\\n')
    }
  `
  writeFileSync(join(kit, 'selftest.mjs'), '')
  writeFileSync(join(kit, 'index.mjs'), `
    import { write, writeSync } from 'node:fs'
    import { openGame as open } from ${JSON.stringify(new URL('../kit/index.mjs', import.meta.url).href)}
    console.log('加载检查工具')
    export async function openGame(world) {
      console.log('打开游戏')
      writeSync(1, '直接写输出\\n')
      await new Promise((resolve, reject) =>
        write(2, '直接写错误\\n', error => error ? reject(error) : resolve()))
      console.warn('检查提示')
      process.stderr.write('界'.repeat(9000))
      process.stderr.write('\\n输出末尾\\n')
      const engine = await open(world)
      let restored = 0
      return { ...engine, restore(snapshot) {
        console.log('恢复 ' + ++restored)
        return engine.restore(snapshot)
      } }
    }
  `)
  const worker = serve(home, ['--import', 'data:text/javascript;base64,' + Buffer.from(preload).toString('base64')], 4096, 2)
  const assertHome = () => assert.equal(readLines(cwdLog).at(-1), realpathSync(home))
  const start = async (dir, seed) => {
    const result = await worker.run(dir, 'start', '--world', directory, '--kit', '../serve-kit',
      '--mode', 'experience', '--seed', String(seed))
    assertHome()
    assert.equal(result.code, 0)
    assert.match(result.stdout, new RegExp('会话开始 · experience · 种子 ' + seed))
    assert.equal(readJSON(join(dir, 'session.json')).seed, seed)
    return result
  }
  const scene = async (dir, restores, reopened = false) => {
    const result = await worker.run(dir, 'scene')
    assertHome()
    assert.equal(result.code, 0)
    assert.match(result.stdout, new RegExp((reopened ? '^打开游戏\\n直接写输出\\n' : '^') + '恢复 ' + restores + '\\n地点'))
    assert.equal(result.truncated, reopened ? true : undefined)
    return result.stdout.slice(result.stdout.indexOf('地点'))
  }
  try {
    const first = await start(a, 1)
    assert.match(first.stdout, /^加载检查工具\n打开游戏\n直接写输出\n会话开始/)
    assert.match(first.stderr, /^界+\n输出末尾\n$/)
    assert.ok(Buffer.byteLength(first.stderr) <= 4096)
    assert.equal(first.truncated, true)
    assert.match((await start(b, 2)).stdout, /^打开游戏\n/)
    const aScene = await scene(a, 1)
    const bScene = await scene(b, 1)
    assert.equal(await scene(a, 2), aScene)
    await start(c, 3)
    assert.equal(await scene(a, 3), aScene)
    assert.equal(await scene(b, 1, true), bScene)
    const moved = join(temp, 'serve-a-removed')
    renameSync(a, moved)
    assert.deepEqual(await worker.drop(a), { code: 0, stdout: '', stderr: '' })
    renameSync(moved, a)
    assertHome()
    assert.equal(await scene(a, 1, true), aScene)
    assert.equal((await worker.run(a, 'invalid')).code, 1)
    assertHome()
  } finally { await worker.close() }
}, [play])

testWorlds('检查工具的 stdin 只返回 EOF，stdout 截断后保留末尾的选项', ({ directory, temp }) => {
  const cwd = join(temp, 'serve-stdin')
  const kit = join(temp, 'serve-stdin-kit')
  mkdirSync(cwd)
  mkdirSync(kit)
  writeFileSync(join(kit, 'selftest.mjs'), '')
  writeFileSync(join(kit, 'index.mjs'), `
    import assert from 'node:assert/strict'
    import { read, readFileSync, readSync } from 'node:fs'
    import { stdin } from 'node:process'
    import { openGame as open } from ${JSON.stringify(pathToFileURL(join(directory, 'checks/kit/index.mjs')).href)}
    export async function openGame(world) {
      for (const input of [process.stdin, stdin]) {
        assert.equal(globalThis.isProtocolInput(input), false)
        for await (const chunk of input) assert.fail('unexpected stdin: ' + chunk)
      }
      const bytes = Buffer.alloc(32)
      assert.equal(readSync(0, bytes), 0)
      assert.equal(readFileSync(0, 'utf8'), '')
      await new Promise((resolve, reject) => read(0, bytes, (error, count) =>
        error ? reject(error) : (assert.equal(count, 0), resolve())))
      process.stdout.write(Buffer.from('开头不能保留\\n' + '字'.repeat(4096)))
      process.stdout.write('尾部仍然可见\\n')
      return open(world)
    }
  `)
  const preload = `
    const input = process.stdin
    globalThis.isProtocolInput = stream => stream === input
  `
  const input = [
    { id: 1, cwd, args: ['start', '--world', directory, '--kit', kit, '--mode', 'experience'] },
    { id: 2, cwd, args: ['scene'] },
  ].map(frame => JSON.stringify(frame) + '\n').join('')
  const output = spawnSync(process.execPath, [
    '--permission', ...[temp, directory, bench].map(dir => `--allow-fs-read=${dir}`), `--allow-fs-write=${cwd}`,
    '--import', 'data:text/javascript;base64,' + Buffer.from(preload).toString('base64'),
    join(bench, 'serve.mjs'), '4096',
  ], { cwd, input, encoding: 'utf8', timeout: 15_000, windowsHide: true })
  const [started, scene] = ok(output).trim().split(/\r?\n/).map(line => JSON.parse(line))
  assert.equal(started.id, 1)
  assert.equal(started.code, 0, started.stderr)
  assert.equal(started.truncated, true)
  assert.ok(Buffer.byteLength(started.stdout) <= 4096)
  assert.doesNotMatch(started.stdout, /开头不能保留|\ufffd/u)
  assert.match(started.stdout, /尾部仍然可见\n会话开始/)
  assert.equal(scene.id, 2)
  assert.equal(scene.code, 0, scene.stderr)
  assert.equal(optionIn(started.stdout, '小蒂'), optionIn(scene.stdout, '小蒂'))
}, [play])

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
  assert.equal(kept.identityBase, original.id)
  // 同类选项插入后当前菜单不同，先验证原选择仍能在新引擎执行，再核对实际反馈和局面。
  const observed = replay(withSibling, encounter, [{ option: hard, text: evidence.text, rolls: evidence.rolls,
    proof: engine.proof(natural.state) }])
  assert.equal(observed.results[0].option.path[0].id, kept.id)
  const { option: selected, ...execution } = observed.results[0]
  const { option: oldSelected, ...originalExecution } = replay(engine, encounter, steps).results[0]
  assert.deepEqual(observed.state, natural.state)
  assert.deepEqual(execution, originalExecution)
  const decoy = withSibling.select(encounter, '另一个硬闯办法')
  assert.notEqual(decoy.text, natural.text)
  assert.notDeepEqual(decoy.state, natural.state)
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
  assert.match(arrived, /停下（被拦住、进入遭遇）。过了 0 拍/)
  assert.match(arrived, /硬闯/)
  assert.match(arrived, /遭遇 · 戈姆（挡路）/)
  const session = readJSON(join(root, 'session.json'))
  assert.equal(session.steps.length, 1)
  assert.equal(session.steps[0].rolls.length, 0)
  assert.equal(session.steps[0].from, session.steps[0].to)
  const checkpoint = join(root, 'checkpoints', '1.json')
  const saved = readJSON(checkpoint)
  const found = call(root, 'find', '戈姆')
  assert.match(found, /已在「戈姆」面前.*过了 0 拍/)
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
  assert.equal(readJSON(join(root, 'session.json')).steps.length, 1)
})

testWorlds('三个版本的遭遇可展开全菜单或一个短编号，保留原快照', ({ directory, encounter, temp }) => {
  const root = join(temp, 'expand-encounter')
  const source = join(temp, 'expand-encounter.json')
  writeJSON(source, encounter)
  const screen = call(root, 'start', '--world', directory, '--from', source)
  const hard = optionIn(screen, '硬闯')
  const failed = optionIn(screen, '硬闯 · 失败')
  assert.match(screen, /猜它的谜语 · 成功 \d/)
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
  call(root, 'do', failed)
  assert.match(run(root, 'bench', 'expand', hard).stderr, /已失效/)
})

testWorlds('三个版本都保留第 25 步快照，缺少最新快照时续放', ({ engine, option, temp }) => {
  const root = join(temp, 'checkpoints')
  const { context } = initSession(root, engine, { mode: 'inspect' })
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
  assert.equal(changed.status, '反馈或状态不同')
  assert.doesNotMatch(changed.after.text, /你站了一会儿才动/)
  assert.equal(unavailable.status, '无法对比')
  assert.match(unavailable.reason, /快照格式/)
}, [fix, merge], [play])

testWorlds('三个版本的审查员只记自己的问题，看不到别人的', ({ directory, temp }) => {
  const round = join(temp, 'board')
  const alpha = join(round, 'players', 'alpha')
  const beta = join(round, 'players', 'beta')
  const intro = call(alpha, 'start', '--world', directory)
  const betaIntro = call(beta, 'start', '--world', directory)
  call(alpha, 'note', 'issue', optionIn(intro, '在这儿站一会儿'), '同一处问题', '开局反馈')
  const [issue] = readLines(join(alpha, 'issues.jsonl'))
  assert.doesNotMatch(call(beta, 'scene'), new RegExp(issue.id))
  call(beta, 'note', 'issue', optionIn(betaIntro, '在这儿站一会儿'), '同一处问题', '同一个动作')
  assert.equal(readLines(join(beta, 'issues.jsonl')).length, 1)
  assert.match(run(beta, 'bench', 'note', 'same', issue.id).stderr, /记录命令不认识/)
  assert.equal(run(beta, 'bench', 'note', 'issue', 'here', '标题', '详情', '--new').status, 1)
})

testWorlds('石桥的其他过法自动分档，只派发真分叉', ({ directory, encounter, temp }) => {
  const round = join(temp, 'bridge-forks')
  const root = join(round, 'players', 'p01')
  const source = join(temp, 'bridge-forks.json')
  writeJSON(source, encounter)
  const screen = call(root, 'start', '--world', directory, '--from', source)
  const output = call(root, 'do', optionIn(screen, '付过桥费 / 铜币×3 · 成功'))
  const branches = readLines(join(root, 'branches.jsonl'))
  assert.equal(branches.length, 5)
  assert.ok(branches.every(row => row.group.id === branches[0].group.id && row.group.outcome === 'success' &&
    row.group.option === '付过桥费 / 铜币×3'))
  const retry = branches.find(row => row.kind === 'dice')
  assert.equal(retry.want, 'partial')
  assert.equal(retry.fork, 'retry')
  assert.match(output, /其他走法 · 付过桥费 \/ 铜币×3 · 勉强 · 还能再选原来那项\r?\n/)
  const facts = branches.find(row => row.option.label === '硬闯')
  assert.equal(facts.fork, 'facts')
  assert.ok(facts.echo.length > 0)
  const differences = [...facts.facts.added, ...facts.facts.removed]
  assert.ok(differences.length > 0 && differences.every(fact => !fact.startsWith('at(char:')))
  const fork = branches.find(row => row.option.label === '付过桥费 / 一块黑面包')
  assert.equal(fork.kind, 'closed')
  assert.equal(fork.fork, 'options')
  assert.equal(fork.want, undefined)
  assert.ok(branches.every(row => row.snapshot === undefined))
  assert.equal(existsSync(join(root, 'snapshots')), false)
  assert.match(output, /之后能做的事不同\r?\n/)
  const queue = ok(run(round, 'frontier', '--round', round))
  assert.match(queue, /^待派 0 个局面/m)
  assert.doesNotMatch(queue, new RegExp(`${retry.id}|${facts.id}|${fork.id}`))
  const manual = run(root, 'bench', 'note', 'branch', 'unused', '手动登记')
  assert.equal(manual.status, 1)
  assert.match(manual.stderr, /记录命令不认识/)
  assert.doesNotMatch(manual.stderr, /branch/)
})

testWorlds('在石桥选物子菜单落子，也登记上一级消失的过法', ({ directory, encounter, temp }) => {
  const root = join(temp, 'bridge-submenu')
  const source = join(temp, 'bridge-submenu.json')
  writeJSON(source, encounter)
  call(root, 'start', '--world', directory, '--from', source)
  const refs = readJSON(join(root, 'session.json')).screen.refs
  const [pay] = Object.entries(refs).find(([, ref]) => ref.option.path.length === 1 && ref.option.label === '付过桥费')
  const submenu = call(root, 'do', pay)
  call(root, 'do', optionIn(submenu, '铜币×3 · 成功'))
  const branches = readLines(join(root, 'branches.jsonl'))
  const hard = branches.find(row => row.kind === 'closed' && row.option.label === '硬闯')
  assert.equal(hard.group.option, '铜币×3')
  assert.deepEqual(hard.option.path.map(choice => choice.label), ['取消', '硬闯'])
}, [play])

testWorlds('同一步同后果的 options 分档分别登记在关口记录', ({ directory, encounter, temp }) => {
  const round = join(temp, 'bridge-same-effect')
  const source = join(temp, 'bridge-same-effect.json')
  writeJSON(source, encounter)
  function cross(name, outcome) {
    const root = join(round, 'players', name)
    const screen = call(root, 'start', '--world', directory, '--from', source)
    call(root, 'do', optionIn(screen, `付过桥费 / 一块黑面包 · ${outcome}`))
    return root
  }
  const root = cross('p01', '成功')
  const rows = readLines(join(root, 'branches.jsonl')).filter(row => row.kind === 'dice')
  assert.deepEqual(rows.map(row => row.want), ['failure', 'partial'])
  assert.ok(rows.every(row => row.fork === 'options'))
  assert.deepEqual(...rows.map(row => branchEffect(row.result.diff)))
  const walked = cross('p02', '失败')
  assert.deepEqual(readJSON(join(walked, 'session.json')).steps[0].effect, branchEffect(rows[0].result.diff))
  const queue = ok(run(round, 'frontier', '--round', round))
  assert.doesNotMatch(queue, new RegExp(rows[0].id))
  assert.doesNotMatch(queue, new RegExp(rows[1].id))
}, [play])

testWorlds('事实回应试演抛错时仍提交实际动作，留下的快照都有记录', ({ directory, engine, encounter, option, temp }) => {
  const root = join(temp, 'probe-error')
  const source = join(temp, 'probe-error.json')
  const kit = join(temp, 'probe-kit')
  writeJSON(source, encounter)
  mkdirSync(kit)
  const alternate = execute(engine, encounter, option(encounter, '硬闯'), { want: 'partial' })
  writeFileSync(join(kit, 'selftest.mjs'), '')
  writeFileSync(join(kit, 'index.mjs'), `
    import { openGame as open } from ${JSON.stringify(new URL('../kit/index.mjs', import.meta.url).href)}
    export async function openGame(world) {
      const engine = await open(world)
      return { ...engine, execute(state, ...args) {
        if (engine.proof(state) === ${JSON.stringify(engine.proof(alternate.state))}) throw new Error('注入回应试演异常')
        return engine.execute(state, ...args)
      } }
    }
  `)
  const screen = call(root, 'start', '--world', directory, '--from', source, '--kit', kit)
  const id = optionIn(screen, '硬闯 · 成功')
  const ref = readJSON(join(root, 'session.json')).screen.refs[id]
  const actual = execute(engine, encounter, ref.option, { want: ref.want, rollAt: ref.rollAt })
  const output = call(root, 'do', id)
  assert.ok(output.includes(actual.text))
  const [step] = readJSON(join(root, 'session.json')).steps
  assert.equal(step.proof, engine.proof(actual.state))
  const rows = readLines(join(root, 'branches.jsonl'))
  assert.ok(rows.some(row => row.kind === 'dice' && row.fork === 'place' && row.want === 'failure'))
  assert.ok(rows.every(row => row.want !== 'partial'))
  assert.deepEqual(readdirSync(join(root, 'snapshots')), rows.flatMap(row => row.snapshot ? [basename(row.snapshot)] : []).sort())
}, [play])

testWorlds('石桥按关口结果跨会话去重，排除走过的结果并说明派发来历', ({ directory, engine, encounter, temp }) => {
  const round = join(temp, 'frontier')
  const source = join(temp, 'encounter.json')
  writeJSON(source, encounter)
  const hurt = structuredClone(encounter)
  hurt.data.numbers['health(player)'] = 9
  const secondSource = join(temp, 'encounter-hurt.json')
  writeJSON(secondSource, hurt)
  function cross(name, want, from = source) {
    const root = join(round, 'players', name)
    const screen = call(root, 'start', '--world', directory, '--from', from)
    call(root, 'do', optionIn(screen, '硬闯'), '--want', want)
    return root
  }
  const root = cross('p01', 'failure')
  const other = cross('p02', 'failure', secondSource)
  const registered = readLines(join(root, 'branches.jsonl')).find(row => row.kind === 'dice' && row.want === 'success')
  const otherLog = join(other, 'branches.jsonl')
  const otherRows = readLines(otherLog)
  const second = otherRows.find(row => row.kind === 'dice' && row.want === 'success')
  assert.equal(registered.fork, 'place')
  assert.equal(second.fork, 'place')
  const healthAtSuccess = (state, row) => engine.view(execute(engine, state, row.option, { recorded: row.result }).state).health
  assert.notEqual(healthAtSuccess(encounter, registered), healthAtSuccess(hurt, second))
  const oldPartial = otherRows.find(row => row.kind === 'dice' && row.want === 'partial')
  appendLine(otherLog, { ...oldPartial, id: '未分档的旧记录', fork: undefined })
  appendLine(join(root, 'branches.jsonl'), { ...registered, id: '错配登记',
    result: { ...registered.result, text: '与真实反馈无关' } })
  appendLine(join(root, 'branches.jsonl'), { ...registered, id: '菜单错配',
    result: { ...registered.result, menu: { ...registered.result.menu, choices: [] } } })
  const queue = ok(run(round, 'frontier', '--round', round))
  ok(run(round, 'frontier', '--round', round, '--report'))
  assert.equal(readFileSync(join(round, 'reports/frontier.txt'), 'utf8').trim(), queue.trim())
  assert.match(queue, /^待派 2 个局面/m)
  assert.match(queue, /和登记时不一致（2 项）\n错配登记 · 硬闯\n菜单错配 · 硬闯/)
  const success = /^(F[\da-f]{16}).*桥头·北岸.*硬闯 · 成功.*2 条同关口结果/m.exec(queue)?.[1]
  const partial = /^(F[\da-f]{16}).*桥头·北岸.*硬闯 · 勉强.*2 条同关口结果/m.exec(queue)?.[1]
  assert.ok(success && partial && success !== partial)
  assert.equal(run(round, 'frontier', '--round', round, '--assign', '1', 'wrong').status, 1)
  cross('p03', 'success')
  assert.doesNotMatch(ok(run(round, 'frontier', '--round', round)), new RegExp(success))
  assert.equal(run(round, 'frontier', '--round', round, '--assign', success, 'already-walked').status, 3)
  assert.match(ok(run(round, 'frontier', '--round', round, '--assign', partial, 'next')), /已把局面.*派给 next/)
  const pending = ok(run(round, 'frontier', '--round', round))
  assert.match(pending, /待派 0 个局面，已派 1 个/)
  assert.doesNotMatch(pending, new RegExp(partial))
  const next = readJSON(join(round, 'players', 'next', 'session.json'))
  assert.equal(next.steps.length, 0)
  assert.equal(next.origin.forcedDice, true)
  assert.equal(next.origin.situationVersion, 5)
  assert.equal(run(round, 'frontier', '--round', round, '--assign', partial, 'already-assigned').status, 3)
  assert.equal(engine.view(engine.restore(readJSON(join(round, 'players', 'next', 'checkpoints', '0.json')))).health, 7)
  const first = call(join(round, 'players', 'next'), 'scene')
  assert.equal(first.split(/\r?\n/, 1)[0], next.origin.why)
  assert.match(next.origin.why, /石桥·南段.*硬闯 · 勉强.*硬闯 · 失败.*桥头·北岸/)
  assert.match(call(join(round, 'players', 'next'), 'scene'), /^地点 ·/)
  const savedNext = join(round, 'players', 'next', 'session.json')
  const migrated = readJSON(savedNext)
  const old = { ...migrated.origin, branchKey: 'old-key', situationVersion: undefined }
  writeJSON(savedNext, { ...migrated, origin: old })
  writeJSON(join(round, 'assigned.json'), { 'old-key': old })
  assert.doesNotMatch(ok(run(round, 'frontier', '--round', round)), new RegExp(partial))
  assert.match(ok(run(round, 'coverage', '--round', round)), /硬闯 · 走过 成功、失败 · 展开 成功、勉强、失败/)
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

testWorlds('cases 从阶段起点造条件、保留两侧回应和可打开的快照，并对照作者标记', ({ directory, engine, temp }) => {
  const copy = join(temp, 'cases-world')
  const out = join(temp, 'paired-cases')
  const who = 'char:ferryman'
  cpSync(directory, copy, { recursive: true })
  for (const file of readdirSync(join(copy, 'rules')).filter(file => file.endsWith('.json') && file !== 'base.json')) {
    renameSync(join(copy, 'rules', file), join(copy, 'rules', file + '.unused'))
  }
  const start = engine.start(1).state
  const at = engine.locate(start, who)
  const rule = (id, conditions, text) => ({ id, who, when: { tick: true }, if: conditions,
    then: [{ say: '{tell: at($self, loc:wharf_jetty)}', text }] })
  const same = start.data.facts.find(fact => /^holder\([^,]+, player\)$/.test(fact))
  assert.ok(same)
  writeJSON(join(copy, 'rules/cases.json'), [
    rule('paired', [{ fact: 'case_gate(player)' }, { fact: 'stage(story:main, stage:road)' }], '布置以后，船夫把船靠过来。'),
    rule('same', [{ fact: same }], '船夫看着这头的水。'),
    rule('shadowed', [{ fact: same }], '船夫顺手把水桶放下。'),
    { ...rule('opening', [{ fact: 'not case_intro($self)' }, { fact: `at($self, ${at})` }], '船夫先说了开场话。'),
      when: { heard: '{greet: $what}' }, then: [{ say: '{greet: at($self, loc:wharf_jetty)}', text: '船夫先说了开场话。' },
        { now: 'case_intro($self)' }] },
    { ...rule('greeting', [{ fact: 'case_greeting(player)' }], '船夫认出了这声招呼。'), when: { heard: '{greet: $what}' },
      meaning: '提醒船夫认出玩家。' },
  ])
  writeJSON(join(copy, 'rules/move.json'), { about: '不能挪船夫', rules: [
    rule('no-move', [{ fact: 'at($self, loc:bridge_span_s)' }], '这里不该试出这句。'),
  ] })
  writeJSON(join(copy, 'story/consequences.json'), [{ fact: 'unread' }, { fact: same.match(/item:[\w-]+/)[0] }])
  start.data.stage = 'road'
  start.data.facts = start.data.facts.filter(fact => !fact.startsWith('stage(story:main,'))
  start.data.facts.push('stage(story:main, stage:road)')
  const stages = join(temp, 'cases-stages.json')
  writeJSON(stages, { stages: [{ stage: 'road', status: '找到', file: 'cases-road.json' }] })
  writeJSON(join(temp, 'cases-road.json'), { snapshot: start })
  ok(run(temp, 'cases', '--world', copy, '--out', out, '--stages', stages))
  const rows = readJSON(join(out, 'cases.json'))
  const pair = rows.find(row => row.id === 'paired')
  assert.equal(pair.category, '成对')
  assert.equal(pair.stage, 'road')
  assert.match(pair.on, /布置以后/)
  assert.doesNotMatch(pair.off, /布置以后/)
  assert.equal(rows.find(row => row.id === 'shadowed').category, '被抢答')
  assert.equal(rows.find(row => row.id === 'same').category, '本来就成立')
  assert.equal(rows.find(row => row.id === 'same').snapshot, undefined)
  const greeting = rows.find(row => row.id === 'greeting')
  assert.equal(greeting.category, '成对')
  assert.match(greeting.on, /认出了这声招呼/)
  assert.ok(greeting.assumptions.includes('同一个触发先做过一次'))
  assert.ok(greeting.onPrefixes.length)
  assert.equal(rows.find(row => row.id === 'no-move').category, '造不出')
  const file = join(out, pair.snapshot)
  const saved = readJSON(file).snapshot
  assert.equal(engine.locate(saved, who), at)
  assert.equal(engine.view(saved).location, at)
  assert.match(call(join(temp, 'cases-player'), 'start', '--world', copy, '--from', file), /从快照接续/)
  assert.match(readFileSync(join(out, 'cases.txt'), 'utf8'), /成对 2 · 本来就成立 2/)
  const report = readJSON(join(out, 'consequences.json'))
  assert.deepEqual(report.unread.map(row => row.fact), ['unread'])
  assert.deepEqual(report.unchanged.map(row => row.fact), [])
  assert.deepEqual(report.unmarked.map(row => row.fact), ['case_gate', 'case_greeting'])
  const round = join(temp, 'cases-round'), player = join(round, 'players/p01')
  assert.match(call(player, 'start', '--world', copy, '--cases', join(out, 'cases.json'), '--who', who), /案例会话开始.*2 组/)
  assert.match(run(player, 'bench', 'scene').stderr, /案例会话请用 case 或 note/)
  assert.match(call(player, 'case'), /案例 1\/2.*布置以后/s)
  const show = call(player, 'case')
  assert.match(show, /案例 2\/2.*规则含义 · 提醒船夫认出玩家。.*假设.*先做过一次.*认出了这声招呼/s)
  assert.ok(greeting.onPrefixes.every(prefix => !show.includes(prefix)))
  for (const side of ['成立', '不成立']) {
    const [, id] = new RegExp(`条件${side}时 · ([a-f0-9]+-[a-z0-9]+)`).exec(show)
    assert.match(call(player, 'note', 'issue', id, '船夫的招呼', `记录条件${side}时的原文`), /已记问题/)
    if (side === '成立') assert.match(call(player, 'note', 'good', id, '亮点', '这里回得好。'), /已记亮点/)
  }
  const [entry] = readLines(join(player, 'issues.jsonl'))
  assert.match(call(player, 'note', 'same', entry.id, '同意'), /已附议/)
  assert.match(call(player, 'case'), /已全部看完/)
  assert.match(call(player, 'case', '1'), /案例 1\/2/)
  assert.match(call(player, 'note', 'done', '看完了。'), /会话已结束/)
  ok(run(round, 'verify', '--round', round, '--world', copy))
  assert.deepEqual(readJSON(join(round, 'verify.json')).issues.map(issue => issue.status), ['相同', '相同'])
  const grouped = join(out, 'grouped.json'), groupedPlayer = join(temp, 'grouped-player')
  writeJSON(grouped, [pair, { ...pair, who: 'item:coin', name: '铜币' }, greeting])
  assert.match(call(groupedPlayer, 'start', '--world', copy, '--cases', grouped, '--who', `item:coin, ${who}`),
    /案例会话开始 · 铜币、格里姆 · 3 组/)
  assert.match(call(groupedPlayer, 'case'), /案例 1\/3 · 铜币/)
  assert.match(call(groupedPlayer, 'case'), /案例 2\/3 · 格里姆/)
  const last = call(groupedPlayer, 'case')
  assert.match(last, /案例 3\/3 · 格里姆.*认出了这声招呼/s)
  const [, ref] = /条件成立时 · ([a-f0-9]+-[a-z0-9]+)/.exec(last)
  call(groupedPlayer, 'note', 'issue', ref, '合并案例', '核对最后一组的快照。')
  assert.match(readLines(join(groupedPlayer, 'issues.jsonl'))[0].result.text, /认出了这声招呼/)
  const different = join(out, 'different.json'), descriptionPlayer = join(temp, 'description-player')
  writeJSON(different, [{ ...greeting, off: greeting.on, onPrefixes: ['这边的描写。'], offPrefixes: ['那边的描写。'] }])
  call(descriptionPlayer, 'start', '--world', copy, '--cases', different, '--who', who)
  const difference = call(descriptionPlayer, 'case')
  assert.match(difference, /这边的描写。.*那边的描写。/s)
  assert.doesNotMatch(difference, /两边的回应一字不差/)
  rmSync(join(copy, 'story/consequences.json'))
  const without = join(temp, 'cases-without-author-marks')
  assert.match(ok(run(temp, 'cases', '--world', copy, '--out', without, '--stages', stages)), /成对 2/)
  assert.equal(readJSON(join(without, 'consequences.json')), '没有作者标记')
}, [play])

testWorlds('cases 挂不上引擎时在报告开头提醒，全部案例只计为认不出', ({ directory, temp }) => {
  const copy = join(temp, 'cases-unattached-world'), out = join(temp, 'cases-unattached-report')
  cpSync(directory, copy, { recursive: true })
  const file = join(copy, 'engine/game.mjs'), source = readFileSync(file, 'utf8')
  assert.match(source, /this\.compiled\b/)
  writeFileSync(file, source.replace(/\bthis\.compiled\b/g, 'this.gameRules'))
  const warning = '检查工具挂不上游戏引擎，这一轮的案例都认不出是哪条规则答的'
  assert.equal(ok(run(temp, 'cases', '--world', copy, '--out', out)).trim(), warning)
  assert.equal(readFileSync(join(out, 'cases.txt'), 'utf8').split('\n')[0], warning)
  const rows = readJSON(join(out, 'cases.json'))
  assert.ok(rows.length && rows.every(row => row.category === '认不出' && row.reason === warning && !row.snapshot && !row.offSnapshot))
  assert.equal(existsSync(join(out, 'snapshots')), false)
}, [play])

const review4 = resolve(bench, '../../../team/review/r4/play')
test('cases 核对原有条件、保护嵌套条件、辨认物品地点和重试的真正反应', {
  skip: !existsSync(join(review4, 'engine/game.mjs')) && '缺少第 4 轮冻结副本',
}, async () => {
  const copy = join(temp, 'case-evidence-world'), out = join(temp, 'case-evidence-out')
  cpSync(review4, copy, { recursive: true })
  for (const file of readdirSync(join(copy, 'rules')).filter(file => file.endsWith('.json') && file !== 'base.json')) {
    renameSync(join(copy, 'rules', file), join(copy, 'rules', file + '.unused'))
  }
  const engine = await openWorld(copy), start = engine.start(1).state
  const fact = value => ({ fact: value }), tick = { tick: true }, heard = { heard: '{greet: $what}' }
  const reply = text => ({ say: '{tell: at(player, loc:inn)}', text })
  const rule = (id, who, when, conditions, ...then) => ({ id, who, when, if: conditions, then })
  const at = who => engine.locate(start, who)
  const coin = fact('holder(item:coin, player)')
  const where = who => fact(`at($self, ${at(who)})`)
  const needed = fact('needed_for_answer(player)'), opened = fact('not already_opened($self)')
  const sameText = '这就是原本该由神父那一条规则说给玩家听的话。';
  writeJSON(join(copy, 'rules/cases.json'), [
    rule('any-ready', 'loc:wharf_jetty', tick, [{ any: [fact('any_extra(player)'), coin] }], reply('渡口的风从船底过。')),
    rule('not-ready', 'loc:inn', tick, [needed, { not: { all: [needed, fact('never_added(player)')] } }], reply('桌下仍有空位。')),
    rule('protected', 'char:ferryman', tick, [needed, { not: { all: [needed, { all: [where('char:ferryman'), coin] }] } }], reply('船夫拍了拍船板。')),
    rule('book-at-night', 'item:old_chronicle', { saw: 'player: read(on=$self)' },
      [{ compare: 'hour', of: 'world', op: '>=', to: 20 }, fact('holder(item:torch, player)')],
      reply('夜里只能借火光看清字。'), { now: 'read_at_night(player)' }),
    rule('place-with-rope', 'loc:cathedral', { saw: 'player: wait(at=$self)' },
      [fact('holder(item:rope_coil, player)')], reply('绳子被放在长椅上。')),
    rule('opening-clears', 'char:innkeeper', heard, [where('char:innkeeper'), opened],
      reply('先让她说完。'), { now: 'not needed_for_answer(player)' }, { now: 'already_opened($self)' }),
    rule('cleared', 'char:innkeeper', heard, [needed], reply('这一句需要之前的条件。')),
    rule('opening-persists', 'char:old_priest', heard, [where('char:old_priest'), opened], reply('他还在念。')),
    rule('wrong-owner', 'char:old_priest', heard, [needed], reply(sameText)),
    rule('echo', at('char:old_priest'), tick, [{ compare: 'hour', of: 'world', op: '>=', to: 10 }], reply(sameText)),
    rule('opening-leaves', 'char:watchman', heard, [where('char:watchman'), opened],
      reply('守卫说完就走。'), { do: '$self: move(to=loc:inn)' }),
    rule('cannot-repeat', 'char:watchman', heard, [needed], reply('守卫应该回答。')),
    rule('equal', 'loc:square_west', tick, [fact('even_reply(player)')], reply('石板还是湿的。')),
    rule('equal-fallback', 'loc:square_west', tick, [], reply('石板还是湿的。')),
    rule('mixed', 'loc:square_east', tick, [fact('mixed_reply(player)')], reply('石板还是湿的。')),
    rule('mixed-shadowed', 'loc:square_east', tick, [fact('mixed_reply(player)')], reply('这句轮不到。')),
    rule('mixed-fallback', 'loc:square_east', tick, [], reply('石板还是湿的。')),
  ])
  writeJSON(join(copy, 'story/consequences.json'), [{ fact: 'even_reply' }, { fact: 'mixed_reply' }])
  ok(run(temp, 'cases', '--world', copy, '--out', out))
  const rows = new Map(readJSON(join(out, 'cases.json')).map(row => [row.id, row]))
  assert.equal(rows.get('any-ready').category, '本来就成立')
  assert.deepEqual(rows.get('any-ready').changedFacts, [])
  assert.deepEqual(rows.get('not-ready').changedFacts, ['needed_for_answer(player)'])
  assert.equal(rows.get('protected').category, '成对')
  assert.deepEqual(rows.get('protected').changedFacts, ['needed_for_answer(player)', 'holder(item:coin, player)'])
  assert.equal(rows.get('book-at-night').category, '成对')
  assert.match(rows.get('book-at-night').on, /夜里只能借火光/)
  assert.equal(rows.get('place-with-rope').category, '成对')
  assert.match(rows.get('cleared').reason, /条件已不成立/)
  assert.equal(rows.get('wrong-owner').category, '被抢答')
  assert.match(rows.get('wrong-owner').on, new RegExp(sameText))
  assert.equal(rows.get('cannot-repeat').category, '被抢答')
  assert.match(rows.get('cannot-repeat').reason, /第二次无法/)
  const report = readJSON(join(out, 'consequences.json'))
  assert.equal(rows.get('mixed').category, '成对')
  assert.equal(rows.get('mixed-shadowed').category, '被抢答')
  assert.deepEqual(report.unchanged.map(row => row.fact), ['even_reply'])
  const unmarked = report.unmarked.map(row => row.fact)
  assert.ok(unmarked.includes('item:torch') && unmarked.includes('item:rope_coil'))
  assert.ok(!unmarked.includes('holder'))
})

testWorlds('检查模式在遭遇中预览带着火把才有的过法', ({ directory, encounter, temp }) => {
  const copy = join(temp, 'torch-world')
  cpSync(directory, copy, { recursive: true })
  const file = join(copy, 'behaviors/foes_world.json')
  const data = readJSON(file)
  data.encounters['char:bridge_troll'].push({
    label: '举火把过桥', does: 'wave_torch', shown_when: { fact: 'holder(item:torch, $actor)' },
    text: '火把一亮，巨魔让开了。',
  })
  writeJSON(file, data)
  const snapshot = join(temp, 'torch-snapshot.json')
  writeJSON(snapshot, encounter)
  const player = join(temp, 'torch-player')
  const show = call(player, 'start', '--world', copy, '--from', snapshot)
  assert.match(show, /物品过法预览[\s\S]*带着火把 · 举火把过桥\s+火把一亮，巨魔让开了。/)
  assert.equal((show.match(/带着火把 · 付过桥费/g) ?? []).length, 1)
  assert.deepEqual(readJSON(join(player, 'checkpoints/0.json')).data.facts, encounter.data.facts)
  assert.doesNotMatch(call(join(temp, 'torch-experience'), 'start', '--world', copy, '--from', snapshot,
    '--mode', 'experience'), /物品过法预览/)
}, [play])

test('cases 把无法读取的规则记进报告并正常退出', () => {
  const world = join(temp, 'bad-cases-world')
  const out = join(temp, 'bad-cases-out')
  mkdirSync(join(world, 'rules'), { recursive: true })
  writeFileSync(join(world, 'rules/broken.json'), '{')
  assert.match(ok(run(temp, 'cases', '--world', world, '--out', out)), /未生成案例.*broken\.json/)
  assert.deepEqual(readJSON(join(out, 'cases.json')), [])
  assert.equal(readJSON(join(out, 'consequences.json')), '没有作者标记')
})

testWorlds('stages --fail-all 的每条路线只走失败和标明的最差可达分档', async ({ directory, engine, encounter, temp }) => {
  const out = join(temp, 'stages-fail-all')
  const output = ok(run(temp, 'stages', '--world', directory, '--out', out, '--fail-all'))
  assert.match(output, /结局 · (?:找到|未找到)/)
  const report = readJSON(join(out, 'stages.json'))
  assert.equal(report.failAll, true)
  assert.deepEqual(report.stages.map(entry => entry.stage), engine.story.map(stage => stage.id))
  assert.ok(report.stages.some(entry => entry.file))
  for (const entry of [...report.stages, report.ending]) {
    assert.ok(['找到', '未找到'].includes(entry.status))
    if (entry.status === '未找到') continue
    const route = readJSON(join(out, entry.file))
    const replayed = engine.replay(engine.start(route.seed).state, route.steps)
    assert.deepEqual(JSON.parse(JSON.stringify(replayed.state)), route.snapshot)
    if (entry === report.ending) assert.equal(engine.view(replayed.state).ending, entry.ending)
    let count = 0
    for (const step of route.steps) {
      const fallbacks = []
      for (const [rollIndex, roll] of step.rolls.entries()) {
        if (!roll.player) continue
        const odds = engine.probability(roll)
        assert.equal(roll.forced, true)
        assert.equal(roll.inferred, undefined)
        assert.equal(roll.outcome, ['failure', 'partial', 'success'].find(outcome => odds[outcome] > 0))
        if (roll.outcome !== 'failure') fallbacks.push({ rollIndex, outcome: roll.outcome, reason: '掷不出失败' })
      }
      assert.deepEqual(step.fallbacks ?? [], fallbacks)
      count += fallbacks.length
    }
    assert.equal(entry.fallbacks, count)
  }
  // 搜到的路线可能避开掷骰。再实际执行有失败档和无失败档的两个判定。
  const hard = engine.option(encounter, '硬闯')
  const failed = engine.tryWorst(encounter, hard)
  assert.equal(failed.result.rolls.find(roll => roll.player).outcome, 'failure')
  assert.deepEqual(failed.fallbacks, [])
  const easyWorld = join(temp, 'no-failure')
  cpSync(directory, easyWorld, { recursive: true })
  const file = join(easyWorld, 'behaviors', 'foes_world.json')
  const data = readJSON(file)
  data.encounters['char:bridge_troll'].find(action => action.does === 'fight').check.difficulty = 1
  writeJSON(file, data)
  const easy = await openWorld(easyWorld)
  const fallback = easy.tryWorst(easy.restore(encounter), hard)
  assert.equal(fallback.result.rolls[0].outcome, 'success')
  assert.deepEqual(fallback.fallbacks, [{ rollIndex: 0, outcome: 'success', reason: '掷不出失败' }])
}, [[merge, fix, play].find(available) ?? merge])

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
}, [fix, merge], [play])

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
}, [fix, merge], [play])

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
  assert.match(output, /蹚过去.*\n停下（下一步需要掷骰，请用 do 选择）。过了 0 拍/)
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
  assert.match(report, /小蒂 · 打量/)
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
  const id = branchNote(context, { option: hard, want: 'success', fork: 'place', kind: 'dice', reason: '待提交的示例',
    result: resultRecord(engine, encounter, result) })
  assert.deepEqual(roundRecords(round, 'branches.jsonl'), [])
  recordStep(context, hard, execute(engine, encounter, hard, { want: 'failure' }), 'do')
  saveSession(context)
  assert.equal(roundRecords(round, 'branches.jsonl')[0].entry.id, id)
  assert.equal(existsSync(join(root, 'branches.jsonl')), false)
  const persisted = context.session.pendingBranches
  const saved = readFileSync(join(root, 'session.json'), 'utf8')
  const invalid = run(root, 'bench', 'do', 'bad', '--want', 'invalid')
  assert.equal(invalid.status, 1)
  assert.equal(existsSync(join(root, 'branches.jsonl')), false)
  assert.equal(readFileSync(join(root, 'session.json'), 'utf8'), saved)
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
}, [fix, merge], [play])

testWorlds('guard 在 fix 和 merge 的临时副本发现旧产物和越界文件', ({ directory, temp }) => {
  const copy = join(temp, 'stale-world')
  cpSync(directory, copy, { recursive: true })
  const handwritten = 'data/world/99_manual.json'
  const generated = 'data/world/10_locations.json'
  writeJSON(join(copy, handwritten), { names: { 'loc:capital': '旧的地名' } })
  const locations = readJSON(join(copy, generated))
  locations.locations['loc:village_road_fork'].afterFirstNight = '这是直接写入运行时数据的原文。'
  writeJSON(join(copy, generated), locations)
  const sample = join(copy, 'content', 'voice_examples.json')
  writeJSON(sample, { ...readJSON(sample), addedSample: { says: '这句只用作创作样例。' } })
  writeJSON(join(copy, 'checks', 'unused.json'), { test: '新增的检查文件' })
  const root = join(temp, 'stale-report')
  const failed = run(root, 'guard', '--base', directory, '--world', copy)
  assert.equal(failed.status, 1)
  assert.match(failed.stdout, /生成一致性有差异/)
  const report = readJSON(join(root, 'guard.json'))
  // The new handwritten part feeds the bundle. Only the generated locations and the stale bundle mismatch.
  assert.deepEqual(report.generation.differences, [{ file: generated, change: '修改' }, { file: 'web/world-data.js', change: '修改' }])
  assert.ok(report.files.some(row => row.file === handwritten && row.change === '新增'))
  assert.ok(report.files.some(row => row.file === 'checks/unused.json' && row.outsideLogicScope))
  assert.ok(report.files.some(row => row.file === 'content/voice_examples.json'))
  assert.ok(report.text.unpaired.some(row => row.file === 'content/voice_examples.json'))
  assert.ok(report.text.added.every(row => row.after !== '这句只用作创作样例。'))
  assert.ok(report.text.added.some(row => row.file === generated && row.after === '这是直接写入运行时数据的原文。'))
  assert.equal(readJSON(join(copy, handwritten)).names['loc:capital'], '旧的地名')
  writeFileSync(join(copy, 'content', 'items.json'), '{')
  const brokenOut = join(temp, 'broken-build-report')
  const broken = run(brokenOut, 'guard', '--base', directory, '--world', copy)
  assert.equal(broken.status, 1)
  assert.match(broken.stdout, /报告已写入/)
  const brokenReport = readJSON(join(brokenOut, 'guard.json'))
  assert.notEqual(brokenReport.generation.runs[0].exitCode, 0)
  assert.ok(brokenReport.text.unpaired.some(row => row.file === 'content/items.json' && row.reason === '修改版的 JSON 无法解析'))
  assert.match(readFileSync(join(brokenOut, 'guard.md'), 'utf8'), /content\/items\.json · 修改版的 JSON 无法解析/)
}, [fix, merge])

test('merge 从种子 1 连续 find 戈姆并指定硬闯成功', { skip: missing(merge) }, () => {
  const root = join(temp, 'merge-natural-find')
  call(root, 'start', '--world', merge, '--seed', '1')
  let screen
  for (let attempt = 0; attempt < 16; attempt++) {
    screen = call(root, 'find', '戈姆')
    if (screen.includes('遭遇 · 戈姆')) break
  }
  assert.match(screen, /遭遇 · 戈姆（挡路）/)
  const before = readJSON(join(root, 'session.json'))
  assert.match(call(root, 'find', '戈姆'), /已在「戈姆」面前.*过了 0 拍/)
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

test('改写临时 merge 的骰子反馈和分档措辞，仍能展开、指定与重放', { skip: missing(merge) }, async () => {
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

test('临时 merge 缺少可观测的实际分档时，保留自然行动并说明不确定性', { skip: missing(merge) }, () => {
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
  assert.match(ok(run(round, 'coverage', '--round', round)), /走过 分档待核实 · 展开 分档待核实/)
})

testWorlds('同一步数但来自另一条路线的快照会被拒绝', ({ directory, engine, option, temp }) => {
  const root = join(temp, 'wrong-checkpoint')
  const screen = call(root, 'start', '--world', directory)
  call(root, 'do', optionIn(screen, '往北走'))
  const original = readJSON(join(root, 'checkpoints', '0.json'))
  const elsewhere = execute(engine, engine.restore(original), option(original, '往南走')).state
  writeJSON(join(root, 'checkpoints', '1.json'), elsewhere)
  const refused = run(root, 'bench', 'scene')
  assert.equal(refused.status, 1)
  assert.match(refused.stderr, /第 1 步的快照与会话记录对不上/)
})

test('黑面包动作改名仍可核验，用不了原指定分档则列为无法对比', { skip: missing(play) || missing(fix) }, () => {
  const round = join(temp, 'compare-bread')
  const eater = join(round, 'players', 'bread')
  call(eater, 'start', '--world', play)
  const bread = call(eater, 'expand', '一块黑面包')
  call(eater, 'note', 'issue', optionIn(bread, '吃一点'), '吃后仍有', '核对物品是否消耗。')
  const bridge = join(round, 'players', 'bridge')
  const origin = join(round, 'bridge.json')
  writeJSON(origin, fixtures.get(play).encounter)
  call(bridge, 'start', '--world', play, '--from', origin)
  call(bridge, 'note', 'issue', optionIn(call(bridge, 'expand', '戈姆'), '硬闯 · 失败'), '失败反馈', '只比较同档结果。')
  const changed = join(temp, 'changed-dice-world')
  cpSync(fix, changed, { recursive: true })
  const behavior = join(changed, 'behaviors', 'foes_world.json')
  const data = readJSON(behavior)
  data.encounters['char:bridge_troll'].find(option => option.does === 'fight').check.difficulty = 1
  writeJSON(behavior, data)
  ok(run(round, 'verify', '--round', round, '--world', changed))
  const report = readJSON(join(round, 'verify.json'))
  assert.equal(report.counts['反馈或状态不同'], 1)
  assert.equal(report.counts['仅菜单或骰点不同'], 0)
  const eaten = report.issues.find(row => row.title === '吃后仍有')
  assert.equal(eaten.before.diff.inventory?.['item:bread'], undefined)
  assert.ok(Object.values(eaten.after.diff.inventory).some(([before, after]) => before === 1 && after === 0))
  const rolled = report.issues.find(row => row.title === '失败反馈')
  assert.equal(rolled.status, '无法对比')
  assert.match(rolled.reason, /掷不出原来指定的「失败」/)
})

testWorlds('菜单或角色记忆不同的展开不归组也不算空动作，派发键忽略记忆时间戳', ({ engine }) => {
  const initial = engine.start(1).state
  const before = engine.view(initial)
  const after = structuredClone(initial)
  after.data.step++
  const quietRow = state => makeRow(engine, initial, {}, { result: { state, text: '', rolls: [] } })
  const base = quietRow(after)
  assert.ok(base.empty)
  const withMemory = structuredClone(after)
  const actor = before.people[0].id
  withMemory.data.memory[actor] = [{ step: 1, said: '记录' }]
  const remembered = quietRow(withMemory)
  assert.equal(remembered.empty, false)
  const bag = engine.choices(after).choices.find(choice => choice.type === 'inventory' || choice.label.startsWith('你手上'))
  assert.ok(bag)
  const otherMenu = quietRow(engine.select(after, bag.id).state)
  assert.equal(otherMenu.empty, false)
  assert.deepEqual(otherMenu.record.diff, base.record.diff)
  assert.deepEqual(groupResults([base, remembered, otherMenu]).map(group => group.length), [1, 1, 1])
  const key = situation(engine, withMemory)
  const later = structuredClone(withMemory)
  later.data.memory[actor][0].step = 29
  later.data.step = 99
  assert.equal(situation(engine, later), key)
  assert.notEqual(situation({ ...engine, revision: '另一游戏版本' }, withMemory), key)
  assert.notEqual(situation(engine, after), key)
})

testWorlds('事实显示保留未知谓词和未知对象各自的标识', ({ engine }) => {
  assert.match(engine.factText('lake_noticed(player)'), /lake_noticed/)
  assert.match(engine.factText('keeper_guided(player)'), /keeper_guided/)
  assert.match(engine.factText('touched(item:new_object_a)'), /item:new_object_a/)
  assert.match(engine.factText('touched(item:new_object_b)'), /item:new_object_b/)
  assert.match(engine.factText('blocking(char:bridge_troll)'), /戈姆.*挡/)
})

testWorlds('指定骰子的来源穿过两次接续，空轮可以列出未覆盖地点', ({ directory, engine, encounter, option, temp }) => {
  const origin = join(temp, 'chain.json')
  const forced = execute(engine, encounter, option(encounter, '硬闯'), { want: 'failure' })
  writeJSON(origin, { snapshot: forced.state, forcedDice: true })
  let from = origin
  for (const name of ['first', 'second', 'third']) {
    const next = join(temp, 'chain', name)
    call(next, 'start', '--world', directory, '--from', from)
    const session = readJSON(join(next, 'session.json'))
    assert.equal(session.forcedDice, true)
    assert.equal(session.origin.forcedDice, true)
    from = next
  }
  const empty = join(temp, 'empty-round')
  const report = ok(run(empty, 'coverage', '--round', empty, '--world', directory))
  assert.match(report, /会话 0 个/)
  assert.match(report, /没到过的地方 · .*柳渡/)
  assert.match(report, /还没人见过的人 · .*小蒂/)
})

testWorlds('缺少自检入口时给出中文提示，--kit 可使用另一份完整入口', ({ directory, temp }) => {
  const copy = join(temp, 'kit-override-world')
  cpSync(directory, copy, { recursive: true })
  rmSync(join(copy, 'checks/kit/selftest.mjs'))
  const player = join(temp, 'kit-override-player')
  const failed = run(player, 'bench', 'start', '--world', copy)
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /缺少 selftest\.mjs.*--kit/)
  assert.match(call(player, 'start', '--world', copy, '--kit', join(directory, 'checks/kit')), /会话开始/)
  assert.match(call(player, 'scene'), /地点 · 柳渡/)
})

test('选物子菜单跨版本重建后可连续看两次，原快照保持配对', { skip: missing(play) || missing(fix) }, () => {
  const before = fixtures.get(play).engine
  const root = join(temp, 'rehydrate-twice')
  const origin = join(temp, 'rehydrate-origin.json')
  writeJSON(origin, before.select(wolfPick(before), '取消').state)
  const opened = call(root, 'start', '--world', play, '--from', origin)
  const picked = call(root, 'do', optionIn(opened, '扔点吃的引开它'))
  assert.match(picked, /铜币/)
  const file = join(root, 'session.json')
  writeJSON(file, { ...readJSON(file), world: fix })
  const path = join(root, 'checkpoints', '1.json')
  const original = readFileSync(path, 'utf8')
  assert.doesNotMatch(call(root, 'scene'), /铜币.*(?:选|换)|^  .*铜币/m)
  assert.doesNotMatch(call(root, 'scene'), /^  .*铜币/m)
  assert.equal(readFileSync(path, 'utf8'), original)
})

test('原地更新安装或覆盖指定的 kit 内容都会撤销旧短编号和预览', { skip: missing(merge) }, () => {
  const world = join(temp, 'kit-version-world')
  cpSync(merge, world, { recursive: true })
  const override = join(temp, 'kit-version-override')
  const installed = join(world, 'checks', 'kit')
  cpSync(installed, override, { recursive: true })
  for (const [label, kit, options] of [['default', installed, []], ['override', override, ['--kit', override]]]) {
    const root = join(temp, 'kit-change', label)
    call(root, 'start', '--world', world, ...options)
    const id = optionIn(call(root, 'expand', '一块黑面包'), '吃')
    const file = join(kit, 'README.md')
    writeFileSync(file, readFileSync(file, 'utf8') + '\n更新后的 kit。\n')
    const stale = run(root, 'bench', 'note', 'issue', id, '旧编号', '旧预览')
    assert.equal(stale.status, 1)
    assert.match(stale.stderr, /短编号.*已失效/)
    assert.equal(existsSync(join(root, 'issues.jsonl')), false)
    call(root, 'scene')
  }
})

test('绕过常规入口的走路掷骰会被自检、赶路、指定判定和阶段搜索发现', { skip: missing(merge) }, async () => {
  const world = join(temp, 'direct-move-dice')
  cpSync(merge, world, { recursive: true })
  const file = join(world, 'engine', 'game.mjs')
  const original = readFileSync(file, 'utf8')
  const entry = '  doMove(state, direction) {'
  assert.ok(original.includes(entry))
  writeFileSync(file, original.replace(entry, entry + '\n    const directDice = makeDice(state.dice)\n    rollCheck({ value: 2, difficulty: 8 }, directDice, this.world.numbers)\n    state.dice = directDice.state'))
  const game = await openWorld(world)
  const { state } = game.start(1)
  const move = game.choices(state).choices.find(choice => choice.direction)
  assert.equal(game.select(state, move.id).unverifiedDice, true)
  assert.throws(() => game.select(state, move.id, { want: 'failure' }), /有未核实的判定/)
  const trip = game.go(state, move.target)
  assert.match(trip.reason, /有未核实的判定/)
  assert.equal(trip.steps.length, 0)
  const check = spawnSync(process.execPath, ['checks/kit/selftest.mjs'], { cwd: world, encoding: 'utf8' })
  assert.equal(check.status, 1)
  assert.match(check.stderr, /失败 · 整步骰子核对 · 有未核实的判定/)
  const out = join(temp, 'direct-move-stages')
  mkdirSync(out)
  const staleRoute = join(out, 'stage-999-obsolete.json')
  writeJSON(staleRoute, { world, seed: 1, stage: 'obsolete', snapshot: state, steps: [] })
  writeJSON(join(out, 'stages.json'), { world, seed: 1, stages: [{ stage: 'obsolete', file: basename(staleRoute) }] })
  writeFileSync(join(out, 'notes.txt'), '保留')
  writeJSON(join(out, 'stage-998-notes.json'), { notes: '保留同名格式的文件' })
  const stages = ok(run(temp, 'stages', '--world', world, '--out', out, '--fail-all'))
  assert.match(stages, /略过 \d+ 次试演 · 有未核实的判定/)
  assert.ok(readJSON(join(out, 'stages.json')).rejected['有未核实的判定'] > 0)
  assert.equal(existsSync(staleRoute), false)
  assert.equal(readFileSync(join(out, 'notes.txt'), 'utf8'), '保留')
  assert.equal(readJSON(join(out, 'stage-998-notes.json')).notes, '保留同名格式的文件')
})

test('verify 用真实引擎核对纯骰点行差异，并拒绝有歧义的旧判定', { skip: missing(merge) }, async () => {
  const { engine, encounter } = fixtures.get(merge)
  const round = join(temp, 'dice-diff-round')
  const root = join(round, 'players', 'reviewer')
  const origin = join(round, 'origin.json')
  writeJSON(origin, encounter)
  call(root, 'start', '--world', merge, '--from', origin)
  const shown = call(root, 'expand', '戈姆')
  call(root, 'note', 'issue', optionIn(shown, '硬闯 · 失败'), '核对硬闯难度', '失败分档下比较反馈。')
  const world = join(temp, 'dice-difficulty')
  cpSync(merge, world, { recursive: true })
  const file = join(world, 'behaviors', 'foes_world.json')
  const data = readJSON(file)
  const strategy = data.encounters['char:bridge_troll'].find(action => action.does === 'fight')
  strategy.check.difficulty += 1
  writeJSON(file, data)
  const reportFile = join(round, 'verify.json')
  assert.match(ok(run(round, 'verify', '--round', round, '--world', world)), /反馈或状态不同 0 条 · 仅菜单或骰点不同 1 条/)
  const [row] = readJSON(reportFile).issues
  assert.equal(row.diceLineChanged, true)
  assert.notEqual(row.before.text, row.after.text)
  assert.deepEqual(row.before.diff, row.after.diff)
  const spec = engine.option(encounter, '硬闯')
  const current = await openWorld(merge, { testChanges: { npcCheckOnAdvance: true } })
  const legacy = { ...row.before, rolls: row.before.rolls.map(({ pathIndex, ...roll }) => roll) }
  assert.ok(current.execute(encounter, spec).rolls.length > 1)
  assert.throws(() => current.repeatComparable(encounter, spec, legacy), /多处可能对应/)

  strategy.event = 'player: fight(target=$target, outcome=$outcome)'
  writeJSON(file, data)
  ok(run(round, 'verify', '--round', round, '--world', world))
  assert.notEqual(readJSON(reportFile).issues[0].status, '无法对比')
})

testWorlds('重放核对状态差异、菜单文案和词槽，允许只调换菜单顺序', ({ engine }) => {
  const { state } = engine.start(1)
  const option = engine.option(state, '往北走')
  const record = engine.resultRecord(state, engine.execute(state, option))
  const run = changed => engine.replay(state, [{ option, ...record, ...changed }])
  run({ menu: { ...record.menu, choices: [...record.menu.choices].reverse() } })
  assert.throws(() => run({ diff: { invented: true } }), /局面或菜单已变/)
  assert.throws(() => run({ menu: { ...record.menu, slotIndex: 99 } }), /局面或菜单已变/)
  const renamed = structuredClone(record.menu)
  renamed.choices[0].label += '（改名）'
  assert.throws(() => run({ menu: renamed }), /局面或菜单已变/)
})
