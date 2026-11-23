import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { StreamChunk } from '@deepseek-ai/dsh-llm'
import { abortable } from '../review/types.ts'

// The installed dsh compaction backend declares this purpose.
declare module '@deepseek-ai/dsh-llm/types' {
  interface LlmRequestPurposeMap { compaction: true }
}

interface SummaryRoute {
  summarizationProvider?: string
  summarizationModel?: string
}

// The host mounts this capability. The plugin does not load a separate backend.
interface CompactionService {
  compactNow(agent: Agent, signal: AbortSignal): Promise<unknown>
  readonly config?: SummaryRoute & { modelPolicies?: ReadonlyArray<SummaryRoute & { provider: string; model: string }> }
}

async function* interruptibleSummary(source: AsyncIterable<StreamChunk>, signal: AbortSignal): AsyncGenerator<StreamChunk> {
  const iterator = source[Symbol.asyncIterator]()
  let complete = false
  try {
    while (true) {
      signal.throwIfAborted()
      const item = await abortable(iterator.next(), signal)
      if (item.done) {
        complete = true
        return
      }
      yield item.value
    }
  } finally {
    // Iterator cleanup may also wait for the stuck provider request.
    if (!complete) void Promise.resolve().then(() => iterator.return?.()).catch(() => {})
  }
}

export async function compactMember(ctx: Context, agent: Agent, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  // dsh-web-app mounts compaction inside each agent preset, not on the host, so ask the member's own preset first.
  const presets = ctx.get('agentPresets') as { serviceFor(agent: Agent, name: 'compaction'): CompactionService | undefined } | undefined
  const compaction = presets?.serviceFor(agent, 'compaction') ?? ctx.get('compaction') as CompactionService | undefined
  if (!compaction?.compactNow) throw new Error('dsh compaction service unavailable')
  const current = agent.model.current()
  const latest = agent.session.requestHeader()?.config ?? agent.options
  const config = compaction.config
  const policy = config?.modelPolicies?.find(route => route.provider === latest.provider && route.model === latest.model)
  const override = policy?.summarizationProvider ?? config?.summarizationProvider
  const provider = override || latest.provider
  const model = override ? policy?.summarizationModel ?? config?.summarizationModel : latest.model
  // compactNow has no per-call route option. Basic uses a summary override or the last routed request.
  if (!current || provider !== current.provider || model !== current.model) {
    throw new Error('dsh compaction would use a different route from the member’s current model')
  }
  // Let native maintenance leave its summary loop even when an adapter ignores cancellation.
  const offStream = ctx.on('llm/stream', (options, next) => {
    if (options.purpose !== 'compaction' || options.sessionId !== agent.session.id) return next()
    const summarySignal = options.signal ? AbortSignal.any([options.signal, signal]) : signal
    return interruptibleSummary(next(), summarySignal)
  }, { prepend: true })
  try { await compaction.compactNow(agent, signal) }
  finally { offStream() }
}
