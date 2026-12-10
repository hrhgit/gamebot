// 改分件之前先存一份整份内容。
//   node records/notes/a6-backup.mjs            # 存一份（带时间戳）
//   node records/notes/a6-backup.mjs --list     # 看现有备份
//   node records/notes/a6-backup.mjs --restore <时间戳>  # 打印/写回某一份
// a6-195：**快照是别人提交支线时才生成的，它跟不上我改内容的节奏。**
//   指纹只回答「变了没有」，不回答「原来是什么」——要回答后者只能靠内容留存。
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'

const DIR = new URL('./a6-content-backup/', import.meta.url)
// a17 那条：**清单从【目录扫描】生成，而不是从【我列的名字】生成** ——
//   他在备份这一格错了三次，三次同一个形状：「我新建了一个文件，而没想过它要不要进清单」。
//   而我今晚新建了 4 个工具，全都不在原来那份写死的清单里。
//   所以改成扫目录 + 一条排除规则（只排除「明确不是我的」和「明确不该备份的」）。
const PICK_PARTS = 'a6-'                     // content/parts/ 下以 a6- 开头的分件
const PICK_CHECKS = ['a6-watch.mjs', 'a6-field.mjs']   // 检查：只有这两份（它们是我这一片的判据）
const PICK_TOOLS = /^a6-[a-z-]+\.mjs$/       // records/notes/ 下我这一片的工具（新建的自动进来）
const TOOL_DIR = new URL('./', import.meta.url)
const root = new URL('../../content/parts/', import.meta.url)
const FILES = readdirSync(root).filter(f => f.startsWith(PICK_PARTS) && f.endsWith('.json')).map(f => f.replace(/\.json$/, ''))
const CHECKS = PICK_CHECKS
const TOOLS = readdirSync(TOOL_DIR).filter(f => PICK_TOOLS.test(f))

