
import { spawnSync } from 'node:child_process'
const r = spawnSync(process.execPath, ['checks/world.mjs'], { encoding: 'utf8' })
console.log('status', r.status, 'err', r.error && r.error.message)
console.log('cwd', process.cwd())
console.log('out', String(r.stdout).slice(0,200))
console.log('errout', String(r.stderr).slice(0,400))
