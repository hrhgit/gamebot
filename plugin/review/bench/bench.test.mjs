/*
 * 用只实现公开接口的世界验证审查台命令、重放、登记和问题对照。
 */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const fixture = new URL('../../test/fixtures/bench_world.mjs', import.meta.url)
const script = name => fileURLToPath(new URL(name + '.mjs', import.meta.url))
const token = (text, label) => {
  const line = text.split('\n').find(row => /^  [\da-f]{8}-[\da-z]+  /.test(row) && row.includes(label))
  assert.ok(line, text)
  return line.trim().split(/\s+/, 1)[0]
}
function setup(t) {
  const parent = realpathSync(tmpdir())
  const round = mkdtempSync(join(parent, 'gamebot-api-bench-'))
  t.after(() => {
    assert.equal(dirname(realpathSync(round)), parent)
    rmSync(round, { recursive: true })
  })
  const play = join(round, 'play'), player = join(round, 'players/p01')
  for (const path of [play, player, join(round, 'reports')]) mkdirSync(path, { recursive: true })
  copyFileSync(fixture, join(play, 'api.mjs'))
  const run = (name, cwd, ...args) =>
    execFileSync(process.execPath, [script(name), ...args], { cwd, encoding: 'utf8', timeout: 8000 })
  const bench = (...args) => run('bench', player, ...args)
  const data = filename => JSON.parse(readFileSync(join(player, filename), 'utf8'))
  const navigate = (mode = 'inspect') => {
    const start = bench('start', '--world', play, '--mode', mode)
    const walk = bench('do', token(start, '去堤坝'))
    assert.match(walk, /你走到了堤坝/)
    return bench('do', token(walk, '打开堤坝菜单'))
  }
  return { round, play, player, run, bench, data, navigate }
}

test('导出登记起点，按公开 ID 重放，选项或判定消失时报告原地选项', t => {
  const { round, play, player, run, bench, navigate } = setup(t)
  const menu = navigate()
  bench('do', token(menu, '翻过堤坝'), '--want', 'short')
  assert.match(bench('save-start', 'bank', 'a1', '坡下', '查看失足后还能做什么', '玩家在坡下，鞋湿了，知道堤坝难翻。'), /已导出 bank.json/)
  const file = join(play, 'records/starts/bank.json')
  mkdirSync(dirname(file), { recursive: true })
  copyFileSync(join(player, 'bank.json'), file)
  const entry = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(entry.actions, [{ choice: 'bank' }, { choice: 'open' }, { choice: 'cross', outcome: 'short' }])
  const api = readFileSync(join(play, 'api.mjs'), 'utf8')
  writeFileSync(join(play, 'api.mjs'), api.replace('你走到了堤坝。', '你来到堤边。').replace('去堤坝', '沿河到堤坝'))
  const resumed = join(round, 'players/p02')
  mkdirSync(resumed)
  run('bench', resumed, 'start', '--world', play, '--start', 'bank', '--prepare')
  assert.match(run('bench', resumed, 'scene'), /作者设想 · 玩家在坡下[\s\S]*你滑回了坡下/)
  const coverage = run('coverage', round, '--round', round)
  assert.match(coverage, /坡下（bank） · 已从这里试玩/)
  assert.match(coverage, /村口（opening）[\s\S]*过河（river）/)
  const broken = join(round, 'players/p03')
  mkdirSync(broken)
  for (const [revised, diagnostic] of [
    [api.replace("id: 'bank', kind", "id: 'riverside', kind"), /第 1 步：选项 bank 已不可选。.*去堤坝（riverside）/],
    [api.replace("{ id: 'short', label: '滑回坡下' },", ''), /第 3 步：选项 cross 已不能指定 short。.*翻过堤坝（cross；可指定 clear、slow）/],
    [api.replace("if (op === 'new') return", "if (op === 'new') return { error: '拒绝开局' }; if (false) return"),
      /开局失败.*拒绝开局/],
    [api.replace("if (op === 'choices') return { ...screen", "if (op === 'choices' && pos.place === 'bank') return {}; if (op === 'choices') return { ...screen"),
      /第 1 步.*局面格式有误.*去堤坝/],
  ]) {
    writeFileSync(join(play, 'api.mjs'), revised)
    const result = spawnSync(process.execPath, [script('bench'), 'start', '--world', play, '--start', 'bank'],
      { cwd: broken, encoding: 'utf8', timeout: 8000 })
    assert.equal(result.status, 4, result.stderr)
    assert.match(result.stderr, diagnostic)
    assert.equal(existsSync(join(broken, 'session.json')), false)
  }
})