if (process.argv.includes('--list')) {
  if (!existsSync(DIR)) { console.log('（还没有备份）'); process.exit(0) }
  const all = readdirSync(DIR).filter(f => f.endsWith('.json'))
  console.log('备份 ' + all.length + ' 份：')
  for (const f of all.sort().slice(-12)) console.log('  ' + f)
} else if (process.argv.includes('--check')) {
  // a8 那条：**「应该有而没有」和「本来就没有」在工具看来是同一件事** ——
  // 所以这里【两边集合都算】：备份里用了哪些键，和清单里【应该有】的键，差集就是「缺的」。
  const all = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
  if (!all.length) { console.log('（还没有备份）'); process.exit(1) }
  const latest = all[all.length - 1]
  const data = JSON.parse(readFileSync(new URL(latest, DIR), 'utf8'))
  const expected = [...FILES, ...CHECKS.map(f => 'checks/' + f), ...readdirSync(TOOL_DIR).filter(f => PICK_TOOLS.test(f)).map(f => 'notes/' + f)]
  const have = Object.keys(data)
  const missing = expected.filter(k => !have.includes(k))
  const bad = []
  for (const k of have) {
    const live = k.startsWith('checks/')
      ? readFileSync(new URL(k.slice(7), new URL('../../checks/', import.meta.url)), 'utf8')
      : k.startsWith('notes/')
        ? readFileSync(new URL(k.slice(6), TOOL_DIR), 'utf8')
        : readFileSync(new URL(k + '.json', root), 'utf8')
    if (live !== data[k]) bad.push(k)
  }
  console.log('最新备份 ' + latest + '：应有 ' + expected.length + ' 项 / 实有 ' + have.length + ' 项')
  if (missing.length) { console.error('✗ 备份里缺这些（应有而没有）：' + missing.join('、') + '——**这不是「一致」，是「没判」**'); process.exitCode = 1 }
  if (bad.length) { console.error('✗ 这些与当前文件不一致（截短 / 改过 / 或备份过期）：' + bad.join('、')) ; process.exitCode = 1 }
  if (!missing.length && !bad.length) console.log('✓ ' + have.length + ' 份与当前文件逐字节一致，且应有的都在')
} else if (process.argv.includes('--restore')) {
  const at = process.argv.indexOf('--restore')
  const name = process.argv[at + 1]
  const p = new URL(name, DIR)
  if (!existsSync(p)) { console.log('找不到 ' + name); process.exit(1) }
  const data = JSON.parse(readFileSync(p, 'utf8'))
  // a17 那条：**让工具先打一遍它要读写的绝对路径** —— 不毁文件，而它证的是路径解析。
  const { fileURLToPath } = await import('node:url')
  console.log('（要写回的目标，绝对路径）')
  for (const f of Object.keys(data)) {
    const t2 = f.startsWith('checks/') ? new URL(f.slice(7), new URL('../../checks/', import.meta.url)) : f.startsWith('notes/') ? new URL(f.slice(6), TOOL_DIR) : new URL(f + '.json', root)
    console.log('  ' + fileURLToPath(t2))
  }
  // a9 第③条：**「恢复」必须自带一道闸：正式文件比快照新就拒绝** ——
  //   因为恢复最危险的时刻，正是「我刚改完、还没拍快照」的那几分钟。
  //   而那一刻屏幕上会是一条绿（restore exit=0），而我的改动已经没了。
  const force = process.argv.includes('--force')
  const refused = []
  for (const [f, body] of Object.entries(data)) {
    const liveTarget = f.startsWith('checks/') ? new URL(f.slice(7), new URL('../../checks/', import.meta.url)) : f.startsWith('notes/') ? new URL(f.slice(6), TOOL_DIR) : new URL(f + '.json', root)
    let liveLen = -1
    try { liveLen = Buffer.byteLength(readFileSync(liveTarget, 'utf8'), 'utf8') } catch { liveLen = -1 }
    const snapLen = Buffer.byteLength(body, 'utf8')
    // **而「比长度」不够**：改了内容而长度不变时，长度那道闸会放行（实测：把 3~120 改成 3~121，2811 字节 → 2811 字节）。
    // 所以判的是【内容是否一致】—— 长度只是给报错一句人话用的。
    let liveText = null
    try { liveText = readFileSync(liveTarget, 'utf8') } catch { liveText = null }
    if (!force && liveText !== null && liveText !== body) {
      refused.push(f + '（正式 ' + liveLen + ' 字节 / 快照 ' + snapLen + ' 字节' + (liveLen === snapLen ? '，**长度相同但内容不同**' : '') + '）')
      continue
    }
    const target = f.startsWith('checks/') ? new URL(f.slice(7), new URL('../../checks/', import.meta.url)) : f.startsWith('notes/') ? new URL(f.slice(6), TOOL_DIR) : new URL(f + '.json', root)
    writeFileSync(target, body)
    console.log('已写回 ' + (f.startsWith('checks/') || f.startsWith('notes/') ? f : 'content/parts/' + f + '.json') + '（' + Buffer.byteLength(body) + ' 字节）')
  }
  if (refused.length) {
    console.error('✗ 拒绝恢复这些（正式文件与快照不同——像是改完之后还没拍快照）：')
    for (const r of refused) console.error('    ' + r)
    console.error('  确实要退回去就加 --force')
    process.exitCode = 1
  } else {
    console.log('✓ 全部写回，没有一条被「正式比快照新」挡住')
  }
} else {
  if (!existsSync(DIR)) {
    // 目录不存在时先建（用一个空文件占位）
    const { mkdirSync } = await import('node:fs')
    mkdirSync(DIR, { recursive: true })
  }
  const snap = {}
  for (const f of FILES) snap[f] = readFileSync(new URL(f + '.json', root), 'utf8')
  // 检查文件也存（a6-230 的教训：文件被删时只有分件备份，恢复不了）
  const checkRoot = new URL('../../checks/', import.meta.url)
  const missing = []
  for (const f of CHECKS) {
    try { snap['checks/' + f] = readFileSync(new URL(f, checkRoot), 'utf8') }
    catch (e) { missing.push(f) }   // a8 那条：**不许静默跳过** —— 缺了就报，别让备份看起来成功而少了一份
  }
  // a17 那条的可执行版：**清单从目录扫描生成** —— 所以今晚新建的工具自动进来，不必靠我记
  for (const f of TOOLS) {
    try { snap['notes/' + f] = readFileSync(new URL(f, TOOL_DIR), 'utf8') }
    catch (e) { missing.push('notes/' + f) }
  }
  if (missing.length) {
    console.error('✗ 这些检查文件读不出来（备份会缺它们）：' + missing.join('、') + '——**这不是「备份成功」，是「没判」**')
    process.exitCode = 1
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  writeFileSync(new URL(stamp + '.json', DIR), JSON.stringify(snap, null, 2))
  console.log('已备份到 records/notes/a6-content-backup/' + stamp + '.json')
  for (const f of FILES) console.log('  ' + f + '.json：' + Buffer.byteLength(snap[f]) + ' 字节')
}