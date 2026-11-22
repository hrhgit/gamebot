import { execFile } from 'node:child_process'
import type { ReviewRequest } from '../team/types.ts'

const timeout = 30_000

/** Save the settled world without committing anything already staged outside it. */
export async function archiveReview(request: Pick<ReviewRequest, 'workDir' | 'round' | 'baseline' | 'signal' | 'archive'>): Promise<void> {
  const { workDir, round, baseline, signal, archive } = request
  if (!archive || signal.aborted) return
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  for (const name of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_PREFIX']) {
    delete env[name]
  }
  const git = (args: string[], commandSignal?: AbortSignal) => new Promise<string>((resolve, reject) => {
    commandSignal?.throwIfAborted()
    let failure: Error | undefined
    let output = ''
    const child = execFile('git', ['-C', workDir, ...args], { env, signal: commandSignal, timeout, encoding: 'utf8', windowsHide: true },
      (error, stdout, stderr) => {
        if (error) failure = Object.assign(error, { stderr })
        output = stdout
      })
    // Cancellation can report an error before Git has closed its handles.
    child.once('close', () => { if (failure) reject(failure); else resolve(output) })
  })
  const run = (args: string[]) => git(args, signal)
  async function staged(): Promise<boolean> {
    try {
      await run(['diff', '--cached', '--quiet', '--', '.'])
      return false
    } catch (error) {
      if ((error as { code?: unknown }).code !== 1) throw error
      return true
    }
  }
  const detail = (error: unknown) => {
    const { code, stderr } = error as { code?: unknown; stderr?: string }
    return code === 'ENOENT' ? '找不到 Git' : stderr?.trim().split(/\r?\n/)[0] || String(error)
  }
  let message: string
  let mayHaveStaged = false
  try {
    const inside = await run(['rev-parse', '--is-inside-work-tree'])
    if (inside.trim() !== 'true') throw new Error('工作目录不在 Git 工作树中')
    if (await staged()) {
      archive.log(`审查前存档第 ${round} 轮跳过：工作目录内已有暂存改动。`)
      return
    }
    signal.throwIfAborted()
    mayHaveStaged = true
    await run(['add', '-A', '--', '.'])
    if (await staged()) {
      const subject = `审查前存档：第 ${round} 轮（成员步数 ${archive.steps}，规则 ${baseline?.counted ?? '未知'} 条）`
      await run(['-c', 'core.hooksPath=/dev/null', 'commit', '--only', '-m', subject, '--', '.'])
      const hash = await run(['rev-parse', '--short', 'HEAD'])
      message = `审查前存档第 ${round} 轮：${hash.trim()}。`
    } else message = `审查前存档第 ${round} 轮：没有可提交的改动。`
    signal.throwIfAborted()
  } catch (error) {
    message = `审查前存档第 ${round} 轮跳过：${signal.aborted ? '已中止' : detail(error)}。`
    if (mayHaveStaged) {
      try { await git(['reset', '-q', '--', '.']) }
      catch (cleanupError) { message += ` 撤回暂存失败：${detail(cleanupError)}。` }
    }
  }
  archive.log(message)
}
