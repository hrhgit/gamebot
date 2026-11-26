/*
 * 冻结试玩证据并生成按责任归类的反馈。
 */
import { copyFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { localFile, readText, scratch } from './files.ts'
import type { ReviewRequest } from '../team/types.ts'

export interface Issue {
  id: string
  kind: 'issue' | 'same' | 'good'
  title?: string
  details?: string
  snapshot?: string
  recent?: Array<{ label?: string } | string>
  place?: { name?: string }
  option?: { targetName?: string; label?: string }
  issue?: string
  owner?: string
  block?: string
  contentId?: string
  evidence?: unknown
}

export function issues(dir: string, names: readonly string[], file = 'issues.jsonl'): Array<{ name: string; entry: Issue }> {
  return names.flatMap(name => {
    const path = `players/${name}`
    const entries = readText(localFile(dir, `${path}/${file}`)).split(/\r?\n/).flatMap(line => {
      try {
        const entry = JSON.parse(line) as Issue
        return typeof entry?.id === 'string' ? [entry] : []
      } catch { return [] }
    })
    if (file === 'issues.jsonl') entries.push(...summaryIssues(name, readText(localFile(dir, `${path}/summary.md`)), entries))
    return entries.map(entry => ({ name, entry }))
  })
}

/** Keep explicit findings from prose conclusions addressable by their original lines. */
export function summaryIssues(name: string, summary: string, structured: readonly Issue[]): Issue[] {
  let problemSection = false
  return summary.split(/\r?\n/).flatMap((line, index) => {
    const heading = /^\s*#+\s*(.+)/.exec(line)?.[1]
    if (heading) {
      problemSection = /^(问题|硬伤|待修)(?:记录|清单)?[：:]?$/.test(heading.trim())
      return []
    }
    const item = /^\s*(?:[-*+]\s+|\d+[.、]\s*)(\S.*)/.exec(line)?.[1]
    const explicit = /(?:^|[：:]\s*)(?:硬伤(?:\s*JSON\s*记录)?|问题|待修)[：:]\s*(\S.*)/.exec(line)?.[1]
    let details = explicit ?? (problemSection ? (item ?? line.trim()) : undefined)
    if (!details && /(?:复现了|观察到).*(?:仍然?|无法|不能|缺少|没有|接不上|走不通)/.test(line)) details = line.trim()
    if (!details || /^(?:无|没有)(?:问题|硬伤)?[。.]?$/.test(details)) return []
    if (details.startsWith('{')) {
      try { const value = JSON.parse(details); if (typeof value?.text === 'string') details = value.text } catch { /* Keep the source line. */ }
    }
    if (structured.some(row => [row.details, row.title].some(value => value && (details!.includes(value) || value.includes(details!))))) return []
    return [{ id: `players/${name}/summary.md#L${index + 1}`, kind: 'issue' as const, details }]
  })
}

// Publish both the issue logs and the snapshots they reference in one rename.
export function freezeRecords(dir: string, names: string[], destination: string): void {
  if (existsSync(destination)) return
  mkdirSync(dirname(destination), { recursive: true })
  const stage = scratch(dirname(destination))
  try {
    const frozen = join(stage.dir, 'records')
    mkdirSync(join(frozen, 'players'), { recursive: true })
    for (const name of names) {
      const source = localFile(dir, `players/${name}`)
      const target = localFile(frozen, `players/${name}`)
      mkdirSync(target, { recursive: true })
      for (const file of ['issues.jsonl', 'good.jsonl', 'summary.md', 'stuck.md', 'pending-review.json']) {
        const log = localFile(source, file)
        if (existsSync(log)) copyFileSync(log, localFile(target, file))
      }
      const snapshots = new Set(issues(frozen, [name]).map(({ entry }) => entry.snapshot))
      for (const file of snapshots) {
        if (typeof file !== 'string' || !file) continue
        const snapshot = localFile(source, file)
        if (!existsSync(snapshot)) continue
        const copy = localFile(target, file)
        mkdirSync(dirname(copy), { recursive: true })
        copyFileSync(snapshot, copy)
      }
    }
    renameSync(frozen, destination)
  } finally { stage.remove() }
}

export interface OrganizedFeedback {
  issues: { ids: string[]; text: string; to: string }[]
  good: string[]
}

export function parseOrganizedFeedback(value: unknown): OrganizedFeedback | undefined {
  const draft = value as Partial<OrganizedFeedback> | null
  if (!draft || !Array.isArray(draft.issues) || !Array.isArray(draft.good)) return
  if (!draft.issues.every(row => row && (row.ids === undefined || (Array.isArray(row.ids)
    && row.ids.every(id => typeof id === 'string'))) && typeof row.text === 'string' && row.text.trim()
    && typeof row.to === 'string') || !draft.good.every(text => typeof text === 'string')) return
  return { issues: draft.issues.map(row => ({ ...row, ids: row.ids ?? [] })), good: draft.good }
}

export function feedback(input: {
  organized: unknown; issues: Issue[]; good: Issue[]; branches: ReviewRequest['branches'];
  characters: NonNullable<ReviewRequest['characters']>; pending: string[]; warnings: string[];
  startIssues?: Array<{ author?: string; text: string }>;
  privateLabels: string[]; detail?: string
}): { text: string; deliveries: Record<string, string> } {
  const labels = [...new Set(input.privateLabels.filter(Boolean))].sort((a, b) => b.length - a.length)
  const escape = (label: string) => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const term = '[\\p{Script=Latin}\\p{N}_.+/-]'
  const privateLabel = labels.length ? new RegExp('(?<!' + term + ')(?:' + labels.map(escape).join('|') + ')(?!' + term + ')', 'giu') : undefined
  const clean = (text: string) => privateLabel ? text.replace(privateLabel, '试玩') : text
  const draft = parseOrganizedFeedback(input.organized)
  const remaining = new Map(input.issues.map(issue => [issue.id, issue]))
  const branches = new Map(input.branches.map(branch => [branch.id, branch.memberId]))
  const characters = new Set(input.characters.map(row => row.memberId))
  const groups = new Map<string, string[]>()
  const add = (target: string, text: string) => {
    const lines = groups.get(target) ?? []
    lines.push('- ' + clean(text))
    groups.set(target, lines)
  }
  for (const row of draft?.issues ?? []) {
    const ids = [...new Set(row.ids)]
    const owners = [...new Set(ids.flatMap(id => remaining.get(id)?.owner ?? []))]
    const target = branches.get(row.to) ?? (row.to === 'maintainer' || /^a[1-9]\d*$/.test(row.to) || characters.has(row.to) || owners.includes(row.to) ? row.to
      : row.to === 'team' && owners.length === 1 && owners[0] ? owners[0] : 'team')
    const witnesses = ids.flatMap(id => {
      const issue = remaining.get(id)
      return issue?.contentId && issue.evidence ? [issue.contentId + ' ' + JSON.stringify(issue.evidence)] : []
    })
    add(target, row.text.trim() + (ids.length ? '（' + ids.join('、') + '）' : '') + (witnesses.length ? ' · ' + [...new Set(witnesses)].join('；') : ''))
    for (const id of ids) remaining.delete(id)
  }
  for (const issue of remaining.values()) {
    add(issue.owner ?? 'team', [issue.title, issue.details, issue.place?.name, issue.option?.label,
      issue.evidence && JSON.stringify(issue.evidence)].filter(Boolean).join(' · ') + '（' + issue.id + '）')
  }
  for (const issue of input.startIssues ?? []) add(issue.author ?? 'team', issue.text)
  const good = [...new Set([...(draft?.good.filter(text => text.trim()) ?? []),
    ...(!draft?.good.some(text => text.trim()) ? input.good.map(issue => [issue.title ?? issue.id, issue.details].filter(Boolean).join(' · ')) : [])].map(clean))]
  const deliveries = Object.fromEntries([...groups].map(([id, lines]) => [id, lines.join('\n')]))
  const body = [...groups].map(([id, lines]) => ['### ' + (id === 'team' ? '全队' : id === 'maintainer' ? '维护者' : id), '', ...lines, ''].join('\n'))
  const text = ['# 整体试玩反馈', '', ...(input.detail ? [clean(input.detail), ''] : []), '## 问题', '',
    ...(body.length ? body : ['没有留下问题记录。']), '', '## 写得好的地方', '', ...(good.length ? good.map(line => '- ' + line) : ['没有留下亮点记录。']),
    ...(input.pending.length ? ['', '## 没走到的地方', '', ...input.pending.map(line => '- ' + clean(line))] : []),
    ...(input.warnings.length ? ['', '## 未能核实', '', ...input.warnings.map(line => '- ' + clean(line))] : []), '',
  ].join('\n')
  return { text, deliveries }
}
