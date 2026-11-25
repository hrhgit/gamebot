import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool, type DefineToolOptions, type InferArgs, type ParameterSchemaSpec, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import type { MemberTools } from './member_tools.ts'
import type { BenchPlayerTools, ReviewPlayerTools } from './player_tools.ts'

interface ToolBindings {
  member: MemberTools
  review: ReviewPlayerTools
  bench: BenchPlayerTools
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
      return binding === undefined ? toolUnavailable : options.execute(binding, args, exec)
    },
  })
}
