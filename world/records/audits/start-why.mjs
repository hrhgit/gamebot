/*
 * 扫「登记起点的 why 和它的末步对不上」（只读，候选，始终 exit 0）。
 *
 * 由来（a9 定版的 why 三型）：
 *   A 类：末步是 go:/open:  → 证的是「走到 ___，___ 都在」
 *   B 类：末步是一个动作    → 证的是「点了 ___ 以后，___ 真的发生」
 *   前缀型                → 「这是 ___、___ 的公共前缀，不单独证明什么」
 *
 * **只报「明确矛盾」的那一种**（我第一版要求 why 里必须出现某类关键字，
 * 252 条报了 106 条——作者们常用「这条证的是：…」这种写法，那 106 条几乎全是假红。
 * 数太大先怀疑判据，这条教训写进 README 了）。
 *
 * 收窄后的判据（只认「说了 A 型的话、末步却是动作」这类明确矛盾）：
 *   - why 明写「走到/都在/都在跟前/到得了」→ 但末步是一个动作（B 型）→ 候选
 *   - why 明写「点了/点完/点下去以后…发生」→ 但末步是 go:/open:（A 型）→ 候选
 *   - why 空着或过短（< 8 字）→ 候选（a1：写不出来的，这个起点本来就不该存在）
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'records/starts'
const argv = process.argv.slice(2)
const onlyAt = argv.indexOf('--only')
const only = onlyAt >= 0 ? argv[onlyAt + 1] ?? '' : null

// 哪些选项是「打开子菜单」的（它有 menu: 或内联 options:）——那种末步证的是「那一屏上都有什么」，按 A 类算
const opens = new Set()
const partDir = 'content/parts'
for (const file of readdirSync(partDir).filter(name => name.endsWith('.json'))) {
  const json = JSON.parse(readFileSync(join(partDir, file), 'utf8'))
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== 'object') return
    if (typeof node.id === 'string' && (node.menu || Array.isArray(node.options))) opens.add(node.id)
    for (const child of Object.values(node)) walk(child)
  }
  walk(json)
}
const files = readdirSync(dir).filter(name => name.endsWith('.json') && (!only || name.includes(only))).sort()

const claimsA = /证的是[：:]\s*[「"]?(走到|都在|到得了|看得见|那一屏)/      // 明说「走到/都在」
const claimsB = /证的是[：:]\s*[「"]?(点了|点完|点下去)/                    // 明说「点了以后」
const claimsPrefix = /前缀|不单独证明/
// 明说「只是展开、不走拍」的，即使以「点了」开头，也是 A 类（a23 的写法：点了「…”这一项以后（它只展开 menu:x、不走拍），那一屏…）
const saysOpens = /只展开|不走拍|那一屏/

let scanned = 0, skipped = 0
const mismatch = [], missing = []
for (const file of files) {
  const id = file.replace(/.json$/, '')
  let entry
  try { entry = JSON.parse(readFileSync(join(dir, file), 'utf8')) } catch { skipped++; continue }
  scanned++
  const why = typeof entry.why === 'string' ? entry.why.trim() : ''
  const last = Array.isArray(entry.actions) ? entry.actions.at(-1) : null
  const choice = last?.choice ?? ''
  if (!why || why.length < 8) { missing.push({ id, author: entry.author, why }); continue }
  if (claimsPrefix.test(why)) continue
  // 道路用自定 id 是引擎允许的写法（content/README.md），`way_*` 与 go:/open: 同按 A 类算（a16 实测确认）
  // 道路用自定 id 是引擎允许的写法（content/README.md），`way_*` 与 go:/open: 同按 A 类算（a16 实测确认）；
  // 打开子菜单（step:false）也按 A 类算——它证的是「那一屏上都有什么」，a4 的 inn-regent 就是这种。
  const isA = choice.startsWith('go:') || choice.startsWith('open:') || choice.startsWith('way_') || opens.has(choice)
  const isB = !isA && choice !== 'back' && choice !== ''
  if (claimsA.test(why) && isB) mismatch.push({ id, author: entry.author, kind: 'A 的话配 B 的末步', choice, why })
  if (claimsB.test(why) && isA && !saysOpens.test(why)) mismatch.push({ id, author: entry.author, kind: 'B 的话配 A 的末步', choice, why })
}

const show = list => {
  const groups = new Map()
  for (const row of list) { const who = row.author ?? '未填 author'; if (!groups.has(who)) groups.set(who, []); groups.get(who).push(row) }
  for (const [who, rows] of [...groups].sort()) {
    console.log('  ' + who + '：' + rows.length + ' 条')
    for (const row of rows) console.log('    ' + row.id + ' · ' + row.kind + ' · 末步 ' + row.choice + ' · 「' + row.why.slice(0, 50) + '」')
  }
}
const totalStarts = readdirSync(dir).filter(name => name.endsWith('.json')).length
console.log('扫的目录：' + dir + '（全库 ' + totalStarts + ' 条 .json）')
console.log('扫了 ' + scanned + ' 条登记起点（全库 ' + totalStarts + ' 条' + (only ? '，--only ' + only : '') + '，跳过读不出的 ' + skipped + ' 条）；判据：只报「明确矛盾」——why 明说 A 型而末步是动作，或反之')
if (!scanned) console.log('⚠ 未跑：--only ' + only + ' 没匹配到任何起点，这一轮什么都没检查（0 不等于通过）')
console.log('候选（why 和末步明确矛盾）：' + mismatch.length)
if (mismatch.length) show(mismatch)
console.log('候选（why 空着或太短）：' + missing.length)
for (const row of missing) console.log('  ' + row.id + ' · ' + (row.author ?? '?') + ' · 「' + (row.why || '（空）') + '」')
console.log('')
console.log('注：这是纯文本判断，判不出「why 说的和实际证明的东西是不是一回事」——那要人读。红了不要直接改 why，先看末步是不是真该停在那里（a1 的第 2 条判据）。')