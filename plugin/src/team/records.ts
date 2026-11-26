/*
 * 维护成员记录、决定索引、当前决定文件问题和自动生成的支线清单。
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { basename, join } from 'node:path'
import { readClassification, splitInvolves } from './branch_classification.ts'
import type { BranchClassification, BranchRecord, BranchVerdict } from './types.ts'

/**
 * The team's shared records, laid out so that writers never collide: every member has its own decision file and
 * its own journal, and names its decisions after itself (a2-7). Nobody needs anyone else's state to pick a number,
 * and nobody's rewrite of a file can reach someone else's entries. The runtime only creates the files, keeps an
 * index of every decision in time order, and notices numbers that collide or entries that disappear.
 */

export interface Entry {
  id: string
  /** The member the number belongs to. */
  owner: string
  title: string
  /** The time written in the heading, else when the entry was first seen. */
  time: string
  /** The file it is in, relative to the working directory. */
  file: string
  /** Decisions this one says it replaces. */
  replaces: string[]
}

/** A decision file problem and the members it concerns. */
export interface Problem {
  key: string
  /** The affected members. */
  to: string[]
  text: string
}

interface Seen { file: string; title: string; firstSeen: string }

const HEADING = /^##\s+([a-z]+\d+)-(\d+)(?=[\s（(：:]|$)[\s：:]*(.*)$/i
const TIME = /(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})/
const REPLACES = /取代[\s：:]*((?:[a-z]+\d+-\d+[\s、,，和及]*)+)/g
const ID = /[a-z]+\d+-\d+/g
const MEMBER_FILE = /^[a-z]+\d+$/

const localTime = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const DECISIONS_DIR = 'records/decisions'
export const JOURNAL_DIR = 'records/journal'
export const OUTLINE_DIR = 'records/outlines'
export const INDEX_FILE = 'records/index.md'

export function decisionHeader(id: string): string {
  return [
    `# ${id} 的决定理由`,
    '',
    `这个文件只有 ${id} 写，别的成员只读。`,
    '',
    `每条决定一个二级标题：\`## ${id}-序号 标题（时间）\`，例如 \`## ${id}-1 世界文本用简体中文（2026-01-01 10:00）\`。`,
    '序号只在这个文件里从 1 往上数，定下就不改，也不重排；不用管别人用到了几号。',
    '只记定了什么、为什么和取代哪条。现在怎样写在大纲和共用设定里。引用别人的决定写编号。',
    '要推翻或合并一条决定（包括别人的），在这里新写一条，正文里写“取代：a1-3”。',
    '',
    `所有人的决定按时间列在 ${INDEX_FILE}，那个文件是自动生成的，改它不会留下。`,
    '',
  ].join('\n')
}

export function journalHeader(id: string): string {
  return [
    `# ${id} 走不通的路`,
    '',
    `这个文件只有 ${id} 写，别的成员只读。`,
    '只记走不通的做法和一句教训。进度写进自己的大纲。',
    '',
  ].join('\n')
}

export class Records {
  private readonly workDir: string
  private readonly statePath: string
  private seen = new Map<string, Seen>()
  private absent = new Map<string, Seen>()
  private stamp: string | undefined
  private reported = new Set<string>()
  private entries: Entry[] = []
  private problems: Problem[] = []

  /** `stateDir` keeps what has been seen, so a disappearance is noticed across restarts. */
  constructor(workDir: string, stateDir: string) {
    this.workDir = workDir
    this.statePath = join(stateDir, 'records.json')
    try {
      const saved = JSON.parse(readFileSync(this.statePath, 'utf8')) as {
        seen?: Record<string, Seen>; absent?: Record<string, Seen>; reported?: string[]
      }
      this.seen = new Map(Object.entries(saved.seen ?? {}))
      this.absent = new Map(Object.entries(saved.absent ?? {}))
      this.reported = new Set(saved.reported ?? [])
    } catch { /* first run */ }
  }

  private path(...parts: string[]): string { return join(this.workDir, ...parts) }

  /** Gives a member its two files if it has none yet. Existing files are left exactly as they are. */
  ensure(id: string): void {
    for (const [dir, header] of [[DECISIONS_DIR, decisionHeader(id)], [JOURNAL_DIR, journalHeader(id)]] as const) {
      mkdirSync(this.path(dir), { recursive: true })
      const file = this.path(dir, `${id}.md`)
      if (!existsSync(file)) writeFileSync(file, header, { flag: 'wx' })
    }
    mkdirSync(this.path(OUTLINE_DIR), { recursive: true })
    const outline = this.path(OUTLINE_DIR, `${id}.json`)
    if (!existsSync(outline)) writeFileSync(outline, '{\n  "blocks": [],\n  "next": []\n}\n', { flag: 'wx' })
  }

