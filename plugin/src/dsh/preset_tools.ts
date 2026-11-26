import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { memberTools } from './member_tools.ts'

export const name = 'gamebot-preset-tools'
export const inject = ['tools']
export const Config = z.object({ tools: z.const('member').required() })

export function apply(ctx: Context, _config: Schemastery.TypeT<typeof Config>): void {
  for (const tool of memberTools) ctx.tools.register(tool)
}
