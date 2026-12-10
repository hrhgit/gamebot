import { readFileSync, readdirSync } from 'node:fs'
// 我读了别人的键：如果哪天对方改名/删掉，我的选项会永远不出现，而没人会知道。
// 这条是「键还在不在」的结构闸（不判内容，只判存在）。
// ⚠ 红的时候它指向「对方改名了」，不是「我错了」——所以跑之前先看一眼对方是不是正在写。
// 自测用：SELFTEST=1 时追加一个不存在的键，验证 ✗ 分支会响
const SELFTEST = process.env.A2_SELFTEST === '1'
const KEYS = [
  ['rain_stopped', 'a1'], ['regent_sealed', 'a1'], ['kings_sleep_suspected', 'a1'],
  ['south_beast_dead', 'a24'], ['south_beast_fed', 'a24'], ['south_beast_told', 'a24'], ['south_beast_lost', 'a24'],
  ['lode_finds_wo', 'a1'], ['wreck_bailer_home', 'a12'], ['weir_broken', 'a15'], ['pins_taken', 'a22'],
  ['boat_upstream', 'a1'], ['woman_left_alone', 'a3'], ['oar_lost', 'a1']
]
const files = readdirSync('content/parts').filter(f => f.endsWith('.json'))
const written = new Set()
const writerOf = new Map()
const walk = (o) => {
  if (Array.isArray(o)) return o.forEach(walk)
  if (!o || typeof o !== 'object') return
  for (const [k, v] of Object.entries(o)) {
    if (k === 'now' && typeof v === 'string' && !v.startsWith('not ')) written.add(v)
    if (k === 'learn' && typeof v === 'string') written.add(v)
    walk(v)
  }
}
for (const f of files) {
  const p = JSON.parse(readFileSync('content/parts/' + f, 'utf8'))
  const before = new Set(written)
  walk(p)
  for (const k of written) if (!before.has(k)) writerOf.set(k, (writerOf.get(k) ?? '') + (writerOf.get(k) ? ',' : '') + (p.owner ?? f))
}
let selftestFailed = false
if (SELFTEST) KEYS.push(['a2_selftest_missing_key', 'selftest'])
let missing = 0
for (const [key, owner] of KEYS) {
  if (!written.has(key)) { console.log('✗ 我读的键没了 :: ' + key + '（登记 owner=' + owner + '；现在没人写它，也不是当前任何分件写的）——我的选项会永远不出现'); missing++ }
  else console.log('  ' + key + ' ← 写入者 ' + (writerOf.get(key) ?? '?'))
}
console.log('覆盖闸：核了 ' + KEYS.length + ' 个外部键，读了 ' + files.length + ' 个分件的写入')
console.log('缺失 ' + missing + ' 个' + (missing ? '' : '（都还在）'))
// 自测自身也会骗人（a9/a1）：打开开关但 ✗ 没出现 ⇒ 自测没生效
if (SELFTEST && !missing) { console.log('✗ 自测没生效：开关打开了，但一个缺失都没报出来'); selftestFailed = true }
process.exitCode = (missing || selftestFailed) ? (selftestFailed ? 3 : 1) : 0
