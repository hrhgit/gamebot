// a8 检查与工具的备份（a6 的事故之后：1652 行 → 64 行，而备份里没有 .mjs）
// 用法：
//   node records/notes/a8-backup.mjs            ← 校验（逐字节比，只比不写）
//   node records/notes/a8-backup.mjs --sync     ← 抓备份（写完读回核对）
//   node records/notes/a8-backup.mjs --restore  ← 从备份写回（写完读回核对）
//   ... --restore --force                       ← 正式比快照长也强行恢复
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync } from 'node:fs'

process.on('uncaughtException', e => {
  const st = (e?.stack ?? String(e))
  const m = /at .*?\.mjs:(\d+):\d+/.exec(st)
  console.error('✗ **这个脚本自己抛了**：' + (e?.message ?? e))
  console.error('   它在第 ' + (m ? m[1] : '?') + ' 行 —— **「有栈」说明它跑到了那一行，而栈不说「这一行是我拼错的」**（a18）')
  console.error('   **这一屏不是「世界的问题」，是「我这条工具写坏了」** —— 换世界不改它。')
  process.exitCode = 1
})

const root = new URL('../../', import.meta.url)
const DIR = 'records/notes/a8-checks-backup/'
const mode = process.argv[2] ?? '--check'
const force = process.argv.includes('--force')
if (!existsSync(new URL(DIR, root))) mkdirSync(new URL(DIR, root), { recursive: true })

// ⚠ a9/a17 那格：**清单从【目录扫描】生成，而不是从【我列的名字】生成。**
//   a17 一夜错了三次，三次同一个形状：「我新建了一个文件，而没想过它要不要进清单」。
// 第三列是**显式的「备份里叫什么」模板** —— 不再靠 basename 猜（maintainer 的修法）。
const SCAN = [
  ['records/audits/', /^a8-.*\.mjs$/, f => f],
  ['checks/', /^a8-.*\.mjs$/, f => f],
  // ⚠ **子目录要单列**（a6：「备份不覆盖的文件，等于没有备份」）——
  //   拆分之后共用实现在 checks/lib/a8-shared.mjs，而它**不在 checks/ 这一层**。
  //   我第一次扫的时候只看 checks/*.mjs，于是 shared 那份根本没进备份 —— 而它在两份入口都 import 它。
  ['checks/lib/', /^a8-.*\.mjs$/, f => 'lib/' + f],
  ['records/notes/', /^a8-.*\.(md|mjs|txt)$/, f => f],
  ['records/starts/', /^post-halt.*\.json$/, f => 'starts/' + f],
  ['content/parts/', /^a8-.*\.json$/, f => f],
  ['records/outlines/', /^a8\.json$/, () => 'a8-outline.json'],
]

// ⚠ maintainer 的核心诉求：**「要检测/恢复这些项」**，而他的修法是**显式清单**（「不要通过 basename 猜」）。
//   这张表把「备份里叫什么 → 正式相对路径」钉死。**只有表里写了的才能被恢复。**
//   那次事故的成因正是「a8.json 这个 basename 猜不出目录」——这张表正是它的反面。
const RECOVER = new Map([
  ['a8-outline.json', 'records/outlines/a8.json'],
  ['lib/a8-shared.mjs', 'checks/lib/a8-shared.mjs'],
])

const FILES = []
for (const [dir, re, nameOf] of SCAN) {
  let names = []
  try { names = readdirSync(new URL(dir, root)) } catch { continue }
  for (const f of names.sort()) {
    if (!re.test(f) || f.startsWith('tmp-')) continue
    if (dir === 'records/notes/' && f === 'a8-checks-backup') continue
    FILES.push([dir + f, nameOf(f)])
  }
}

// 备份目录里实际有哪些名字（**目录不算**——用 statSync 判，不靠名字猜）
const bakNames = new Set()
try {
  if (!existsSync(new URL(DIR, root))) mkdirSync(new URL(DIR, root), { recursive: true })
  for (const f of readdirSync(new URL(DIR, root)).filter(x => !x.startsWith('tmp-'))) {
    let isFile = false
    try { isFile = statSync(new URL(DIR + f, root)).isFile() } catch { }
    if (isFile) bakNames.add(f)
  }
  for (const f of readdirSync(new URL(DIR + 'starts/', root)).filter(x => !x.startsWith('tmp-'))) bakNames.add('starts/' + f)
} catch { }

const seen = new Set(FILES.map(([, n]) => n))

// ① 备份侧独有的 starts（正式目录里没有的那些）→ 进 FILES（这样 --check 看得到 ENOENT、--restore 恢复得了）
{
  let names = []
  try { names = readdirSync(new URL(DIR + 'starts/', root)) } catch { }
  for (const f of names.sort()) {
    if (!/^post-halt.*\.json$/.test(f) || f.startsWith('tmp-')) continue
    const name = 'starts/' + f
    if (seen.has(name)) continue
    seen.add(name)
    FILES.push(['records/starts/' + f, name])
  }
}

