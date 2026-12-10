/*
 * a8 改完分件必跑的两句（第②步）：形状 + 载入。
 *
 * 为什么两句都要：
 *   · `readOutlines()` 只查**大纲自身形状**，查不到内容载入坏；
 *   · `op:'new'` 才查**载入期**（`JSON.parse` 挡不住那些——我这两天撞过两次：
 *     `read(limit:60)` 把代码写没了、`concat` 把数组拼进条件数组）。
 *
 * 用法：node records/audits/a8-precheck.mjs
 * 只读；两句都过才 exit 0，任一红 exit 1。
 */
import { readOutlines } from '../../checks/lib/outlines.mjs'
import { createApi } from '../../api.mjs'

let bad = 0
const outlines = readOutlines(process.cwd()).problems
if (outlines.length) { bad++; console.log('✗ 大纲形状：' + JSON.stringify(outlines)) }
else console.log('✓ 大纲形状：problems = []')

const respond = createApi().respond
const probe = respond({ op: 'new', seed: 1 })
if (probe.error) { bad++; console.log('✗ 载入期：' + probe.error + '（这不是内容问题，别去改自己的分件）') }
else console.log('✓ 载入期：new OK')

console.log(bad ? '（第②步没全过，别急着补大纲／交验收）' : '（第②步两句都过，可以补大纲了）')
process.exitCode = bad ? 1 : 0
