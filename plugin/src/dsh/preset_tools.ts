import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { memberTools } from './member_tools.ts'
import { playerTools } from './player_tools.ts'

export const name = 'gamebot-preset-tools'
export const inject = ['tools']
export const Config = z.object({ tools: z.union([z.const('member'), z.const('player')]).required() })

export function apply(ctx: Context, config: Schemastery.TypeT<typeof Config>): void {
  for (const tool of config.tools === 'member' ? memberTools : playerTools) ctx.tools.register(tool)
}
