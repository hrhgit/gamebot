/*
 * 创建隔离的审读会话，绑定结论工具并由宿主保存随结论提交的笔记。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent, AgentHandle } from '@deepseek-ai/dsh-agent'
import type { ToolExecutor } from '@deepseek-ai/dsh-tools'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { setApprovalPolicy } from '@deepseek-ai/dsh-user-approval'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { MEMBER_PRESET, requireSessionPreset } from './session_preset.ts'
import { newSessionId } from './owned_sessions.ts'
import { playTurn, sessionsFor } from './reader_sessions.ts'
import { reasoning } from './reasoning.ts'
import { SEED_DIR } from './review_kit.ts'
import type { WorldWorkspace } from './review_workspaces.ts'
import { grantReviewWorkspace } from './grant_workspace.ts'
import { probeReaderRunner, readerRunner, watchReaderRunner } from './reader_runner.ts'
import { lineOf, show } from '../team/activity.ts'
import type { PoolModel } from '../team/pool.ts'
import type { ReaderContact } from '../team/types.ts'
import type { PlayerConclusion } from './reader_answer.ts'
import { localFile, writeFile as writeArtifact } from '../review/files.ts'

interface ReaderTools {
  signal: AbortSignal
  finish?(answer: PlayerConclusion, signal: AbortSignal): Promise<string>
  tell?(to: string, text: string): string
}

const memberActions = ['team_list', 'team_wait', 'team_tell', 'team_create_peer', 'team_submit_branch', 'team_playtest', 'team_dispute', 'team_resume',
  'team_links', 'team_member_status', 'player_reaction', 'subagent', 'subagent_fork', 'subagent_control', 'schedule', 'run_workflow']
const output = { schema: { type: 'string' }, render: (_args: unknown, text: string) => [{ type: 'text' as const, text }] } as const

export function equipFreeReader(agent: Agent, binding: ReaderTools): () => void {
  const undo: Array<() => void> = []
  const close = () => { for (const dispose of undo.splice(0).reverse()) dispose() }
  let busy = false
  try {
    for (const name of memberActions) {
      try { undo.push(agent.ctx.tools.restrict({ deny: [name] })) }
      catch (error) { if (!String(error).includes('unknown global tool')) throw error }
    }
    if (binding.tell) undo.push(agent.ctx.tools.register(defineTool({
      name: 'team_tell', description: '和队伍成员交流。', output,
      parameters: { to: { type: 'string', required: true }, text: { type: 'string', required: true } },
      async execute({ to, text }, exec) {
        if (exec.agent !== agent) return '会话不匹配。'
        AbortSignal.any([binding.signal, exec.signal]).throwIfAborted()
        return binding.tell!(to, text)
      },
    })))
    if (binding.finish) undo.push(agent.ctx.tools.register(defineTool({
      name: 'player_finish', description: '提交本次审读结论或修订。', output,
      parameters: {
        text: { type: 'string', required: true },
        walkable: { type: 'boolean' }, complete: { type: 'boolean' }, rich: { type: 'boolean' },
        hard: { type: 'array', items: { type: 'string' } }, advice: { type: 'array', items: { type: 'string' } },
        resolved: { type: 'array', items: { type: 'string' } }, observation: { type: 'string' }, pending: { type: 'array', items: { type: 'string' } },
        effectEvidence: { type: 'string' },
        notes: { type: 'string', description: '可选，随结论留给下一位审读者的笔记。' },
        ruling: { type: 'string' }, revise: { type: 'array', items: { type: 'string' } },
        precedent: { type: 'string' },
        insist: { type: 'array', items: { type: 'string' } },
      },
      async execute(answer, exec) {
        if (exec.agent !== agent) return '会话不匹配。'
        const signal = AbortSignal.any([binding.signal, exec.signal])
        signal.throwIfAborted()
        if (busy) return '上一份结论还在核对。'
        busy = true
        try { return await binding.finish!(answer, signal) }
        catch (error) { signal.throwIfAborted(); return String(error instanceof Error ? error.message : error) }
        finally { busy = false }
      },
    })))
    return close
  } catch (error) { close(); throw error }
}

export function configureReader(ctx: Context, agent: Agent) {
  ctx.get('permissionPresets')?.set(agent.session, 'workspace-write')
  agent.session.append('sandbox/mode', { mode: 'workspace-write' })
  setApprovalPolicy(agent.session, 'never')
}

type ReaderNotes = { file: string; previous?: string }

export function saveReaderNotes(ctx: Context, notes: ReaderNotes | undefined, text: string | undefined): void {
  if (!notes || !text?.trim()) return
  try {
    const world = resolve(dirname(notes.file), '../..')
    writeArtifact(localFile(world, notes.file), text, { exclusive: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
      ctx.logger.warn('gamebot: could not save reader notes: %s', String(error))
  }
}

export const readerPaths = (world: string, scratch: string, context?: string, notes?: ReaderNotes) =>
  `快照 ${world} 只看不改，临时文件放自己的目录 ${scratch}。${context ? `背景 ${context}。` : ''}可直接搜索文件，或用 node "${join(SEED_DIR, 'checks/kit/cli.mjs')}" --help 看用法，运行时加 --world 并指向快照。` +
  (notes ? `\n可用 player_finish 的 notes 留笔记，宿主会保存到 ${notes.file}。${notes.previous ? `以前的笔记在 ${notes.previous}。` : ''}` : '')

export async function runFreeReader(ctx: Context, request: ReaderTools & {
  dir: string; world: string; prompt: string; context?: string; notes?: ReaderNotes; title: string; workspace: WorldWorkspace; executor?: ToolExecutor
  retain?(contact: ReaderContact): boolean
}, defaultEffort: string, invoke: (turn: (model: PoolModel) => Promise<void>) => Promise<void>): Promise<void> {
  const { sessions, shutdown } = sessionsFor(ctx)
  const scratch = join(request.dir, 'scratch')
  const signal = AbortSignal.any([request.signal, shutdown.signal])
  const agentPreset = await requireSessionPreset(ctx, MEMBER_PRESET)
  await mkdir(scratch, { recursive: true })
  // Host-side evidence checks still launch in the task's scratch directory.
  await grantReviewWorkspace(scratch, signal)
  const { workspace } = request
  const id = newSessionId()
  let keep = false
  let closed = false
  let archived = false
  const prompt = request.prompt + '\n' + readerPaths(request.world, scratch, request.context, request.notes)
  const transcript = [prompt]
  const archive = async () => {
    if (archived) return
    archived = true
    await sessions.archive(id)
  }
  const dispose = async () => {
    if (closed) return
    closed = true
    await archive()
  }
  async function turn(handle: AgentHandle | undefined, agent: Agent, message: string, route: PoolModel, deadline: AbortSignal) {
    readerRunner(ctx).assertReady()
    configureReader(ctx, agent)
    const undo = equipFreeReader(agent, { ...request, signal: deadline })
    const executor = request.executor && agent.ctx.tools.setExecutor(request.executor)
    let runnerError: Error | undefined
    const offRunner = watchReaderRunner(ctx, agent, fault => {
      runnerError = fault
      agent.cancel({ kind: 'user' })
    })
    const offTranscript = ctx.on('session/event', (session, event) => {
      if (String(session.header.id) !== String(id)) return
      const line = lineOf(event, false)
      if (line) transcript.push(show(line))
    })
    try {
      agent.model.select({ provider: route.provider, model: route.model, ...reasoning(route.effort ?? defaultEffort) })
      await playTurn(ctx, agent, message, deadline)
      if (runnerError) throw runnerError
    } finally {
      offRunner()
      offTranscript()
      undo()
      executor?.()
      if (handle) await sessions.flushAndDispose(id, handle)
      await writeFile(join(request.dir, 'transcript.txt'), transcript.join('\n') + '\n')
    }
  }
  try {
    await sessions.inOrder(id, async () => {
      readerRunner(ctx).assertReady()
      const handle = await sessions.create(workspace, { sessionId: id, meta: { agentPreset } }, signal, row => row)
      try { ctx.get('sessionTitle')?.rename(handle.agent.session, request.title) }
      catch (error) { ctx.logger.warn('gamebot: could not name review session: %s', String(error)) }
      const inbox: string[] = []
      let sending: Agent | undefined = handle.agent
      let selected: PoolModel | undefined
      const contact: ReaderContact = {
        async send(text, replySignal) {
          if (closed) throw new Error('审读已结束')
          replySignal.throwIfAborted()
          if (sending) {
            if (selected && sending.status !== 'idle') sending.steer(createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } }))
            else inbox.push(text)
            return
          }
          const deadline = AbortSignal.any([replySignal, shutdown.signal])
          await readerRunner(ctx).run(deadline, probeReaderRunner(ctx, workspace.path), () => sessions.inOrder(id, async () => {
            if (closed || !selected) throw new Error('审读已结束')
            const restored = await sessions.resume(id, async () => agentPreset, deadline)
            sending = restored.agent
            try {
              await turn(undefined, restored.agent, text, selected, deadline)
              for (const queued of inbox.splice(0)) await turn(undefined, restored.agent, queued, selected, deadline)
            } finally {
              sending = undefined
              if (restored.handle) await sessions.flushAndDispose(id, restored.handle)
            }
          }))
        },
        close: () => sessions.inOrder(id, dispose),
      }
      keep = request.retain?.(contact) ?? false
      try {
        await invoke(async route => { selected = route; await turn(undefined, handle.agent, prompt, route, signal) })
        for (const text of inbox) if (selected) await turn(undefined, handle.agent, text, selected, signal)
      } finally {
        sending = undefined
        if (!keep || signal.aborted) await archive()
        await sessions.flushAndDispose(id, handle)
      }
    })
  } catch (error) {
    await dispose()
    throw error
  } finally { if (!keep) await dispose() }
}
