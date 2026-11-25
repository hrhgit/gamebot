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
  assert.match(bench('note', 'issue', 'last', '堤坝', '翻越太容易。'), /已记问题/)
  const pending = run('frontier', round, '--round', round)
  const branch = /^F[\da-f]+(?= ·)/m.exec(pending)?.[0]
  assert.ok(branch, pending)
  run('frontier', round, '--round', round, '--assign', branch, 'p02')
  assert.match(run('bench', join(round, 'players/p02'), 'scene'), /你滑回了坡下/)
  assert.match(run('coverage', round, '--round', round), /走过 翻了过去、滑回坡下/)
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
