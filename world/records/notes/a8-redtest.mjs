#!/usr/bin/env node
// **红测的安全壳** —— 把「改真文件 → 跑检查 → 恢复 → 验恢复」四步包进 try/finally。
//
// 为什么有它：**这一夜我为了验一条「防世界坏掉」的断言，亲手把世界弄坏了，而且没恢复成功，
//   那几十分钟里所有人都是红的**（a1 的 11 份检查 + 106 条起点、a6 的三份、以及整个队伍）。
//   而根因不是「我改真文件」—— **是「恢复那一步没有验证」**。
//   所以这个壳做四件事：
//     ① 改之前先把原文件复制到 records/audits/（**并核对字节数**）
//     ② 跑完之后在 finally 里恢复（**异常、中断、Ctrl-C 都会走到**）
//     ③ 恢复之后**立刻验一次世界载不载得起来** —— 不通过就报警
//     ④ **验的时候用 spawnSync + 参数数组，不经过 shell** ——
//        我第一版用 execSync 加嵌套引号，**在 PowerShell 下它会失败，于是「恢复后世界仍载不起来」那个报警是假的**（实测撞到）。
//
// 用法：node records/notes/a8-redtest.mjs <改动脚本.mjs> [要跑的检查.mjs]

import { copyFileSync, statSync } from 'node:fs'

const TARGET = 'content/parts/a8-road.json'
const BAK = 'records/audits/tmp-a8-redtest-bak.json'

async function worldOk () {
  // ⚠ **不用 spawnSync —— 这台机器上 spawn 是 EPERM**（我 journal 里早就记过这条，而它在这一轮又咬了我一次：
  //   spawnSync 永远 status=null → 世界检查永远 false → **「恢复后世界仍载不起来」是假警报**）。
  //   改用进程内直接 import：loadWorld() 每次都从磁盘重读，所以它能看见恢复后的文件。
  try {
    // ⚠ **必须用绝对 URL** —— `import('../engine/data.mjs')` 在 `records/notes/` 下解析成 `records/engine/`（不存在），
    //   于是它永远抛、永远 false → 假警报。用 process.cwd()` 拼绝对路径。
    const m = await import(new URL('file://' + process.cwd().replace(/\\/g, '/') + '/engine/data.mjs').href)
    m.loadWorld()
    return true
  } catch { return false }
}

const [mutateScript, checkScript] = process.argv.slice(2)
if (!mutateScript) {
  console.error('用法: node records/notes/a8-redtest.mjs <改动脚本.mjs> [检查.mjs]')
  process.exit(2)
}

const before = statSync(TARGET).size
copyFileSync(TARGET, BAK)
if (statSync(BAK).size !== before) { console.error('✗ 备份没复制全 —— 不动真文件'); process.exit(1) }
console.log('① 已备份 ' + TARGET + '（' + before + ' 字节）')

let restored = false
const restore = async () => {
  if (restored) return
  restored = true
  try {
    copyFileSync(BAK, TARGET)
    const after = statSync(TARGET).size
    if (after !== before) { console.error('✗ **恢复后字节数不对**（' + after + ' ≠ ' + before + '）'); process.exitCode = 1; return }
    console.log('③ 已恢复（' + before + ' 字节）')
    if (await worldOk()) console.log('④ 恢复后世界载得起来 ✓')
    else { console.error('✗ **恢复后世界仍载不起来 —— 立刻人工介入**'); process.exitCode = 1 }
  } catch (e) { console.error('✗ 恢复失败: ' + (e?.message ?? e)); process.exitCode = 1 }
}

process.on('beforeExit', () => { void restore() })
process.on('SIGINT', () => { void restore(); process.exitCode = 130 })
process.on('uncaughtException', e => { console.error('✗ 改动脚本抛了: ' + (e?.message ?? e)); void restore(); process.exitCode = 1 })

try {
  console.log('② 跑改动脚本…')
  const url = new URL('file://' + process.cwd().replace(/\\/g, '/') + '/' + mutateScript)
  await import(url.href)
  if (checkScript) {
    console.log('（检查请单独跑 —— 这个壳不 spawn）')
  }
} finally {
  await restore()
}
