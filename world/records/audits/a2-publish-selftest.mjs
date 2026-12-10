import { readFileSync, writeFileSync, rmSync, mkdtempSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { publishJSON } from '../../checks/kit/publish.mjs'
/*
 * 发布工具自测（2026-12-02，a8 那条「工具存在 ≠ 工具能用」+ maintainer 的无损往返校验）
 *
 * 「发布工具一旦『写成功但改了形』，全库没有任何断言会红。」
 *
 * 两条：
 *   ① 正常往返：拿一份真分件，用 publishJSON 写进临时目录，读回来比三个数（键 / 叶子选项 / 正文字符）
 *   ② 拒写：含 undefined / 函数 / 非有限数的对象必须被拒，**而且目标文件字节不变**
 */
const src = 'content/parts/a2-marsh.json'
const original = JSON.parse(readFileSync(src, 'utf8'))
const dir = mkdtempSync(join(tmpdir(), 'a2-pub-'))
const count = (o) => {
  let keys = 0, texts = 0, opts = 0
  const walk = (v, depth) => {
    if (Array.isArray(v)) return v.forEach(x => walk(x, depth))
    if (!v || typeof v !== 'object') return
    for (const [k, x] of Object.entries(v)) {
      if (depth === 0) keys++
      if (k === 'options' && Array.isArray(x)) opts += x.length
      if ((k === 'text' || k === 'label') && typeof x === 'string') texts += x.length
      walk(x, depth + 1)
    }
  }
  walk(o, 0)
  return { keys, texts, opts }
}
let bad = 0
try {
  // ① 正常往返
  const target = join(dir, 'copy.json')
  publishJSON(target, original)
  const a = count(original), b = count(JSON.parse(readFileSync(target, 'utf8')))
  const same = a.keys === b.keys && a.texts === b.texts && a.opts === b.opts
  console.log('① 往返对比（键 / 叶子选项 / 正文字符）：' + JSON.stringify(a) + ' vs ' + JSON.stringify(b) + (same ? '  ✓ 一致' : '  ✗ 改了形'))
  if (!same) bad++
  const leftover = readdirSafe(dir).filter(f => f.endsWith('.tmp'))
  console.log('   .tmp 残留：' + leftover.length)
  if (leftover.length) bad++

  // ② 拒写：四种值都必须被拒，且字节不变
  const guard = join(dir, 'guard.json')
  publishJSON(guard, { ok: 1 })
  const before = readFileSync(guard)
  const cases = [
    ['undefined', { a: 1, keep: undefined }],
    ['函数', { a: 1, keep: () => 1 }],
    ['非有限数 NaN', { a: 1, keep: NaN }],
    ['非有限数 Infinity', { a: 1, keep: Infinity }]
  ]
  for (const [name, obj] of cases) {
    let threw = false
    try { publishJSON(guard, obj) } catch { threw = true }
    const after = readFileSync(guard)
    const unchanged = before.length === after.length && before.equals(after)
    console.log('② 拒写「' + name + '」：抛错 ' + (threw ? '✓' : '✗') + '，目标字节不变 ' + (unchanged ? '✓' : '✗'))
    if (!threw || !unchanged) bad++
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
console.log(bad ? '✗ 自测不过 ' + bad + ' 处' : '✓ 发布工具自测通过（往返 + 四种拒写）')
process.exitCode = bad ? 1 : 0
function readdirSafe (d) { try { return readdirSyncImpl(d) } catch { return [] } }
function readdirSyncImpl (d) { return require('node:fs').readdirSync(d) }
