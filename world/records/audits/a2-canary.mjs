import { readFileSync, writeFileSync, rmSync, mkdtempSync, cpSync, renameSync, existsSync, readdirSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
/*
 * 反事实：**在临时世界里改**，不碰正式文件（2026-12-02，maintainer 的口径）
 *
 * 为什么不改正式的：原子发布只挡「半份 JSON」；**别的检查仍可能读到「完整但有意变异」的分件**
 * （a21 那 4.7% 是半份；这里的问题是另外一类——文件是好的，但内容被我故意改坏了）。
 *
 * 退出码约定：
 *   0  反事实生效且子脚本绿      1  反事实生效且子脚本红（预期）
 *   2  工具自身发现问题（锚看不见改动 / 未通过）
 *   3  复制失败                    4  替换内容不是合法 JSON
 *   6  副本里改完与原文逐字节相同（replace 没命中，什么都没改）
 *
 * 用法：node records/audits/a2-canary.mjs <目标相对路径> <替换内容文件> <脚本> [参数...]
 *   例：node records/audits/a2-canary.mjs content/parts/a2-marsh.json repl.json records/audits/a2-then-shapes.mjs
 *
 * 做四件事：
 *   ① 把 content/ records/starts/ api.mjs engine/ grammar/ numbers/ checks/kit/ content/model.mjs 复制到临时目录
 *   ② 在副本上换掉目标文件
 *   ③ 在副本里跑脚本（cwd = 副本；脚本用相对路径就能读到副本的分件）
 *   ④ 删整个副本（finally）
 */
// 静默「有意的早退」（和检查脚本同一套）：只吞自己抛的哨兵，真异常照抛
process.on('uncaughtException', e => { if (e?.__quiet) process.exit(process.exitCode ?? 1); throw e })
const [rel, replacement, script, ...args] = process.argv.slice(2)
if (!rel || !replacement) { console.error('用法: a2-canary.mjs <目标相对路径> <替换内容文件> [脚本] [参数...]'); process.exit(2) }
const root = process.cwd()
const stage = mkdtempSync(join(tmpdir(), 'a2-world-'))
// ⑤ a21：不猜清单——全复制（排除临时文件/依赖/隐藏目录），
//    因为「漏一个目录」的症状是 ERR_MODULE_NOT_FOUND，看起来像「我的改动作坏了」。
const SKIP = /(^|\/)(tmp-|node_modules|\.)/ 
const allTop = readdirSync(root).filter(x => !SKIP.test(x))
const copy = allTop.filter(x => x !== 'records' && !x.endsWith('.tmp'))
// records 只复制需要的两个（副本里跑检查不需要审读快照）
const copyRecords = ['starts', 'story.json']
let failed = false
let savedForProof = null
try {
  for (const p of copy) {
    try { cpSync(join(root, p), join(stage, p), { recursive: true }) } catch (e) { console.error('复制失败 ' + p + '：' + e.message); process.exit(3) }
  }
  for (const p of copyRecords) {
    try { cpSync(join(root, 'records', p), join(stage, 'records', p), { recursive: true }) } catch (e) { console.error('复制失败 records/' + p + '：' + e.message); process.exit(3) }
  }
  // 要跑的脚本本身也要复制进副本（否则它从正式路径跑，读的是正式世界）
  if (script) {
    const relScript = script.replace(/\\/g, '/')
    try { cpSync(join(root, relScript), join(stage, relScript), { recursive: true }) } catch (e) { console.log('⚠ 脚本复制失败：' + e.message) }
  }
  // ② a17 的毒测试：**不用单独做**——「我在副本里注入的错误让检查响了」本身就是毒测试。
  //    如果脚本跑的是正式世界，注入的错误不会出现、检查不会响（我那三次假绿就是这样）。
  //    硬证据是这条：脚本必须从 stage 跑（下面 runFromStage）。

  // ②a a17/maintainer：在副本里打一个唯一标记，证明「跑的确实是副本」。
  //     前半是「走对了路」；后半（故障是否击中预期断言）由调用者看输出判。
  const STAMP = '★副本-' + randomUUID().slice(0, 8)
  {
    const stampPath = join(stage, 'api.mjs')
    const st = readFileSync(stampPath, 'utf8')
    writeFileSync(stampPath, "console.error('" + STAMP + "')\n" + st)
  }
  let incoming
  try { incoming = readFileSync(replacement, 'utf8') } catch (e) {
    console.error('✗ 读不到替换内容 ' + replacement + '：' + e.message)
    process.exitCode = 3
    throw Object.assign(new Error('a2-canary-abort'), { __quiet: true })
  }
  const saved = readFileSync(join(root, rel), 'utf8')
  savedForProof = saved
  // 内存校验 + 原子换（在同一分区）
  try { JSON.parse(incoming) } catch (e) {
    console.error('✗ 替换内容不是合法 JSON：' + e.message)
    console.error('  （如果是截断实验：这是对的行为——引擎会先报 JSON 坏，而不是自锚失效）')
    process.exit(4)
  }
  // ⑥ a21：改之前先验 before !== after —— 他第一次改的字符串在正文里根本不存在，replace 什么都没改。
  {
    const beforeBytes = readFileSync(join(stage, rel), 'utf8')
    if (beforeBytes === incoming) { console.error('✗ 副本里的目标文件与替换内容逐字节相同——这次「改」什么都没改（replace 没命中？）'); process.exit(6) }
  }
  const tmp = join(stage, rel) + '.' + randomUUID() + '.tmp'
  writeFileSync(tmp, incoming, { flag: 'wx' })
  renameSync(tmp, join(stage, rel))
  // 三个锚（a17）：字符串比 / 数量锚 / 内容指纹
  const { createHash } = await import('node:crypto')
  const countKeys = (txt) => { try { const o = JSON.parse(txt); if (Array.isArray(o.actions)) return o.actions.length; let n = 0; const w = (v) => { if (Array.isArray(v)) return v.forEach(w); if (!v || typeof v !== 'object') return; for (const [k, x] of Object.entries(v)) { if (typeof x === 'string' && (k === 'text' || k === 'label')) n++; else w(x) } }; w(o); return n } catch { return -1 } }
  const fp = (txt) => { try { const o = JSON.parse(txt); const parts = []; const w = (v) => { if (Array.isArray(v)) return v.forEach(w); if (!v || typeof v !== 'object') return; for (const [k, x] of Object.entries(v)) { if (typeof x === 'string' && (k === 'text' || k === 'label')) parts.push(x); else w(x) } }; w(o); return createHash('sha1').update(parts.join('|')).digest('hex').slice(0, 8) } catch { return '?' } }
  const changed = incoming !== saved
  console.log('目标：' + rel + '（改的是临时世界里的副本，正式文件一个字节没动）')
  console.log('替换内容与原文件相同吗?', !changed)
  console.log('数量锚：' + countKeys(saved) + ' → ' + countKeys(incoming) + '；内容指纹：' + fp(saved) + ' → ' + fp(incoming))
  const an = countKeys(saved), bn = countKeys(incoming), af = fp(saved), bf = fp(incoming)
  // a27 那格：**反事实之后必须「红」，不只是「某个数变了」**——
  // 这里两个锚都没变，说明我要改的那一处根本没被这两个锚覆盖；那不是「改对了」，是「锚看不见它」。
  if (!changed) { console.log('⚠ 替换内容与原文件相同——「绿」的意思是「工具没生效」，不是「代码是对的」'); failed = true }
  else if (an === bn && af === bf) { console.log('⚠ 字符串变了，但数量锚与内容指纹都没变——这两个锚看不见这次改动，结论不算验过'); failed = true }
  console.log('临时世界：' + stage)
  if (!script) console.log('（只改了副本，没有脚本要跑）')
  else {
    // 脚本必须从副本里跑：它的 import '../api.mjs' 是相对自己的位置解析的。
    // 用 root 的路径会让它读正式世界——那样「改副本」等于没改（我在这上面栽了三次负控）。
    const scriptInStage = join(stage, script)
    const runFromStage = existsSync(scriptInStage)
    const runnable = runFromStage ? scriptInStage : join(root, script)
    if (!runFromStage) console.log('✗ 副本里没有 ' + script + '（没被复制）——将用正式路径，此时这次反事实无效')
    console.log('脚本是从副本跑的吗：' + (runFromStage ? '✓' : '✗'))
    // 这台机器上 spawnSync 用管道会 EPERM（stdout/stderr 都是 null），只有 inherit 能跑起来。
    // 所以标记打给「读输出的人」看，不靠程序核对——上面那行 ★副本-xxxx 就是证据。
    const r = spawnSync(process.execPath, [runnable, ...args], { stdio: 'inherit', cwd: stage })
    process.exitCode = r.status ?? 1
    // ②a 标记只在「脚本 import 了 api.mjs」时才会打。读文件的检查（坏数据类）不会打——
    //     那不是失败，是「这一类本来就不需要世界」（a1 的分界）。
    const needsWorld = (() => { try { return /from '\.\.\/api\.mjs'|from "\.\.\/api\.mjs"/.test(readFileSync(join(stage, script), 'utf8')) } catch { return false } })()
    console.log(needsWorld
      ? '②a 请核对：上面应该有 ★副本 开头的一行（' + STAMP + '）——那是「跑的是副本」的证据。'
      : '②a 这个脚本不 import api.mjs（坏数据类，不需要世界）——所以没有 ★副本 标记，这是对的。')
  }
} finally {
  // a8/a1：恢复必须能自证——不是「我执行了 rm」，而是「我读回来确认它没了」。
  rmSync(stage, { recursive: true, force: true })
  console.log('恢复自证：临时世界 ' + (existsSync(stage) ? '✗ 还在（' + stage + '）' : '✓ 已确认不存在'))
  // 另外证一件事：正式文件在整次运行的前后有没有变
  try {
    if (savedForProof === null) console.log('正式文件自证：— 这次没读到原文（早退了），无从比对')
    else {
      const nowBytes = readFileSync(join(root, rel), 'utf8')
      console.log('正式文件自证：' + (nowBytes === savedForProof ? '✓ 与开始时逐字节相同' : '✗ 变了！（interrupted 或被别人改过）'))
    }
  } catch (e) { console.log('正式文件自证：✗ 读不到（' + e.message + '）') }
  if (failed) process.exitCode = 2
}
