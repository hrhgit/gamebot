/*
 * a2 巫婆屋里：进了屋看得见什么；三样东西各有自己的话；出去还能回门口。
 *
 * 自锚：写在文件开头（截断砍尾部，写在末尾的锚会一起没）
 *
 * 报数口径（a9/a16/a27）：
 *   末行两支都打，词随 __n.bad 改口；「通过 N」是 __n.ok 真计数，不是相减出来的。
 */
import { createApi } from '../api.mjs'

// a9 ①/a17：早退用 throw（进程自然退出、stdout 必 flush），但别让栈吵到读的人——
// 只吞我自己抛的哨兵，其他异常照常抛（那才是真 bug）。
let __summaryPrinted = false
const __a2stop = tag => Object.assign(new Error(tag), { __a2stop: true })
process.on('uncaughtException', e => {
  // a9 第十种：崩在文件中间时，兜底必须还打得出来。
  // 原来这里是 `throw e`（把非哨兵异常重新抛出），而重新抛出会绕过 exit 事件——
  // 结果是屏幕上只有 node 的栈，没有一句「本检查未通过」。
  const stop = e && e.__a2stop
  if (!stop) console.error('✗ 意外异常（不是断言失败，是程序自己的错）：' + (e && e.stack ? String(e.stack).split('\n').slice(0, 3).join(' / ') : e))
  if (!__summaryPrinted) { __summaryPrinted = true; console.error('✗ 本检查未通过（' + (stop ? '早退' : '中途崩了') + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过') }
  process.exit(process.exitCode ?? 1)
})

// a3 那条：崩栈（未捕获异常）也走不到末行——exit 事件是唯一「不管怎么退出都会跑」的地方
process.on('exit', code => {
  // 用 stderr：a21 实测 process.exit 会丢掉 stdout 缓冲里还没 flush 的那句
  if (code !== 0 && !__summaryPrinted) console.error('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过')
})
import { readFileSync } from 'node:fs'

const __n = { ok: 0, bad: 0 }
const problems = []
const fail = (m) => { __n.bad += 1; problems.push(m) }
const ok = (m) => { __n.ok += 1; console.log('✓ ' + m) }

const PATH = ['go:loc:marsh_edge', 'go:loc:witch_hut', 'way_hut_in']
const api = createApi()
const opts = (state) => (api.respond({ op: 'choices', state }).choices ?? [])
const play = (extra = []) => {
  let r = api.respond({ op: 'new', seed: 1 })
  if (r.error) return { error: '世界开不了：' + r.error }
  const trail = []
  for (const a of [...PATH, ...extra]) {
    r = api.respond({ op: 'choose', state: r.state, choice: a })
    if (r.error) return { error: a + ' 走不通：' + r.error, trail }
    trail.push(a)
  }
  return { r, trail }
}
const labels = (state) => opts(state).map(o => o.label)

// 一：进屋这一屏看得见什么
{
  const x = play()
  if (x.error) {
    if (/开局就载入失败|世界开不了/.test(x.error)) { console.log('✗ 载入闸：' + x.error); throw __a2stop('a2-stop') }
    fail('进屋走不通：' + x.error)
  } else {
    if (x.trail.length < 3) fail('走法闸：只走了 ' + x.trail.length + ' 步，后面的断言都是废话')
    else ok('进屋这条路走得通（' + x.trail.length + ' 步）')
    if (!labels(x.r.state).some(l => /细看这屋里/.test(l))) fail('进屋以后没有「细看这屋里」这一项（现在：' + labels(x.r.state).join(' / ') + '）')
    else ok('屋内那一屏有「细看这屋里」')
    if (!labels(x.r.state).some(l => /退出去/.test(l))) fail('进屋以后没有「退出去」——那是个死胡同')
    else ok('屋内那一屏有「退出去」（不是死胡同）')
  }
}

// 二：三样东西各有自己的话
{
  const a = play(['open:loc:witch_hut_in', 'look_shelves'])
  if (a.error) fail('看架子走不通：' + a.error)
  else if (!/二十多个名字/.test(a.r.text ?? '')) fail('看架子没有那二十多个名字（现在：' + (a.r.text ?? '').slice(0, 40) + '）')
  else ok('看架子：二十多个名字')

  const b = play(['open:loc:witch_hut_in', 'look_stone_ring'])
  if (b.error) fail('看石头圈走不通：' + b.error)
  else if (!/二十一块/.test(b.r.text ?? '')) fail('看石头圈没有二十一块')
  else ok('看石头圈：二十一块')

  const c = play(['open:loc:witch_hut_in', 'look_shelves', 'look_under_shelf'])
  if (c.error) fail('看过架子再看最下一格走不通：' + c.error)
  else if (!/锈断/.test(c.r.text ?? '')) fail('看最下一格没有那只锈断的铁箍')
  else ok('看最下一格：那只锈断的铁箍')
}

// 三：看过架子才有「最下一格」（依赖，不是并列）
{
  const before = play(['open:loc:witch_hut_in'])
  if (before.error) fail('没看架子那一趟走不通：' + before.error)
  else if (opts(before.r.state).some(o => o.id === 'look_under_shelf')) fail('没看过架子就出现了「看架子最下面那一格」——依赖没生效')
  else ok('依赖生效：没看架子时那一项不出现')

  const after = play(['open:loc:witch_hut_in', 'look_shelves'])
  if (after.error) fail('看过架子那一趟走不通：' + after.error)
  else if (!opts(after.r.state).some(o => o.id === 'look_under_shelf')) fail('看过架子以后「看架子最下面那一格」还是不出来')
  else ok('依赖生效：看过架子以后那一项出现')
}

// 四：退出去还能看见莫尔佳、还能再次进屋
{
  const x = play(['open:loc:witch_hut_in', 'back', 'way_hut_out'])
  if (x.error) fail('退出去走不通：' + x.error)
  else {
    if (!labels(x.r.state).some(l => /莫尔佳/.test(l))) fail('退出来以后看不见莫尔佳了')
    else ok('退出来以后看得见莫尔佳')
    if (!labels(x.r.state).some(l => /推门进屋/.test(l))) fail('退出来以后不能再次进屋')
    else ok('退出来以后还能再推门进去')
  }
}

if (__n.bad === 0) console.log('a2 巫婆屋里检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else {
  for (const p of problems) console.log('✗ ' + p)
  console.log('a2 巫婆屋里检查【未通过】：' + __n.bad + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + __n.bad + '）——出口码 1，别把这一屏读成通过')
  process.exitCode = 1
}
