// records/audits/a17-patch.mjs
// 用途：一个文件的多处替换，**失败时文件一个字都不改**（a8 的 a8-patch.mjs 形态）。
// 三步：① 事前锚恰好 1 次 ② 逐处读回核新串在 ③ 全部通过才 writeFileSync ④ 落盘后再读回一次
// 用法：node records/audits/a17-patch.mjs <目标文件> <补丁JSON文件>
//   补丁 JSON：[{ from: '旧串', to: '新串' }, …]
//   输出：逐处 ✓/✗；任一处失败 → 不落盘 + exit 1
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

const target = process.argv[2]
const patchFile = process.argv[3]
if (!target || !patchFile) { console.error('用法：node records/audits/a17-patch.mjs <目标文件> <补丁JSON>'); process.exit(1) }

const original = readFileSync(target, 'utf8')
const patches = JSON.parse(readFileSync(patchFile, 'utf8'))
let text = original
const failed = []

patches.forEach((patch, index) => {
  const at = index + 1
  const hits = text.split(patch.from).length - 1
  if (hits !== 1) { failed.push('第 ' + at + ' 处：旧串出现 ' + hits + ' 次（要求恰好 1 次）'); console.log('✗ 第 ' + at + ' 处：旧串出现 ' + hits + ' 次——这一处不动，后面的也不做'); return }
  const next = text.split(patch.from).join(patch.to)
  if (!next.includes(patch.to)) { failed.push('第 ' + at + ' 处：替换之后读不到新串'); console.log('✗ 第 ' + at + ' 处：替换之后读不到新串'); return }
  // a4：若新旧有包含关系，核「旧串不在」会误报——所以有包含关系就跳过这一步
  if (!patch.to.includes(patch.from) && !patch.from.includes(patch.to) && next.includes(patch.from)) { failed.push('第 ' + at + ' 处：替换之后旧串还在'); console.log('✗ 第 ' + at + ' 处：替换之后旧串还在'); return }
  text = next
  console.log('✓ 第 ' + at + ' 处')
})

if (failed.length) {
  console.error('✗ ' + failed.length + ' 处失败——文件一个字都没改（原样 ' + original.length + ' 字）')
  process.exitCode = 1
} else {
  const temp = target + '.' + randomUUID() + '.tmp'
  writeFileSync(temp, text, { flag: 'wx' })
  // a16/a17：renameSync 在 Windows 上可能 EPERM（占用）。抄 publish.mjs 的重试：50/100/150ms 三次。
  let renamed = false
  for (const wait of [0, 50, 100, 150]) {
    if (wait) await new Promise(resolve => setTimeout(resolve, wait))
    try { renameSync(temp, target); renamed = true; break }
    catch (error) { if (error?.code !== 'EPERM') throw error }
  }
  try { if (!renamed) throw new Error('renameSync 三次重试都 EPERM——正式文件没改，临时文件在 ' + temp) } finally { if (renamed) rmSync(temp, { force: true }) }
  const back = readFileSync(target, 'utf8')
  if (back !== text) { console.error('✗ 落盘之后读回与内存里的不一致'); process.exitCode = 1 }
  else console.log('✓ 逐处生效并落盘：' + patches.length + ' 处（' + original.length + ' → ' + text.length + ' 字）')
}