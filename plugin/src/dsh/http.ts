import { existsSync, readdirSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import type { Scheduler } from '../core/scheduler.ts'
import { OWNER } from '../team/index.ts'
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
export function registerHttp(server: WebServerLike, scheduler: Scheduler, authorize: (request: IncomingMessage) => number | undefined, settings: Record<string, unknown>, mounted?: MountedTeam): () => void {
  return server.register({ kind: 'prefix', path: '/gamebot', handler: async (request, response) => {
    const rejection = authorize(request)
    if (rejection !== undefined) { writeJson(response, rejection, { error: 'Authentication required' }); return }
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/gamebot/api/')) { writeJson(response, 404, { error: 'Not found' }); return }
    try {
      const path = url.pathname.slice('/gamebot/api/'.length).replace(/\/$/, '')
      const method = request.method ?? 'GET'
      if (path.startsWith('team/')) {
        if (!mounted) { writeJson(response, 404, { error: 'The team is not mounted: the plugin runs in pipeline mode' }); return }
        const { team } = mounted
        const teamState = async () => {
          const { models } = await mounted.readModels()
          return { ...team.status(), settings: { ...settings, teamDir: team.options.dir, agentPool: models } }
        }
        const route = path.slice('team/'.length)
        if (method === 'GET' && route === 'state') writeJson(response, 200, await teamState())
        else if (method === 'GET' && route === 'models') writeJson(response, 200, await mounted.readModels())
        else if (method === 'POST' && route === 'models') writeJson(response, 200, await mounted.writeModels(await body(request)))
        else if (method === 'GET' && route === 'look') writeJson(response, 200, { text: await team.look(OWNER, url.searchParams.get('agent') ?? '') })
        else if (method === 'POST' && route === 'start') { void team.start(); writeJson(response, 200, await teamState()) }
        else if (method === 'POST' && route === 'stop') { team.stop('手动停止'); writeJson(response, 200, await teamState()) }
        else if (method === 'POST' && route === 'check') {
          if (team.status().phase !== 'generating') writeJson(response, 409, { error: '审查期间不跑检查' })
          else { void team.checkNow(); writeJson(response, 202, await teamState()) }
        }
        else if (method === 'POST' && route === 'review') {
          const accepted = team.requestReview()
          writeJson(response, accepted ? 202 : 409, { ...await teamState(), accepted, ...(!accepted && { error: '目前不能开始审查' }) })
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
        return
      }
      if (method === 'GET' && path === 'state') writeJson(response, 200, { ...scheduler.status(), settings })
      else if (method === 'GET' && path === 'grammar') writeJson(response, 200, scheduler.repo.loadGrammar())
      else if (method === 'GET' && path === 'batch') {
        const dir = scheduler.repo.batchDir(Number(url.searchParams.get('n') ?? scheduler.status().lastBatch))
        const read = (name: string): unknown => scheduler.repo.readJson<unknown>(join(dir, name), null)
        const folder = (name: string): unknown[] => existsSync(join(dir, name)) ? readdirSync(join(dir, name)).map(file => read(join(name, file))) : []
        writeJson(response, 200, {
          metrics: read('metrics.json'), gaps: read('gaps.json'), rulings: read('rulings.json'), patches: folder('patches'), maintenance: read('maintenance.json'),
          ruleQuestions: read('rule_questions.json'), rulePatches: folder('rule_patches'),
        })
      }
      else if (method === 'GET' && path === 'rules') writeJson(response, 200, { rules: scheduler.repo.loadRules(), questions: scheduler.repo.loadRuleCases() })
      else if (method === 'POST' && path === 'start') {
        const input = await body(request)
        const batches = typeof input.batches === 'number' && input.batches >= 0 ? Math.floor(input.batches) : undefined
        writeJson(response, 200, { started: scheduler.start(batches), ...scheduler.status() })
      }
      else if (method === 'POST' && path === 'stop') {
        scheduler.stop((await body(request)).now === true)
        writeJson(response, 200, scheduler.status())
      }
      else if (method === 'POST' && path === 'switches') {
        const input = await body(request)
        scheduler.setSwitches({ ...(typeof input.growGrammar === 'boolean' ? { growGrammar: input.growGrammar } : {}), ...(typeof input.growRules === 'boolean' ? { growRules: input.growRules } : {}) })
        writeJson(response, 200, scheduler.status())
      }
      else writeJson(response, 404, { error: 'Route not found' })
    } catch (error) { writeJson(response, 400, { error: error instanceof Error ? error.message : String(error) }) }
  } })
}
