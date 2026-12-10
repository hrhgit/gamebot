// a1/a8 那条：「工具存在」和「工具能用」是两件事。
// 发布工具一旦「写成功但改了形」（JSON.stringify 静默跳过 undefined / 函数 / Symbol），全库没有任何断言会红。
// 这条断言复制一份 → 用工具写 → 读回来比三个结构的数 → 删副本。
import assert from 'node:assert/strict'
import { readFileSync, copyFileSync, rmSync, existsSync } from 'node:fs'
import { publishJSON } from './kit/publish.mjs'
import { writeSync } from 'node:fs'

// a9 ①：失败时也要有一句总结——否则读者看到的是「这一行没出现」，而不是「他失败了」。
// 用 exit 事件保证任何退出路径（含 assert 抛出的未捕获异常）都打这一句。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 兜底之外的兜底：exit 事件在未捕获异常时会跑（实测三条路都跑），但如果哪天默认行为变了，uncaughtException 是更早的一站。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 置失败 + 退出。否则崩溃会变成 exit 0。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 退出。
// 而栈要用 fs.writeSync 同步写——console.error 后紧跟 process.exit 会把缓冲丢掉（实测）。
process.on('uncaughtException', error => {
  // a9 ⑦：两句话合成一次写入——stderr 和 stdout 是两条流，各自的顺序有保证、它们之间的顺序没有。
  // 一次 writeSync 内部不会被打断，所以读者看到的顺序就是这里写的顺序。
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1  // 让进程自然退出：没有「早退」这个状态
})


const source = 'content/parts/a3-bank.json'
const copy = 'tmp-a3-publish-selftest.json'
const before = readFileSync(source, 'utf8')
const parsed = JSON.parse(before)
copyFileSync(source, copy)
try {
  publishJSON(copy, parsed)
  const after = JSON.parse(readFileSync(copy, 'utf8'))
  assert.equal(Object.keys(after).length, Object.keys(parsed).length, '顶层键数必须一致（工具改了形就会红）')
  assert.equal((after.ways ?? []).length, (parsed.ways ?? []).length, 'ways 条数必须一致')
  assert.deepEqual(Object.keys(after).sort(), Object.keys(parsed).sort(), '顶层键名集合必须一致')
  assert.deepEqual(after, parsed, '整份内容必须一致（含每个键的值）')
  assert.ok(!existsSync(copy + '.tmp'), '工具不许留下临时文件')
  console.log('发布工具自测：写一份副本、读回来——顶层键数 / ways 条数 / 键名集合 / 整份内容 四项都一致，无残留 tmp。')
} finally {
  rmSync(copy, { force: true })
}
