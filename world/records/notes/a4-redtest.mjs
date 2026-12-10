// a4 · 红测的恢复核对（2026-12-03 教训：Copy-Item 之后必须读回）
// 用法：
//   node records/notes/a4-redtest.mjs --save <相对路径>   → 存一份到 records/notes/.a4-redtest-bk/
//   node records/notes/a4-redtest.mjs --restore <相对路径> → 恢复，并【读回核对】
//   node records/notes/a4-redtest.mjs --status            → 列出当前所有待恢复的
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const BKDIR = resolve(ROOT, 'records/notes/.a4-redtest-bk')
const mode = process.argv[2]
const rel = process.argv[3]
const sha = s => createHash('sha256').update(s, 'utf8').digest('hex')
const key = p => p.replace(/[\\/]/g, '__')

if (mode === '--save') {
  if (!rel) { console.error('✗ 要说存哪一份'); process.exitCode = 1 }
  else {
    if (!existsSync(BKDIR)) mkdirSync(BKDIR, { recursive: true })
    const abs = resolve(ROOT, rel)
    if (!existsSync(abs)) { console.error('✗ 那份文件不存在：' + rel); process.exitCode = 1 }
    else {
      const content = readFileSync(abs, 'utf8')
      writeFileSync(resolve(BKDIR, key(rel)), content)
      console.log('✓ 存了 ' + rel + '（' + Buffer.byteLength(content, 'utf8') + ' 字节，sha ' + sha(content).slice(0, 10) + '）')
    }
  }
} else if (mode === '--restore') {
  if (!rel) { console.error('✗ 要说恢复哪一份'); process.exitCode = 1 }
  else {
    const bk = resolve(BKDIR, key(rel))
    if (!existsSync(bk)) { console.error('✗ 没有存过这一份：' + rel + '——先 --save，别拿「我记得它是什么样」当备份'); process.exitCode = 1 }
    else {
      const want = readFileSync(bk, 'utf8')
      writeFileSync(resolve(ROOT, rel), want)
      // ⚠ 这一步就是这一课的要点：写回之后【读回来核】
      const back = readFileSync(resolve(ROOT, rel), 'utf8')
      if (sha(back) !== sha(want)) { console.error('✗ 读回核对失败：' + rel + '——写进去的和读回来的不是一个东西'); process.exitCode = 1 }
      else { console.log('✓ 恢复并读回核对通过：' + rel + '（' + Buffer.byteLength(back, 'utf8') + ' 字节，sha ' + sha(back).slice(0, 10) + '）'); unlinkSync(bk) }
    }
  }
} else if (mode === '--status') {
  if (!existsSync(BKDIR)) console.log('（没有待恢复的）')
  else {
    const files = readdirSync(BKDIR)
    if (!files.length) console.log('（没有待恢复的——上一次红测的恢复都核过了）')
    else { console.log('⚠ 有 ' + files.length + ' 份存了但没恢复：'); for (const f of files) console.log('   ' + f.replace(/__/g, '/')) ; process.exitCode = 1 }
  }
} else {
  console.error('用法：--save <路径> / --restore <路径> / --status')
  process.exitCode = 1
}
