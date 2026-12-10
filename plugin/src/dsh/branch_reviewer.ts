/*
 * 预检冻结快照、核对公开走法，接收支线验收笔记和裁定。
 */
import type { Context } from '@deepseek-ai/cordis'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { BranchIssue, BranchReviewRequest, BranchRoute, BranchVerdict } from '../team/types.ts'
import type { createFallback } from '../team/fallback.ts'
import type { PoolModel } from '../team/pool.ts'
import { BranchPreflightUnavailable, isRequired } from '../team/branch_review.ts'
import { atMain, parseHard, parseResolutions, readerVerdict } from '../team/reader_verdict.ts'
import type { WorldWorkspace } from './review_workspaces.ts'
import { runFreeReader, saveReaderNotes } from './free_reader.ts'
import { validPrecedent } from '../team/precedents.ts'
import { runReviewKit, type RouteCheck, type RouteInput } from './review_kit.ts'

interface Preparation {
  endings?: boolean
  gates?: boolean
  meaningful?: boolean
  search?: 'witness' | 'coverage-limited' | 'interface-failed'
  mainRoute?: BranchRoute
  proof?: Array<{ mainId: string }>
  old?: Array<{ id: string; current: RouteCheck | string }>
}
const worldOf = (request: BranchReviewRequest) => request.worldDir ?? join(request.dir, 'world')
const previousIssues = (request: BranchReviewRequest) => request.history?.at(-1)?.verdict.issues?.filter(isRequired) ?? []
const effectPrompt = '预检未找到被读取的选择后果时，用 effectEvidence 交 JSON {choice,write,reader,route}（选择编号、写入、读取处、走法），或在对应硬伤加 effect:true。'

export async function prepareBranchEntry(ctx: Context, request: BranchReviewRequest): Promise<boolean> {
  const { dir, signal } = request
  const scratch = join(dir, 'scratch')
  await mkdir(scratch, { recursive: true })
  await request.prepare?.(scratch, signal)
  try {
    if (!request.startId) throw Object.assign(new Error('提交缺少入口起点 startId。'), { entryFailed: true })
    const result = await runReviewKit<Preparation>(ctx, worldOf(request), scratch, 'preflight',
      { startId: request.startId, proofId: request.proofId, blockId: request.blockId }, signal)
    if (result.search === 'interface-failed') throw new BranchPreflightUnavailable('支线收场预检遇到接口错误，将重跑同一编号。')
    if (result.meaningful !== undefined) request.structure = {
      endings: !!result.endings, gates: !!result.gates, meaningful: result.meaningful, search: result.search,
    }
    const old = previousIssues(request)
    const candidates = old.flatMap(issue => {
      const response = request.responses?.[issue.id]
      const route = typeof response === 'object' && response.startId ? { startId: response.startId } : issue.route
      return route ? [{ id: issue.id, route: { route, action: issue.action, arrival: true as const } }] : []
    })
    const checked = candidates.length ? await verifyRoutes(ctx, worldOf(request), scratch, candidates.map(row => row.route), signal) : []
    const rescreened = old.map(issue => {
      const current = checked[candidates.findIndex(row => row.id === issue.id)]
      if (current && 'route' in current && issue.siteId && issue.siteId !== (current.beforeSite ?? current.siteId)) {
        return { ...issue, current: { error: '旧走法现在通向不同现场' } }
      }
      return { ...issue, current: current ?? '无可重放走法' }
    })
    await writeFile(join(dir, 'review.json'), JSON.stringify({
      submission: { startId: request.startId, proofId: request.proofId, blockId: request.blockId, author: request.author },
      past: request.history, discussion: request.discussion, responses: request.responses, ...result,
      old: rescreened,
      preflightHints: [
        result.meaningful === false && '预检未发现后续读取，请按实走和内容判断。',
        request.requiresRich && (!result.endings || !result.gates) &&
          '预检未找到不同收场或后续选择变化，请按实走和内容判断。',
      ].filter(Boolean),
    }, null, 2), { signal })
    return true
  } catch (error) {
    if (!(error instanceof Error) || !('entryFailed' in error)) throw error
    const verdict: BranchVerdict = { pass: false, walkable: false, complete: false, rich: false, notes: error.message, entryFailed: true, issues: [] }
    await writeFile(join(dir, 'verdict.json'), JSON.stringify(verdict), { signal })
    return false
  }
}

export const verifyRoutes = (ctx: Context, world: string, scratch: string, routes: RouteInput[], signal: AbortSignal) =>
  runReviewKit<RouteCheck[]>(ctx, world, scratch, 'verify', { routes }, signal)

