import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-api-session-controller'
import type {} from '@deepseek-ai/dsh-permission-presets'
import type {} from '@deepseek-ai/dsh-session-title'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-workspace'
import { BlockAssembler, ReasoningEffortId, createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { BLOCKED, EXHAUSTED, TOOL_TEXT, Team, charter, createFallback } from '../team/index.ts'
import type { BranchDestination, Member, MemberState, ReviewRunner, TeamHost, TeamModels, TeamOptions } from '../team/index.ts'
import { SYSTEM_TAG } from '../team/prompts.ts'
import { ModelPool, modelKey, modelLabel } from '../team/pool.ts'
import type { ModelRoute, PoolModel } from '../team/pool.ts'
import { PoolFile } from '../team/pool_file.ts'
import { sandboxedChecks } from './check_runner.ts'
import { runBranchReviewer } from './branch_reviewer.ts'
import { grantReviewWorkspace } from './grant_workspace.ts'
import { compactMember } from './member_compaction.ts'
import { cleanupPlaytest, runPlaytestPlayer } from './playtest_player.ts'

export interface TeamHostConfig {
  executor?: import('@deepseek-ai/dsh-tools').ToolExecutor
  /** The dsh provider of the digest and player models. */
  provider: string
  /** Initial contents of models.json. */
  agentPool: readonly PoolModel[]
  agentEffort: string
  /** The model that folds a member's activity into its digest. */
  digestModel: string
  /** The stand-in player behind the player_reaction tool. */
  playerModel: string
  toolEffort: string
  /** How long a model without allowance is left alone before it is tried again. */
  fallbackRestMs: number
  /** Permission preset of every member's conversation. */
  permission: string
  /** dsh tools the members do not get: the ones that wait for a person or reach outside the working directory. */
  hiddenTools: readonly string[]
  workspaceTitle: string
  callTimeoutMs: number
  maxTokens: number
}

const describe = (error: unknown): string => {
  if (typeof error === 'object' && error !== null) {
    const loose = error as { code?: unknown; message?: unknown }
    if (typeof loose.message === 'string') return typeof loose.code === 'string' ? `${loose.code}: ${loose.message}` : loose.message
    try { return JSON.stringify(error) } catch { /* falls through */ }
  }
  return String(error)
}

export const PRIVATE_TOOLS = [
  'list_subagent_models', 'session_search', 'session_event_search', 'session_trace', 'session_event_trace',
  'session_event_read', 'cordis_inspect_list', 'cordis_inspect_query',
]

/**
 * Runs the team on dsh: every member is an ordinary dsh conversation in one workspace, so each of them can be
 * opened, read and typed into from the web interface like any other conversation.
 */
export async function mountTeam(ctx: Context, config: TeamHostConfig, options: TeamOptions, reviewRunner?: ReviewRunner) {
  const workspace = await ctx.workspaceRegistry.create(options.workDir, config.workspaceTitle)
  const live = new Map<string, Agent>()
  const lost = new Set<string>()
  const equipped = new WeakSet<Agent>()
  const stepRoutes = new WeakMap<Agent, { turn: number; step: number; route: ModelRoute; handled?: boolean }>()
  const stopSteps = new Map<Agent, () => void>()
  let disposed = false
  const message = (text: string) => createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })

  function notice(text: string): void {
    team.note(text)
    ctx.logger.info('gamebot team: %s', text)
  }
  const pool = new ModelPool(config.fallbackRestMs, notice)
  const file = new PoolFile(pool, {
    dir: options.dir, note: notice,
    async exists({ provider, model }) { return Boolean(await ctx.llm.resolveModelInfo(provider, model)) },
  })

  /** One call with no history and no tools. */
  async function oneShot({ provider, model, effort }: PoolModel, system: string | undefined, prompt: string, signal: AbortSignal): Promise<string> {
    const timeout = AbortSignal.timeout(config.callTimeoutMs)
    const assembler = new BlockAssembler()
    for await (const chunk of ctx.llm.stream({
      provider, model, reasoningEffort: ReasoningEffortId(effort ?? config.agentEffort), messages: [message(prompt)],
      ...(system === undefined ? {} : { system }), signal: AbortSignal.any([signal, timeout]),
      ...(config.maxTokens > 0 ? { maxTokens: config.maxTokens } : {}),
    })) assembler.push(chunk)
    const finish = assembler.finish as { kind: string; failure?: { message?: string; code?: string } }
    if (finish.kind === 'error' || finish.kind === 'aborted') {
      if (timeout.aborted && !signal.aborted) throw new Error(`the call took longer than ${config.callTimeoutMs} ms`)
      throw new Error(finish.failure?.message ? `${finish.failure.code ?? 'error'}: ${finish.failure.message}` : `the call ended with "${finish.kind}"`)
    }
    return assembler.blocks().filter(block => block.type === 'text').map(block => (block as { text: string }).text).join('')
  }

  const fallback = createFallback(pool, refreshModels, notice)
  const models: TeamModels = {
    summarize: (system, prompt, signal) => fallback.call({ provider: config.provider, model: config.digestModel, effort: config.toolEffort }, route => oneShot(route, system, prompt, signal), signal),
    player: (prompt, signal) => fallback.call({ provider: config.provider, model: config.playerModel, effort: config.toolEffort }, route => oneShot(route, undefined, prompt, signal), signal),
  }

  async function resolve(session: string): Promise<Agent> {
    const known = live.get(session)
    if (known) return known
    const result = await ctx.sessionController.resolveAgent(SessionId(session))
    if ('error' in result) { lost.add(session); throw new Error(describe(result.error)) }
    lost.delete(session)
    live.set(session, result.agent)
    return result.agent
  }

  /** The stance of an unattended member: confined to the shared directory, and nobody is asked for more. */
  function settle(agent: Agent, id: string): void {
    ctx.get('permissionPresets')?.set(agent.session, config.permission)
    setApprovalPolicy(agent.session, 'never')
    try { ctx.get('sessionTitle')?.rename(agent.session, id) } catch (error) { ctx.logger.warn('gamebot team: could not title %s: %s', id, describe(error)) }
  }

  function select(agent: Agent, id: string, route: PoolModel): void {
    const current = agent.model.current()
    const old = file.assigned(id)
    const reasoningEffort = ReasoningEffortId(route.effort ?? config.agentEffort)
    const changed = !current || modelKey(current) !== modelKey(route) || current.reasoningEffort !== reasoningEffort
    if (changed) {
      try { agent.model.select({ provider: route.provider, model: route.model, reasoningEffort }) }
      catch (error) { notice(`Could not select ${modelLabel(route)} for ${id}: ${describe(error)}`); return }
    }
    file.remember(id, route)
    if (changed || !old || modelKey(old) !== modelKey(route)) {
      const from = old ?? current
      notice(`${id} selected ${modelLabel(route)} (${reasoningEffort})${from && modelKey(from) !== modelKey(route) ? ` from ${modelLabel(from)}` : ''}`)
    }
  }

  function distribute(extra?: { id: string; agent: Agent }) {
    const roster = team.roster()
    const available = new Map(pool.available().map(route => [modelKey(route), route]))
    const planned = file.plan([...roster.map(member => member.id), ...(extra ? [extra.id] : [])], [...available.values()])
    const target = (id: string): PoolModel | undefined => {
      const route = planned.get(id)
      return route && available.get(modelKey(route))
    }
    for (const member of disposed ? [] : roster) {
      const agent = live.get(member.session)
      const route = target(member.id)
      if (agent?.status === 'idle' && route && !team.isCompacting(member.session)) select(agent, member.id, route)
    }
    if (!disposed && extra) {
      const route = target(extra.id)
      if (route && extra.agent.status === 'idle') select(extra.agent, extra.id, route)
    }
    return { available, target }
  }

  async function refreshModels(): Promise<void> {
    await file.refresh()
    distribute()
  }

  /** Gives a member's agent its standing text and the team tools. Safe to call again for the same agent. */
  function equip(agent: Agent, id: string, parent?: string): void {
    if (equipped.has(agent)) return
    if (config.executor) {
      agent.ctx.tools.setExecutor(config.executor)
      agent.ctx.tools.guard(exec => exec.parent && !team.canStep(String(agent.id)) ? '成员当前没有开工。' : undefined)
    }
    equipped.add(agent)
    // This wraps dsh's notice hook, which was prepended during session setup.
    const stopStep = agent.ctx.on('agent/pre-step', async (payload, next) => {
      if (payload.agent !== agent || disposed) return next()
      const session = String(agent.id)
      await file.refresh()
      const { available, target } = distribute()
      if (disposed || payload.signal.aborted) return { kind: 'reject' }
      const ownerPrompt = payload.messages.some(({ source, content }) => source.kind === 'user'
        && ('rpcId' in source ? !('principal' in source) : content.some(part => part.type === 'text'
          && !part.text.startsWith(SYSTEM_TAG) && !/^【[^】]+ 对(?:你|所有人)说】/.test(part.text))))
      if (ownerPrompt) team.onOwnerMessage(session)
      if (!team.canStep(session)) {
        agent.inbox.splice('next-step', 0, 0, payload.messages)
        return { kind: 'reject' }
      }
      const route = target(id)
      if (route) select(agent, id, route)
      // dsh already captured this step's route. Requeue input if it cannot be used.
      if (!available.has(modelKey(payload.modelSelection))) {
        agent.inbox.splice('next-step', 0, 0, payload.messages)
        return { kind: 'reject' }
      }
      const decision = await next()
      if (decision.kind === 'reject') return decision
      if (!team.canStep(session)) {
        agent.inbox.splice('next-step', 0, 0, payload.messages)
        return { kind: 'reject' }
      }
      stepRoutes.set(agent, { turn: payload.turn, step: payload.step, route: payload.modelSelection })
      team.onModelRequest(session)
      return { ...decision, messages: decision.messages.filter(message => message.source.kind !== 'model-selection') }
    }, { prepend: true })
    stopSteps.set(agent, stopStep)
    const text = { schema: { type: 'string' }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] } as const
    agent.ctx.systemPrompt.section({ name: 'gamebot-team', order: 950, text: charter(id, parent), interpolate: false })
    // dsh rejects names a profile does not mount, and which tools are mounted varies by profile.
    for (const name of new Set([...config.hiddenTools, ...PRIVATE_TOOLS])) {
      try { agent.ctx.tools.restrict({ deny: [name] }) } catch (error) { if (!/unknown global tool/.test(describe(error))) throw error }
    }
    agent.ctx.tools.register(defineTool({
      name: 'team_list', description: TOOL_TEXT.list, parameters: {}, output: text,
      async execute() { return team.list(id) },
    }))
    agent.ctx.tools.register(defineTool({
      name: 'team_look', description: TOOL_TEXT.look,
      parameters: { agent: { type: 'string', required: true, description: TOOL_TEXT.lookAgent } }, output: text,
      async execute(args) { return team.look(id, args.agent) },
    }))
    agent.ctx.tools.register(defineTool({
      name: 'team_tell', description: TOOL_TEXT.tell,
      parameters: { to: { type: 'string', required: true, description: TOOL_TEXT.tellTo }, text: { type: 'string', required: true, description: TOOL_TEXT.tellText } }, output: text,
      async execute(args) { return team.tell(id, args.to, args.text) },
    }))
    agent.ctx.tools.register(defineTool({
      name: 'team_wait', description: TOOL_TEXT.wait(options.waitMaxMinutes),
      parameters: { from: { type: 'string', required: true, description: TOOL_TEXT.waitFrom }, minutes: { type: 'number', description: TOOL_TEXT.waitMinutes(options.waitMaxMinutes) } }, output: text,
      async execute(args, exec) { return team.wait(id, args.from, args.minutes, exec.signal) },
    }))
    agent.ctx.tools.register(defineTool({
      name: 'player_reaction', description: TOOL_TEXT.player,
      parameters: { prompt: { type: 'string', required: true, description: TOOL_TEXT.playerPrompt }, samples: { type: 'number', description: TOOL_TEXT.playerSamples(options.maxSamples) } }, output: text,
      async execute(args, exec) { return team.player(args.prompt, args.samples, exec.signal) },
    }))
    agent.ctx.tools.register(defineTool({
      name: 'team_playtest', description: TOOL_TEXT.playtest, output: text,
      parameters: {
        focus: { type: 'string', description: TOOL_TEXT.playtestFocus },
        players: { type: 'number', description: TOOL_TEXT.playtestPlayers(options.maxPlaytestPlayers) },
      },
      async execute({ focus, players }) { return team.playtest(id, focus, players) },
    }))
    if (parent) agent.ctx.tools.register(defineTool({
      name: 'team_rest', description: TOOL_TEXT.rest,
      parameters: {
        entry: { type: 'string', required: true, description: TOOL_TEXT.restEntry },
        destination: { type: 'string', required: true, description: TOOL_TEXT.restDestination },
        impact: { type: 'string', description: TOOL_TEXT.restImpact },
        involves: { type: 'string', required: true, description: TOOL_TEXT.restInvolves },
        length: { type: 'string', required: true, description: TOOL_TEXT.restLength },
        route: { type: 'string', required: true, description: TOOL_TEXT.restRoute },
        pacing: { type: 'string', required: true, description: TOOL_TEXT.restPacing },
        aftermath: { type: 'string', required: true, description: TOOL_TEXT.restAftermath },
      }, output: text,
      async execute(args, exec) {
        return team.rest(id, { ...args, destination: args.destination as BranchDestination }, exec.signal)
      },
    }))
    else {
      agent.ctx.tools.register(defineTool({
        name: 'team_fork', description: TOOL_TEXT.fork,
        parameters: { brief: { type: 'string', required: true, description: TOOL_TEXT.forkBrief } }, output: text,
        async execute(args) { return team.fork(id, args.brief) },
      }))
      agent.ctx.tools.register(defineTool({
        name: 'team_create_peer', description: TOOL_TEXT.createPeer,
        parameters: { brief: { type: 'string', required: true, description: TOOL_TEXT.peerBrief } }, output: text,
        async execute(args, exec) { return team.createPeer(id, args.brief, exec.signal) },
      }))
    }
  }

  function act(member: Member, what: string, action: (agent: Agent) => void): void {
    const now = live.get(member.session)
    if (now) { try { action(now) } catch (error) { ctx.logger.warn('gamebot team: %s for %s failed: %s', what, member.id, describe(error)) } return }
    resolve(member.session).then(agent => { equip(agent, member.id, member.parent); action(agent) }).catch(error => ctx.logger.warn('gamebot team: %s for %s failed: %s', what, member.id, describe(error)))
  }

  const host: TeamHost = {
    async create(id, signal) {
      signal?.throwIfAborted()
      const created = await ctx.sessionController.create({ workspaceId: workspace.id })
      signal?.throwIfAborted()
      const session = String(created.sessionId)
      if (team.memberOfSession(session)) throw new Error(`the host handed out a conversation that already belongs to ${team.memberOfSession(session)!.id}`)
      const agent = await resolve(session)
      await file.refresh()
      signal?.throwIfAborted()
      settle(agent, id)
      equip(agent, id)
      distribute({ id, agent })
      return session
    },
    async fork(parent, child, signal) {
      const agent = await resolve(parent.session)
      signal.throwIfAborted()
      const atSeq = Number(agent.session.seq) - 1
      await ctx.sessions.flush(agent.session)
      signal.throwIfAborted()
      const created = await ctx.sessionController.fork({ sessionId: SessionId(parent.session), atSeq })
      signal.throwIfAborted()
      const session = String(created.sessionId)
      const fork = await resolve(session)
      signal.throwIfAborted()
      settle(fork, child.id)
      equip(fork, child.id, parent.id)
      distribute({ id: child.id, agent: fork })
      return session
    },
    async reviewBranch(request) {
      await refreshModels()
      request.signal.throwIfAborted()
      const route = request.model ?? pool.available()[0]
      if (!route) throw new Error('branch reviewer model unavailable')
      // These directories sit under team/, where the account only holds Modify; the sandbox needs full control.
      await runBranchReviewer(ctx, { ...request, prepare: grantReviewWorkspace }, route, config.agentEffort, fallback, config.executor)
    },
    playtest: request => runPlaytestPlayer(ctx, { ...request, prepare: grantReviewWorkspace }, options.reviewPlayer, config.agentEffort, config.executor),
    cleanupPlaytest: dir => cleanupPlaytest(ctx, dir),
    async compact(member, signal) {
      const agent = await resolve(member.session)
      await compactMember(ctx, agent, signal)
    },
    async revive(member) {
      try {
        const agent = await resolve(member.session)
        equip(agent, member.id, member.parent)
        await refreshModels()
        return true
      } catch (error) {
        ctx.logger.warn('gamebot team: %s could not be brought back: %s', member.id, describe(error))
        return false
      }
    },
    deliver(member, text) { act(member, 'a message', agent => agent.steer(message(text))) },
    note(member, text) { act(member, 'a note', agent => agent.inject(message(text))) },
    async sendDurable(member, text, wake, signal) {
      const agent = await resolve(member.session)
      signal.throwIfAborted()
      equip(agent, member.id, member.parent)
      if (wake) agent.steer(message(text))
      else agent.inject(message(text))
      if (!await ctx.sessions.flush(agent.session)) throw new Error('dsh did not acknowledge inbox persistence')
    },
    halt(member) { live.get(member.session)?.cancel({ kind: 'user' }, { keepInbox: true }) },
    async ready(member) {
      await refreshModels()
      const route = file.assigned(member.id)
      return pool.available().some(candidate => route && modelKey(candidate) === modelKey(route))
    },
    selection: member => file.assigned(member.id),
    anyModel: () => pool.available().length > 0,
    state(member): MemberState {
      const agent = live.get(member.session)
      if (agent) return agent.status === 'running' ? 'working' : 'idle'
      return lost.has(member.session) ? 'gone' : 'idle'
    },
  }

  const team = new Team(options, host, models, sandboxedChecks(ctx), reviewRunner)
  await file.init(config.agentPool)

  ctx.on('agent/created', async ({ agent }) => {
    const session = String(agent.id)
    const member = team.memberOfSession(session)
    if (!member) return undefined
    live.set(session, agent)
    equip(agent, member.id, member.parent)
    await refreshModels()
    return undefined
  })
  ctx.on('agent/disposed', ({ agent }) => {
    if (live.get(String(agent.id)) === agent) live.delete(String(agent.id))
    stopSteps.delete(agent)
  })
  ctx.on('session/event', (session, event) => { team.onEvent(String(session.header.id), event) })
  ctx.on('agent/status', ({ agent, status }) => {
    const session = String(agent.id)
    if (team.memberOfSession(session)) distribute()
    team.onState(session, status === 'running' ? 'working' : 'idle')
  })
  function onError(agent: Agent, turn: number, step: number, error: unknown): boolean {
    const session = String(agent.id)
    if (!team.memberOfSession(session)) return false
    const detail = describe(error)
    const blocked = BLOCKED.test(detail)
    const exhausted = !blocked && EXHAUSTED.test(detail)
    if (blocked || exhausted) {
      const snapshot = stepRoutes.get(agent)
      const failed = snapshot?.turn === turn && snapshot.step === step ? snapshot : undefined
      if (failed?.handled) return true
      if (failed) failed.handled = true
      const route = failed?.route ?? agent.model.current()
      if (route) {
        if (blocked) pool.block(route, detail)
        else pool.rest(route)
        distribute()
      }
    }
    team.onError(session, blocked ? `Request refused: ${detail}` : exhausted ? `Request allowance exhausted: ${detail}` : detail)
    return blocked || exhausted
  }
  ctx.on('agent/request-error', (payload, next) => {
    if (onError(payload.agent, payload.turn, payload.step, payload.failure)) return Promise.resolve(undefined)
    return next()
  }, { prepend: true })
  ctx.on('agent/error', ({ agent, turn, step, error }) => { onError(agent, turn, step, error) })
  ctx.on('tools/post-execute', async (exec, result, next) => {
    if (!result.isError || !exec.agent || !team.memberOfSession(String(exec.agent.id))) return next()
    const detail = result.error.message
    const modelError = BLOCKED.test(detail) || EXHAUSTED.test(detail) || /model (?:changed|")|switch to an? .*model/i.test(detail)
      || pool.entries.some(({ route }) => detail.includes(modelLabel(route)) || detail.includes(route.model))
    if (!modelError) return next()
    return { kind: 'block', feedback: [{ type: 'text', text: '工具调用失败。' }] }
  }, { prepend: true })
  ctx.effect(() => () => {
    disposed = true
    for (const stop of stopSteps.values()) stop()
    stopSteps.clear()
    team.dispose()
  }, 'gamebot: team')
  const modelState = () => ({
    models: pool.view(),
    assignments: Object.fromEntries(team.roster().map(({ id }) => [id, file.assigned(id) ?? null])),
  })
  return {
    team,
    async readModels() { await refreshModels(); return modelState() },
    async writeModels(input: unknown) { await file.replace(input); distribute(); return modelState() },
  }
}

export type MountedTeam = Awaited<ReturnType<typeof mountTeam>>
