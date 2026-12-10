#!/usr/bin/env node
// 我这片（a16）的跨进程备份核对器。只读，不改任何文件。
//
// 为什么需要它（a9 那条「finally 派要补留下跨进程的副本」）：
//   我所有反事实的恢复源都是同一次执行里第一行读到的字符串（try/finally）。
//   这套做法在「脚本被杀 / finally 没跑到」时没有任何东西会告诉我，文件会停在改过的状态。
//   而现在这份快照是跨进程的——但**快照本身也会过期**（a9 的「正式比快照新」那一格）。
//
// 用法：
//   node records/audits/a16-snapshot.mjs            # 核对：报告每份文件的现状与快照的差异
//   node records/audits/a16-snapshot.mjs --save     # 重新拍快照（会覆盖旧快照）
//
// 判断规则（**不自动恢复**，只报告 —— 恢复是人的决定，因为「哪一份是对的」脚本不知道）：
//   一致          → 打印 ✓
//   比快照长/内容变了 → 打印「正式比快照新」（这是正常的一天，说明我在改内容）
//   比快照短        → 打印「**可疑：可能被截断**」，exit 1

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'

const root = process.cwd()
const dir = path.join(root, '.team', 'a16-snap')
const manifestPath = path.join(dir, 'manifest.json')
const save = process.argv.includes('--save')

const FILES = [
  'content/parts/a16-shrine.json',
  'records/starts/shrine-entry.json',
  'records/starts/shrine-kept.json',
  'records/starts/shrine-lamp-out.json',
  'records/starts/shrine-vigil-left.json',
  'checks/a16-shrine.mjs',
  'records/outlines/a16.json',
]

const sha = buffer => createHash('sha256').update(buffer).digest('hex').slice(0, 12)

if (save) {
  mkdirSync(dir, { recursive: true })
  const manifest = {}
  for (const file of FILES) {
    const buffer = readFileSync(path.join(root, file))
    writeFileSync(path.join(dir, path.basename(file)), buffer)
    manifest[path.basename(file)] = { from: file, bytes: buffer.length, sha256: sha(buffer), at: new Date().toISOString() }
  }
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n')
  console.log('已拍快照：' + FILES.length + ' 份 → .team/a16-snap')
  process.exit(0)
}

if (!existsSync(manifestPath)) {
  console.error('没有快照（.team/a16-snap/manifest.json 不存在）。先跑一次 --save。')
  process.exit(2)
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
let same = 0
let newer = 0
let suspicious = []
console.log('快照核对（快照拍于 ' + Object.values(manifest)[0]?.at + '）')
for (const [name, pin] of Object.entries(manifest)) {
  let buffer
  try { buffer = readFileSync(path.join(root, pin.from)) }
  catch { suspicious.push(name + '（文件已不在：' + pin.from + '）'); continue }
  const now = sha(buffer)
  if (now === pin.sha256 && buffer.length === pin.bytes) { same++; console.log('  ✓ ' + name.padEnd(22) + '与快照一致') }
  else if (buffer.length > pin.bytes) { newer++; console.log('  · ' + name.padEnd(22) + '比快照长（' + pin.bytes + ' → ' + buffer.length + ' 字节）——正常，说明改过') }
  else if (buffer.length < pin.bytes) {
    suspicious.push(name + '（快照 ' + pin.bytes + ' 字节，现在 ' + buffer.length + ' 字节，少了 ' + (pin.bytes - buffer.length) + '）')
    console.log('  ✗ ' + name.padEnd(22) + '**比快照短**')
  } else { newer++; console.log('  · ' + name.padEnd(22) + '字节数相同而内容变了（改了同样长度的内容）') }
}
console.log('')
console.log('一致 ' + same + ' / 改了 ' + newer + ' / 可疑 ' + suspicious.length + ' / 共 ' + Object.keys(manifest).length)
if (suspicious.length) {
  console.error('⚠ 可疑（可能是截断或被误恢复）：' + suspicious.join('；'))
  console.error('  快照里的那一份还在 .team/a16-snap/，但**不要自动覆盖**——先确认哪一份是对的。')
  process.exit(1)
}
console.log('没有比快照短的文件。**这不等于「内容对」——它只回答「有没有东西变少了」。**')