  /** Every decision, oldest first, as of the last scan. */
  list(): readonly Entry[] { return this.entries }

  transferSample(from: string, to: string, blockId: string): () => void {
    const paths = [`${OUTLINE_DIR}/${from}.json`, `${OUTLINE_DIR}/${to}.json`]
    for (const dir of ['records', OUTLINE_DIR]) {
      if (!lstatSync(this.path(dir)).isDirectory()) throw new Error('样板记录位置不是普通目录')
    }
    const contents = paths.map(path => {
      if (!lstatSync(this.path(path)).isFile()) throw new Error('样板记录须为普通文件')
      return readFileSync(this.path(path), 'utf8')
    })
    const [old, current] = contents.map(text => JSON.parse(text))
    const block = old.blocks.find((row: { id: string; owner: string; kind: string }) =>
      row.id === blockId && row.owner === from && row.kind === 'branch')
    if (!block || current.blocks.some((row: { id: string }) => row.id === blockId)) throw new Error('找不到唯一的原样板大纲块')
    old.blocks = old.blocks.filter((row: unknown) => row !== block)
    current.blocks.push({ ...block, owner: to })
    const restore = () => paths.forEach((path, index) => this.writeGenerated(path, contents[index]!))
    try { [old, current].forEach((value, index) => this.writeGenerated(paths[index]!, JSON.stringify(value, null, 2) + '\n')) }
    catch (error) { restore(); throw error }
    return restore
  }

  noteRuling(owner: string, blockId: string, verdict: BranchVerdict): void {
    const file = this.path(OUTLINE_DIR, `${owner}.json`)
    const outline = JSON.parse(readFileSync(file, 'utf8'))
    const block = outline.blocks?.find((value: { id: string }) => value.id === blockId)
    if (!block) throw new Error('no matching author outline block')
    block.ruling = { kind: verdict.ruling, scope: verdict.notes, advice: verdict.issues?.map(issue => issue.text) ?? [] }
    this.writeGenerated(`${OUTLINE_DIR}/${owner}.json`, JSON.stringify(outline, null, 2) + '\n')
  }

  writeBranches(branches: readonly BranchRecord[], pending: ReadonlySet<string>): void {
    const conclusion = { passed: '通过', failed: '未通过', unavailable: '验收未完成（未计数）' }
    const cell = (value?: string) => (value?.trim() || '—').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|')
    const backfillFile = this.path('records/branch-classifications.json')
    const backfill: Record<string, BranchClassification & { title: string }> =
      existsSync(backfillFile) ? JSON.parse(readFileSync(backfillFile, 'utf8')) : {}
    const rows = branches.map(branch => {
      const submission = branch.submission
      const { involves, classification: legacy } = splitInvolves(submission?.involves ?? '')
      const prior = backfill[branch.id]
      const form = readClassification(submission) ?? legacy
        ?? (prior?.title && branch.title.includes(prior.title) ? readClassification(prior) : undefined)
      return [
        branch.id, branch.memberId, branch.title, form?.length ?? '待登记', form?.route ?? '待登记',
        form?.pacing ?? '待登记', form?.aftermath ?? '待登记', submission?.destination,
        [submission?.entry, submission?.startId && `起点 ${submission.startId}`].filter(Boolean).join(' · '),
        submission?.impact, involves, pending.has(branch.id) ? '待验收' : branch.conclusion && conclusion[branch.conclusion],
        [branch.conclusion && conclusion[branch.conclusion], branch.verdict?.notes].filter(Boolean).join(' · '),
        branch.pendingIssues?.map(issue => `${issue.pendingId ?? issue.id} ${issue.contentId ?? ''} ${issue.text}（${issue.verification ?? '未核实'}）`).join('；'),
      ]
    })
    const columns = ['编号', '作者', '支线', '长度', '走法', '分段方式', '收场后的回响', '去向', '入口', '影响或结局', '涉及', '状态', '最近一次结论', '岔路待修']
    mkdirSync(this.path('records'), { recursive: true })
    this.writeGenerated('records/branch-blocks.json', JSON.stringify(branches.flatMap(branch =>
      branch.submission?.blockId ? [branch.submission.blockId] : []), null, 2) + '\n')
    this.writeGenerated('records/branches.md', [
      '# 支线清单', '', '这个文件是自动生成的，改它不会留下。', '',
      '四栏记录作者说明或已有路线的分类；试玩结果见最近一次结论。[分类标准](../story/支线的长度与形式.md)', '',
      `| ${columns.join(' | ')} |`, `| ${columns.map(() => '---').join(' | ')} |`,
      ...rows.map(row => `| ${row.map(cell).join(' | ')} |`), '',
    ].join('\n'))
    for (const branch of branches) {
      if (!branch.pendingIssues?.length || !branch.submission.blockId) continue
      const file = `${OUTLINE_DIR}/${branch.memberId}.json`
      this.ensure(branch.memberId)
      if (!lstatSync(this.path(file)).isFile()) throw new Error('大纲须为普通文件')
      const outline = JSON.parse(readFileSync(this.path(file), 'utf8'))
      let block = outline.blocks.find((row: { id: string }) => row.id === branch.submission.blockId)
      if (!block) {
        block = { id: branch.submission.blockId, owner: branch.memberId, kind: 'branch', title: branch.title,
          bones: { start: branch.submission.entry, turn: '待补大纲', ends: [{ choice: '待补', result: '待补' }] },
          progress: '已有验收记录', missing: '补齐支线骨架', links: [] }
        outline.blocks.push(block)
      }
      if (JSON.stringify(block.pendingIssues) === JSON.stringify(branch.pendingIssues)) continue
      block.pendingIssues = branch.pendingIssues
      this.writeGenerated(file, JSON.stringify(outline, null, 2) + '\n')
    }
  }

