import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const projectRoot = resolve(import.meta.dirname, '..')

/** Runs the dsh release this plugin is built and tested against. */
export function runDsh(args, options = {}) {
  const require = createRequire(resolve(projectRoot, 'package.json'))
  const bin = resolve(require.resolve('@deepseek-ai/dsh/package.json'), '..', 'lib/bin.js')
  return new Promise((done, reject) => {
    const child = spawn(process.execPath, [bin, ...args], { cwd: projectRoot, stdio: options.quiet ? ['ignore', 'ignore', 'inherit'] : 'inherit', env: process.env })
    const interrupt = () => child.kill('SIGINT')
    const terminate = () => child.kill('SIGTERM')
    process.on('SIGINT', interrupt)
    process.on('SIGTERM', terminate)
    child.on('error', reject)
    child.on('exit', (code, signal) => {
      process.off('SIGINT', interrupt)
      process.off('SIGTERM', terminate)
      if (code === 0 || signal === 'SIGINT' || signal === 'SIGTERM') done()
      else reject(new Error(`dsh exited with ${code ?? signal}`))
    })
  })
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await runDsh(process.argv.slice(2))
}
