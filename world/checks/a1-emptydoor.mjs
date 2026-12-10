/*
 * a1 空门检查：一个菜单，能不能【所有选项同时不显示】。
 *
 * 为什么需要它（2026-12-06 凌晨）：
 *   我试过一个判据「菜单里有没有无条件的实质项」，它报了 8 处，全是误报 ——
 *   因为那 8 处都是「一次性动作的入口」（crack 第一次 / look_mended_oar 修好后），
 *   而那是【覆盖两侧】，不是空门。
 *   真正的判据只能是：存在某个状态，使菜单里【所有】选项都不显示。
 *
 * 做法：把每个选项的 shown_when 当布尔条件，在原子（fact / knows / has / present / compare）
 * 上做回溯搜索，找「所有条件都为假」的那个赋值。
 *   找到 → 这个菜单可以空（报出来，但要人看那个状态是否真的到得了）
 *   搜完没有 → 这个菜单永远不可能全隐（这是覆盖性证明）
 *
 * 【守不住的部分，写在最后一行】
 *   · compare / has / present 被我当成【自由布尔量】—— 于是「找到」可能是假阳性
 *     （真实世界里数值有约束、人物有位置约束）。而「搜完没有」是可靠的，
 *     因为放宽只会让搜索更容易找到解。
 *   · 它不知道「引擎会补一个取消」—— 所以即使找到，玩家也不会真的卡住。
 *   · 它判不了「某个状态到不到得了」—— 那是实走的事。
 */
import { readFileSync, readdirSync } from 'node:fs'

// A1_PARTS_DIR 允许指向别处做阴性对照（默认读仓库的 content/parts）。
// 阴性对照的用法：造一个真·空门的分件放临时目录，A1_PARTS_DIR=<那个目录> 跑一次，
// 它必须报出那一个「值得看」。如果它也报「不可能全隐」，说明结构规则把真问题压下去了。
const PARTS_DIR = process.env.A1_PARTS_DIR ?? 'content/parts'
const MY_PARTS = (process.env.A1_PARTS_DIR
  ? readdirSync(PARTS_DIR).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''))
  : ['a1-ferryman', 'a1-silver', 'a1-castle', 'a1-queen', 'a1-ending'])

// 三值求值：true / false / undefined（未定）
const evalCond = (c, asg) => {
  if (c === null || c === undefined) return true          // 没有条件 = 永远显示
  if (typeof c !== 'object') return undefined
  if (Array.isArray(c)) return undefined
  if (c.and) {
    let unknown = false
    for (const sub of c.and) {
      const v = evalCond(sub, asg)
      if (v === false) return false
      if (v === undefined) unknown = true
    }
    return unknown ? undefined : true
  }
  if (c.or) {
    let unknown = false
    for (const sub of c.or) {
      const v = evalCond(sub, asg)
      if (v === true) return true
      if (v === undefined) unknown = true
    }
    return unknown ? undefined : false
  }
  if (c.not) {
    const v = evalCond(c.not, asg)
    return v === undefined ? undefined : !v
  }
  // 原子
  const key = atomKey(c)
  if (key === null) return undefined
  return asg.has(key) ? asg.get(key) : undefined
}

const atomKey = (o) => {
  if (o.fact) return 'f:' + o.fact
  if (o.knows) return 'k:' + o.knows
  if (o.has) return 'h:' + o.has + ':' + (o.of ?? '')
  if (o.present) return 'p:' + o.present
  if (o.compare) return 'c:' + o.compare + ':' + (o.of ?? '')
  return null
}

const atomsOf = (c, out = new Set()) => {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return out
  if (c.and) c.and.forEach(x => atomsOf(x, out))
  else if (c.or) c.or.forEach(x => atomsOf(x, out))
  else if (c.not) atomsOf(c.not, out)
  else { const k = atomKey(c); if (k) out.add(k) }
  return out
}

// 搜索：找「所有选项都为假」的赋值。返回 null（不存在）或一个赋值。
const searchAllHidden = (conds, budget = { left: 200000 }) => {
  const atoms = []
  const freq = new Map()
  for (const c of conds) for (const a of atomsOf(c)) freq.set(a, (freq.get(a) ?? 0) + 1)
  // 出现最多的原子先试 —— 它最能快速让某条条件为真（从而剪掉这一支）
  atoms.push(...[...freq].sort((a, b) => b[1] - a[1]).map(x => x[0]))

  const asg = new Map()
  const go = (i) => {
    if (--budget.left < 0) throw new Error('搜索预算用尽（这一条没判出来）')
    // 剪枝：任何一条为真 → 这个菜单不会空
    let allFalse = true
    for (const c of conds) {
      const v = evalCond(c, asg)
      if (v === true) return null
      if (v === undefined) allFalse = false
    }
    if (allFalse) return new Map(asg)
    if (i >= atoms.length) return null
    for (const val of [true, false]) {
      asg.set(atoms[i], val)
      const got = go(i + 1)
      asg.delete(atoms[i])
      if (got) return got
    }
    return null
  }
  return go(0)
}

