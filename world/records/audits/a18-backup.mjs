// 备份我不该丢的文件（a6 那条「备份不覆盖的文件，等于没有备份」，2026-12-03）
//
// a6 的事故：一个 while 边界永不成立 → splice 从第 s 行删到文件尾 → 1652 行变 64 行。
// 而他的备份只存内容分件，没有一份是 .mjs —— 所以「我有备份」和「我备份了那个会坏的文件」是两件事。
//
// a8 的两个缺陷（2026-12-03）在这份工具里都存在过，已修：
//   ① 文件被删掉时，工具读不出来 —— 那必须报「没判」，不是「一致」
//   ② --restore 自己也先读正式文件 —— 而被恢复的文件本来就可能不存在（那正是要恢复的情形）
//
// 用法：node records/audits/a18-backup.mjs            → 写备份
//       node records/audits/a18-backup.mjs --check    → 只比对，不写（读不出来的报「没判」）
//       node records/audits/a18-backup.mjs --restore  → 从备份写回（只读备份，不读正式文件）
//       node records/audits/a18-backup.mjs --paths    → 只打绝对路径，不读写
//
// ⚠ 演练要分别做两种：① 把文件【截短】（a6 的 splice 事故）② 把文件【删掉】（a8 那条「读不出来」）。
//    两者对工具是两件事：截短 → 内容不一致；删掉 → 读不出来。我第一版只演练了①，于是②的缺陷没被发现。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

// a17 那条（2026-12-03）：--paths 打的是绝对路径，而读写用的还是相对路径 ——
// 所以「路径解析对不对」这件事证了，却没用它。现在所有读写都走 resolve(ROOT, rel)。
const ROOT = process.cwd()
const A = (p) => path.resolve(ROOT, p)
// a8 那条（2026-12-03）：工具没有兜底 → 它写坏时屏幕上只有栈，而那和「工具没跑」是两回事。
// ⚠ 边界：这个兜底只覆盖【模块求值之后】的一切——语法错发生在求值之前，它连这里都到不了。
process.on('uncaughtException', (e) => {
  const st = (e && e.stack) || String(e)
  const m = /at .*?\.mjs:(\d+):\d+/.exec(st)
  console.error('✗ 这个脚本自己抛了：' + ((e && e.message) || e))
  if (m) console.error('  它在第 ' + m[1] + ' 行——「有栈」说明它跑到了那一行，而栈不说「这一行是我拼错的」')
  console.error('  这一屏不是「世界的问题」，是「我这条工具写坏了」——换世界不改它。')
  process.exit(1)
})

const DIR = 'records/audits/a18-backup'
// a9/a17 那条（2026-12-03）：「清单是我列的」→ 越新、越大的文件越容易不在上面。
// 我核了检查读的 18 个文件：其中【我的】只有两个不在清单里——notes（7673 行，我每晚写）和审计日志。
// 别人的/共享的（starts / branch-proofs / world.json / numbers）不归我备份。
const TARGETS = [
  'checks/a18-three-trees.mjs',
  'content/parts/a18-three-trees.json',
  'records/outlines/a18.json',
  'records/notes/a18-三棵树速查.md',        // 我每晚往这里写，而它原来不在备份里
]
const fp = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12)
const bakName = (t) => path.basename(t).replace(/\./g, '_') + '.bak'
const readOrNull = (p) => { try { return fs.readFileSync(p, 'utf8') } catch { return null } }

fs.mkdirSync(A(DIR), { recursive: true })
// a17 那条：先打一遍我实际要读写的那几对【绝对路径】——不毁文件，证的是路径解析。
if (process.argv.includes('--paths')) {
  console.log('当前工作目录：' + process.cwd())
  for (const t2 of TARGETS) {
    console.log('  读  ' + path.resolve(t2))
    console.log('  写  ' + path.resolve(DIR, bakName(t2)))
  }
  process.exit(0)
}
const checkOnly = process.argv.includes('--check')
const doRestore = process.argv.includes('--restore')
const force = process.argv.includes('--force')

let written = 0, same = 0, restored = 0, unjudged = 0
const problems = []

// 反向集合（a8 缺陷① 的修法）：备份目录里有、而 TARGETS 里没有的，也要报出来——
// 否则「应该有而没有」在工具看来是「本来就没有」。
const inBak = fs.readdirSync(A(DIR)).filter(f => f.endsWith('.bak'))
const expectBak = new Set(TARGETS.map(bakName))
const extraBak = inBak.filter(f => !expectBak.has(f))

