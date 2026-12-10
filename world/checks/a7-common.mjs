/*
 * 四份内容检查共用的收尾（a9 / a17 / a16 / a27）：
 *  - 「通过 / 未通过」两支都打，词随 exitCode 改口；
 *  - 分母与分子都是**真数过的**，不用两个计数器相减（a27 的「9」那种看起来精确、其实无意义的数）；
 *  - 失败时明写「出口码 1，别把这一屏读成通过」。
 */
const startedAt = Date.now()
let asserted = 0
let failed = 0

// 每条断言都用它报，通过的加一、失败的加一并置 exitCode
export function ok(message) {
  asserted++
  console.log('✓ ' + message)
}
export function fail(message) {
  asserted++
  failed++
  process.exitCode = 1
  console.error('✗ ' + message)
}
export function summary(name, passLabel) {
  const head = failed ? 'a7 ' + name + '检查未通过' : 'a7 ' + name + '检查通过'
  const detail = failed
    ? '断言 ' + asserted + ' 条（通过 ' + (asserted - failed) + ' · 失败 ' + failed + '）——出口码 1，别把这一屏读成通过'
    : '断言 ' + asserted + ' 条（全部通过）'
  console.log(head + '：' + passLabel + ' / ' + detail + ' / 用时 ' + (Date.now() - startedAt) + ' ms')
}
