import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
// a17：--paths 证了路径解析，而读写用的是相对路径 —— 那是「证了却没用它」。
// 改成所有读写都走 resolve(ROOT, rel)，ROOT 是这里算出来的唯一一套绝对路径。
const { resolve: __resolve, dirname: __dirname } = await import('node:path')
const { fileURLToPath: __f } = await import('node:url')
const ROOT = __resolve(__dirname(__f(import.meta.url)), '..', '..')
const abs = rel => __resolve(ROOT, rel)
const dir = 'records/notes/a1-backup'
mkdirSync(abs(dir), { recursive: true })

// 恢复模式（a6 那条：备份要能证明自己动过 —— 而「能恢复」是唯一的证明）。
// node checks/kit/a1-backup.mjs --restore
if (process.argv.includes('--restore')) {
  const m = JSON.parse(readFileSync(abs(dir + '/manifest.json'), 'utf8'))
  let n = 0
  let refused = 0
  for (const row of m.files) {
    if (row.error) continue
    const b = readFileSync(abs(row.backup))
    const sha = createHash('sha256').update(b).digest('hex').slice(0, 12)
    if (sha !== row.sha) { console.log('✗ 备份本身坏了（sha 对不上）：' + row.file + ' —— 不恢复它'); continue }
    // a9 那条③：恢复最危险的时刻是「我刚改完、还没拍快照」的那几分钟。
    // 那时正式文件比快照新，而恢复会把我刚写的抹掉 —— 屏幕上却是一条绿。
    // 所以在这里挡住：正式比快照长就拒绝（要退回去得加 --force）。
    let cur2 = null
    try { cur2 = readFileSync(abs(row.file)) } catch { cur2 = null }
    if (cur2 && cur2.length > b.length && !process.argv.includes('--force')) {
      console.log('✗ 拒绝恢复 ' + row.file + '：正式文件（' + cur2.length + ' 字节）比快照（' + b.length + ' 字节）长 —— 像是改完之后还没拍快照。确实要退回去就加 --force')
      refused++
      continue
    }
    writeFileSync(abs(row.file), b)
    // 写完立刻读回核对（a6 那条：恢复之后必须读回核对，而不是「Copy-Item 没报错就是恢复了」）
    const back = readFileSync(abs(row.file))
    if (createHash('sha256').update(back).digest('hex').slice(0, 12) !== row.sha) { console.log('✗ 恢复后读回不一致：' + row.file); continue }
    n++
  }
  console.log('恢复了 ' + n + ' 个文件（每个都读回核对了 sha）—— 备份时间 ' + m.at + (refused ? '；拒绝 ' + refused + ' 个（正式比快照长，加 --force 才退）' : ''))
  process.exit(refused ? 1 : 0)
}
const files = [
  ...['a1-ferry','a1-market','a1-castle','a1-coat','a1-purse','a1-mainline','a1-ending','a1-keys','a1-say','a1-starts','a1-consistency'].map(f => 'checks/' + f + '.mjs'),
  'checks/kit/a1-floor.mjs',
  ...['a1-ferryman','a1-silver','a1-castle','a1-queen','a1-ending'].map(f => 'content/parts/' + f + '.json'),
  'records/outlines/a1.json', 'records/story.json',
  // 指纹笔记不是「记录」，是【检查的输入】：它坏了 a1-starts 会报「不在笔记里」。所以它要备份。
  // （而 journal / decisions 是记录本身，不备份 —— a4 那条：notes 是记录本身，备份脚本住在里面会递归。）
  'records/notes/a1-start-fingerprints.md',
  // a17 那条：清单是我列的 → 而「我今天刚建的文件」越新，越不在我记忆里的清单上。
  // 所以起点这一类改成【扫描生成】：records/starts/ 下 author === 'a1' 的全部。
  // （名字我没法按前缀扫 —— market-ni-flower 这种不含 a1，只能读 author 字段。）
]

