/*
 * 扫「登记名遮住别人的选项」（a19，2026-11-29）
 *
 * 引擎判据（engine/simulation.mjs:78-85 namedOption）：
 *   选项标签里出现的、**manifest.names 里登记过的**每一条，玩家都必须认识，
 *   否则**整项静默消失**（只剩「取消」，不报错）。
 *   注意：参与判定的只有 names（几十条），不是所有 entities[].name（几百条）——
 *   拿全部实体名去扫会报一堆假红（a3 第一版扫 227 个名字，8 条全假）。
 *
 * 实例：a16 在雨神庙登记 { id: item:shrine_trough, label: 石槽 }，
 *   a8 在驿亭写「看这个石槽」→ 驿亭的玩家被要求认识**河东另一座庙里**那只。
 *   a8 改成「看这个槽」立刻好了。
 *
 * 命中分三类，只有第三类要改：
 *   guarded  —— 那一项自己的 shown_when/needs 里就有 {has/ knows: 那个编号}，
 *               玩家必须先拿到/先知道才看得到它，按定义一定认识。**不是缺陷。**
 *   same-own —— 那个名字就是这一项自己分件登记的东西。**不是缺陷。**
 *   potential—— 别人的词成了你这句里的普通词。**可疑，要人工确认一次可达性。**
 *
 * 「potentially 可疑」不等于「一定是缺陷」——2026-11-29 实测：
 *   a6 的两条「洛恩」最后证明是假阳性，因为 char:luoen 坐在外庭，
 *   而外庭是去值夜室的**唯一**入口，玩家到值夜室之前必然认识他。
 *   可达性这个脚本不判，它只把候选列出来。
 *
 * 便宜的预防（a14）：
 *   标签里宁可写「它」「这个」，也不写出实体名——不含登记名就永远不被别人的名字连累；
 *   模糊那一面用 openLabel / goLabel 补。
 * 加新物件时（a8/a12/a13）：
 *   登记名写具体（「庙里的长石槽」而不是「石槽」），改登记名不用动任何人的标签。
 *
 * 用法：
 *   node records/audits/name-shadow.mjs
 *   node records/audits/name-shadow.mjs --json
 *   node records/audits/name-shadow.mjs --only 石槽
 *
 * 输出以「扫了 N 个」开头；N = 0 要当「未跑」，不算通过（a9 的口径）。
 *
 * 本脚本**始终 exit 0**：它报的全是「候选」，没有一条能机器判定（a9-52）。
 * 机器能判的三类（多份声明／无声明／空门）在 checks/ 与 records/audits/ 的别的脚本里，那几支才 exit 非零。
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const wantJson = process.argv.includes('--json')
const onlyIndex = process.argv.indexOf('--only')
const only = onlyIndex >= 0 ? process.argv[onlyIndex + 1] : null

const files = [{ file: 'content/world.json', data: JSON.parse(readFileSync(join(root, 'content/world.json'), 'utf8')) }]
for (const name of readdirSync(join(root, 'content/parts')).sort()) {
  if (!name.endsWith('.json')) continue
  files.push({ file: 'content/parts/' + name, data: JSON.parse(readFileSync(join(root, 'content/parts', name), 'utf8')) })
}

const names = files.flatMap(({ file, data }) => (data.names ?? []).map(row => ({ ...row, file, owner: data.owner })))
const declaredHere = new Map()
for (const { file, data } of files) for (const row of [...(data.entities ?? []), ...(data.places ?? [])]) {
  if (typeof row.id === 'string') declaredHere.set(row.id, file)
}

function options(data) {
  const rows = []
  const walk = menu => {
    for (const option of menu.options ?? []) {
      rows.push({ menu: menu.id, option })
      if (option.options) walk({ id: option.menu ?? option.id, options: option.options })
    }
  }
  for (const menu of data.menus ?? []) walk(menu)
  return rows
}

function guarded(option, id) {
  const text = JSON.stringify([option.shown_when ?? null, option.needs ?? null])
  const quoted = JSON.stringify(id)
  return text.includes('"has":' + quoted) || text.includes('"knows":' + quoted) ||
    (Array.isArray(option.names) && option.names.includes(id))
}

const findings = []
let scanned = 0
for (const { file, data } of files) {
  for (const { menu, option } of options(data)) {
    if (typeof option.label !== 'string') continue
    scanned++
    for (const name of names) {
      if (!name.label || !option.label.includes(name.label)) continue
      if (name.file === file) continue          // 自己分件登记的，本来就是你自己的语言
      if (only && !name.label.includes(only)) continue
      findings.push({
        kind: guarded(option, name.id) ? 'guarded'
          : (declaredHere.get(name.id) === file ? 'same-own' : 'potential'),
        label: name.label, nameId: name.id, nameFile: name.file, nameOwner: name.owner,
        option: option.id, optionLabel: option.label, menu, file, owner: data.owner,
      })
    }
  }
}

if (wantJson) { console.log(JSON.stringify({ scanned, names: names.length, findings }, null, 1)); process.exit(0) }

const by = kind => findings.filter(row => row.kind === kind)
const potential = by('potential'), rest = findings.filter(row => row.kind !== 'potential')

console.log('扫了 ' + scanned + ' 个选项、' + names.length + ' 条登记名，命中 ' + findings.length + ' 处：')
console.log('  potential 可疑（别人的词成了你这句里的普通词）：' + potential.length)
console.log('  guarded   自我保证（先拿到/先知道才看得到）：' + by('guarded').length)
console.log('  same-own  自己分件登记的名字：' + by('same-own').length)
if (scanned === 0) console.log('\n注意：扫了 0 个选项 = 没有扫到，不算通过。')

const show = (rows, title) => {
  if (!rows.length) return
  console.log('\n== ' + title)
  const grouped = {}
  for (const row of rows) (grouped[row.label] = grouped[row.label] || []).push(row)
  for (const [label, list] of Object.entries(grouped)) {
    const head = list[0]
    console.log('「' + label + '」← ' + head.nameFile + '（' + head.nameOwner + '）登记为 ' + head.nameId)
    for (const row of list) console.log('   ' + row.file + ' · ' + row.menu + '/' + row.option + '  「' + row.optionLabel + '」（' + row.owner + '）')
  }
}
show(potential, '可能被吞——要人工确认一次可达性')
show(rest, '不用改（列出来只为让你知道扫到过）')

if (potential.length) {
  console.log('\n（本脚本不判红、始终 exit 0：下面是候选，不是错误数。）')
  console.log('\n怎么确认 potential：从那个菜单所在的登记起点走一遍，看这一项出不出现。')
  console.log('  出现了 → 假阳性（玩家到这儿之前必然已经认识那个名字，例如必经之路上的 NPC）。')
  console.log('  机器判法：把那个名字所在的区从地图上删掉，看这个菜单还通不通——')
  console.log('    不通 = 玩家必然先经过那个区、到区即自动学名，是假阳性（洛恩就是这样证伪的）。')
  console.log('  没出现 → 真被吞了。修法任选：')
  console.log('    1) 把这个登记名写具体（「石槽」→「庙里的长石槽」），改登记名不动别人的标签；')
  console.log('    2) 把你这句标签里的通用词换掉（「看这个石槽」→「看这个槽」）；')
  console.log('    3) 确实要等玩家认识它：给这一项加 {has/ knows: 那个编号}，它就变成 guarded。')
}
