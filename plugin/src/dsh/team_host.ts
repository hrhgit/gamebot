/*
 * 管理成员会话、工具、渠道分配、消息与卸载，并转交验收环境故障。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent, AgentHandle } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-permission-presets'
import type {} from '@deepseek-ai/dsh-session-title'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-workspace'
import { BlockAssembler, createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId } from '@deepseek-ai/dsh-session'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { join } from 'node:path'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { abortable } from '../review/types.ts'
import { Team, charter, createFallback } from '../team/index.ts'
import type { Member, MemberState, ProductionAudit, ReviewRunner, TeamHost, TeamModels, TeamOptions } from '../team/index.ts'
import { SEED_DIR } from './review_kit.ts'
import { ModelPool, modelKey, modelLabel } from '../team/pool.ts'
import type { ModelRoute, PoolModel } from '../team/pool.ts'
import { PoolFile } from '../team/pool_file.ts'
import { classifyModelFailure } from '../team/model_failure.ts'
import { watchModelRecovery } from './model_recovery.ts'
import { MAINTAINER } from '../team/team.ts'
import { openRoleModels } from '../team/role_models.ts'
import { sandboxedChecks } from './check_runner.ts'
import { prepareBranchEntry, runBranchArbiter, runBranchReviewer, verifyRoutes } from './branch_reviewer.ts'
import { BranchReviewUnavailable, copyWorldSnapshot, validateBranchEvidence } from '../team/branch_review.ts'
import { grantReviewWorkspace } from './grant_workspace.ts'
import { checkReaderRunnerResult, probeReaderRunner, readerRunner } from './reader_runner.ts'
import { compactMember } from './member_compaction.ts'
import { equipMemberTools } from './member_tools.ts'
import { worldWorkspace } from './review_workspaces.ts'
import { runPlaytestPlayer } from './playtest_player.ts'
import { agentPresetOf, MEMBER_PRESET, movePreset, requireSessionPreset } from './session_preset.ts'
import { reasoning } from './reasoning.ts'
import { newSessionId, observedPreset, observeSession, ownedSessions } from './owned_sessions.ts'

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

function isMemberSession(header: Agent['session']['header'], id: SessionId): boolean {
  return header.id === id && header.origin !== 'subagent'
}

function isMissingSession(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'SESSION_QUERY_SESSION_NOT_FOUND'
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
  const workspace = await worldWorkspace(ctx, options.workDir, config.workspaceTitle)
  const sessions = ownedSessions(ctx, 'gamebot team', { orderedTeardown: true })
  const live = new Map<string, Agent>()
  const joining = new Set<string>()
  const resolving = new Map<string, Promise<Agent>>()
  const lost = new Set<string>()
  const halts = new Map<string, number>()
  const haltCount = (session: string) => halts.get(session) ?? 0
  const stepRoutes = new WeakMap<Agent, { turn: number; step: number; route: ModelRoute; handled?: boolean }>()
  const equipped = new Map<Agent, () => void>()
  const migrations = new WeakMap<Agent, Promise<void>>()
  let disposed = false
  const message = (text: string) => createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })

  function notice(text: string): void {
    team.note(text)
    ctx.logger.info('gamebot team: %s', text)
  }
  const pool = new ModelPool(config.fallbackRestMs, notice)
  const file = new PoolFile(pool, {
    dir: options.dir, note: notice,
    async exists(route) { return Boolean(await modelInfo(route)) },
  })
  async function modelInfo({ provider, model }: ModelRoute) {
    const deadline = AbortSignal.timeout(10_000)
    return abortable(ctx.llm.resolveModelInfo(provider, model, deadline), deadline)
  }
  const roleModels = openRoleModels(join(options.dir, 'role_models.json'), {
    reviewPlayer: { ...options.reviewPlayer, effort: options.reviewPlayer.effort ?? 'high' },
    reviewOrganizer: { ...options.reviewOrganizer, effort: options.reviewOrganizer.effort ?? 'high' },
    maintainer: options.maintainer ?? options.reviewOrganizer,
    branchReviewer: options.branchReviewer ? { ...options.branchReviewer, effort: options.branchReviewer.effort ?? config.agentEffort } : null,
    branchArbiter: { provider: 'magpie-responses', model: 'codex/gpt-6.2-sol', effort: 'high' },
    memberPlaytest: { ...options.reviewPlayer, effort: options.reviewPlayer.effort ?? config.agentEffort },
    digest: { provider: config.provider, model: config.digestModel, effort: config.toolEffort },
    playerReaction: { provider: config.provider, model: config.playerModel, effort: config.toolEffort },
  }, async route => (await modelInfo(route)).reasoning?.efforts.map(({ id }) => id) ?? [],
  text => ctx.logger.warn('gamebot team: %s', text))

  /** One call with no history and no tools. */
  async function oneShot({ provider, model, effort }: PoolModel, system: string | undefined, prompt: string, signal: AbortSignal): Promise<string> {
    const timeout = AbortSignal.timeout(config.callTimeoutMs)
    const assembler = new BlockAssembler()
    for await (const chunk of ctx.llm.stream({
      provider, model, ...reasoning(effort ?? config.agentEffort), messages: [message(prompt)],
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
    summarize: (system, prompt, signal) => fallback.call(roleModels.read().models.digest, route => oneShot(route, system, prompt, signal), signal),
    player: (prompt, signal) => fallback.call(roleModels.read().models.playerReaction, route => oneShot(route, undefined, prompt, signal), signal),
  }

  // Call under the session queue, so input cannot reach a handle being released.
  async function activate(session: string): Promise<Agent> {
    if (disposed) throw new Error('gamebot team is disposed')
    const known = live.get(session)
    if (known) return known
    const id = SessionId(session)
    try {
      const online = ctx.agents.get(id)
      const agent = online ?? (await sessions.resume(id, () => observeSession(ctx, id, observation => {
        if (!isMemberSession(observation.header, id)) {
          throw Object.assign(new Error('dsh: member session not found'), { code: 'SESSION_QUERY_SESSION_NOT_FOUND' })
        }
        return observedPreset(observation)
      }))).agent
      lost.delete(session)
      live.set(session, agent)
      return agent
    } catch (error) {
      if (isMissingSession(error)) lost.add(session)
      throw error
    }
  }

  function resolve(session: string): Promise<Agent> {
    const pending = resolving.get(session)
    if (pending) return pending
    const result = sessions.inOrder(session, () => activate(session)).finally(() => {
      if (resolving.get(session) === result) resolving.delete(session)
    })
    resolving.set(session, result)
    return result
  }

  /** The stance of an unattended member: confined to the shared directory, and nobody is asked for more. */
  function settle(agent: Agent, id: string): void {
    ctx.get('permissionPresets')?.set(agent.session, id === MAINTAINER ? 'workspace-write' : config.permission)
    setApprovalPolicy(agent.session, 'never')
    try { ctx.get('sessionTitle')?.rename(agent.session, id) } catch (error) { ctx.logger.warn('gamebot team: could not title %s: %s', id, describe(error)) }
  }

  function select(agent: Agent, id: string, route: PoolModel): void {
    const current = agent.model.current()
    const old = id === MAINTAINER ? current : file.assigned(id)
    const effort = reasoning(route.effort ?? config.agentEffort)
    const { reasoningEffort } = effort
    const changed = !current || modelKey(current) !== modelKey(route) || current.reasoningEffort !== reasoningEffort
    if (changed) {
      try { agent.model.select({ provider: route.provider, model: route.model, ...effort }) }
      catch (error) { notice(`Could not select ${modelLabel(route)} for ${id}: ${describe(error)}`); return }
    }
    if (id !== MAINTAINER) file.remember(id, route)
    if (changed || !old || modelKey(old) !== modelKey(route)) {
      const from = old ?? current
      notice(`${id} selected ${modelLabel(route)} (${reasoningEffort ?? 'default'})${from && modelKey(from) !== modelKey(route) ? ` from ${modelLabel(from)}` : ''}`)
    }
  }

  function distribute(extra?: { id: string; agent: Agent }) {
    const roster = team.roster()
    const available = new Map(pool.available().map(route => [modelKey(route), route]))
    const planned = file.plan([...roster.map(member => member.id), ...joining].filter(id => id !== MAINTAINER), [...available.values()])
    const target = (id: string): PoolModel | undefined => {
      if (id === MAINTAINER) return roleModels.read().models.maintainer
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
    return target
  }

  async function refreshModels(): Promise<void> {
    await file.refresh()
    distribute()
  }

  /** Gives a member's agent its standing text and the team tools. Safe to call again for the same agent. */
  function equip(agent: Agent, id: string): void {
    if (disposed || equipped.has(agent)) return
    // Everything installed on the agent is undone together, so a reloaded plugin can equip a live agent again.
    const undo: Array<() => void> = []
    const unequip = () => { for (const dispose of undo.splice(0).reverse()) dispose() }
    try { installOn(agent, id, undo) } catch (error) { unequip(); throw error }
    equipped.set(agent, unequip)
  }

  /**
   * Members created before the gamebot presets run on dsh's default preset. Such a member is moved onto
   * gamebot-member in place, keeping its conversation, at the first boundary where it is idle. The agent
   * is held as maintenance meanwhile, so no turn or compaction starts halfway; input that arrives waits.
   * A busy member, or a failed move, is tried again at a later boundary; until then the member keeps the
   * tools equip() installed on it. The returned promise never rejects.
   */
  function migrate(agent: Agent, id: string): Promise<void> {
    const known = migrations.get(agent)
    if (known) return known
    if (disposed || team.isCompacting(String(agent.id)) || agentPresetOf(ctx, agent) === MEMBER_PRESET) return Promise.resolve()
    let held: Promise<void>
    try {
      held = agent.runMaintenance(async () => {
        await movePreset(ctx, agent, MEMBER_PRESET)
        equipped.get(agent)?.()
        equipped.delete(agent)
        equip(agent, id)
        if (!await ctx.sessions.flush(agent.session)) throw new Error('dsh did not acknowledge the preset choice')
      })
    } catch {
      return Promise.resolve()
    }
    const moving = held.then(
      () => ctx.logger.info('gamebot team: moved %s onto the %s preset', id, MEMBER_PRESET),
      error => ctx.logger.warn('gamebot team: could not finish moving %s onto the %s preset: %s', id, MEMBER_PRESET, describe(error)),
    ).finally(() => migrations.delete(agent))
    migrations.set(agent, moving)
    return moving
  }

  function installOn(agent: Agent, id: string, undo: Array<() => void>): void {
    undo.push(equipMemberTools(ctx, agent, { id, team }))
    if (config.executor) {
      undo.push(agent.ctx.tools.setExecutor(config.executor))
      undo.push(agent.ctx.tools.guard(exec => exec.parent && !team.canStep(String(agent.id)) ? '成员当前没有开工。' : undefined))
    }
    // This wraps dsh's notice hook, which was prepended during session setup.
    undo.push(agent.ctx.on('agent/pre-step', async (payload, next) => {
      if (payload.agent !== agent) return next()
      const session = String(agent.id)
      await file.refresh()
      const target = distribute()
      if (disposed || payload.signal.aborted) return { kind: 'reject' }
      if (!team.canStep(session)) {
        agent.inbox.splice('next-step', 0, 0, payload.messages)
        return { kind: 'reject' }
      }
      const route = target(id)
      if (route) select(agent, id, route)
      // dsh already captured this step's route. Requeue input if the assignment differs.
      if (!route || modelKey(payload.modelSelection) !== modelKey(route)) {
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
    }, { prepend: true }))
    undo.push(agent.ctx.systemPrompt.section({ name: 'gamebot-team', order: 950, text: charter(id, options), interpolate: false }))
    // dsh rejects names a profile does not mount, and which tools are mounted varies by profile.
    for (const name of new Set([...config.hiddenTools, ...PRIVATE_TOOLS, ...(id === MAINTAINER ? ['team_wait'] : [])])) {
      try { undo.push(agent.ctx.tools.restrict({ deny: [name] })) } catch (error) { if (!/unknown global tool/.test(describe(error))) throw error }
    }
  }

  function detach(session: string, agent: Agent): void {
    if (live.get(session) === agent) live.delete(session)
    const undo = equipped.get(agent)
    equipped.delete(agent)
    undo?.()
  }

  async function releaseOwned(session: string, handle: AgentHandle, halt = false): Promise<void> {
    const { agent } = handle
    function ready() {
      // dsh journals inbox changes, but disposing a ready agent logs a clear of both queues.
      return agent.status === 'idle' && !agent.inbox.nextStep.length && !agent.inbox.nextTurn.length
    }
    try {
      if (halt) agent.cancel({ kind: 'user' }, { keepInbox: true })
      await migrations.get(agent)
      await abortable(agent.whenIdle(), AbortSignal.timeout(10_000))
      if (ready()) await sessions.flushAndDispose(session, handle, ready)
    } catch (error) {
      ctx.logger.warn('gamebot team: could not release %s: %s', session, describe(error))
    }
  }

  function send(member: Member, text: string, wake: boolean, signal?: AbortSignal): Promise<void> {
    const { session } = member
    const admittedAt = haltCount(session)
    return sessions.inOrder(session, async () => {
      signal?.throwIfAborted()
      const agent = await activate(session)
      equip(agent, member.id)
      await migrate(agent, member.id)
      signal?.throwIfAborted()
      if (team.holdDelivery(member.id, text)) return
      // A halt during activation or migration keeps the input without starting a turn.
      if (wake && !disposed && haltCount(session) === admittedAt) agent.steer(message(text))
      else agent.inject(message(text))
      if (signal && !await ctx.sessions.flush(agent.session)) throw new Error('dsh did not acknowledge inbox persistence')
    })
  }

  function act(member: Member, text: string, wake: boolean): void {
    void send(member, text, wake).catch(error =>
      ctx.logger.warn('gamebot team: %s for %s failed: %s', wake ? 'a message' : 'a note', member.id, describe(error)))
  }

  function takeOn(handle: AgentHandle, id: string): string {
    const { agent } = handle
    const session = String(agent.id)
    settle(agent, id)
    equip(agent, id)
    // Count members selected by concurrent creates while their callers adopt them into the roster.
    joining.add(id)
    setImmediate(() => joining.delete(id)).unref()
    distribute({ id, agent })
    live.set(session, agent)
    return session
  }

  async function discard(session: string, handle: AgentHandle): Promise<void> {
    try { detach(session, handle.agent) }
    finally {
      await sessions.archive(session)
      await sessions.flushAndDispose(session, handle)
    }
  }

  const runner = readerRunner(ctx)
  const probe = probeReaderRunner(ctx, options.workDir)
  const audit: NonNullable<TeamHost['productionAudit']> = async (branches, signal, mode = 'inventory') => {
    const parent = await realpath(options.dir)
    const world = await realpath(options.workDir)
    const scratch = await mkdtemp(join(parent, 'production-audit-'))
    const script = join(SEED_DIR, 'checks/base.mjs')
    const input = join(scratch, 'branches.json')
    try {
      await writeFile(input, JSON.stringify({ mode, branches }), { signal })
      await grantReviewWorkspace(scratch, signal)
      const run = sandboxedChecks(ctx, ['--permission', `--allow-fs-read=${world}`, `--allow-fs-read=${SEED_DIR}`,
        `--allow-fs-read=${script}`, `--allow-fs-read=${input}`], { workspaceRoot: scratch, outputLimit: 1024 * 1024 })
      const result = await run([script, '--world', world, '--production-input', input], scratch, mode === 'inventory' ? 8_000 : 30_000, signal, false)
      if (mode === 'replay') checkReaderRunnerResult(result)
      if (result.code !== 0 || result.truncated || result.timedOut) throw new Error(result.stderr.trim() || '产出检查未完成')
      return JSON.parse(result.stdout) as ProductionAudit
    } finally {
      if (await realpath(scratch) === scratch) await rm(scratch, { recursive: true, force: true })
    }
  }
  const host: TeamHost = {
    readerFailureSignal: () => runner.signal,
    productionAudit: (branches, signal, mode) => mode === 'replay' ?
      runner.run(signal, probe, () => audit(branches, signal, mode)) : audit(branches, signal, mode),
    async create(id, signal) {
      signal?.throwIfAborted()
      const agentPreset = await requireSessionPreset(ctx, MEMBER_PRESET)
      if (disposed) throw new Error('gamebot team is disposed')
      return sessions.create(workspace, { sessionId: newSessionId(), meta: { agentPreset } }, signal, async handle => {
        signal?.throwIfAborted()
        await file.refresh()
        signal?.throwIfAborted()
        if (disposed) throw new Error('gamebot team is disposed')
        return takeOn(handle, id)
      }, discard)
    },
    async reviewBranch(request) {
      await runner.run(request.signal, probe, async () => {
        // Host evidence checks use their own scratch sandbox.
        const unavailable = (error: unknown): never => {
          throw new BranchReviewUnavailable(error instanceof Error ? error.message : String(error), { cause: error })
        }
        const prepared = { ...request, prepare: (dir: string, signal: AbortSignal) =>
          grantReviewWorkspace(dir, signal).catch(unavailable) }
        if (!await prepareBranchEntry(ctx, prepared)) return
        await refreshModels().catch(unavailable)
        request.signal.throwIfAborted()
        const route = roleModels.read().models.branchReviewer ?? pool.available()[0]
        if (!route) throw new BranchReviewUnavailable('branch reviewer model unavailable')
        await runBranchReviewer(ctx, { ...request, structure: prepared.structure }, route, config.agentEffort, fallback, workspace, config.executor).catch(unavailable)
      })
    },
    validateBranchEvidence: (author, submission) => validateBranchEvidence(options.workDir, author, submission),
    async recheckDiscussionRoute(route, signal, issue) {
      const parent = join(options.dir, 'branch-reviews')
      await mkdir(parent, { recursive: true })
      const root = await mkdtemp(join(parent, 'discussion-'))
      try {
        await copyWorldSnapshot(root, options.workDir, options.dir, signal)
        const scratch = join(root, 'scratch')
        await mkdir(scratch)
        await grantReviewWorkspace(scratch, signal)
        const [checked] = await verifyRoutes(ctx, join(root, 'world'), scratch, [{ route, action: issue?.action }], signal)
        return !checked || ('route' in checked ? !issue?.replayFault || !!checked.fault : checked.transient === true)
      } finally { await rm(root, { recursive: true, force: true }) }
    },
    async arbitrateBranch(request) {
      await refreshModels()
      const primary = roleModels.read().models.branchArbiter
      const route = request.alternate ? pool.available().find(row => modelKey(row) !== modelKey(primary)) : primary
      if (!route || !await modelInfo(route)) throw new Error('branch arbitration model unavailable')
      request.signal.throwIfAborted()
      await runner.run(request.signal, probe, () => runBranchArbiter(ctx, request, route, workspace, config.executor))
    },
    playtest: request => runner.run(request.signal, probe, () => runPlaytestPlayer(ctx, { ...request, prepare: grantReviewWorkspace },
      roleModels.read().models.memberPlaytest, config.agentEffort, workspace, config.executor)),
    async compact(member, signal) {
      const agent = await resolve(member.session)
      // Compaction looks up the service of the member's current preset, so a move in progress finishes first.
      await migrations.get(agent)
      signal.throwIfAborted()
      await compactMember(ctx, agent, signal)
    },
    async revive(member) {
      try {
        await sessions.inOrder(member.session, async () => {
          const agent = await activate(member.session)
          equip(agent, member.id)
          await migrate(agent, member.id)
        })
        await refreshModels()
        return true
      } catch (error) {
        if (isMissingSession(error)) return false
        throw error
      }
    },
    deliver(member, text) { act(member, text, true) },
    note(member, text) { act(member, text, false) },
    sendDurable: send,
    halt(member) {
      const { session } = member
      halts.set(session, haltCount(session) + 1)
      const agent = live.get(session) ?? ctx.agents.get(SessionId(session))
      agent?.cancel({ kind: 'user' }, { keepInbox: true })
    },
    release(member) {
      const session = member.session
      resolving.delete(session)
      return sessions.inOrder(session, async () => {
        const handle = sessions.get(session)
        if (handle) await releaseOwned(session, handle)
      })
    },
    async ready(member) {
      await file.refresh()
      return Boolean(distribute()(member.id))
    },
    selection: member => member.id === MAINTAINER ? roleModels.read().models.maintainer : file.assigned(member.id),
    anyModel: () => pool.view().some(({ status }) => status === 'available' || status === 'resting' || status === 'recovering'),
    online: member => live.has(member.session) || Boolean(ctx.agents.get(SessionId(member.session))),
    sessionExists(member) {
      const id = SessionId(member.session)
      return sessions.inOrder(member.session, async () => {
        if (live.has(member.session) || ctx.agents.get(id)) return true
        try { return await observeSession(ctx, id, ({ header }) => isMemberSession(header, id)) }
        catch (error) {
          if (isMissingSession(error)) return false
          throw error
        }
      })
    },
    state(member): MemberState {
      const agent = live.get(member.session)
      if (agent) return agent.status === 'running' ? 'working' : 'idle'
      return lost.has(member.session) ? 'gone' : 'idle'
    },
  }

  const team = new Team(options, host, models, sandboxedChecks(ctx), reviewRunner)
  await file.init(config.agentPool)
  watchModelRecovery(ctx, pool, config.agentEffort)

  ctx.on('agent/created', async ({ agent }) => {
    const session = String(agent.id)
    const member = team.memberOfSession(session)
    if (!member || disposed) return undefined
    live.set(session, agent)
    equip(agent, member.id)
    await refreshModels()
    return undefined
  })
  ctx.on('agent/disposed', ({ agent }) => {
    detach(String(agent.id), agent)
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
    if (team.memberOfSession(session)?.id === MAINTAINER) {
      team.onError(session, detail)
      return false
    }
    const failure = classifyModelFailure(error)
    if (failure) {
      const snapshot = stepRoutes.get(agent)
      const failed = snapshot?.turn === turn && snapshot.step === step ? snapshot : undefined
      if (failed?.handled) return true
      if (failed) failed.handled = true
      const route = failed?.route ?? agent.model.current()
      if (route) {
        pool.recordFailure(route, failure, detail)
        distribute()
      }
    }
    const prefix = failure === 'blocked' ? 'Request refused: ' : failure === 'quota' ? 'Request allowance exhausted: '
      : failure === 'temporary' ? 'Gateway unavailable: ' : ''
    team.onError(session, prefix + detail)
    return failure !== undefined
  }
  ctx.on('agent/request-error', (payload, next) => {
    if (onError(payload.agent, payload.turn, payload.step, payload.failure)) return Promise.resolve(undefined)
    return next()
  }, { prepend: true })
  ctx.on('agent/error', ({ agent, turn, step, error }) => { onError(agent, turn, step, error) })
  const deferredToolReturns = new WeakMap<object, () => string>()
  ctx.on('tools/execute', (exec, next) => {
    const member = !exec.parent && exec.agent && team.memberOfSession(String(exec.agent.id))
    if (member) deferredToolReturns.set(exec, team.deferredToolMessages(member.id))
    return next()
  }, { prepend: true })
  ctx.on('tools/post-execute', async (exec, result, next) => {
    if (!exec.agent || !team.memberOfSession(String(exec.agent.id))) return next()
    const detail = result.isError ? result.error.message : ''
    const modelError = !!detail && (classifyModelFailure(detail) || /model (?:changed|")|switch to an? .*model/i.test(detail)
      || pool.entries.some(({ route }) => detail.includes(modelLabel(route)) || detail.includes(route.model)))
    const decision = modelError ? { kind: 'block' as const, feedback: [{ type: 'text' as const, text: '工具调用失败。' }] } : await next()
    const deferred = deferredToolReturns.get(exec)
    deferredToolReturns.delete(exec)
    if (!deferred || exec.signal.aborted || 'value' in decision) return decision
    const text = deferred()
    if (!text) return decision
    const block = { type: 'text' as const, text }
    return decision.kind === 'block' ? { ...decision, feedback: [...decision.feedback, block] } :
      { ...decision, content: [...decision.content ?? result.content, block] }
  }, { prepend: true })
  ctx.effect(() => async () => {
    disposed = true
    team.dispose()
    await sessions.drain((id, handle) => releaseOwned(id, handle, true))
    for (const unequip of equipped.values()) unequip()
    equipped.clear()
    live.clear()
  }, 'gamebot: team')
  const modelState = () => ({
    models: pool.view(),
    assignments: Object.fromEntries(team.roster().map(({ id }) => [id, file.assigned(id) ?? null])),
  })
  return {
    team,
    async readModels() { await refreshModels(); return modelState() },
    async writeModels(input: unknown) { await file.replace(input); distribute(); return modelState() },
    roleModels,
    async modelOptions(provider: string, model: string) {
      if (provider && model) return { efforts: (await modelInfo({ provider, model })).reasoning?.efforts ?? [] }
      if (provider) return { models: (await abortable(ctx.llm.listModels(provider), AbortSignal.timeout(10_000))).map(({ id, name }) => ({ id, name })) }
      return { providers: ctx.llm.listProviders().map(({ id, name }) => ({ id, name })) }
    },
  }
}

export type MountedTeam = Awaited<ReturnType<typeof mountTeam>>
