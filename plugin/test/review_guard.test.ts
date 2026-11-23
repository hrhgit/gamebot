import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { BENCH_DIR, inventory, readJSON, writeFile, writeJSON } from '../src/review/files.ts'

type Difference = { file: string; change: string }
type Sentence = { file: string; before: string | null; after: string | null }
interface Report {
  generation: { consistent: boolean; differences: Difference[]; baseline: { differences: Difference[] }; failures: { file: string }[] }
  text: { changed: Sentence[]; added: Sentence[] }
}

function worlds(t: TestContext) {
  const temp = realpathSync(tmpdir())
  const root = mkdtempSync(join(temp, 'gamebot-guard-test-'))
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp)
    assert.match(basename(root), /^gamebot-guard-test-/)
    rmSync(root, { recursive: true })
  })
  const play = join(root, 'play')
  const fix = join(root, 'fix')
  const reports = join(root, 'reports')
  mkdirSync(reports)
  writeFile(join(play, 'content/build.mjs'), [
    "import { writeFileSync } from 'node:fs'",
    "writeFileSync('data/world/01_places.json', '{}')",
    "writeFileSync('data/world/02_actors.json', '{}')",
  ].join('\n'))
  writeFile(join(play, 'build/bundle.mjs'), [
    "import { readFileSync, writeFileSync } from 'node:fs'",
    "writeFileSync('web/world-data.js', ['README.json', '03_lore.json'].map(p => readFileSync('data/world/' + p)).join(' '))",
  ].join('\n'))
  for (const file of ['README.json', '03_lore.json', '01_places.json', '02_actors.json']) writeFile(join(play, 'data/world', file), '{}')
  writeFile(join(play, 'web/world-data.js'), '{} {}')
  const check = () => {
    const result = spawnSync(process.execPath, [join(BENCH_DIR, 'guard.mjs'), '--base', play, '--world', fix], { cwd: reports, encoding: 'utf8' })
    assert.ok([0, 1].includes(result.status!), String(result.error ?? result.stderr))
    const report = readJSON<Report>(join(reports, 'guard.json'))!
    assert.ok(report, result.stderr)
    assert.equal(result.status, report.generation.consistent ? 0 : 1, result.stderr)
    return report
  }
  return { play, fix, check, copy: () => cpSync(play, fix, { recursive: true }) }
}

test('generation keeps hand-written bundle inputs and reports only new or changed discrepancies', t => {
  const { play, fix, check, copy } = worlds(t)
  writeFile(join(play, 'data/world/01_places.json'), '{"preexisting":true}')
  copy()
  const original = inventory(play)
  const inherited = check().generation
  assert.equal(inherited.consistent, true)
  assert.deepEqual(inherited.differences, [])
  assert.deepEqual(inherited.baseline.differences.map(row => row.file), ['data/world/01_places.json'])
  writeFile(join(fix, 'data/world/02_actors.json'), '{"new":true}')
  assert.deepEqual(check().generation.differences.map(row => row.file), ['data/world/02_actors.json'])
  writeFile(join(fix, 'data/world/01_places.json'), '{"different":true}')
  assert.deepEqual(check().generation.differences.map(row => row.file), ['data/world/01_places.json', 'data/world/02_actors.json'])
  assert.deepEqual(inventory(play), original)
})

test('partial cleanup and unrelated consistent updates to an already stale JSON file do not introduce a discrepancy', t => {
  const { play, fix, check, copy } = worlds(t)
  const part = 'data/world/01_places.json'
  const builder = (stable: number) => `import { writeFileSync } from 'node:fs'
    writeFileSync('${part}', JSON.stringify({ north: 1, south: 2, stable: ${stable} }))`
  writeFile(join(play, 'content/build.mjs'), builder(1))
  writeJSON(join(play, part), { north: 0, south: 0, stable: 1 })
  copy()
  writeFile(join(fix, 'content/build.mjs'), builder(3))
  writeJSON(join(fix, part), { north: 1, south: 0, stable: 3 })
  assert.deepEqual(check().generation.differences, [])
  writeJSON(join(fix, part), { north: 1, south: 2, stable: 3 })
  assert.deepEqual(check().generation.differences, [])
  writeJSON(join(fix, part), { north: 9, south: 0, stable: 3 })
  assert.deepEqual(check().generation.differences, [{ file: part, change: '修改' }])
})

