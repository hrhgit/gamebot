/*
 * 保存裁定者提交的判例。判例和整理条目只追加，原文由人维护。
 */
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export interface Precedent {
  question: string
  decision: string
  reason: string
  merges?: Array<{ ids: string[]; text: string }>
}

export function validPrecedent(value: unknown): value is Precedent {
  const row = value as Partial<Precedent> | null
  return !!row && [row.question, row.decision, row.reason].every(text => typeof text === 'string' && !!text.trim()) &&
    (row.merges === undefined || Array.isArray(row.merges) && row.merges.every(merge => Array.isArray(merge?.ids) &&
      merge.ids.length > 0 && merge.ids.every(id => typeof id === 'string' && /^P-[a-z0-9-]+$/i.test(id)) &&
      typeof merge.text === 'string' && !!merge.text.trim()))
}

const pathFor = (world: string) => join(world, 'records', 'rulings.md')
const metaFor = (world: string) => join(world, 'records', 'rulings.meta.json')
interface Metadata {
  entries: Record<string, string[]>
  pending?: { text: string; entries: Record<string, string[]> }
}
function metadata(world: string): Metadata {
  try { return JSON.parse(readFileSync(metaFor(world), 'utf8')) as Metadata }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { entries: {} }; throw error }
}

function saveMetadata(world: string, meta: Metadata): void {
  const index = metaFor(world)
  writeFileSync(index + '.tmp', JSON.stringify(meta, null, 2) + '\n')
  renameSync(index + '.tmp', index)
}

function finishAppend(world: string, meta: Metadata): Metadata {
  if (!meta.pending) return meta
  const file = pathFor(world)
  let existing = ''
  try { existing = readFileSync(file, 'utf8') }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  // A crash can leave the text on disk before the receipt replaces the intent.
  if (!existing.includes(meta.pending.text)) appendFileSync(file, meta.pending.text, 'utf8')
  const committed = { entries: { ...meta.entries, ...meta.pending.entries } }
  saveMetadata(world, committed)
  return committed
}

export function precedentGuide(world: string, limit: number): string {
  let active = new Set<string>()
  try {
    const { entries } = metadata(world)
    active = new Set(Object.keys(entries))
    for (const ids of Object.values(entries)) for (const id of ids) active.delete(id)
  } catch { /* A damaged index must not prevent arbitration. */ }
  return `先看现行判例 ${pathFor(world)}。裁定附 precedent（JSON：question、decision、reason，各一两句）；与某条判例不同则在 reason 写编号和原因。` +
    (active.size > limit ? `现行判例有 ${active.size} 条。顺带在 precedent.merges 写 [{ids:[旧编号],text:合并后的意思和理由}]，保留旧条目。` : '')
}

export function appendPrecedent(world: string, id: string, source: string, entry: Precedent): void {
  mkdirSync(dirname(pathFor(world)), { recursive: true })
  const meta = finishAppend(world, metadata(world))
  if (Object.hasOwn(meta.entries, id)) return
  const oneLine = (text: string) => text.trim().replace(/\s+/g, ' ')
  const date = new Date().toISOString().slice(0, 10)
  const sections = [`## ${id} · ${date} · ${oneLine(source)}\n\n争议：${oneLine(entry.question)}\n裁定：${oneLine(entry.decision)}\n理由：${oneLine(entry.reason)}`]
  const added: Metadata['entries'] = { [id]: [] }
  for (const [index, merge] of (entry.merges ?? []).entries()) {
    const ids = [...new Set(merge.ids)].filter(prior => prior !== id && Object.hasOwn(meta.entries, prior))
    if (!ids.length) continue
    sections.push(`## ${id}-m${index + 1} · ${date} · 判例整理\n\n替代编号：${ids.join('、')}\n${oneLine(merge.text)}`)
    added[`${id}-m${index + 1}`] = ids
  }
  const prepared = { ...meta, pending: { text: '\n\n' + sections.join('\n\n') + '\n', entries: added } }
  saveMetadata(world, prepared)
  finishAppend(world, prepared)
}