export async function runBranchReviewer(
  ctx: Context, request: BranchReviewRequest, primary: PoolModel, defaultEffort: string,
  fallback: ReturnType<typeof createFallback>, workspace: WorldWorkspace, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor,
): Promise<void> {
  const { dir, signal } = request, world = worldOf(request)
  const context = join(dir, 'review.json')
  const pack = JSON.parse(await readFile(context, 'utf8')) as Preparation
  let submitted = false
  await runFreeReader(ctx, {
    ...request, workspace, world, context, title: request.sessionTitle, executor, tell: request.tell, retain: request.contact,
    prompt: pack.meaningful === false ? request.prompt + '\n' + effectPrompt : request.prompt,
    async finish(answer, toolSignal) {
      if (submitted) {
        if (!request.revise) return '本次结论已交。'
        return request.revise(answer.revise ?? [], answer.insist ?? [], toolSignal)
      }
      const reachable = new Set(pack.old?.filter(({ current }) => typeof current !== 'string' &&
        ('route' in current || current.transient)).map(row => row.id))
      const verdict = await readerVerdict(answer, {
          attempt: request.attempt ?? 1, recheck: !!request.history?.length, previous: previousIssues(request),
          main: pack.proof?.map(row => row.mainId), reachable,
          requireEffectEvidence: pack.meaningful === false,
          verify: routes => verifyRoutes(ctx, world, join(dir, 'scratch'), routes, toolSignal),
      })
      await writeFile(join(dir, 'verdict.json'), JSON.stringify(verdict, null, 2), { signal: toolSignal })
      saveReaderNotes(ctx, request.notes, answer.notes)
      submitted = true
      return '已提交验收结论。'
    },
  }, defaultEffort, turn => fallback.call(primary, turn, signal))
}

export async function runBranchArbiter(
  ctx: Context, request: BranchReviewRequest, model: PoolModel, workspace: WorldWorkspace, executor?: import('@deepseek-ai/dsh-tools').ToolExecutor,
): Promise<void> {
  const world = request.worldDir ?? join(dirname(request.dir), 'world')
  const scratch = join(request.dir, 'scratch')
  const context = join(dirname(request.dir), 'review.json')
  const pack = await readFile(context, 'utf8').then(text => JSON.parse(text) as Preparation).catch(() => ({} as Preparation))
  await runFreeReader(ctx, {
    ...request, workspace, world, context, title: request.memberDispute ? '成员争执裁定' : '支线裁定', executor,
    async finish({ text, ruling, resolved = [], hard = [], precedent }, signal) {
      if (!['pass', 'trim', 'hard'].includes(ruling ?? '') || !text.trim()) return '请填写 ruling 和裁定理由。'
      const record: unknown = precedent ? JSON.parse(precedent) : undefined
      if (request.precedentRequired && !validPrecedent(record)) return '请用 precedent 提交争议、判法和理由。'
      const resolvedEvidence = parseResolutions(resolved)
      const reports = parseHard(hard)
      const checked = reports.length ? await verifyRoutes(ctx, world, scratch, reports.map(({ route, action }) => ({ route, action })), signal) : []
      const issues = reports.map((report, index): BranchIssue => {
        const result = checked[index]!
        if ('error' in result) throw new Error(`裁定路线不能重放：${result.error}`)
        const required = atMain(result, pack.proof?.map(row => row.mainId))
        return { id: report.id ?? `r${request.attempt ?? 1}-judge-${index + 1}`, kind: 'hard', required, text: report.text.trim(),
          route: result.route, action: report.action, expected: report.expected, observed: report.observed, replayFault: result.fault,
          sceneId: result.id, siteId: result.beforeSite ?? result.siteId, stateId: result.stateId, verifiedText: result.text,
          blockId: report.blockId, ...(!required && { pending: true as const }) }
      })
      const pass = ruling !== 'hard' || (!!issues.length && !issues.some(isRequired))
      const verdict: BranchVerdict = {
        pass, walkable: pass, complete: pass, rich: pass, notes: text,
        ...(validPrecedent(record) && { precedent: record }),
        ruling: pass ? ruling === 'trim' ? 'trim' : 'pass' : 'hard', resolved: Object.keys(resolvedEvidence), resolvedEvidence,
        issues: !pass && !issues.length ? undefined : issues,
      }
      await writeFile(join(request.dir, 'verdict.json'), JSON.stringify(verdict, null, 2), { signal })
      return '已记录裁定。'
    },
  }, 'high', turn => turn(model))
}
