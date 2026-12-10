// 改完之后跑它：把当前四个文件的指纹打印出来，并和上一次的基线对照。
// 用法：node records/notes/a6-fingerprint.mjs        （只报，不写）
//       node records/notes/a6-fingerprint.mjs --save （把当前值写进基线）
// a16：**「红过又绿了」不等于「它回到了原样」——只有指纹能回答「是不是原来那份」。**
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const BASE = new URL('./a6-fingerprints.json', import.meta.url)
const files = [
  'content/parts/a6-watch.json',
  'content/parts/a6-field.json',
  'checks/a6-watch.mjs',
  'checks/a6-field.mjs',
]
const sha = s => createHash('sha256').update(s).digest('hex').slice(0, 16)
const now = {}
for (const f of files) {
  const t = readFileSync(new URL('../../' + f, import.meta.url), 'utf8')
  now[f] = { sha: sha(t), bytes: Buffer.byteLength(t) }
}
let base = null
try { base = JSON.parse(readFileSync(BASE, 'utf8')) } catch { base = null }

if (process.argv.includes('--save')) {
  writeFileSync(BASE, JSON.stringify(now, null, 2) + String.fromCharCode(10))
  console.log('基线已更新（4 个文件）')
} else {
  for (const f of files) {
    const n = now[f]
    const b = base && base[f]
    const same = b && b.sha === n.sha
    console.log((same ? '＝ ' : '≠ ') + f.padEnd(32) + n.sha + ' / ' + String(n.bytes).padStart(6) + ' 字节'
      + (b && !same ? '（基线 ' + b.sha + ' / ' + b.bytes + ' 字节）' : ''))
  }
  if (!base) console.log('（没有基线文件——先跑一次 --save）')
}