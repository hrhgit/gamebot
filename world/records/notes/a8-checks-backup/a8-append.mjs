/*
 * a8 追加式改记录：读-改-写在同一进程里完成，写完立刻回读核对。
 * 不整份重写历史文件（决定 / journal / 速查页），避免「读的时候已经过期」。
 *
 * 为什么这条路对多大的文件都安全（a13 说穿的）：
 *   **危险的不是「字符串拼接」这个动作，是「拼接的原料来自 read 工具」**——
 *   read 工具拿到的是被截到约 50KB 的那一份；而这里 current 来自 readFileSync，是全量。
 *   原料全量 → 怎么拼都行；原料被截 → 拼得再小心也丢。
 *
 * 用法：
 *   node records/audits/a8-append.mjs <相对路径> <追加文本文件>
 * 只追加；若目标文件在两次 stat 之间变过（别人刚写），放弃并在下一次重跑。
 */
import { readFileSync, writeFileSync, statSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const [, , target, addition] = process.argv
if (!target || !addition) {
  console.log('用法：node records/audits/a8-append.mjs <目标文件> <追加文本文件>')
  process.exitCode = 0
  process.exit()
}

const before = statSync(target).mtimeMs
const sizeBefore = statSync(target).size
const current = readFileSync(target, 'utf8')   // ← 全量，不是 read 工具那份
const add = readFileSync(addition, 'utf8')
const next = current.replace(/\s*$/, '\n') + add.replace(/^\s*/, '')

// 回读核对：原内容一字不少、且确实变长了
const after = statSync(target).mtimeMs
if (after !== before) {
  console.log('放弃：目标文件在读取之后被别人改过，请重跑。')
  process.exitCode = 0
  process.exit()
}
// a9 + content/README「用脚本发布共用 JSON」：
//   **writeFileSync 不是原子的**——它先截断再写，中间那一刻任何人读到都是半份。
//   按 README 的规范：**同目录唯一 .tmp + flag:'wx'（独占创建，防撞）+ rename 替换 + finally 清理**。
const tmp = target + '.' + randomUUID() + '.tmp'
writeFileSync(tmp, next, { flag: 'wx' })
try {
  // a21 两进程实测 + maintainer 定的规范：
  //   **rename 覆盖时另一边正在读，Windows 上会抛 EPERM**（实测：直接 writeFileSync 有 4.7% 的读
  //   会读到坏 JSON；tmp+rename 一次都不坏，但可能 EPERM 失败）。所以两条要一起用。
  //   重试节奏按规范：**等 50 / 100 / 150ms，最多三次**；耗尽或非 EPERM 照常抛，
  //   且**保留同一个 .tmp 与原正式文件**（下面 finally 只删 .tmp，不碰 target）。
  //   我原来写的 20 次 × 50ms 比规范激进，且那个「20」是我自己加的，没有依据。
  const waits = [50, 100, 150]
  let ok = false
  for (let i = 0; i < waits.length && !ok; i++) {
    try { renameSync(tmp, target); ok = true }
    catch (e) {
      if (e.code !== 'EPERM' && e.code !== 'EBUSY') throw e
      await new Promise(r => setTimeout(r, waits[i]))
    }
  }
  if (!ok) throw new Error('重命名失败：三次重试（50/100/150ms）都遇到 EPERM——正式文件保持原样，请稍后重跑')
} finally {
  rmSync(tmp, { force: true })
}

const reread = readFileSync(target, 'utf8')
const keptOld = current.replace(/\s*$/, '').length === reread.indexOf(add.replace(/^\s*/, '')) || reread.startsWith(current.replace(/\s*$/, ''))
const sizeAfter = statSync(target).size

// 字节差核对（a8 那条「格式变了 vs 内容丢了」的落地）：
// 追加法只该长大「新增部分 + 一个换行」，多出来或少出来都说明有问题。
const expected = sizeBefore + Buffer.byteLength(add.replace(/^\s*/, ''), 'utf8') + (current.endsWith('\n') ? 0 : 1)
const delta = sizeAfter - sizeBefore
console.log('回读核对：原内容保留 = ' + keptOld + '；新增 ' + add.length + ' 字符；现共 ' + reread.length + ' 字符。')
console.log('字节核对：' + sizeBefore + ' → ' + sizeAfter + '（+' + delta + '，预期 +' + (expected - sizeBefore) + '）' +
  (Math.abs(delta - (expected - sizeBefore)) <= 2 ? ' ✓' : ' ⚠ 差得比预期多，去看一眼'))
if (!keptOld) process.exitCode = 1
