/*
 * 查大纲关系，比较读写和手写关系的变化，通知受影响的其他成员。
 */
import { readOutlines, type OutlineGraph } from '../../seed/checks/lib/outlines.mjs'

export function withCurrentOutlines(world: string, previous?: OutlineGraph): OutlineGraph {
  const { blocks, problems } = readOutlines(world)
  if (problems.some(problem => !problem.includes('指向不存在')) && previous) return previous
  const old = new Map(previous?.blocks.map(block => [block.id, block]))
  for (const block of blocks) {
    const prior = old.get(block.id)
    if (prior) { block.reads = prior.reads; block.writes = prior.writes }
  }
  return { blocks, dependencies: previous?.dependencies ?? [] }
}

export function describeLinks(graph: OutlineGraph, id: string, offset = 0): string {
  const lookup = new Map(graph.blocks.map(block => [block.id, block]))
  const block = lookup.get(id)
  if (!block) return `没有大纲块 ${id}。请核对编号和 records/outlines/。`
  const clip = (text: string, max: number) => text.length <= max ? text : text.slice(0, max - 1) + "…"
  const head = clip(`${block.id} · ${block.title} · 负责人 ${block.owner}`, 200)
  const lines: string[] = []
  const edges = new Map<string, Set<string>>()
  const add = (target: string, label: string) => {
    if (!edges.has(target)) edges.set(target, new Set())
    edges.get(target)!.add(label)
  }
  for (const link of block.relations) add(link.to, link.type)
  for (const other of graph.blocks) for (const link of other.relations) {
    if (link.to === id) add(other.id, `${link.type} → 本块`)
  }
  for (const usage of graph.dependencies) {
    if (usage.readers.includes(id)) {
      for (const other of usage.writers) if (other !== id) add(other, `读 ← 写 ${usage.key}`)
      if (usage.missing ?? (!usage.written && !usage.initial)) lines.push(`读了没人写 · ${usage.key}`)
    }
    if (usage.writers.includes(id)) {
      for (const other of usage.readers) if (other !== id) add(other, `写 → 读 ${usage.key}`)
      if (!usage.read) lines.push(`写了没人读 · ${usage.key}`)
    }
  }
  for (const [target, labels] of edges) {
    const other = lookup.get(target)
    const relation = clip([...labels].join('、'), 140)
    if (!other) { lines.push(`${relation} · 指向不存在的大纲块 ${target}`); continue }
    const { start, turn, ends } = other.bones
    lines.push(`${relation} · ${other.id} ${other.title}（${other.owner}）：${start} → ${turn}；${ends.map(row => `${row.choice} → ${row.result}`).join('、')}`)
  }
  const start = Number.isSafeInteger(offset) ? Math.max(0, offset) : 0
  const page = lines.slice(start, start + 10).map(line => clip(line, 280))
  const remaining = lines.length - start - page.length
  if (remaining > 0) page.push(`还有 ${remaining} 条。用 team_links({block:${JSON.stringify(id)},offset:${start + page.length}}) 继续。`)
  if (!page.length) page.push(start > 0 ? `本页无结果，共 ${lines.length} 条。` : '没有相连的块或读写缺口。')
  return [head, ...page].join('\n')
}