test('a part emitted by the original builder cannot survive as a stale output after that builder changes', t => {
  const { play, fix, check, copy } = worlds(t)
  const original = join(play, 'content/build.mjs')
  writeFile(original, "import { writeFileSync } from 'node:fs'\nwriteFileSync('data/world/locations.json', '{}')")
  writeFile(join(play, 'data/world/locations.json'), '{}')
  copy()
  writeFile(join(fix, 'content/build.mjs'), '// output retired')
  assert.deepEqual(check().generation.differences, [{ file: 'data/world/locations.json', change: '删除' }])
})

test('a shared builder failure is recorded while a newly failing builder is a gate issue', t => {
  const { play, fix, check, copy } = worlds(t)
  writeFile(join(play, 'content/build.mjs'), 'process.exit(2)')
  copy()
  assert.equal(check().generation.consistent, true)
  writeFile(join(fix, 'content/build.mjs'), 'process.exit(3)')
  assert.deepEqual(check().generation.failures.map(run => run.file), ['content/build.mjs'])
})

test('standalone verify selects the frozen play kit for both the target and old records', t => {
  const { play, fix, copy } = worlds(t)
  copy()
  const root = dirname(play)
  const legacy = join(root, 'legacy')
  mkdirSync(legacy)
  writeFile(join(fix, 'checks/kit/index.mjs'), 'throw Error("loaded edited kit")')
  writeFile(join(fix, 'checks/kit/selftest.mjs'), '')
  writeFile(join(play, 'checks/kit/index.mjs'),
    "export const openGame = root => ({ root, restore() { throw Error('冻结工具恢复了旧记录') } })")
  writeFile(join(play, 'checks/kit/selftest.mjs'), '')
  writeJSON(join(root, 'players/p01/snapshot.json'), {})
  writeFile(join(root, 'players/p01/issues.jsonl'), JSON.stringify({ id: 'I', kind: 'issue', title: 'old', option: {},
    snapshot: 'snapshot.json', world: legacy, kit: join(fix, 'checks/kit') }))
  const result = spawnSync(process.execPath, [join(BENCH_DIR, 'verify.mjs'), '--round', root, '--world', fix, '--out', join(root, 'reports')],
    { cwd: root, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  const report = readJSON<{ issues: { reason: string }[] }>(join(root, 'reports/verify.json'))!
  assert.equal(report.issues[0].reason, '冻结工具恢复了旧记录')
})

test('visible sentences may change rule, order or local variable within a file, and genuine edits retain their file', t => {
  const { play, fix, check, copy } = worlds(t)
  const json = 'rules/characters.json'
  const js = 'engine/game.mjs'
  const labels = 'engine/render.mjs'
  writeFile(join(play, labels), "export const menu = { label: 'Wait. Go home.' }")
  writeJSON(join(play, json), { rules: [{ id: 'a', text: '甲。乙。' }, { id: 'b', text: '丙。' }] })
  writeFile(join(play, js), "export function scene() {\n  return { text: '先走。回来！' }\n}\n")
  copy()
  writeJSON(join(fix, json), { rules: [{ id: 'new', when: 'key', text: '丙。乙。' }, { text: '甲。甲。' }] })
  writeFile(join(fix, js), "const again = '回来！'\nconst diagnostic = '内部诊断。'\nconsole.log(diagnostic)\nexport function scene(first) {\n  return first ? again : '先走。'\n}\n")
  writeFile(join(fix, labels), "const caption =\n  'Go home. Wait.'\nexport const menu = { label: caption }")
  const moved = check().text
  assert.deepEqual([...moved.changed, ...moved.added], [])
  writeJSON(join(fix, json), { rules: [{ id: 'new', text: '丙。丁。' }, { text: '甲。' }] })
  writeFile(join(fix, js), "const again = '回来！'\nexport function scene(first) {\n  return first ? again : '乙。'\n}\n")
  const edited = check().text
  assert.deepEqual(edited.changed.map(row => [row.file, row.before]).sort(), [[js, '先走。'], [json, '乙。']].sort())
  assert.deepEqual(edited.added.map(row => [row.file, row.after]).sort(), [[js, '乙。'], [json, '丁。']].sort())
})

test('inherited serialization and text discrepancies survive otherwise consistent content updates', t => {
  const { play, fix, copy, check } = worlds(t)
  const builder = (version: number, expected: string) => [
    "import { writeFileSync } from 'node:fs'",
    `writeFileSync('data/world/01_places.json', JSON.stringify({ version: ${version} }))`,
    `writeFileSync('data/world/notice.txt', 'v${version}\\nexpected: ${expected}\\n')`,
  ].join('\n')
  writeFile(join(play, 'content/build.mjs'), builder(1, 'right'))
  writeJSON(join(play, 'data/world/01_places.json'), { version: 1 })
  writeFile(join(play, 'data/world/notice.txt'), 'v1\nexpected: stale\n')
  copy()
  writeFile(join(fix, 'content/build.mjs'), builder(2, 'right'))
  writeJSON(join(fix, 'data/world/01_places.json'), { version: 2 })
  writeFile(join(fix, 'data/world/notice.txt'), 'v2\nexpected: stale\n')
  const inherited = check().generation
  assert.deepEqual(inherited.baseline.differences.map(row => row.file), ['data/world/01_places.json', 'data/world/notice.txt'])
  assert.deepEqual(inherited.differences, [])
  writeFile(join(fix, 'content/build.mjs'), builder(2, 'changed'))
  assert.deepEqual(check().generation.differences, [{ file: 'data/world/notice.txt', change: '修改' }])
})

test('a hand-written web/world-data.js remains an input and a retired generated bundle is detected', t => {
  const { play, fix, copy, check } = worlds(t)
  const handwritten = "import { readFileSync } from 'node:fs'\nif (readFileSync('web/world-data.js', 'utf8') !== 'manual') throw Error('missing input')"
  writeFile(join(play, 'web/world-data.js'), 'manual')
  writeFile(join(play, 'build/bundle.mjs'), handwritten)
  copy()
  const manual = check().generation
  assert.deepEqual(manual.baseline.differences, [])
  assert.deepEqual(manual.failures, [])
  assert.deepEqual(manual.differences, [])
  writeFile(join(play, 'build/bundle.mjs'), "import { writeFileSync } from 'node:fs'\nwriteFileSync('web/world-data.js', 'manual')")
  assert.deepEqual(check().generation.differences, [{ file: 'web/world-data.js', change: '删除' }])
})

test('browser and CLI messages stay visible through local aliases and report genuine sentence edits', t => {
  const { play, fix, copy, check } = worlds(t)
  const web = 'web/app.mjs'
  const cli = 'play.mjs'
  const engine = 'engine/render.mjs'
  writeFile(join(play, web), "el.textContent = [\n  '两手空空',\n  '出发。'\n].join('')")
  writeFile(join(play, cli), "console.log('没有这一项。')")
  writeFile(join(play, engine), "export function scene() { return '桥头没有路。' }")
  copy()
  writeFile(join(fix, web), "const initial = '两手空空'\nconst later = initial\nel.textContent = [later, '出发。'].join('')")
  writeFile(join(fix, cli), "const first = '没有这一项。'; const second = first; console.log(second)")
  writeFile(join(fix, engine), "function scene() { const a = '桥头没有路。'; const b = a; const c = b; return c }")
  assert.deepEqual(check().text.changed, [])
  assert.deepEqual(check().text.added, [])
  writeFile(join(fix, web), "el.textContent = ['两手空空', '回家。'].join('')")
  writeFile(join(fix, cli), "console.log('请重新选。')")
  const changed = check().text
  assert.deepEqual(changed.changed.map(row => [row.file, row.before]), [[cli, '没有这一项。'], [web, '出发。']])
  assert.deepEqual(changed.added.map(row => [row.file, row.after]), [[cli, '请重新选。'], [web, '回家。']])
})
