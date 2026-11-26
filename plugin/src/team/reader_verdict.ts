/*
 * 将可重放证据和旧问题的处置合成为支线结论。
 */
import { isRequired } from './branch_review.ts'
import type { BranchIssue, BranchRecord, BranchRoute, BranchVerdict, IssueAction } from './types.ts'

type RouteInput = Partial<BranchRoute> & { startId?: string }
export interface ReportedHard { text: string; route: RouteInput; action: IssueAction; expected: string; observed: string; id?: string; blockId?: string; effect?: true }
export type EvidenceInput = RouteInput | { route: RouteInput; action?: IssueAction; arrival?: true }
export type EvidenceCheck = { route: BranchRoute; id?: string; siteId?: string; beforeSite?: string; stateId?: string;
  mainId?: string; before?: string; fault?: string; text?: string[] } |
  { error: string; transient?: true }
type Verify = (routes: EvidenceInput[]) => Promise<EvidenceCheck[]>
export class ReaderIncomplete extends Error {}
export interface ReaderAnswer {
  text: string
  walkable?: boolean
  complete?: boolean
  rich?: boolean
  hard?: string[]
  advice?: string[]
  resolved?: string[]
  observation?: string
  effectEvidence?: string
}

function explicitRoute(route: RouteInput | undefined): route is RouteInput {
  return !!route && Array.isArray(route.actions) &&
    (Number.isInteger(route.seed) || typeof route.startId === 'string' && !!route.startId.trim())
}

export function parseHard(lines: string[]): ReportedHard[] {
  return lines.map(line => {
    const issue = JSON.parse(line) as ReportedHard
    if (!issue || typeof issue.text !== 'string' || !issue.text.trim() || !explicitRoute(issue.route) ||
        !issue.action || typeof issue.action.choice !== 'string' || !issue.action.choice.trim() ||
        (issue.action.outcome !== undefined && typeof issue.action.outcome !== 'string') ||
        ![issue.expected, issue.observed].every(value => typeof value === 'string' && value.trim()) ||
        (issue.id !== undefined && typeof issue.id !== 'string'))
      throw new Error('硬伤须填 text、故障前 route、动作 action、预期 expected 和实际 observed。')
    return issue
  })
}

export function onProof(route: BranchRoute, main?: BranchRoute): boolean {
  return !main || route.seed === main.seed && route.actions.length <= main.actions.length &&
    route.actions.every((action, index) => {
      const other = main.actions[index]!
      return action.choice === other.choice && (action.outcome ?? action.actualOutcome) === (other.outcome ?? other.actualOutcome)
    })
}

export function atMain(check: Extract<EvidenceCheck, { route: BranchRoute }>, main?: readonly string[]): boolean {
  return !main?.length || main.some(id => id === check.mainId || id === check.before)
}

export function parseResolutions(lines: string[], allowed?: ReadonlySet<string>): Record<string, string> {
  const evidence: Record<string, string> = Object.create(null)
  for (const line of lines) {
    const match = /^(\S+)\s+(\S[\s\S]*)$/.exec(line.trim())
    if (!match || (allowed && !allowed.has(match[1]!)) || Object.hasOwn(evidence, match[1]!))
      throw new Error('每项已解决须填写唯一的旧编号和现场观察。')
    evidence[match[1]!] = match[2]!
  }
  return evidence
}

export function rulingObservation(ruling: BranchVerdict, id: string): string | undefined {
  if (ruling.resolved?.includes(id)) return ruling.resolvedEvidence?.[id]?.trim() || undefined
}

