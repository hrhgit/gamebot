/*
 * 验证分支审查快照一致性与玩家会话清理。
 */
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { test } from 'node:test'
import { runFreeReader } from '../src/dsh/free_reader.ts'
import { DEFAULT_TEAM_OPTIONS } from '../src/team/index.ts'
import type { ReaderContact } from '../src/team/types.ts'
import { readerLifecycle } from './reader_lifecycle_fixture.ts'
import { prepareBranchReview, SnapshotChanged } from '../src/team/branch_review.ts'

for (const changes of [1, 3]) {
  test(`branch snapshot checks for source edits and records consistency after ${changes} change(s)`, async t => {
    const root = await fs.mkdtemp(join(tmpdir(), 'gamebot-snapshot-'))
    const work = join(root, 'world')
    const state = join(root, 'state')
    const dir = join(state, 'attempt')
    await fs.mkdir(work)
    await fs.mkdir(state)
    const file = join(work, 'scene.txt')
    await fs.writeFile(file, '版本 0')
    const copy = fs.copyFile
    let copies = 0
    t.mock.method(fs, 'copyFile', async (source: string, target: string) => {
      await copy(source, target)
      copies++
      if (copies <= changes) await fs.writeFile(file, `版本 ${copies}`)
    })
    syncBuiltinESMExports()
    t.after(async () => {
      t.mock.restoreAll()
      syncBuiltinESMExports()
      const target = await fs.realpath(root)
      assert.equal(dirname(target), await fs.realpath(tmpdir()))
      assert.match(basename(target), /^gamebot-snapshot-/)
      await fs.rm(target, { recursive: true })
    })
    const preparation = prepareBranchReview(dir, work, state, new AbortController().signal)
    if (changes === 3) await assert.rejects(preparation, SnapshotChanged)
    else await preparation
    const record = JSON.parse(await fs.readFile(join(dir, 'snapshot.json'), 'utf8'))
    assert.equal(record.attempts, Math.min(changes + 1, 3))
    assert.equal(record.consistent, changes === 1)
    if (changes === 3) {
      assert.match(record.note, /等待重试/)
      await assert.rejects(fs.stat(join(dir, 'world')), { code: 'ENOENT' })
    } else assert.equal(await fs.readFile(join(dir, 'world', 'scene.txt'), 'utf8'), `版本 ${copies - 1}`)
  })
}

test('the current reader is unloaded while waiting and resumes the same dsh session when called', async t => {
  const { ctx, request, actions } = await readerLifecycle(t, 'complete')
  let current: ReaderContact | undefined
  await runFreeReader(ctx, { ...request, retain(contact) { current = contact; return true } }, 'medium',
    turn => turn(DEFAULT_TEAM_OPTIONS.reviewPlayer))
  assert.deepEqual(actions, ['attach', 'steer', 'flush', 'dispose'])
  await current!.send('作者回复。', t.signal)
  assert.deepEqual(actions.slice(-4), ['resume', 'steer', 'flush', 'dispose'])
  await current!.close()
  assert.deepEqual(actions.slice(-2), ['archive', 'delete workspace'])
})

for (const ending of ['complete', 'error', 'cancel', 'cancel during create', 'archive error'] as const) {
  test(`branch review archives before unloading on ${ending}`, async t => {
    const { ctx, request, verify } = await readerLifecycle(t, ending)
    const route = DEFAULT_TEAM_OPTIONS.reviewPlayer
    await verify(runFreeReader(ctx, request, 'medium', turn => turn(route)), true)
  })
}
