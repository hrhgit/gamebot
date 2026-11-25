/*
 * 为三类玩家绑定同一套审查台工具。结论的解释和落盘由各自的试玩策略负责。
 */
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { processOutput } from '../review/types.ts'
import type { benchWorker } from './check_runner.ts'
import { sessionTool } from './session_tools.ts'

export interface PlayerConclusion {
  text: string
  stuck?: boolean
  walkable?: boolean
  complete?: boolean
  rich?: boolean
}

export interface BenchPlayerTools {
  benchDir: string
  signal: AbortSignal
  worker: ReturnType<typeof benchWorker>
  finish(conclusion: PlayerConclusion, signal: AbortSignal): Promise<string>
  running: boolean
}

export const playerTools: ToolDefinition[] = [
  sessionTool('bench', {
    name: 'branch_bench_help', description: '读取审查台说明。', parameters: {},
    execute({ benchDir, signal }) { return readFile(join(benchDir, 'README.md'), { encoding: 'utf8', signal }) },
  }),
  sessionTool('bench', {
    name: 'branch_bench', description: '运行审查台命令。每个参数单独写，如 ["scene"]。',
    parameters: { args: { type: 'array', items: { type: 'string' }, required: true } },
    async execute(binding, { args }, exec) {
      const { signal, worker } = binding
      if (!['scene', 'expand', 'do', 'replay', 'note', 'save-start'].includes(args[0] ?? '')) {
        throw new Error('请用 scene 查看已分配的试玩局面')
      }
      if (binding.running) throw new Error('请等当前命令结束')
      binding.running = true
      try {
        const result = await worker.run(args, 130_000, AbortSignal.any([signal, exec.signal]))
        return `退出码 ${result.code ?? '无'}\n${processOutput(result)}${result.timedOut ? '\n命令超时。' : ''}${result.truncated ? '\n输出已截断。' : ''}`
      } finally { binding.running = false }
    },
  }),
  sessionTool('bench', {
    name: 'player_finish', description: '按任务要求提交这趟试玩的结论。',
    parameters: {
      text: { type: 'string', required: true }, stuck: { type: 'boolean' },
      walkable: { type: 'boolean' }, complete: { type: 'boolean' }, rich: { type: 'boolean' },
    },
    async execute(binding, conclusion, exec) {
      if (binding.running) return '请等当前命令结束。'
      binding.running = true
      try { return await binding.finish(conclusion, AbortSignal.any([binding.signal, exec.signal])) }
      finally { binding.running = false }
    },
  }),
]

/** Local registrations stay visible while the preset's inherited tools are masked. */
export function exposePlayerTools(agent: Agent, definitions: readonly ToolDefinition[]): () => void {
  const undo: Array<() => void> = []
  function cleanup() { for (const dispose of undo.splice(0).reverse()) dispose() }
  try {
    for (const definition of definitions) undo.push(agent.ctx.tools.register(definition))
    return cleanup
  } catch (error) {
    cleanup()
    throw error
  }
}
