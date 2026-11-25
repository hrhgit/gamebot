/*
 * 验证公开接口重放对旧内部状态格式的提示。
 */
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { BENCH_DIR, readJSON, writeFile } from '../src/review/files.ts'

function worlds(t: TestContext) {
  const temp = realpathSync(tmpdir())
  const root = mkdtempSync(join(temp, 'gamebot-verify-test-'))
  t.after(() => {
    assert.equal(dirname(realpathSync(root)), temp)
    assert.match(basename(root), /^gamebot-verify-test-/)
    rmSync(root, { recursive: true })
  })
  return { fix: join(root, 'target') }
}

test('standalone verify reports why an internal old snapshot cannot be replayed', t => {
  const { fix } = worlds(t)
  const root = dirname(fix)
  const player = join(root, 'players/p01')
  writeFile(join(fix, 'api.mjs'), '')
  writeFile(join(player, 'snapshot.json'), '{"state":{"private":true}}')
  writeFile(join(player, 'issues.jsonl'), JSON.stringify({
    id: 'I1', kind: 'issue', title: '旧记录', result: {},
    option: { id: 'ask', kind: 'pick' }, snapshot: 'snapshot.json',
  }))
  const result = spawnSync(process.execPath, [join(BENCH_DIR, 'verify.mjs'), '--round', root, '--world', fix, '--out', join(root, 'reports')],
    { cwd: root, encoding: 'utf8', windowsHide: true })
  assert.equal(result.status, 0, result.stderr)
  const report = readJSON<{ issues: { reason: string }[] }>(join(root, 'reports/verify.json'))!
  assert.match(report.issues[0]!.reason, /起点不是公开接口格式/)
})

