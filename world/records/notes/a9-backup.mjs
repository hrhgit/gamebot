// a9 的备份（a9-424：清单从【目录扫描 ∪ 快照目录】生成，而不是从我列的名字）
// 用法：
//   node records/notes/a9-backup.mjs             → 逐份校验（不写）
//   node records/notes/a9-backup.mjs --snap      → 把当前状态写成快照（幂等，写后读回核对）
//   node records/notes/a9-backup.mjs --restore   → 把不一致的写回（正式文件比快照新时【拒绝】，除非 --force）
//   node records/notes/a9-backup.mjs --paths     → 打印每对绝对路径（证路径解析，不毁文件）
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'

const ROOT = process.cwd()
const DIR = resolve(ROOT, 'records/notes/a9-snap')

function discover() {
  const out = []
  const push = (p) => { if (existsSync(resolve(ROOT, p))) out.push(p) }
  push('checks/a9-hall.mjs')
  push('content/parts/a9-hall.json')
  push('records/outlines/a9.json')
  push('records/decisions/a9.md')
  push('records/notes/a9-backup.mjs')   // 备份工具自己也要进清单（a17 第三次踩的就是这个）
  for (const n of readdirSync(resolve(ROOT, 'records/notes'))) {
    if (n.startsWith('a9-') && (n.endsWith('.md') || n.endsWith('.mjs'))) push('records/notes/' + n)
  }
  for (const n of readdirSync(resolve(ROOT, 'records/starts'))) {
    if (n.startsWith('castle-hall') && n.endsWith('.json')) push('records/starts/' + n)
  }
  // a8 第①格：只从「当前存在的文件」生成清单时，被删掉的文件会从清单里消失，
  // 于是「应该有而没有」在工具看来是「本来就没有」。所以把快照目录里的也并进来。
  if (existsSync(DIR)) {
    for (const n of readdirSync(DIR)) {
      const rel = n.replace(/__/g, '/')
      if (!out.includes(rel)) out.push(rel)   // 文件不在了也要留着——它正是「应该恢复」的那一份
    }
  }
  return [...new Set(out)].sort()
}

const fp = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12)
const snapOf = (rel) => resolve(DIR, rel.replace(/[\/\\]/g, '__'))

const args = process.argv.slice(2)
const MODES = ['restore', 'paths', 'snap', 'check']
const mode = MODES.find(m => args.includes('--' + m)) ?? 'check'
const force = args.includes('--force')
const files = discover()

if (mode === 'paths') {
  for (const rel of files) console.log(resolve(ROOT, rel) + '   <-   ' + snapOf(rel))
  process.exit(0)
}

if (mode === 'snap') {
  mkdirSync(DIR, { recursive: true })
  let wrote = 0
  for (const rel of files) {
    const live = readFileSync(resolve(ROOT, rel), 'utf8')
    const snap = snapOf(rel)
    const prev = existsSync(snap) ? readFileSync(snap, 'utf8') : null
    if (prev === live) continue
    writeFileSync(snap, live)
    if (fp(readFileSync(snap, 'utf8')) !== fp(live)) { console.error('✗ 快照读回不一致：' + rel); process.exitCode = 1 }
    wrote++
  }
  console.log('快照完成：写入 ' + wrote + ' / 共 ' + files.length)
  process.exit()
}

if (mode === 'check') {
  if (!existsSync(DIR)) { console.error('✗ 快照目录还不存在：先跑 --snap'); process.exit(1) }
  let okN = 0, badN = 0, missN = 0
  for (const rel of files) {
    const snap = snapOf(rel)
    if (!existsSync(snap)) { console.error('✗ 没有备份：' + rel); missN++; continue }
    const b = readFileSync(snap, 'utf8')
    if (!existsSync(resolve(ROOT, rel))) {
      console.error('✗ 文件不在了：' + rel + '（快照里有，正式目录里没有——这正是该恢复的那一份）')
      missN++; continue
    }
    const a = readFileSync(resolve(ROOT, rel), 'utf8')
    if (fp(a) !== fp(b)) { console.error('✗ 与备份不一致：' + rel + '（备份 ' + fp(b) + ' / 当前 ' + fp(a) + '）'); badN++ }
    else okN++
  }
  const inSnap = readdirSync(DIR)
  const wanted = new Set(files.map(rel => snapOf(rel).split(/[\/\\]/).pop()))
  const extra = inSnap.filter(n => !wanted.has(n))
  if (extra.length) console.log('⚠ 快照目录里有 ' + extra.length + ' 份不在清单里（不是错，但要看见）：' + extra.join(', '))
  console.log('备份核对：一致 ' + okN + ' / 不一致 ' + badN + ' / 没备份 ' + missN + ' / 共 ' + files.length)
  process.exitCode = (badN + missN) ? 1 : 0
  process.exit()
}

// restore：只读备份、写正式（a8 第⑥格：不先读会被恢复的那份）
mkdirSync(DIR, { recursive: true })
let fixed = 0, same = 0, absent = 0, refused = 0
for (const rel of files) {
  const snap = snapOf(rel)
  if (!existsSync(snap)) { console.error('✗ 没有备份可恢复：' + rel); absent++; continue }
  const want = readFileSync(snap, 'utf8')
  const live = existsSync(resolve(ROOT, rel)) ? readFileSync(resolve(ROOT, rel), 'utf8') : null
  if (live === want) { same++; continue }
  // a17：正式文件比快照【长】→ 像是改完之后还没拍快照 → 拒绝（除非 --force）
  if (!force && live !== null && live.length > want.length) {
    console.error('✗ 拒绝恢复 ' + rel + '：正式文件（' + live.length + ' 字节）比快照（' + want.length + ' 字节）长——像是改完之后还没拍快照。确实要退回去就加 --force')
    refused++
    continue
  }
  writeFileSync(resolve(ROOT, rel), want)
  const back = readFileSync(resolve(ROOT, rel), 'utf8')
  if (fp(back) !== fp(want)) { console.error('✗ 恢复后读回不一致：' + rel); process.exitCode = 1; continue }
  console.log('✓ 恢复 ' + rel + '（' + back.length + ' 字节 / 指纹 ' + fp(back) + '）')
  fixed++
}
console.log('恢复完成：恢复 ' + fixed + ' / 已一致 ' + same + ' / 拒绝 ' + refused + ' / 无备份 ' + absent + ' / 共 ' + files.length)
if (refused) process.exitCode = 1