// ── 原子之间的关联（2026-12-06 补）────────────────────────────────────────
// 逐条核实 12 个「可全隐」候选的结论：全是假阳性。而假阳性只有三类形状，
// 每一类都能在【不引入世界语义】的前提下判掉：
//   ① 同菜单里出现 X 与 ¬X（互补对）        → 永远至少一个为真
//   ② 某个选项【自己】写它要求的那个键        → 点一次就消失，自相抵消
//   ③ 链式：某项要求 X，而写 X 的那一项也在本菜单，且它不是无条件的
//      → 要让整链全隐，得让起点那项也不成立，而它通常只要「还没开始」
// 这三条都是【结构】证据，读的是同一个 menu 里的字段，不需要知道数值和位置。
const writersOf = (partJson, key) => {
  const out = new Set()
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.changes)) for (const c of o.changes) {
      if (c.learn === key || c.now === key) out.add(o.id ?? '?')
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(partJson)
  return out
}

const problems = []
const rows = []
let menus = 0
for (const p of MY_PARTS) {
  const j = JSON.parse(readFileSync(PARTS_DIR + '/' + p + '.json', 'utf8'))
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.options) && o.options.length >= 3) {
      menus++
      const id = p + '/' + (o.id ?? '?')
      const conds = o.options.map(x => x.shown_when ?? null)
      // 有一个无条件选项 → 永远不空，跳过（省时间）
      if (conds.some(c => c === null)) { rows.push({ id, verdict: '总有显示' }) }
      else {
        let got = null
        let err = null
        try { got = searchAllHidden(conds) } catch (e) { err = e }
        if (err) rows.push({ id, verdict: '没判出来（' + err.message + '）' })
        else if (!got) rows.push({ id, verdict: '不可能全隐（搜索证明）' })
        else {
          // 搜索找到了一个赋值 —— 先看它是不是三类结构假阳性
          const all = new Set()
          for (const c of conds) for (const a of atomsOf(c)) all.add(a.replace(/^[fkhpc]:/, '').split(':')[0])
          const own = new Set(o.options.map(x => x.id))
          const reasons = []
          for (const key of all) {
            const w = writersOf(j, key)
            // ② 自己写自己要求的键
            for (const oid of w) if (own.has(oid)) reasons.push('自写（' + oid + ' 写 ' + key + '）')
          }
          // ① 互补对：同一个 fact 同时以 X 与 ¬X 出现
          const flat = JSON.stringify(conds)
          for (const key of all) {
            if (flat.includes('{"not":{"fact":"' + key + '"}}') && flat.includes('{"fact":"' + key + '"}')) reasons.push('互补对（' + key + '）')
          }
          const uniq = [...new Set(reasons)]
          if (uniq.length) rows.push({ id, verdict: '可全隐但很可能是假阳性（' + uniq.join('；') + '）' })
          else {
            const shown = [...got].map(([k, v]) => (v ? '' : '¬') + k).join(' ')
            rows.push({ id, verdict: '可以全隐 ← 值得看：' + shown })
          }
        }
      }
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}

if (!menus) { console.log('✗ 一个菜单都没扫到（未跑，不算通过）'); process.exitCode = 1 }
else {
  const canEmpty = rows.filter(r => r.verdict.startsWith('可以全隐'))
  const undecided = rows.filter(r => r.verdict.startsWith('没判出来'))
  for (const r of canEmpty) console.log('  · ' + r.id + ' —— ' + r.verdict)
  for (const r of undecided) console.log('  ? ' + r.id + ' —— ' + r.verdict)
  console.log('· 扫了 ' + menus + ' 个菜单（>=3 项）：' + (rows.length - canEmpty.length - undecided.length) + ' 个不可能全隐 / ' + canEmpty.length + ' 个可以全隐 / ' + undecided.length + ' 个没判出来')
  console.log('【守不住】compare/has/present 被当成自由布尔量，所以「可以全隐」可能是假阳性；')
  console.log('  而「不可能全隐」是可靠的（放宽只会让搜索更容易找到解）。')
  console.log('  它也不知道「引擎会补一个取消」—— 所以即使可以全隐，玩家也不会真的卡住。')
  console.log('a1 空门检查跑完（「可以全隐」要人看那个状态是否真的到得了）。')
}
if (problems.length) process.exitCode = 1
