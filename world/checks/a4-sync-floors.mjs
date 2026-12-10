// a4 · 同步自锚的两个下限（a18/a17：手算那一步是我今晚错了四次的地方）
// 用法：node checks/a4-sync-floors.mjs            （只报，不写）
//       node checks/a4-sync-floors.mjs --write    （写回并读回核对）
import { readFileSync, writeFileSync } from 'node:fs'
const cp = new URL('./a4-consistency.mjs', import.meta.url)
const t = readFileSync(cp, 'utf8')
const lines = t.split('\n')
const n = lines.length
const heads = []
lines.forEach((l, i) => { if (/^\/\* [一二三四五六七八九十百]+、/.test(l)) heads.push(i) })
const cnt = heads.length
const sizes = []
for (let k = 0; k < cnt; k += 1) sizes.push((k + 1 < cnt ? heads[k + 1] : n) - heads[k])
sizes.sort((a, b) => a - b)
if (!cnt) { console.error('✗ 没有节头，这条同步没有意义'); process.exitCode = 1; throw new Error('停下') }
const oldF = Number(t.match(/const floor = (\d+)/)[1])
// a1：验「它是数字」不够——还要验「它在合法域里」。下限必须是【正整数且 ≤ 当前行数】：
if (!Number.isInteger(n) || n < 1) { console.error('✗ 算出来的下限不在合法域里：' + n + '（应是正整数）——写回去会让自锚永远失效而不报错'); process.exitCode = 1; throw new Error('停下') }
if (!Number.isInteger(cnt) || cnt < 1) { console.error('✗ 算出来的节数不在合法域里：' + cnt + '（应是正整数）'); process.exitCode = 1; throw new Error('停下') }
const oldH = Number(t.match(/heads\.length < (\d+)/)[1])
console.log('行数', oldF, '→', n, '| 节数', oldH, '→', cnt, '| 最小节', sizes[0], '| 余量', n - oldF)
if (!process.argv.includes('--write')) { console.log('（只报；加 --write 才写回）'); process.exit(0) }
let out = t.replace(new RegExp('const floor = ' + oldF), 'const floor = ' + n)
out = out.replace(new RegExp('heads\\.length < ' + oldH), 'heads.length < ' + cnt)
writeFileSync(cp, out)
const back = readFileSync(cp, 'utf8')
const bf = Number(back.match(/const floor = (\d+)/)[1])
const bh = Number(back.match(/heads\.length < (\d+)/)[1])
  const backLines2 = back.split('\n').length
  // a1 第②层：回读之后再算一次最小节，和写回前算的比——口径一旦分开，重算的结果就会不同
  const backHeads2 = []
  back.split(String.fromCharCode(10)).forEach((line, k) => { if (/^\/\* [一二三四五六七八九十百]+、/.test(line)) backHeads2.push(k) })
  const backSizes2 = []
  for (let k = 0; k < backHeads2.length; k += 1) backSizes2.push((k + 1 < backHeads2.length ? backHeads2[k + 1] : back.split(String.fromCharCode(10)).length) - backHeads2[k])
  backSizes2.sort((a, b) => a - b)
  if (backLines2 !== n || backSizes2[0] !== sizes[0]) { console.error('✗ 读回核对失败：写回后 ' + backLines2 + ' 行 / 最小节 ' + backSizes2[0] + '，而我算的是 ' + n + ' 行 / 最小节 ' + minGap + '——两次数法不一致或写坏了'); process.exitCode = 1; throw new Error('停下') }
if (bf !== n || bh !== cnt) { console.error('✗ 读回核对失败：行数下限 ' + bf + ' / 节数下限 ' + bh); process.exitCode = 1; throw new Error('停下') }
console.log('✓ 已同步并读回核对：行数下限 ' + bf + ' / 节数下限 ' + bh)