/*
 * 提供队伍控制、检查、整体试玩和模型配置的接口。
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { OWNER } from '../team/index.ts'
import { BRANCH_DESTINATIONS } from '../team/prompts.ts'
import type { MountedTeam } from './team_host.ts'

type RouteHandler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
export interface WebServerLike { register(route: { kind: 'prefix'; path: string; handler: RouteHandler }): () => void }

function writeJson(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  response.end(JSON.stringify(value))
}

async function body(request: IncomingMessage, limit = 64 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    size += Buffer.byteLength(chunk)
    if (size > limit) throw new Error('Request body is too large')
    chunks.push(Buffer.from(chunk))
  }
  if (size === 0) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown> } catch { throw new Error('Request body is not JSON') }
}

/** Mounts the panel's transport under /gamebot/api in dsh's own web server. */
export function registerHttp(server: WebServerLike, authorize: (request: IncomingMessage) => number | undefined, mounted: MountedTeam): () => void {
  return server.register({ kind: 'prefix', path: '/gamebot', handler: async (request, response) => {
    const rejection = authorize(request)
    if (rejection !== undefined) { writeJson(response, rejection, { error: 'Authentication required' }); return }
    const url = new URL(request.url ?? '/', 'http://localhost')
    const prefix = '/gamebot/api/team/'
    if (!url.pathname.startsWith(prefix)) { writeJson(response, 404, { error: 'Not found' }); return }
    try {
      const route = url.pathname.slice(prefix.length).replace(/\/$/, '')
      const method = request.method ?? 'GET'
      const { team } = mounted
      const teamState = async () => {
        const { models } = await mounted.readModels()
        return { ...team.status(), settings: { teamDir: team.options.dir, agentPool: models, roles: mounted.roleModels.read() } }
      }
      if (method === 'GET' && route === 'state') writeJson(response, 200, await teamState())
      else if (method === 'GET' && route === 'models') writeJson(response, 200, await mounted.readModels())
      else if (method === 'POST' && route === 'models') writeJson(response, 200, await mounted.writeModels(await body(request)))
      else if (method === 'POST' && route === 'role-models') writeJson(response, 200, await mounted.roleModels.replace(await body(request)))
      else if (method === 'GET' && route === 'model-options') {
        const provider = url.searchParams.get('provider')?.trim() ?? ''
        const model = url.searchParams.get('model')?.trim() ?? ''
        writeJson(response, 200, await mounted.modelOptions(provider, model))
      }
      else if (method === 'GET' && route === 'look') writeJson(response, 200, { text: await team.look(OWNER, url.searchParams.get('agent') ?? '') })
      else if (method === 'POST' && route === 'start') {
        if (team.reviewingWhilePaused) { writeJson(response, 409, { error: '请等单条支线验收结束再启动生成。' }); return }
        void team.start(); writeJson(response, 200, await teamState())
      }
      else if (method === 'POST' && route === 'stop') { team.stop('手动停止'); writeJson(response, 200, await teamState()) }
      else if (method === 'POST' && route === 'branch/review-paused') {
        const input = await body(request)
        const field = (key: string) => typeof input[key] === 'string' ? input[key] : ''
        const id = field('branchId').trim()
        const author = field('author').trim()
        const destination = BRANCH_DESTINATIONS.find(value => value === input.destination)
        if (author && !destination) { writeJson(response, 400, { error: '支线去向无效。' }); return }
        const result = team.reviewBranchWhilePaused(id, author && destination ? { author, submission: {
          title: field('title'), startId: field('startId'), proofId: field('proofId'), blockId: field('blockId'),
          entry: field('entry'), destination, impact: field('impact'), involves: field('involves'),
          length: field('length'), route: field('route'), pacing: field('pacing'), aftermath: field('aftermath'),
        } } : undefined)
        writeJson(response, result.accepted ? 202 : 409, result)
      }
      else if (method === 'POST' && route === 'review/abort') {
        const accepted = team.abortReview()
        writeJson(response, accepted ? 202 : 409, { ...await teamState(), accepted, ...(!accepted && { error: '目前没有可以中止的审查' }) })
      }
      else if (method === 'POST' && route === 'tell') {
        const input = await body(request)
        writeJson(response, 200, { result: team.tell(OWNER, String(input.to ?? ''), String(input.text ?? '')) })
      }
      else writeJson(response, 404, { error: 'Route not found' })
    } catch (error) { writeJson(response, 400, { error: error instanceof Error ? error.message : String(error) }) }
  } })
}