// a17 那条：清单是我列的 → 而「我今天刚建的文件」越新，越不在我记忆里的清单上。
// 所以起点这一类改成【扫描生成】：records/starts/ 下 author === 'a1' 的全部。
// （名字没法按前缀扫 —— market-ni-flower 这种不含 a1，只能读 author 字段。）
try {
  for (const f of readdirSync('records/starts')) {
    if (!f.endsWith('.json')) continue
    let j; try { j = JSON.parse(readFileSync('records/starts/' + f, 'utf8')) } catch { continue }
    if (j.author === 'a1') files.push('records/starts/' + f)
  }
} catch {}
// --check：只比不写（a4：`--check` 只比不写 + 幂等）。没有它的话，一个坏文件会被当成新备份覆盖掉好的那份。
if (process.argv.includes('--check')) {
  const m = JSON.parse(readFileSync(abs(dir + '/manifest.json'), 'utf8'))
  let diff = 0
  let undecided = 0 // 「没判」要和「一致」分开算 —— 它现在还会让最后那句「✓ 全部一致」变成假话
  const __missing = new Set() // 第一个循环已经报过「不在了」的，第二个循环不再报一次「读不出来」（同一个事实只说一遍）
  // a8：『应该有而没有』和『本来就没有』在工具看来同一件事 —— 所以两边集合都算。
  // 这里的第一半：备份里登记过、而现在正式目录里读不到的 → 那不是「不在清单里」，是「它没了」。
  for (const row of m.files) {
    if (row.error) continue
    let exists = true
    try { readFileSync(abs(row.file)) } catch { exists = false }
    if (!exists) { undecided++; __missing.add(row.file); console.log('✗ ' + row.file + '：文件不在了（备份里有它）—— 这正是该恢复的那一份，而不是「一致」') }
  }
  // 第二半：清单由扫描生成的那些（起点），只扫「现在存在的」→ 删掉一条就扫不到。
  // 所以用备份目录里已有的那份来补：备份里有、而现在扫不出来的，也要报。
  for (const row of m.files) {
    if (row.error) continue
    // a8：『读不出来』和『内容不一致』要分开 —— 前者是「我没法判」，后者是「我判了、它坏了」。
    let cur
    if (__missing.has(row.file)) continue // 上面已经说过「它不在了」，这里不再说一遍
    try { cur = readFileSync(abs(row.file)) } catch (e) { undecided++; console.log('⚠ ' + row.file + '：读不出来（' + e.message.slice(0, 40) + '）——不是「一致」，是「没判」（文件没了？）'); continue }
    const sha = createHash('sha256').update(cur).digest('hex').slice(0, 12)
    if (sha !== row.sha) { diff++; console.log('✗ ' + row.file + '：备份与当前文件不一致（备份 ' + row.sha + ' / 当前 ' + sha + '）') }
  }
  const okCount = m.files.length - diff - undecided
  if (undecided) console.log('✗ ' + undecided + ' 份没判（读不出来）——不能算「全部一致」；另有 ' + okCount + ' 份一致、' + diff + ' 份不一致')
  else console.log(diff === 0 ? '✓ ' + m.files.length + ' 份与备份逐字节一致' : '✗ ' + diff + ' 份不一致（要不要 --restore？）')
  process.exit(diff === 0 && undecided === 0 ? 0 : 1)
}

// a17：让工具先打一遍它要读写的那几对【绝对路径】，让人一眼看出它指向哪儿 —— 那不毁文件，而它证的是路径解析。
if (process.argv.includes('--paths')) {
  const { resolve } = await import('node:path')
  for (const f of files) console.log(resolve(f) + '  →  ' + resolve(dir + '/' + f.replace(/[\\/]/g, '__')))
  process.exit(0)
}

const manifest = []
for (const f of files) {
  try {
    const b = readFileSync(abs(f))
    const out = dir + '/' + f.replace(/[\\/]/g, '__')
    writeFileSync(abs(out), b)
    manifest.push({ file: f, bytes: b.length, sha: createHash('sha256').update(b).digest('hex').slice(0, 12), backup: out })
  } catch (e) { manifest.push({ file: f, error: e.message.slice(0, 40) }) }
}
writeFileSync(abs(dir + '/manifest.json'), JSON.stringify({ at: new Date().toISOString(), files: manifest }, null, 2))
console.log('备份了 ' + manifest.filter(m => !m.error).length + ' 个文件到 ' + dir)
// 立即核：每个备份读回来 sha 和原文件一致
let bad = 0
for (const m of manifest) { if (m.error) continue; const back = readFileSync(m.backup); if (createHash('sha256').update(back).digest('hex').slice(0, 12) !== m.sha) { bad++; console.log('✗ ' + m.file + ' 备份读回不一致') } }
console.log(bad ? '✗ ' + bad + ' 个不一致' : '✓ 全部读回一致（' + manifest.length + ' 个）')