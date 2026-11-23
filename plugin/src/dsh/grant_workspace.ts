import { execFile } from 'node:child_process'
import { join } from 'node:path'

/** Windows only: the command sandbox needs the account to hold full control of a directory before it can grant itself write access. */
export async function grantReviewWorkspace(dir: string, signal: AbortSignal): Promise<void> {
  if (process.platform !== 'win32') return
  const system = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
  const run = (program: string, args: string[], message: string) => new Promise<string>((resolve, reject) => {
    execFile(join(system, program), args, { windowsHide: true, timeout: 30_000, signal },
      (error, stdout) => error ? reject(new Error(message)) : resolve(stdout))
  })
  const account = await run('whoami.exe', ['/user', '/fo', 'csv', '/nh'], '无法识别当前 Windows 账户')
  const sid = /"(S-1-(?:\d+-)+\d+)"\s*$/i.exec(account)?.[1]
  if (!sid) throw new Error('无法识别当前 Windows 账户')
  await run('icacls.exe', [dir, '/grant:r', `*${sid}:(OI)(CI)F`], '无法为当前账户授予审查轮目录的完全控制权限')
}