  /**
   * Reads the decision files if any of them changed since the last look, rewrites the index when it differs, and returns
   * new problems for the log. Keeps all current problems available for a member's next check.
   */
  scan(members: readonly string[]): Problem[] {
    const dir = this.path(DECISIONS_DIR)
    const files = existsSync(dir) ? readdirSync(dir).filter(name => name.endsWith('.md')).sort() : []
    const stamp = files.map(name => { const info = statSync(join(dir, name)); return `${name}:${info.size}:${info.mtimeMs}` }).join('|')
    // Nothing new in the decisions: only put the index back if somebody changed or removed it.
    if (stamp === this.stamp) { if (existsSync(this.path('records'))) this.writeIndex(); return [] }

    const now = localTime(new Date())
    const found: Entry[] = []
    const unnumbered: Array<{ file: string; owner: string; heading: string }> = []
    for (const name of files) {
      const file = `${DECISIONS_DIR}/${name}`
      let text: string
      try { text = readFileSync(join(dir, name), 'utf8') } catch { continue }
      let current: Entry | undefined
      const body: string[] = []
      const close = () => {
        if (!current) return
        const joined = body.join('\n')
        for (const match of joined.matchAll(REPLACES)) for (const id of match[1]!.match(ID) ?? []) if (id !== current.id && !current.replaces.includes(id)) current.replaces.push(id)
        found.push(current)
      }
      for (const line of text.split(/\r?\n/)) {
        const heading = HEADING.exec(line)
        if (heading) {
          close()
          body.length = 0
          heading[1] = heading[1]!.toLowerCase()
          const id = `${heading[1]}-${Number(heading[2])}`
          const rest = heading[3]!.trim()
          const time = TIME.exec(rest)
          const title = rest.replace(/[（(]\s*\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}[^）)]*[）)]\s*$/, '').trim()
          current = { id, owner: heading[1]!, title, time: time ? `${time[1]} ${time[2]!.padStart(5, '0')}` : this.seen.get(id)?.firstSeen ?? now, file, replaces: [] }
        } else if (/^#{1,2}\s/.test(line)) {
          if (line.startsWith('## ')) unnumbered.push({ file, owner: basename(name, '.md'), heading: line.slice(3).trim() })
          close()
          current = undefined
          body.length = 0
        } else if (current) body.push(line)
      }
      close()
    }

    const problems: Problem[] = []
    const live = new Set<string>()
    const byId = new Map<string, Entry[]>()
    for (const entry of found) byId.set(entry.id, [...byId.get(entry.id) ?? [], entry])
    for (const [id, copies] of byId) {
      if (copies.length < 2) continue
      live.add(`dup:${id}`)
      const where = copies.map(copy => `${copy.file}「${copy.title}」`).join('、')
      problems.push({ key: `dup:${id}:${copies.length}`, to: [copies[0]!.owner], text: `编号 ${id} 用了 ${copies.length} 次：${where}。编号是别人引用它的依据，请给后写的那条换一个没用过的序号。` })
    }
    for (const entry of found) {
      const owner = basename(entry.file, '.md')
      if (!MEMBER_FILE.test(owner) || owner === entry.owner) continue
      live.add(`place:${entry.id}:${entry.file}`)
      problems.push({ key: `place:${entry.id}:${entry.file}`, to: [...new Set([owner, entry.owner])], text: `${entry.file} 里有一条 ${entry.id}「${entry.title}」。${owner}.md 只放 ${owner} 写的决定，编号也用 ${owner}- 开头；${entry.owner} 的决定写在 ${DECISIONS_DIR}/${entry.owner}.md。` })
    }
    for (const item of unnumbered) {
      const key = `form:${item.file}:${item.heading}`
      live.add(key)
      const owner = MEMBER_FILE.test(item.owner) ? item.owner : ''
      problems.push({ key, to: owner ? [owner] : [], text: `${item.file} 里的“## ${item.heading}”没有按“## ${owner || '你的编号'}-序号 标题”的格式写，索引里看不到它，别人也没法用编号引用它。` })
    }
    const ids = new Set(found.map(entry => entry.id))
    for (const [id, was] of this.seen) {
      if (ids.has(id)) continue
      this.absent.set(id, was)
      this.seen.delete(id)
    }
    for (const [id, was] of this.absent) {
      if (ids.has(id)) this.absent.delete(id)
      else problems.push({ key: `gone:${id}:${was.firstSeen}`, to: [id.split('-')[0]!], text: `决定 ${id}「${was.title}」不见了，它之前在 ${was.file}。如果是有意删掉的就不用管；如果不是，可能是哪次整段改写时丢了。` })
    }
    for (const entry of found) if (!this.seen.has(entry.id)) this.seen.set(entry.id, { file: entry.file, title: entry.title, firstSeen: entry.time })
    for (const entry of found) { const seen = this.seen.get(entry.id)!; seen.file = entry.file; seen.title = entry.title }

    // A collision or misplacement that was fixed may be reported again if it comes back; a disappearance is reported once.
    for (const key of this.reported) {
      if (key.startsWith('gone:')) continue
      const base = key.startsWith('dup:') ? `dup:${key.split(':')[1]}` : key
      if (!live.has(base)) this.reported.delete(key)
    }
    const fresh = problems.filter(problem => !this.reported.has(problem.key))
    for (const problem of fresh) this.reported.add(problem.key)

    this.entries = found.sort((a, b) => a.time.localeCompare(b.time) || a.owner.localeCompare(b.owner) || Number(a.id.split('-')[1]) - Number(b.id.split('-')[1]))
    if (existsSync(this.path('records'))) this.writeIndex()
    this.stamp = stamp
    this.problems = problems
    this.save()
    return fresh.map(problem => ({ ...problem, to: problem.to.filter(id => members.includes(id)) }))
      .filter(problem => problem.to.length > 0)
  }

  problemsFor(memberId: string): string[] {
    return this.problems.filter(problem => problem.to.includes(memberId)).map(problem => problem.text)
  }

  private writeIndex(): void {
    const replacedBy = new Map<string, string[]>()
    for (const entry of this.entries) for (const id of entry.replaces) replacedBy.set(id, [...replacedBy.get(id) ?? [], entry.id])
    const lines = [
      '# 决定索引',
      '',
      `这个文件是自动生成的，改它不会留下。每个人的决定写在 ${DECISIONS_DIR}/<自己的编号>.md，走过的路写在 ${JOURNAL_DIR}/<自己的编号>.md。`,
      '',
      ...(this.entries.length === 0 ? ['还没有决定。'] : this.entries.map(entry => {
        const by = replacedBy.get(entry.id)
        return `- ${entry.id} ${entry.title || '（没有标题）'}（${entry.time}）${by ? `　已被 ${by.join('、')} 取代` : ''}`
      })),
      '',
    ]
    this.writeGenerated(INDEX_FILE, lines.join('\n'))
  }

  private writeGenerated(path: string, text: string): void {
    const file = this.path(path)
    try { if (existsSync(file) && readFileSync(file, 'utf8') === text) return } catch { /* rewritten below */ }
    const temporary = `${file}.${randomUUID()}.tmp`
    writeFileSync(temporary, text, { flag: 'wx' })
    renameSync(temporary, file)
  }

  private save(): void {
    try {
      const temporary = `${this.statePath}.tmp`
      writeFileSync(temporary, JSON.stringify({
        seen: Object.fromEntries(this.seen), absent: Object.fromEntries(this.absent), reported: [...this.reported],
      }, null, 2))
      renameSync(temporary, this.statePath)
    } catch { /* only costs a repeated or missed notice */ }
  }
}