// ② RECOVER 表里的那些：备份在、而正式不在 → 进 FILES
for (const [name, live] of RECOVER) {
  if (!bakNames.has(name) || seen.has(name)) continue
  seen.add(name)
  FILES.push([live, name])
}

// ③ **所有映射都做完之后**，再单独列仍然无法映射的备份（maintainer 那句原样照做）
const expected = new Set()
for (const [dir, re, nameOf] of SCAN) {
  let names = []
  try { names = readdirSync(new URL(dir, root)) } catch { continue }
  for (const f of names.sort()) {
    if (!re.test(f) || f.startsWith('tmp-')) continue
    expected.add(nameOf(f))
  }
}
for (const n of seen) expected.add(n)
const orphan = [...bakNames].filter(n => !expected.has(n))

let bad = 0, done = 0, refused = 0, same = 0
for (const [live, name] of FILES) {
  const liveUrl = new URL(live, root)
  const bakUrl = new URL(DIR + name, root)
  let liveBuf = mode === '--restore' ? Buffer.alloc(0) : null, liveErr = ''
  if (mode !== '--restore') { try { liveBuf = readFileSync(liveUrl) } catch (e) { liveErr = e?.code ?? String(e) } }
  if (!liveBuf && mode !== '--restore') { console.log('⚠ ' + name + '：当前文件读不出来（' + liveErr + '）——**不是「一致」，是「没判」**'); bad++; continue }
  const liveBufSafe = liveBuf

  if (mode === '--sync') {
    const sd = name.split('/').slice(0, -1).join('/')
    if (sd) { const d = new URL(DIR + sd + '/', root); if (!existsSync(d)) mkdirSync(d, { recursive: true }) }
    writeFileSync(bakUrl, liveBuf)
    const back = readFileSync(bakUrl)
    if (!liveBuf.equals(back)) { console.log('✗ ' + name + '：写回之后读回来不一致'); bad++; continue }
    console.log('✓ 备份 ' + name + '：' + liveBuf.length + ' 字节，读回一致')
    done++
  } else if (mode === '--restore') {
    if (!existsSync(bakUrl)) { console.log('✗ ' + name + '：备份不存在，恢复不了'); bad++; continue }
    const bak = readFileSync(bakUrl)
    // ⚠ a9 第③条：**恢复最危险的时刻，正是「我刚改完、还没拍快照」的那几分钟。**
    let nowLive = null
    try { nowLive = readFileSync(liveUrl) } catch { }
    if (nowLive && nowLive.equals(bak)) { console.log('· 已一致 ' + name + '：' + bak.length + ' 字节，不动'); same++; continue }
    if (nowLive && !force && nowLive.length > bak.length) {
      console.log('✗ 拒绝恢复 ' + name + '：正式文件（' + nowLive.length + ' 字节）比快照（' + bak.length + ' 字节）长')
      console.log('   ——像是改完之后还没拍快照。确实要退回去就加 --force')
      refused++
      continue
    }
    writeFileSync(liveUrl, bak)
    const back = readFileSync(liveUrl)
    if (!bak.equals(back)) { console.log('✗ ' + name + '：恢复之后读回来不一致'); bad++; continue }
    console.log('✓ 恢复 ' + name + '：' + bak.length + ' 字节，读回一致')
    done++
  } else {
    if (!existsSync(bakUrl)) { console.log('✗ ' + name + '：备份不存在'); bad++; continue }
    let bak = null
    try { bak = readFileSync(bakUrl) } catch (e) { console.log('⚠ ' + name + '：备份读不出来（' + (e?.code ?? String(e)) + '）——**不是「一致」，是「没判」**'); bad++; continue }
    if (!liveBufSafe.equals(bak)) { console.log('✗ ' + name + '：备份与当前不一致（备份 ' + bak.length + ' / 当前 ' + liveBufSafe.length + '）—— 跑 --sync'); bad++; continue }
    done++
  }
}

if (orphan.length) {
  console.log('⚠ 备份目录里有 ' + orphan.length + ' 份**映射不到任何正式文件**：' + orphan.join(' / '))
  console.log('   ——**它们的 live 路径我不知道**（那是 basename 猜，maintainer 说不要这样做）')
  console.log('   ——要恢复它们，把对应加进 RECOVER 表或 SCAN 第三列。')
  bad++
}
if (mode !== '--sync' && mode !== '--restore') {
  console.log((bad ? '✗ ' : '✓ ') + '全部 ' + done + ' 份与备份逐字节一致' +
    (mode === '--check' ? '' : ''))
} else {
  console.log('（' + mode.slice(2) + '：成功 ' + done + ' / 已一致 ' + same + ' / 拒绝 ' + refused + ' / 坏 ' + bad + ' / 共 ' + FILES.length + '）')
}
if (bad) process.exitCode = 1
