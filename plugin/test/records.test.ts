/*
 * 验证成员大纲、待修镜像和决定索引。
 */
import assert from 'node:assert/strict'
import { appendFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_TEAM_OPTIONS, Team } from '../src/team/index.ts'
import type { Member, MemberState, TeamHost, TeamModels } from '../src/team/index.ts'
import { Records } from '../src/team/records.ts'

const fresh = () => {
  const dir = mkdtempSync(join(tmpdir(), 'gamebot-records-'))
  return { dir, work: join(dir, 'world'), state: dir }
}
const decisions = (work: string, id: string) => join(work, 'records', 'decisions', `${id}.md`)
const index = (work: string) => readFileSync(join(work, 'records', 'index.md'), 'utf8')

test('pending review records recreate an absent or overwritten outline', () => {
  const { work, state } = fresh()
  const records = new Records(work, state)
  const pending = { id: 'r2-h1', pendingId: 'b1:r2-h1', kind: 'hard' as const, pending: true as const, required: false,
    text: '等待修复', deliveredTo: ['maintainer'], verification: '仍在' as const, verifiedRound: 3 }
  const branch = { id: 'b1', memberId: 'a1', title: '渡口', attempts: 2, submission: {
    entry: '渡口', destination: '独立' as const, involves: '船夫', blockId: 'branch:ferry',
  }, pendingIssues: [pending] }
  const file = join(work, 'records/outlines/a1.json')
  records.writeBranches([branch], new Set())
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).blocks[0].pendingIssues, [pending])
  writeFileSync(file, JSON.stringify({ blocks: [], next: ['作者刚修改'] }))
  records.writeBranches([branch], new Set())
  const recovered = JSON.parse(readFileSync(file, 'utf8'))
  assert.deepEqual(recovered.next, ['作者刚修改'])
  assert.deepEqual(recovered.blocks[0].pendingIssues, [pending])
})

