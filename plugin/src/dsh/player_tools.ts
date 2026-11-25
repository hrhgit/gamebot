import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { BENCH_DIR, KIT_DIR, localFile, readText, writeFile } from '../review/files.ts'
import { processOutput } from '../review/gate.ts'
import type { ReviewSession } from '../review/types.ts'
import type { BranchVerdict } from '../team/types.ts'
import type { BenchPlayer } from './bench_player.ts'
import type { benchWorker } from './check_runner.ts'
import { sessionTool, toolUnavailable } from './session_tools.ts'

export interface ReviewPlayerTools {
  spec: ReviewSession
  signal: AbortSignal
  worker: ReturnType<typeof benchWorker>
  running: boolean
}

export type BenchFinalTool =
  | { name: 'branch_verdict'; execute(verdict: BranchVerdict, signal: AbortSignal): Promise<string> }
  | { name: 'playtest_report'; execute(report: { text: string; stuck?: boolean }, signal: AbortSignal): Promise<string> }

export interface BenchPlayerTools {
  request: BenchPlayer
  worker: ReturnType<typeof benchWorker>
}

export function validatePlayerCommand(spec: ReviewSession, args: string[]): void {
  const [verb] = args
  const commands = spec.caseWho ? ['start', 'case', 'note'] : ['start', 'scene', 'expand', 'do', 'go', 'find', 'note']
  if (!commands.includes(verb ?? '') || args.includes('--kit')) throw new Error('只可运行审查台试玩命令')
  if (verb === 'start') {
    if (spec.assigned || existsSync(localFile(spec.dir, 'session.json'))) throw new Error('已有试玩局面，请从当前位置接着走')
    const option = (flag: string) => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined
    const path = (flag: string) => resolve(spec.dir, option(flag) ?? '')
    if (path('--world') !== localFile(spec.roundDir, 'play')) throw new Error('开局必须使用冻结的 play 副本')
    if (spec.caseWho) {
      const who = option('--who')?.split(',').map(id => id.trim()).join(',')
      if (path('--cases') !== localFile(spec.roundDir, 'reports/cases/cases.json') || who !== spec.caseWho ||
          ['--from', '--mode', '--seed'].some(flag => args.includes(flag))) throw new Error('必须使用指定的案例清单和对象名单')
      return
    }
    if (args.includes('--cases') || args.includes('--who')) throw new Error('必须使用指定的试玩起点')
    if (spec.startFile ? !option('--from') || path('--from') !== spec.startFile || option('--mode') === 'experience'
      : args.includes('--from') || option('--mode') !== 'experience') throw new Error('必须使用这一趟指定的起点和模式')
  }
}

const documents = [join(BENCH_DIR, 'README.md'), join(KIT_DIR, 'README.md')]
export const reviewPlayerTools = [
  sessionTool('review', {
    name: 'review_read', description: '读取审查台或检查工具的 README。',
    parameters: { path: { type: 'string', required: true }, offset: { type: 'number' } },
    execute({ spec, signal }, { path, offset }) {
      signal.throwIfAborted()
      const file = resolve(spec.dir, path)
      if (!documents.includes(file)) throw new Error('只可读取审查台和检查工具的 README')
      const from = Math.max(0, Math.trunc(offset ?? 0))
      return readText(file).slice(from, from + 24_000)
    },
  }),
  sessionTool('review', {
    name: 'review_write', description: '写 stuck.md 说明卡在哪里。',
    parameters: { path: { type: 'string', required: true }, text: { type: 'string', required: true } },
    execute({ spec, signal }, { path, text }) {
      signal.throwIfAborted()
      const file = localFile(spec.dir, path)
      if (file !== join(spec.dir, 'stuck.md')) throw new Error('这里只可写 stuck.md')
      writeFile(file, text)
      return '已写入。'
    },
  }),
  sessionTool('review', {
    name: 'review_node', description: '运行审查台命令，分别填写脚本路径和参数。',
    parameters: { script: { type: 'string', required: true },
      args: { type: 'array', items: { type: 'string' }, required: true } },
    async execute(binding, { script, args }, exec) {
      const { spec, worker, signal } = binding
      const combined = AbortSignal.any([signal, exec.signal])
      combined.throwIfAborted()
      if (binding.running) throw new Error('请等当前命令结束')
      if (resolve(spec.dir, script) !== join(BENCH_DIR, 'bench.mjs')) throw new Error('只可运行审查台试玩命令')
      validatePlayerCommand(spec, args)
      binding.running = true
      try {
        const result = await worker.run(args, 130_000, combined)
        return `退出码 ${result.code ?? '无'}\n${processOutput(result)}`
      } finally { binding.running = false }
    },
  }),
]

const benchCommands = [
  sessionTool('bench', {
    name: 'branch_bench_help', description: '读取审查台的 README.md。', parameters: {},
    execute({ request }) { return readFile(join(request.benchDir, 'README.md'), { encoding: 'utf8', signal: request.signal }) },
  }),
  sessionTool('bench', {
    name: 'branch_bench', description: '在 player/ 目录里运行 node bench.mjs。',
    parameters: { args: { type: 'array', items: { type: 'string' }, required: true, description: '传给 bench.mjs 的参数，每个参数单独写。例如 ["start", "--world", "../world"]。' } },
    async execute({ request, worker }, { args }, exec) {
      const command = request.benchArgs ? request.benchArgs(args) : args
      const result = await worker.run(command, 60_000, AbortSignal.any([request.signal, exec.signal]))
      return [result.stdout, result.stderr, result.timedOut ? '命令超时。' : `退出码 ${result.code}`, result.truncated ? '输出已截断。' : ''].filter(Boolean).join('\n')
    },
  }),
]

const finalTools = {
  branch_verdict: sessionTool('bench', {
    name: 'branch_verdict', description: '把结论写到当前目录的 verdict.json。',
    parameters: {
      pass: { type: 'boolean', required: true }, walkable: { type: 'boolean', required: true },
      complete: { type: 'boolean', required: true }, rich: { type: 'boolean', required: true },
      notes: { type: 'string', required: true },
    },
    execute({ request }, verdict, exec) {
      const tool = request.finalTool
      return tool.name === 'branch_verdict' ? tool.execute(verdict, exec.signal) : toolUnavailable
    },
  }),
  playtest_report: sessionTool('bench', {
    name: 'playtest_report', description: '写 report.md。',
    parameters: {
      text: { type: 'string', required: true },
      stuck: { type: 'boolean', description: '开局或途中走不下去时，设为 true。' },
    },
    execute({ request }, report, exec) {
      const tool = request.finalTool
      return tool.name === 'playtest_report' ? tool.execute(report, exec.signal) : toolUnavailable
    },
  }),
}

export function benchPlayerTools(final: BenchFinalTool['name']): ToolDefinition[] {
  return [...benchCommands, finalTools[final]]
}

export const playerTools = [...reviewPlayerTools, ...benchCommands, ...Object.values(finalTools)]

/** dsh's allow: [] masks all inherited registrations, including those from the preset.
 * Expose the selected definitions in the local scope, which is exempt from that mask. */
export function exposePlayerTools(agent: Agent, definitions: readonly ToolDefinition[]): () => void {
  const undo: Array<() => void> = []
  function cleanup() {
    for (const dispose of undo.splice(0).reverse()) dispose()
  }
  try {
    for (const definition of definitions) undo.push(agent.ctx.tools.register(definition))
    return cleanup
  } catch (error) {
    cleanup()
    throw error
  }
}
