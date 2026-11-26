/*
 * 查大纲关系，比较读写和手写关系的变化，通知受影响的其他成员。
 */
import { readOutlines, type OutlineBlock, type OutlineGraph } from '../../seed/checks/lib/outlines.mjs'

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

export function outlineNotices(before: OutlineGraph, after: OutlineGraph): Array<{ to: string; text: string }> {
  const old = new Map(before.blocks.map(block => [block.id, block]))
  const next = new Map(after.blocks.map(block => [block.id, block]))
  const oldKeys = new Map(before.dependencies.map(usage => [usage.key, usage]))
  const newKeys = new Map(after.dependencies.map(usage => [usage.key, usage]))
  const notes = new Map<string, Set<string>>()
  const notify = (source: OutlineBlock, targetId: string, text: string) => {
    const target = next.get(targetId) ?? old.get(targetId)
    if (!target || source.id === targetId || source.owner === target.owner) return
    if (!notes.has(target.owner)) notes.set(target.owner, new Set())
    notes.get(target.owner)!.add(`${source.owner} 负责的 ${source.id} 有变化，涉及你的 ${targetId}：${text}。`)
  }
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const was = old.get(id), now = next.get(id)
    const source = now ?? was!
    const hand = (a: OutlineBlock | undefined, b: OutlineBlock | undefined, label: string) => {
      for (const edge of a?.relations ?? []) if (!b?.relations.some(row => row.to === edge.to && row.type === edge.type)) {
        notify(source, edge.to, `${label}关系 ${edge.type}`)
      }
    }
    hand(was, now, '去掉')
    hand(now, was, '新增')
    for (const edge of now?.relations ?? []) {
      if (!old.has(edge.to) && next.has(edge.to) && was?.relations.some(row => row.to === edge.to && row.type === edge.type)) {
        notify(source, edge.to, `原有关系 ${edge.type} 已接上`)
      }
    }
    const writesChanged = JSON.stringify(was?.writes) !== JSON.stringify(now?.writes)
    const readsChanged = JSON.stringify(was?.reads) !== JSON.stringify(now?.reads)
    for (const [graph, otherKeys, label] of [[before, newKeys, '去掉'], [after, oldKeys, '新增']] as const) {
      for (const usage of graph.dependencies) {
        if (writesChanged && usage.writers.includes(id) && !otherKeys.get(usage.key)?.writers.includes(id))
          for (const reader of usage.readers) notify(source, reader, `${label}写入 ${usage.key}`)
        if (readsChanged && usage.readers.includes(id) && !otherKeys.get(usage.key)?.readers.includes(id))
          for (const writer of usage.writers) notify(source, writer, `${label}读取 ${usage.key}`)
      }
    }
    const metadata = (block?: OutlineBlock) => block && JSON.stringify([block.owner, block.title, block.bones])
    if (metadata(was) !== metadata(now)) {
      const change = !was ? '块已登记' : !now ? '块已删除' : was.owner !== now.owner ? `负责人从 ${was.owner} 换成 ${now.owner}` : '骨架或标题已修改'
      for (const graph of [before, after]) {
        for (const block of graph.blocks) if (block.relations.some(edge => edge.to === id)) notify(source, block.id, change)
        for (const usage of graph.dependencies) if (usage.writers.includes(id)) {
          for (const reader of usage.readers) notify(source, reader, change)
        }
      }
    }
  }
  return [...notes].map(([to, lines]) => ({ to, text: [...lines].join('\n') }))
}