test('不同结局即使菜单和变化相同也会产生可派分叉', t => {
  const { round, play, bench, navigate, run, data } = setup(t)
  const file = join(play, 'api.mjs')
  const source = readFileSync(file, 'utf8').replace("place === 'far' ? { id: 'crossed',", "place.startsWith('far') ? { id: place,")
    .replace("outcome === 'short' ? 'bank' : 'far'", "outcome === 'short' ? 'bank' : outcome === 'slow' ? 'far-slow' : 'far'")
    .replace("slow: '到了对岸，鞋湿了'", "slow: '到了对岸'")
  writeFileSync(file, source)
  const menu = navigate()
  bench('do', token(menu, '翻过堤坝'))
  const rows = readFileSync(join(round, 'players/p01/branches.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)
  const alternate = rows.find(row => row.want === 'slow')
  assert.ok(alternate)
  assert.equal(alternate.fork, 'options')
  assert.equal(data('session.json').steps.at(-1).record.menu.position.ending.id, 'far')
  assert.equal(alternate.result.menu.position.ending.id, 'far-slow')
  const id = 'F' + alternate.id.slice(1)
  assert.ok(run('frontier', round, '--round', round).includes(id))
  run('frontier', round, '--round', round, '--assign', id, 'p02')
  assert.match(run('bench', join(round, 'players/p02'), 'scene'), /踩滑后爬上去/)
})

test('导出先实测把自然判定改为指定结果后的路线', t => {
  const { play, player, bench, navigate } = setup(t)
  const file = join(play, 'api.mjs')
  writeFileSync(file, readFileSync(file, 'utf8').replace('descriptions[outcome], [',
    "(rest.outcome === 'clear' ? '指定时抽签状态不同' : descriptions[outcome]), ["))
  const menu = navigate()
  bench('do', token(menu, '翻过堤坝'))
  const result = spawnSync(process.execPath, [script('bench'), 'save-start', 'far', 'a1', '对岸', '看对岸', '人在对岸'],
    { cwd: player, encoding: 'utf8', timeout: 8000 })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /指定判定后未能重现/)
  assert.equal(existsSync(join(player, 'far.json')), false)
})

test('展开同一个关口的各档，保存自然与指定结果并跨进程接续', t => {
  const { round, play, player, run, bench, data, navigate } = setup(t)
  assert.equal(existsSync(join(play, 'checks/kit')), false)
  const menu = navigate()
  assert.match(menu, /问守堤人水势如何/)
  const expanded = bench('expand', token(menu, '翻过堤坝'))
  for (const line of ['自然结果 翻了过去', '指定 翻了过去（clear）', '指定 踩滑后爬上去（slow）', '指定 滑回坡下（short）']) {
    assert.ok(expanded.includes(line), expanded)
  }
  const chosen = token(expanded, '指定 滑回坡下')
  assert.match(bench('do', chosen), /你滑回了坡下/)
  assert.match(bench('replay'), /路线重放一致/)
  const session = data('session.json')
  assert.deepEqual(session.steps.map(row => [row.option.kind, row.want ?? null]), [
    ['go', null], ['open', null], ['pick', 'short'],
  ])
  assert.ok(!JSON.stringify(session).match(/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/))
  const stale = spawnSync(process.execPath, [script('bench'), 'do', chosen], { cwd: player, encoding: 'utf8' })
  assert.match(stale.stderr, /编号.*失效/)
  const second = join(round, 'players/p02')
  mkdirSync(second)
  assert.match(run('bench', second, 'start', '--world', play, '--from', player), /你滑回了坡下/)
})

test('体验只展示当前选项，自然结果的分叉可派发，记录可在另一版本核验', t => {
  const { round, play, player, run, bench, navigate } = setup(t)
  const menu = navigate('experience')
  assert.ok(!menu.includes('滑回坡下'))
  const id = token(menu, '翻过堤坝')
  const blocked = spawnSync(process.execPath, [script('bench'), 'do', id, '--want', 'short'], { cwd: player, encoding: 'utf8' })
  assert.match(blocked.stderr, /只能自然判定/)
  const chosen = bench('do', id)
  assert.match(chosen, /你翻过堤坝/)
  assert.ok(!chosen.includes('滑回坡下'))
  bench('save-start', 'across', 'a1', '过了堤', '看对岸', '玩家到了对岸，空手，知道能过堤。')
  const saved = JSON.parse(readFileSync(join(player, 'across.json'), 'utf8'))
  assert.deepEqual(saved.actions.at(-1), { choice: 'cross', outcome: 'clear' })
  assert.match(bench('note', 'issue', 'last', '堤坝', '翻越太容易。'), /已记问题/)
  const pending = run('frontier', round, '--round', round)
  const branch = /^F[\da-f]+(?= ·)/m.exec(pending)?.[0]
  assert.ok(branch, pending)
  run('frontier', round, '--round', round, '--assign', branch, 'p02')
  assert.match(run('bench', join(round, 'players/p02'), 'scene'), /你滑回了坡下/)
  const coverage = run('coverage', round, '--round', round)
  assert.match(coverage, /走过 翻了过去、滑回坡下/)
  assert.match(coverage, /走到的结局\s+抵达对岸（crossed）/)
  const fix = join(round, 'fix')
  mkdirSync(fix)
  const changed = readFileSync(fixture, 'utf8').replace('到了对岸\'', '到了对岸，鞋破了\'')
  writeFileSync(join(fix, 'api.mjs'), changed)
  const output = run('verify', round, '--round', round, '--world', fix, '--out', join(round, 'reports'))
  assert.match(output, /反馈或状态不同 1 条/)
  assert.equal(existsSync(join(player, 'summary.md')), false)
  bench('note', 'done', '走到了对岸。')
  assert.equal(existsSync(join(player, 'summary.md')), true)
})