export async function readerVerdict(answer: ReaderAnswer, options: {
  attempt: number; recheck: boolean; previous: BranchIssue[]; main?: readonly string[]; reachable?: ReadonlySet<string>; verify: Verify; requireEffectEvidence?: boolean
}): Promise<BranchVerdict> {
  const { text, walkable, complete, rich, hard = [], advice = [], resolved = [] } = answer
  if (typeof walkable !== 'boolean' || typeof complete !== 'boolean' || typeof rich !== 'boolean')
    throw new Error('请填写 walkable、complete 和 rich。')
  if (!text.trim() || ((!walkable || !complete || !rich) && !hard.length))
    throw new ReaderIncomplete('验收未完成：请补正文，判否时请附可重放的硬伤。')
  const reports = parseHard(hard)
  let effectEvidence: BranchVerdict['effectEvidence']
  if (options.requireEffectEvidence && !reports.some(row => row.effect === true)) {
    const input = answer.effectEvidence ? JSON.parse(answer.effectEvidence) as
      { choice?: string; write?: string; reader?: string; route?: RouteInput } | null : undefined
    if (!input || ![input.choice, input.write, input.reader].every(value => typeof value === 'string' && value.trim()) ||
        !explicitRoute(input.route))
      throw new ReaderIncomplete('验收未完成：请用 effectEvidence 写明哪个选择的后果在哪里被读到，并附走法；或在对应硬伤里填 effect:true。')
    const [checked] = await options.verify([input.route])
    if (!checked || 'error' in checked || !checked.route.actions.some(action => action.choice === input.choice?.trim()))
      throw new ReaderIncomplete('验收未完成：选择后果的走法不能重放，或没有执行所指的选择。')
    effectEvidence = { route: checked.route, text: `${input.choice} 写下 ${input.write}，由 ${input.reader} 读到。`, screen: checked.text }
  }
  const previous = options.previous.filter(isRequired)
  const prior = new Set(previous.map(issue => issue.id))
  const explanation = parseResolutions(resolved, prior)
  const labeled = reports.flatMap(row => row.id ? [row.id] : [])
  if (new Set(labeled).size !== labeled.length || labeled.some(id => !prior.has(id) || Object.hasOwn(explanation, id)))
    throw new Error('硬伤的旧编号无效或重复。')
  const checks = reports.length ? await options.verify(reports.map(({ route, action }) => ({ route, action }))) : []
  const issues: BranchIssue[] = reports.map((row, index) => {
    const result = checks[index]
    if (!result || 'error' in result) throw new Error(`硬伤 ${row.id ?? index + 1} 的路线不能重放：${result && 'error' in result ? result.error : '缺少核对结果'}`)
    const required = !!row.id || !options.recheck || atMain(result, options.main)
    return { id: row.id ?? `r${options.attempt}-h${index + 1}`, kind: 'hard', required, text: row.text.trim(),
      route: result.route, action: row.action, observed: row.observed, expected: row.expected, replayFault: result.fault,
      sceneId: result.id, siteId: result.beforeSite ?? result.siteId, stateId: result.stateId, verifiedText: result.text,
      blockId: row.blockId, ...(!required && { pending: true as const }) }
  })
  for (const issue of previous) if (!Object.hasOwn(explanation, issue.id) && !labeled.includes(issue.id))
    issues.push(options.reachable?.has(issue.id) ? issue : { ...issue, required: false, pending: true, verification: '未核实' })
  issues.push(...advice.filter(line => line.trim()).map((text, index): BranchIssue =>
    ({ id: `r${options.attempt}-a${index + 1}`, kind: 'advice', required: false, text })))
  const pass = !issues.some(isRequired)
  let observation: BranchVerdict['observation']
  if (pass) {
    if (!answer.observation) throw new Error('通过须附一条实际走法和观察。')
    const input = JSON.parse(answer.observation) as { text?: string; route?: RouteInput }
    if (typeof input?.text !== 'string' || !input.text.trim() || !explicitRoute(input.route))
      throw new Error('observation 须填写 route 和观察 text。')
    const [checked] = await options.verify([input.route])
    if (!checked || 'error' in checked || !checked.route.actions.length) throw new Error('通过观察的走法不能重放或为空。')
    observation = { route: checked.route, text: input.text.trim(), screen: checked.text }
  }
  return { pass, walkable, complete, rich, notes: text, issues, observation, ...(effectEvidence && { effectEvidence }),
    resolved: Object.keys(explanation), resolvedEvidence: explanation, observations: resolved }
}

/** A ruling resolves its cited IDs. Its own new findings obey the same branch boundary. */
export function applyRuling(review: BranchVerdict, ruling: BranchVerdict): BranchVerdict {
  if (review.entryFailed) return { ...review, ruling: 'hard' }
  const resolved = new Set((ruling.resolved ?? []).filter(id => rulingObservation(ruling, id)))
  const retained = (review.issues ?? []).filter(issue => !resolved.has(issue.id))
  const fresh = (ruling.issues ?? []).filter(issue => !retained.some(row => row.id === issue.id))
  const issues = [...retained, ...fresh]
  const pass = !review.entryFailed && !issues.some(isRequired) &&
    (ruling.pass || resolved.size > 0 || fresh.some(issue => issue.pending))
  return { ...ruling, pass, issues, ruling: pass ? ruling.ruling === 'trim' ? 'trim' : 'pass' : 'hard' }
}

/** Recover the last historical ruling from its own archived route references. */
export function archivedRuling(branch: BranchRecord, saved: BranchVerdict,
  evidence: { branch?: { mainRoute?: BranchRoute }; queries?: Array<{ id: string; route: BranchRoute }> }): BranchRecord {
  const current = branch.verdict
  const main = evidence.branch?.mainRoute
  if (!current?.ruling || !saved.ruling || !saved.resolved?.length || !main || !evidence.queries) return branch
  const resolved = new Set(saved.resolved)
  let changed = false
  const issues = (current.issues ?? []).flatMap((issue): BranchIssue[] => {
    if (resolved.has(issue.id)) { changed = true; return [] }
    if (issue.route || !/-judge(?:-\d+)?$/.test(issue.id)) return [issue]
    const refs: string[] = issue.text.match(/\bq-\d+\b/g) ?? []
    const witness = evidence.queries!.findLast(row => refs.includes(row.id) && !onProof(row.route, main))
    if (!witness) return [issue]
    changed = true
    return [{ ...issue, required: false, pending: true, pendingId: `${branch.id}:${issue.id}`,
      route: witness.route, text: issue.text.split(/[。\n]/, 1)[0]!.replace(/^第\s*\d+\s*次(?:复验|验收)确认[，,:：]\s*/, '').trim() }]
  })
  if (!changed) return branch
  const pass = !current.entryFailed && !issues.some(isRequired)
  const verdict: BranchVerdict = { ...current, issues, pass, ruling: pass ? 'pass' : current.ruling, resolved: [...resolved] }
  const pendingIssues = [...new Map([...branch.pendingIssues ?? [], ...issues.filter(issue => issue.pending)]
    .map(issue => [issue.pendingId ?? issue.id, issue])).values()]
  return { ...branch, verdict, conclusion: pass ? 'passed' : 'failed', ...(pass && { everPassed: true }),
    history: branch.history?.map((row, index, rows) => index === rows.length - 1 ? { ...row, verdict } : row), pendingIssues }
}
