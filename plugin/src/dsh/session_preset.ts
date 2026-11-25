import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'

export const MEMBER_PRESET = 'gamebot-member'
export const FIXER_PRESET = 'gamebot-fixer'
export const PLAYER_PRESET = 'gamebot-player'

interface PresetRegistry {
  resolve(id: string): Promise<{ id: string; broken?: string }>
  composedPreset(ctx: Context): string | undefined
  presetForSession(session: Agent['session']): string | null
}

/** Require a loaded preset before creating a session. dsh's unnamed create path permits a preset-free host. */
export async function requireSessionPreset(ctx: Context, id: string): Promise<string> {
  // The host bundle's rows load concurrently. Team auto-start runs detached
  // from plugin activation, so it can wait for the roster to finish loading.
  const loader = ctx.get('loader') as { await(): Promise<void> } | undefined
  await loader?.await()
  const registry = ctx.get('agentPresets') as PresetRegistry | undefined
  if (!registry) throw new Error(`无法使用会话预设 ${id}：dsh 预设服务不可用`)
  const preset = await registry.resolve(id)
  if (preset.broken !== undefined) throw new Error(`会话预设 ${id} 加载失败：${preset.broken}`)
  return id
}

export function agentPresetOf(ctx: Context, agent: Agent): string | undefined {
  const registry = ctx.get('agentPresets') as Partial<PresetRegistry> | undefined
  return registry?.composedPreset?.(agent.ctx) ?? registry?.presetForSession?.(agent.session) ?? undefined
}

/**
 * Moves a session that has already run turns onto another preset, in place. dsh's select() refuses
 * such sessions; this does what select() does after that check: remount the agent's tools and prompt,
 * then log the choice so that a reopened session is rebuilt the same way. Call it between turns.
 */
export async function movePreset(ctx: Context, agent: Agent, id: string): Promise<void> {
  const registry = ctx.get('agentPresets') as { recompose?(scope: Context, id: string): Promise<{ id: string }> } | undefined
  if (!registry?.recompose) throw new Error(`无法切换到会话预设 ${id}：dsh 预设服务不可用`)
  const preset = await registry.recompose(agent.ctx, id)
  const session = agent.session as unknown as { append(type: 'agent-preset/selected', data: { agentPreset: string }): unknown }
  session.append('agent-preset/selected', { agentPreset: preset.id })
}
