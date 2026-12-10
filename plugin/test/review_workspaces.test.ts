/*
 * 验证共用世界工作区与旧审读工作区的清理边界。
 */
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Context } from '@deepseek-ai/cordis'
import { cleanupLegacyReviewWorkspaces, worldWorkspace } from '../src/dsh/review_workspaces.ts'

test('legacy workspace cleanup preserves members, user paths, live sessions and session files', async t => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'gamebot-review-registry-')))
  t.after(() => rm(base, { recursive: true, force: true }))
  const team = join(base, 'team')
  const world = join(team, 'review', 'r9', 'scratch')
  await mkdir(world, { recursive: true })
  const member = { id: 'member', path: world, title: 'Gamebot 审读 organizer', sessionIds: [] }
  const rows = [
    { id: 'branch', path: join(team, 'branch-reviews/b1/1/scratch'), title: 'b1 · 第 1 次试玩', sessionIds: ['archived'] },
    { id: 'arbitration', path: join(team, 'branch-reviews/b1/2/arbiter-retry/scratch'), title: '支线裁定', sessionIds: [] },
    { id: 'dispute', path: join(team, 'member-disputes/d1/2/scratch'), title: '成员争执裁定', sessionIds: [] },
    { id: 'player', path: join(team, 'playtests/pt-4/players/1'), title: '成员试玩', sessionIds: [] },
    { id: 'round', path: join(team, 'review/r3'), title: 'Gamebot 审查 r3', sessionIds: [] },
    { id: 'reader', path: join(team, 'review/r4/players/p01/scratch'), title: 'Gamebot 审读 p01', sessionIds: [] },
    { id: 'active', path: join(team, 'playtests/pt-5/players/1/scratch'), title: '成员试玩', sessionIds: ['inactive-but-unarchived'] },
    { id: 'loading', path: join(team, 'review/r5/scratch'), title: 'Gamebot 审读 organizer', sessionIds: [] },
    { id: 'user', path: join(team, 'review/r6/scratch'), title: '自己的工作区', sessionIds: [] },
    { id: 'wrong-title', path: join(team, 'review/r7/players/p01/scratch'), title: 'Gamebot 审读 p02', sessionIds: [] },
    { id: 'different-team', path: join(base, 'team2/review/r6/scratch'), title: 'Gamebot 审读 organizer', sessionIds: [] },
    member,
  ]
  const deleted: string[] = []
  const ctx = {
    workspaceRegistry: {
      list: () => rows,
      archivedSessionIds: ['archived'],
      async delete(id: string) { deleted.push(id) },
    },
    sessions: { list: () => [{ header: { cwd: rows.find(row => row.id === 'loading')!.path } }] },
    logger: { warn: assert.fail },
  } as unknown as Context
  await cleanupLegacyReviewWorkspaces(ctx, team, world)
  assert.deepEqual(deleted, ['branch', 'arbitration', 'dispute', 'player', 'round', 'reader'])
})

test('concurrent role mounts request one workspace at the canonical world root', async t => {
  const base = await realpath(await mkdtemp(join(tmpdir(), 'gamebot-review-registry-')))
  t.after(() => rm(base, { recursive: true, force: true }))
  const world = join(base, 'world')
  const calls: string[] = []
  const registry = { async create(path: string) { calls.push(path); return { id: 'shared', path } } }
  const context = () => ({ workspaceRegistry: registry }) as unknown as Context
  const [member, reader, organizer] = await Promise.all(Array.from({ length: 3 }, () => worldWorkspace(context(), world)))
  assert.equal(member, reader)
  assert.equal(reader, organizer)
  assert.deepEqual(calls, [world])
})