test('every member gets its own files, and existing ones are left alone', () => {
  const { work, state } = fresh()
  const records = new Records(work, state)
  records.ensure('a1')
  const header = readFileSync(decisions(work, 'a1'), 'utf8')
  assert.match(header, /只有 a1 写/)
  assert.match(header, /## a1-序号 标题/)
  assert.match(readFileSync(join(work, 'records', 'journal', 'a1.md'), 'utf8'), /a1 走不通的路/)
  assert.deepEqual(JSON.parse(readFileSync(join(work, 'records/outlines/a1.json'), 'utf8')), { blocks: [], next: [] })
  appendFileSync(decisions(work, 'a1'), '\n## a1-1 用 Python\n')
  records.ensure('a1')
  assert.match(readFileSync(decisions(work, 'a1'), 'utf8'), /a1-1 用 Python/)
})

test('the index lists everyone\'s decisions in time order and shows what replaced what', () => {
  const { work, state } = fresh()
  const records = new Records(work, state)
  for (const id of ['a1', 'a2']) records.ensure(id)
  appendFileSync(decisions(work, 'a1'), '\n## a1-1 世界文本用中文（2026-11-20 18:05）\n定了。\n\n## a1-2 解析器用槽位（2026-11-20 19:30）\n')
  appendFileSync(decisions(work, 'a2'), '\n## a2-1 台词库按意图分（2026-11-20 18:40）\n\n## a2-2 解析器改成词典 + 槽位（2026-11-20 20:10）\n取代：a1-2\n')
  assert.deepEqual(records.scan(['a1', 'a2']), [])
  assert.deepEqual(records.list().map(entry => entry.id), ['a1-1', 'a2-1', 'a1-2', 'a2-2'])
  const text = index(work)
  assert.match(text, /自动生成/)
  assert.match(text, /- a1-2 解析器用槽位（2026-11-20 19:30）　已被 a2-2 取代/)
  assert.match(text, /- a2-2 解析器改成词典 \+ 槽位（2026-11-20 20:10）\n/)
  // An edited index is put back even when no decision changed.
  writeFileSync(join(work, 'records', 'index.md'), 'mine now')
  records.scan(['a1', 'a2'])
  assert.equal(index(work), text)
})

test('a collision, a misplaced entry, a heading without a number and a lost entry are each reported once', () => {
  const { work, state } = fresh()
  const records = new Records(work, state)
  for (const id of ['a1', 'a2']) records.ensure(id)
  appendFileSync(decisions(work, 'a1'), '\n## a1-1 甲\n\n## a1-2 乙\n\n## a1-1 丙\n')
  appendFileSync(decisions(work, 'a2'), '\n## a1-3 丁\n\n## D32 戊\n')
  const problems = records.scan(['a1', 'a2'])
  assert.equal(problems.length, 3)
  assert.match(problems.find(problem => problem.key.startsWith('dup:'))!.text, /a1-1 用了 2 次/)
  assert.deepEqual(problems.find(problem => problem.key.startsWith('place:'))!.to, ['a2', 'a1'])
  assert.deepEqual(problems.find(problem => problem.key.startsWith('form:'))!.to, ['a2'])
  appendFileSync(decisions(work, 'a1'), '\n')
  assert.deepEqual(records.scan(['a1', 'a2']), [], 'nothing new to report')

  // a2 rewrites its file and loses a1's entry along with its own heading; a1 renumbers its duplicate.
  writeFileSync(decisions(work, 'a2'), '# a2 的决定\n')
  writeFileSync(decisions(work, 'a1'), '# a1 的决定\n\n## a1-1 甲\n\n## a1-2 乙\n\n## a1-4 丙\n')
  const after = records.scan(['a1', 'a2'])
  assert.equal(after.length, 1)
  assert.deepEqual(after[0]!.to, ['a1'])
  assert.match(after[0]!.text, /a1-3「丁」不见了，它之前在 records\/decisions\/a2\.md/)

  // The same collision coming back after it was fixed is reported again; what was seen survives a restart.
  appendFileSync(decisions(work, 'a1'), '\n## a1-1 又一个甲\n')
  const again = new Records(work, state).scan(['a1', 'a2'])
  assert.equal(again.length, 1)
  assert.match(again[0]!.text, /a1-1 用了 2 次/)
})

class Host implements TeamHost {
  delivered: Array<{ to: string; text: string }> = []
  async create(id: string): Promise<string> { return `s-${id}` }
  async revive(): Promise<boolean> { return true }
  deliver(member: Member, text: string): void { this.delivered.push({ to: member.id, text }) }
  note(): void {}
  halt(): void {}
  state(): MemberState { return 'idle' }
}
const models: TeamModels = { summarize: async () => '当前：无', player: async () => '' }

test('the team gives each member its files and tells the member concerned when its decisions need a look', async () => {
  const { dir, work } = fresh()
  const host = new Host()
  const team = new Team({ ...DEFAULT_TEAM_OPTIONS, dir, workDir: work, nudgeSeconds: 3600, nudgeMaxSeconds: 7200 }, host, models)
  await team.start()
  for (const id of ['a1', 'a2', 'a3']) assert.match(readFileSync(decisions(work, id), 'utf8'), new RegExp(`${id} 的决定`))
  host.delivered.length = 0
  appendFileSync(decisions(work, 'a2'), '\n## a2-1 甲\n\n## a2-1 乙\n')
  team.onModelRequest('s-a1')
  assert.equal(host.delivered.length, 1)
  assert.equal(host.delivered[0]!.to, 'a2')
  assert.match(host.delivered[0]!.text, /^【系统】records\/ 的决定文件有个地方要看一下：编号 a2-1 用了 2 次/)
  team.onModelRequest('s-a2')
  assert.equal(host.delivered.length, 1)
  assert.match(index(work), /- a2-1 甲/)
  team.dispose()
})
