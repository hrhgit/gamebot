/*
 * 验证分支审查快照一致性与玩家会话清理。
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import fsSync from 'node:fs'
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

test('branch snapshot remains valid if the source changes while verifying the completed copy', async t => {
  const tempRoot = await fs.realpath(tmpdir())
  const root = await fs.mkdtemp(join(tempRoot, 'gamebot-snapshot-'))
  t.after(async () => {
    t.mock.restoreAll()
    syncBuiltinESMExports()
    await fs.rm(root, { recursive: true, force: true })
  })
  const work = join(root, 'world')
  const state = join(root, 'state')
  const dir = join(state, 'attempt')
  await fs.mkdir(work)
  await fs.mkdir(state)
  const source = join(work, 'scene.txt')
  const copied = join(dir, 'world', 'scene.txt')
  await fs.writeFile(source, '版本 0')

  const read = fsSync.createReadStream
  let verifications = 0
  t.mock.method(fsSync, 'createReadStream', (...args: Parameters<typeof read>) => {
    if (args[0] === copied) fsSync.writeFileSync(source, `版本 ${++verifications}`)
    return read(...args)
  })
  syncBuiltinESMExports()

  await prepareBranchReview(dir, work, state, t.signal)
  assert.equal(verifications, 1)
  assert.equal(await fs.readFile(copied, 'utf8'), '版本 0')
  assert.equal(await fs.readFile(source, 'utf8'), '版本 1')
  assert.deepEqual(JSON.parse(await fs.readFile(join(dir, 'snapshot.json'), 'utf8')), { attempts: 1, consistent: true })
})

test('branch snapshot ignores check reports published while copying the world', async t => {
  const tempRoot = await fs.realpath(tmpdir())
  const root = await fs.mkdtemp(join(tempRoot, 'gamebot-snapshot-'))
  t.after(async () => {
    t.mock.restoreAll()
    syncBuiltinESMExports()
    const target = await fs.realpath(root)
    assert.equal(dirname(target), tempRoot)
    assert.match(basename(target), /^gamebot-snapshot-/)
    await fs.rm(target, { recursive: true })
  })
  const work = join(root, 'world')
  const records = join(work, 'records')
  const state = join(root, 'state')
  const dir = join(state, 'attempt')
  await fs.mkdir(join(records, 'notes'), { recursive: true })
  await fs.mkdir(state)
  const scene = join(work, 'scene.txt')
  await fs.writeFile(scene, '驿亭')
  const reports = ['checks.md', 'base-checks.md']
  const temporaryReports = reports.map(name => `${name}.${randomUUID()}.tmp`)
  for (const name of [...reports, ...temporaryReports]) await fs.writeFile(join(records, name), '旧报告')
  const formalRecords = ['checks.md.draft.tmp', 'notes/checks.md', 'story.json']
  for (const name of formalRecords) await fs.writeFile(join(records, name), '正式资料')

  const copy = fs.copyFile
  let publications = 0
  t.mock.method(fs, 'copyFile', async (source: string, target: string) => {
    await copy(source, target)
    if (source !== scene) return
    publications++
    for (const name of reports) {
      const report = join(records, name)
      const temp = `${report}.${randomUUID()}.tmp`
      await fs.writeFile(temp, `新报告 ${publications}`)
      await fs.rename(temp, report)
    }
  })
  syncBuiltinESMExports()

  await prepareBranchReview(dir, work, state, t.signal)
  assert.equal(publications, 1)
  assert.deepEqual(JSON.parse(await fs.readFile(join(dir, 'snapshot.json'), 'utf8')), { attempts: 1, consistent: true })
  for (const name of [...reports, ...temporaryReports]) {
    await assert.rejects(fs.stat(join(dir, 'world', 'records', name)), { code: 'ENOENT' })
  }
  for (const name of formalRecords) assert.equal(await fs.readFile(join(dir, 'world', 'records', name), 'utf8'), '正式资料')
})

test('the current reader is unloaded while waiting and resumes the same dsh session when called', async t => {
  const { ctx, request, actions } = await readerLifecycle(t, 'complete')
  let current: ReaderContact | undefined
  await runFreeReader(ctx, { ...request, retain(contact) { current = contact; return true } }, 'medium',
    turn => turn(DEFAULT_TEAM_OPTIONS.reviewPlayer))
  assert.deepEqual(actions, ['attach', 'steer', 'flush', 'dispose'])
  await current!.send('作者回复。', t.signal)
  assert.deepEqual(actions.slice(-4), ['resume', 'steer', 'flush', 'dispose'])
  await current!.close()
  assert.deepEqual(actions.slice(-1), ['archive'])
})

test('runtime artifacts under the world do not enter snapshots or content fingerprints', async t => {
  const root = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'gamebot-snapshot-')))
  t.after(() => fs.rm(root, { recursive: true, force: true }))
  const world = join(root, 'world')
  const state = join(world, '.team')
  const dir = join(state, 'attempt')
  await fs.mkdir(state, { recursive: true })
  await fs.writeFile(join(world, 'scene.txt'), '渡口')
  const { workFingerprint, productionFingerprint } = await import('../src/team/checks.ts')
  const before = await workFingerprint(world)
  const production = await productionFingerprint(world, state)
  await fs.writeFile(join(state, 'state.json'), 'artifacts')
  await prepareBranchReview(dir, world, state, t.signal)
  assert.equal(await fs.readFile(join(dir, 'world/scene.txt'), 'utf8'), '渡口')
  await assert.rejects(fs.stat(join(dir, 'world/.team')), { code: 'ENOENT' })
  assert.equal(await workFingerprint(world), before)
  assert.equal(await productionFingerprint(world, state), production)
})

for (const ending of ['complete', 'error', 'cancel', 'cancel during create', 'archive error'] as const) {
  test(`branch review archives before unloading on ${ending}`, async t => {
    const { ctx, request, verify } = await readerLifecycle(t, ending)
    const route = DEFAULT_TEAM_OPTIONS.reviewPlayer
    await verify(runFreeReader(ctx, request, 'medium', turn => turn(route)), false)
  })
}