for (const t of TARGETS) {
  const dest = path.join(DIR, bakName(t))
  const had = readOrNull(dest)          // 备份那份
  const src = readOrNull(t)             // 正式那份（可能不存在——那正是要恢复的情形）

  // 一致就跳过（三种模式下都一样）：restore 模式不该去「恢复」本来就不需要恢复的。
  if (had !== null && src === had) { same++; continue }

  if (doRestore) {
    // a8 缺陷② 的修法：restore 模式不依赖正式文件存在
    if (had === null) { problems.push('✗ 备份不存在，无法恢复：' + t); continue }
    // a17/a4 第③条（2026-12-03）：正式文件比备份【长】且以备份为前缀 = 我（或别人）追加过东西。
    // 这时 --restore 会静默把追加的内容抹掉——所以要拒绝，除非显式 --force。
    // 判据：「当前文件比备份长」就拒绝。
    // ⚠ 这是一条【启发式】，而它的盲区要写明：它抓「追加」和「中间插入」，但抓不到
    //   「等长替换」（那两种要靠 --check 的指纹差异发现，而 --restore 会照旧覆盖）。
    // a9 那条③的另一半（2026-12-03）：只抓「变长」不够——「变短」和「等长替换」同样是「改完之后还没拍快照」，
    // 而它们被盲目覆盖时，屏幕上也写着「✓ 恢复」。所以判据改成【只要正式文件和备份不一致，就拒绝】。
    // 要覆盖的前提只有一个：你明确知道自己在退回去（--force）。
    if (src !== null && src !== had && !force) {
      const dir = src.length > had.length ? '多 ' + (src.length - had.length) + ' 字节'
        : src.length < had.length ? '少 ' + (had.length - src.length) + ' 字节'
        : '等长但内容不同';
      problems.push('✗ ' + t + '：正式文件和备份不一致（' + dir + '）——像是改完之后还没拍快照。拒绝覆盖；确实要退回去就加 --force');
      continue
    }
    fs.writeFileSync(A(t), had)
    const back = readOrNull(t)          // 读回核对（a1 那条）
    if (back !== had) { problems.push('✗ 恢复后读回不一致：' + t); continue }
    console.log('✓ 恢复 ' + t + ' ← ' + dest + '（' + Buffer.byteLength(had, 'utf8') + ' 字节 / 指纹 ' + fp(had) + '）' + (force ? '【--force】' : ''))
    restored++
    continue
  }

  // a8 缺陷① 的修法：正式文件读不出来 → 报「没判」，不是「一致」
  if (src === null) { unjudged++; problems.push('⚠ ' + t + '：当前文件读不出来（ENOENT）——不是「一致」，是「没判」'); continue }
  if (had === null) { problems.push('✗ ' + t + '：还没有备份' + (checkOnly ? '' : '（本次会建）')) ; if (checkOnly) continue }

  if (had === src) { same++; continue }
  if (checkOnly) { problems.push('✗ 备份与当前不一致：' + t + '（备份 ' + (had === null ? '不存在' : fp(had)) + ' / 当前 ' + fp(src) + '）'); continue }

  fs.writeFileSync(A(dest), src)
  const back = readOrNull(dest)
  if (back !== src) { problems.push('✗ 读回不一致：' + dest); continue }
  written++
  console.log('✓ 备份 ' + t + ' → ' + dest + '（' + Buffer.byteLength(src, 'utf8') + ' 字节 / 指纹 ' + fp(src) + '）')
}

for (const p of problems) console.error(p)
if (extraBak.length) console.error('⚠ 备份目录里有 ' + extraBak.length + ' 份不在 TARGETS 里（不是错，但要看见）：' + extraBak.join(', '))

const bad = problems.filter(p => p.startsWith('✗')).length
console.log(doRestore
  ? '恢复完成：恢复 ' + restored + ' / 已一致 ' + same + ' / 没判 ' + unjudged + ' / 共 ' + TARGETS.length
  : checkOnly
  ? '备份核对：一致 ' + same + ' / 没判 ' + unjudged + ' / 坏 ' + bad + ' / 共 ' + TARGETS.length
  : '备份完成：新写 ' + written + ' / 已一致 ' + same + ' / 没判 ' + unjudged + ' / 共 ' + TARGETS.length)
if (bad > 0) process.exitCode = 1