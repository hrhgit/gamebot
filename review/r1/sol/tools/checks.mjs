// Run the thirteen checks in filename order. The drive check rebuilds web data,
// which the subsequent web check reads.
import { spawnSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROUND } from '../../kit/lib.mjs'

const cwd = join(ROUND, 'fix')
const rows = []
for (const name of readdirSync(join(cwd, 'checks')).filter(name => name.endsWith('.mjs')).sort()) {
  const result = spawnSync(process.execPath, [join('checks', name), ...(name === 'base.mjs' ? ['--json'] : [])],
    { cwd, encoding: 'utf8', timeout: 120_000, windowsHide: true })
  const line = result.stdout?.trimEnd().split(/\r?\n/).at(-1) ?? ''
  const protocolOk = name !== 'base.mjs' || (line && JSON.parse(line).ok === true)
  const row = { name, exit: result.status, line }
  rows.push(row)
  console.log(`${name} [${result.status}] ${line}`)
  if (result.status !== 0 || !protocolOk) {
    process.exitCode = 1
    console.log(result.stdout)
    console.error(result.stderr || result.error?.message || '')
  }
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(rows, null, 2) + '\n')
