import { readFileSync, readdirSync } from 'node:fs'
/*
 * 「可重复 + 会累积」= 刷取漏洞（2026-12-02 定版，a8/a9/a3/a21）
 *
 * **两句纯结构的判据**：
 *   ① 可重复？  看闸里有没有「锁住自己的」——三种自关闭形式，认全部三种（a21）：
 *        a. now 写了自己，被 not 守
 *        b. learn 写了被 not knows 守
 *        c. 条件绑在别的一次性事实上（present / compare / 别处的 fact）
 *   ② 会累积？  看 changes 里有没有 add / set（数量、交情、物品）
 *
 *   可重复 + 会累积 = 刷取漏洞
 *   可重复 + 幂等（只 now）= 正确（「再看一次」「等一拍」）
 *
 * a8 的第一版错在：**要求它写的「每一个」fact 都在闸里被 not 掉** ——
 *   而自锁只需要「它写的事实里有一个」在闸的 not 里。23 → 1。
 *
 * 判词类，只提示（a9-180）。
 */
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const files = readdirSync(dir).filter(f => (!prefix || new RegExp('^' + prefix + '(-|\\.)').test(f)) && f.endsWith('.json'))
// 收集任何位置的 fact / knows 名字（用于 `not` 子树）—— 必须在 collectNot 之前定义
const collectFactNames = (v, out) => {
  if (Array.isArray(v)) { v.forEach(x => collectFactNames(x, out)); return out }
  if (!v || typeof v !== 'object') return out
  if (typeof v.fact === 'string') out.add(v.fact)
  if (typeof v.knows === 'string') out.add(v.knows)
  Object.values(v).forEach(x => collectFactNames(x, out))
  return out
}
const collectNot = (v, out = new Set()) => {
  if (Array.isArray(v)) { v.forEach(x => collectNot(x, out)); return out }
  if (!v || typeof v !== 'object') return out
  // `not` 里可能是 fact / knows / or[] / and[] —— 递归走整个 not 子树（a21 那第③种）
  if (v.not) collectFactNames(v.not, out)
  Object.values(v).forEach(x => collectNot(x, out))
  return out
}
// 菜单可能有父入口（某个选项的 menu 字段指向它）。父入口的 shown_when 写了同一个 fact → 关得上。
const parentGate = new Map()   // 菜单 id -> Set(父入口的 not-fact)
for (const f of files) {
  let p; try { p = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch { continue }
  for (const m of p.menus ?? []) for (const o of m.options ?? []) {
    if (o.menu) { const s2 = parentGate.get(o.menu) ?? new Set(); collectNot(o.shown_when, s2); parentGate.set(o.menu, s2) }
  }
}
const parentGated = (o, menuId) => {
  const g = parentGate.get(menuId)
  if (!g) return false
  const mine = [...(o.changes ?? [])].filter(c => c.now).map(c => c.now)
  return mine.some(x => g.has(x))
}
let opts = 0
const holes = []
for (const f of files) {
  let p; try { p = JSON.parse(readFileSync(dir + '/' + f, 'utf8')) } catch { continue }
  for (const m of p.menus ?? []) for (const o of m.options ?? []) {
    const changes = o.changes ?? []
    const writesFact = changes.filter(c => c.now && !String(c.now).startsWith('not ')).map(c => c.now)
    const learns = changes.filter(c => c.learn).map(c => c.learn)
    if (!writesFact.length && !learns.length) continue
    opts++
    // a16 第三步：只有「正值累积」才叫刷取；health -1 这种扣血是代价，不是刷取
    const accumulating = changes.some(c => (c.add && Number(c.by) > 0) || (c.set && Number(c.to) > 0))
    if (!accumulating) continue          // ② 幂等 → 合法（「再看一次」）
    // ① 自锁？三种形式都认
    const gated = collectNot(o.shown_when) 
    const selfLocked = writesFact.some(x => gated.has(x)) || learns.some(x => gated.has(x))
    // ③ 条件绑在别的一次性事实上：shown_when 里除「锁自己」之外还有别的 not-fact → 也算关得上
    const otherLock = [...gated].some(x => !writesFact.includes(x) && !learns.includes(x))
    if (selfLocked || otherLock) continue
    // ④ compare 上限闸（<1 / >=1 / <2 / >=2）：它不是关门，是分层——有它就不是刷取（a16）
    if (/"compare"/.test(JSON.stringify(o.shown_when ?? {}))) continue
    if (o.needs) continue              // 需要物品/条件才算，给了就没了 → 自然关闭
    // 菜单还有父入口：如果打开这个菜单的那个选项自己带闸，而它写了同一个 fact → 同样关得上（a21 那第③种）
    if (parentGated(o, m.id)) continue
    holes.push(f + ' ' + m.id + '/' + o.id + ' :: 写 ' + [...writesFact, ...learns].join(',') + ' + 累积 ' + changes.filter(c => c.add || c.set).map(c => (c.add ?? c.set)).join(',') + '；闸里没有锁自己')
  }
}
for (const h of holes) console.log('⚠ ' + h)
if (!opts) { console.log('✗ 分母为零：一个写 fact/learn 的选项都没读到'); process.exitCode = 2 }
else {
  console.log('本闸覆盖到第几层：① 自锁（not / learn / 父入口 / not 子树）② 正值累积（by > 0）④ compare 上限闸 —— 三层都扫；③「绑在别的一次性事实上」只能靠运行时，本闸不覆盖')
  console.log('扫了 ' + files.length + ' 个分件 / ' + opts + ' 个写 fact 或 learn 的选项；「可重复 + 正值累积」' + holes.length + ' 处（提示，不判错）')
  process.exitCode = 0
}
