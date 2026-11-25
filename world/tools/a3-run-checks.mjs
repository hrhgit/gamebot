
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
const files = readdirSync('checks').filter(f => f.endsWith('.mjs') && f !== 'base.mjs').sort()
const red = []
for (const f of files) {
  const r = spawnSync(process.execPath, ['checks/' + f], { encoding: 'utf8', timeout: 300000 })
  if (r.status !== 0) red.push(f + ' exit=' + r.status)
}
console.log('checks=' + files.length, 'red=' + red.length)
console.log(red.join('\n'))
