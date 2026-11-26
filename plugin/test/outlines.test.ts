/*
 * 验证大纲查询以及读写、手写关系变更的跨成员通知。
 */
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { describeLinks, outlineNotices } from '../src/team/outlines.ts'
import { DEFAULT_TEAM_OPTIONS, Team, type TeamHost } from '../src/team/index.ts'
import type { OutlineBlock, OutlineGraph } from '../seed/checks/lib/outlines.mjs'
import { writeJSON } from '../src/review/files.ts'

const block = (id: string, owner: string): OutlineBlock => ({
  id, owner, kind: 'branch', title: id,
  bones: { start: '求船', turn: '还钥匙', ends: [{ choice: '还钥匙', result: '解锁渡船' }] },
  relations: [], reads: [], writes: [],
})

test('lookup summarizes linked blocks and graph edits reach authors of former dependencies', () => {
  const writer = { ...block('branch:writer', 'a1'), writes: ['fact:open', 'fact:spare'] }
  const reader = { ...block('branch:reader', 'a2'), reads: ['fact:open', 'fact:no_writer'],
    relations: [{ type: '需要', to: 'branch:missing' }] }
  const before: OutlineGraph = { blocks: [writer, reader], dependencies: [
    { key: 'fact:open', initial: false, read: true, written: true, readers: [reader.id], writers: [writer.id] },
    { key: 'fact:spare', initial: false, read: false, written: true, readers: [], writers: [writer.id] },
    { key: 'fact:no_writer', initial: false, read: true, written: false, readers: [reader.id], writers: [] },
  ] }
  const output = describeLinks(before, reader.id)
  assert.match(output, /读 ← 写 fact:open.*a1.*求船/)
  assert.match(output, /读了没人写 · fact:no_writer/)
  assert.match(output, /指向不存在的大纲块 branch:missing/)
  assert.match(describeLinks(before, writer.id), /写了没人读 · fact:spare/)
  const after = { ...before, blocks: [{ ...writer, writes: [] }, reader], dependencies: [] }
  assert.deepEqual(outlineNotices(before, after).map(row => row.to), ['a2'])
  assert.match(outlineNotices(before, after)[0]!.text, /a1.*branch:writer.*branch:reader.*去掉写入 fact:open/)
})

test('a late target and a changed bone notify dependents, unrelated writes stay quiet', () => {
  const a = { ...block('branch:first', 'a1'), relations: [{ type: '需要', to: 'branch:later' }] }
  const b = block('branch:later', 'a2')
  const before = { blocks: [a], dependencies: [] }
  const after = { ...before, blocks: [a, b] }
  assert.deepEqual(outlineNotices(before, after).map(row => row.to).sort(), ['a1', 'a2'])
  assert.match(outlineNotices(before, after).find(row => row.to === 'a1')!.text, /块已登记/)
  assert.deepEqual(outlineNotices(after, { ...after, blocks: [{ ...a, writes: ['fact:unrelated'] }, b] }), [])
  const changed = { ...b, owner: 'a3', bones: { ...b.bones, turn: '改走岸边' } }
  assert.match(outlineNotices(after, { ...after, blocks: [a, changed] })[0]!.text, /a2 换成 a3/)
})

test('outline changes notify other members and omit both manual and data links between their own blocks', () => {
  const source = block('branch:source', 'a1')
  const own = { ...block('branch:own', 'a1'), reads: ['fact:open'] }
  const other = { ...block('branch:other', 'a2'), reads: ['fact:open'] }
  const before: OutlineGraph = { blocks: [source, own, other], dependencies: [] }
  const changed = { ...source, writes: ['fact:open'], relations: [own, other].map(row => ({ type: '引出', to: row.id })) }
  const after: OutlineGraph = { blocks: [changed, own, other], dependencies: [
    { key: 'fact:open', initial: false, read: true, written: true, readers: [own.id, other.id], writers: [source.id] },
  ] }
  const notices = outlineNotices(before, after)
  assert.deepEqual(notices.map(row => row.to), ['a2'])
  assert.match(notices[0]!.text, /新增关系 引出/)
  assert.match(notices[0]!.text, /新增写入 fact:open/)
  assert.match(describeLinks(after, source.id), /branch:own/)
})

test('large relation lookups are bounded and continued with an offset', () => {
  const others = Array.from({ length: 12 }, (_, i) => ({ ...block(`branch:n${i}`, 'a2'),
    bones: { ...block('x', 'a2').bones, start: '长'.repeat(5000) } }))
  const source = { ...block('branch:start', 'a1'), relations: others.map(row => ({ type: '引出', to: row.id })) }
  const graph = { blocks: [source, ...others], dependencies: [] }
  const page = describeLinks(graph, source.id)
  assert.ok(page.length < 3200)
  assert.match(page, /还有 2 条.*offset:10/)
  assert.match(describeLinks(graph, source.id, 10), /branch:n11/)
})

test('the team polls author-edited outline relationships and notifies the other owner once', async t => {
  const root = mkdtempSync(join(tmpdir(), 'gamebot-links-'))
  const options = { ...DEFAULT_TEAM_OPTIONS, initialAgents: 2, workDir: join(root, 'world'), dir: join(root, 'team') }
  const notes: string[] = []
  const host: TeamHost = {
    async create(id) { return id }, async revive() { return true }, state() { return 'idle' },
    deliver(member, text) { if (member.id === 'a2' && text.includes('大纲关系有变化')) notes.push(text) },
    note() {}, halt() {},
  }
  const team = new Team(options, host, { summarize: async () => '', player: async () => '' })
  t.after(() => { team.dispose(); rmSync(root, { recursive: true }) })
  await team.start()
  const save = (id: string, row: OutlineBlock) => writeJSON(join(options.workDir, 'records/outlines', id + '.json'),
    { blocks: [{ ...row, progress: '起草', missing: '试玩', links: row.relations }], next: [] })
  const a = block('branch:one', 'a1'), b = block('branch:two', 'a2')
  save('a1', a)
  save('a2', b)
  await team.links(a.id)
  save('a1', { ...a, relations: [{ type: '引出', to: b.id }] })
  await team.checkLimits()
  for (let i = 0; i < 100 && !notes.length; i++) await wait(5)
  assert.equal(notes.length, 1)
  assert.match(notes[0]!, /a1.*branch:one.*branch:two.*新增关系 引出/)
  await team.checkLimits()
  assert.equal(notes.length, 1)
})
