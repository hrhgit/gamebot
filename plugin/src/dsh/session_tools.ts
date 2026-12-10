/*
 * 把工具调用绑定到当前成员会话，并复制 read 和 pwsh 的结果供回放记录使用。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool, type DefineToolOptions, type InferArgs, type ParameterSchemaSpec, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { MemberTools } from './member_tools.ts'

export function copyReplayToolResults(ctx: Context): void {
  ctx.on('tools/execute', (exec, next) => {
    if (exec.name !== 'read' && exec.name !== 'pwsh') return next()
    return next().then(result => {
      if (result.isError) return result
      // V8 slices can hold whole files or terminal scrollback in the session log.
      // Give dsh a new result so it renders the replay text and metadata from the copy.
      return { ...result, value: structuredClone(result.value) }
    })
  })
}

interface ToolBindings {
  member: MemberTools
}

// Both build entry points import this module. Use the live Agent as the key so a
// reopened session cannot pick up a binding left by an older Agent instance.
const bindings = new WeakMap<Agent, { [K in keyof ToolBindings]?: ToolBindings[K] }>()

export function bindSessionTools<K extends keyof ToolBindings>(agent: Agent, kind: K, binding: ToolBindings[K]): () => void {
  const entry = { [kind]: binding }
  bindings.set(agent, entry)
  return () => {
    if (bindings.get(agent) === entry) bindings.delete(agent)
  }
}

const output = {
  schema: { type: 'string' },
  render: (_args: unknown, text: string) => [{ type: 'text' as const, text }],
} as const

export const toolUnavailable = '这个工具在这里不可用。'

export function sessionTool<K extends keyof ToolBindings, const S extends ParameterSchemaSpec>(
  kind: K,
  options: Pick<DefineToolOptions<S, typeof output.schema>, 'name' | 'description' | 'parameters'> & {
    execute(binding: ToolBindings[K], args: InferArgs<S>, exec: ToolRunContext): string | Promise<string>
  },
) {
  return defineTool({
    ...options, output,
    async execute(args, exec) {
      const binding = exec.agent && bindings.get(exec.agent)?.[kind]
      if (binding === undefined) return toolUnavailable
      const deferred = binding.team.deferredToolMessages(binding.id)
      const result = await options.execute(binding, args, exec)
      return result + (exec.signal.aborted ? '' : deferred())
    },
  })
}
