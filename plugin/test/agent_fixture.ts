/*
 * 提供按 dsh 顺序发布、卸载和记录测试 agent 的替身。
 */
import type { Context } from '@deepseek-ai/cordis'
import { agentEvents, type Agent, type AgentHandle } from '@deepseek-ai/dsh-agent'

export async function publishHandle(
  events: Context, agent: Agent, source: 'create' | 'resume', onDispose?: () => void | Promise<void>,
): Promise<AgentHandle> {
  const dispatch = agentEvents(events, agent)
  await dispatch.serial('agent/created', { source: source === 'create' ? 'startup' : source })
  return { agent, async dispose() {
    await onDispose?.()
    dispatch.emit('agent/disposed', {})
  } }
}
