/*
 * 验证大纲查询以及读写、手写关系变更的跨成员通知。
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeLinks } from '../src/team/outlines.ts'
import type { OutlineBlock, OutlineGraph } from '../seed/checks/lib/outlines.mjs'

const block = (id: string, owner: string): OutlineBlock => ({
  id, owner, kind: 'branch', title: id,
  bones: { start: '求船', turn: '还钥匙', ends: [{ choice: '还钥匙', result: '解锁渡船' }] },
  relations: [], reads: [], writes: [],
})

test('lookup summarizes linked blocks and dependency gaps', () => {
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
