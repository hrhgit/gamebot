// records/notes/a17-backup.mjs
// 用途：逐份校验 .team/a17-snap/ 与当前文件是否逐字节一致；--restore 把备份全部写回；--check 只比不写；--paths 打出绝对路径。
// 为什么要有这个：a6 把 checks/a6-field.mjs 删到 64 行，而他的备份只存分件、不含 .mjs（a6 事故）。
// 形态抄 a4：默认 = 校验；--restore = 全部写回；--check = 只比不写（同默认，保留别名）；--paths = 看路径。
// ⚠ a4 的关键一条：所有读写都必须走 resolve(ROOT, rel)，否则从别的目录跑会写错地方。
//   （我第一版就是这样：--paths 打的是绝对路径，而 copyFileSync / readFileSync 用的是相对路径——
//     所以「路径解析对不对」这件事我证了，却没【用它】。a4 的现场正是这个。）
import { copyFileSync, readFileSync, existsSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

// a4/a8：ROOT 可被 --root 覆盖，这样工具能指向副本（红测必需——否则要红测就得先毁正式文件）。
const rootArg = process.argv.indexOf('--root')
const ROOT = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const pairs = [
  ['checks/a17-bell.mjs', '.team/a17-snap/a17-bell.mjs'],
  ['content/parts/a17-bell.json', '.team/a17-snap/a17-bell.json'],
  ['records/audits/a17-sync-floor.mjs', '.team/a17-snap/a17-sync-floor.mjs'],
  ['records/outlines/a17.json', '.team/a17-snap/a17-outlines.json'],
  ['records/decisions/a17.md', '.team/a17-snap/a17-decisions.md'],
  // notes 是读者第一个入口，而今天刚追加了「判绿四样」那一节——它也该在备份里。
  ['records/notes/a17-bell.md', '.team/a17-snap/a17-notes.md'],
  // a8/a4：今天新建的 patch 工具也在清单里——「备份不覆盖的文件等于没有备份」。
  ['records/audits/a17-patch.mjs', '.team/a17-snap/a17-patch.mjs'],
  // a9 那条的可执行版：清单里也该有备份工具自己（它不在它写的目录里，所以不递归——a4 的第⑤格）。
  ['records/notes/a17-backup.mjs', '.team/a17-snap/a17-backup.mjs'],
  // 抓稿也是输入（判绿四样从它取片段），它坏了「阳性」就没了。
  ['records/notes/a17-real-output.txt', '.team/a17-snap/a17-real-output.txt'],
]
const absolute = pairs.map(([live, snap]) => [resolve(ROOT, live), resolve(ROOT, snap)])
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 12)

if (process.argv.includes('--paths')) {
  console.log('ROOT = ' + ROOT)
  for (const [live, snap] of absolute) console.log('  ' + live + '  <-  ' + snap)
  process.exit(0)
}

const mode = process.argv[2] ?? '--check'

if (mode === '--restore') {
  let restored = 0
  let sameCount = 0
  for (const [live, snap] of absolute) {
    if (!existsSync(snap)) { console.error('✗ ' + snap + ' 不存在——这份没被备份'); process.exitCode = 1; continue }
    // a17 第⑧格：备份比正式【旧】时不许恢复——否则会把你刚写的东西退回去，
    // 而校验还会报「一致」，因为一致的是「正式 = 备份」也就是说两边都是旧的。
    // 内容一致 → 本来就没事，跳过（不算错）；内容不同而备份不比正式新 → 拒绝。
    const sameNow = existsSync(live) && readFileSync(live, 'utf8') === readFileSync(snap, 'utf8')
    if (sameNow) { sameCount += 1; console.log('= ' + live + '：已与备份一致，跳过'); continue }
    // a4/a18 的取舍：『截短』和『删掉』都要能恢复（那是最该恢复的场景）；
    // 只有『正式文件比备份长，且备份的前 200 字是它的前缀』（= 我只是往后追加了）才拒绝——那是「会把你刚写的退回去」的唯一情形。
    const liveText = existsSync(live) ? readFileSync(live, 'utf8') : ''
    const snapText = readFileSync(snap, 'utf8')
    const looksAppended = existsSync(live) && liveText.length > snapText.length && liveText.startsWith(snapText.slice(0, Math.min(200, snapText.length)))
    if (looksAppended && !process.argv.includes('--force')) {
      console.error('✗ 拒绝恢复 ' + live + '：正式文件看起来是备份【往后追加】的（正式 ' + liveText.length + ' 字 / 备份 ' + snapText.length + ' 字）——恢复会把你追加的那段退回去，真要退回请加 --force。⚠ 这条判据的盲区：它只抓「前缀追加」，抓不到「中间插入」和「等长替换」——那些情形下它会照旧覆盖（a18：盲区要写出来）')
      process.exitCode = 1
      continue
    }
    copyFileSync(snap, live)
    const back = readFileSync(live, 'utf8')
    const want = readFileSync(snap, 'utf8')
    if (back !== want) { console.error('✗ ' + live + ' 写回之后与备份不一致'); process.exitCode = 1 }
    else { restored += 1; console.log('✓ 恢复 ' + live + '（' + want.split(String.fromCharCode(10)).length + ' 行，哈希 ' + digest(want) + '）') }
  }
  console.log('恢复 ' + restored + ' 份；本来就一致 ' + sameCount + ' 份；共 ' + absolute.length + ' 份')
} else {
  let same = 0
  for (const [live, snap] of absolute) {
    if (!existsSync(live) || !existsSync(snap)) { console.error('✗ 缺文件：' + live + ' 或 ' + snap); process.exitCode = 1; continue }
    const a = digest(readFileSync(live, 'utf8'))
    const b = digest(readFileSync(snap, 'utf8'))
    if (a !== b) { console.error('✗ ' + live + '：备份与当前不一致（备份 ' + b + ' / 当前 ' + a + '）'); process.exitCode = 1 }
    else { same += 1; console.log('✓ ' + live + '（' + a + '）') }
  }
  console.log('逐份一致 ' + same + '/' + absolute.length + ' 份' + (same === absolute.length ? '——备份覆盖这几份，且与当前逐字节一致' : ''))
}