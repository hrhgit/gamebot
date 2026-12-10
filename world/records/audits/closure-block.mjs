/*
 * 扫「写支线收场的选项，有效 block 是不是那条支线块」。
 *
 * 判据（a9 定版）：effective = option.block ?? menu.block ?? file.block（a8 第 42 条）。
 * 凡是写了某个 closures.fact 的选项，effective 必须等于那个事实所属的支线块。
 *
 * **不枚举字段**（a9 定版）：递归整棵选项对象找 now。
 * 但有两处必须先避开，否则会报出假红（我第一版两处都栽过）：
 *   ① 分组选项身上既有 menu: 引用、又有内联 options: ——若不跳过 options，父项会把子项的事实算成自己的；
 *   ② 子菜单可能定义在别处（menu:xxx 另有一份定义、带自己的 block）——必须查菜单注册表，
 *      不能只看内联 options，否则会把「挂在正确支线块上的子菜单」误判成继承父块的。
 *
 * 分栏（a9-61）：问题＝effective 存在但不等于所属支线块（exit 非零）；候选＝一条 block 都没有。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = 'content/parts'
const files = readdirSync(dir).filter(name => name.endsWith('.json')).sort()
const worlds = files.map(file => ({ file, json: JSON.parse(readFileSync(join(dir, file), 'utf8')) }))

// ① closures：fact -> 支线块
const owner = new Map()
// ② 菜单注册表：id -> { menu, fileBlock, file }（子菜单定义可能不在同一个文件里）
const registry = new Map()
for (const { file, json } of worlds) {
  for (const block of json.blocks ?? []) for (const closure of block.closures ?? []) {
    if (typeof closure?.fact === 'string') owner.set(closure.fact, block.id)
  }
  for (const menu of json.menus ?? []) registry.set(menu.id, { menu, fileBlock: json.block, file })
}

// 递归找 now，但不下探 options（子项各自会被扫到）与嵌套菜单
const factsIn = node => {
  const found = new Set()
  const walk = value => {
    if (Array.isArray(value)) { value.forEach(walk); return }
    if (!value || typeof value !== 'object') return
    if (typeof value.now === 'string' && owner.has(value.now)) found.add(value.now)
    for (const [key, child] of Object.entries(value)) {
      if (key === 'options') continue
      walk(child)
    }
  }
  walk(node)
  return [...found]
}

let menus = 0, options = 0, writers = 0
const problems = [], candidates = []
const scanned = new Set()

function scan(entry) {
  if (!entry || scanned.has(entry.menu.id)) return
  scanned.add(entry.menu.id)
  const { menu, fileBlock, file } = entry
  menus++
  for (const option of menu.options ?? []) {
    options++
    const writes = factsIn(option)
    if (writes.length) {
      writers++
      const effective = option.block ?? menu.block ?? fileBlock ?? null
      for (const fact of writes) {
        const want = owner.get(fact)
        if (!effective) candidates.push({ file, menu: menu.id, option: option.id, fact, want })
        else if (effective !== want) problems.push({ file, menu: menu.id, option: option.id, fact, want, effective })
      }
    }
    if (Array.isArray(option.options)) {
      // 内联子菜单：组自身的 block 优先，其次继承父菜单的 block（a8 第 42 条的继承链不能在这里断掉）
      scan({ menu: { id: option.menu ?? menu.id + '/' + option.id, block: option.block ?? menu.block, options: option.options }, fileBlock, file })
    } else if (typeof option.menu === 'string' && registry.has(option.menu)) {
      const child = registry.get(option.menu)
      scan({ menu: { ...child.menu, block: child.menu.block ?? option.block }, fileBlock: child.fileBlock, file: child.file })
    }
  }
}
for (const { file, json } of worlds) for (const menu of json.menus ?? []) scan({ menu, fileBlock: json.block, file })

// 规则那一侧（a22，2026-11-30 报，a9 广播）：`rules[].then` 里的 now 归 `rule.block`。
// 只想着选项会漏掉一半——选项那一侧全库已经 0，而规则从来没被查过。
let rules = 0, ruleWriters = 0
const ruleProblems = [], ruleCandidates = []
for (const { file, json } of worlds) {
  for (const rule of json.rules ?? []) {
    rules++
    const writes = factsIn(rule.then ?? [])
    if (!writes.length) continue
    ruleWriters++
    const effective = rule.block ?? json.block ?? null
    for (const fact of writes) {
      const want = owner.get(fact)
      if (!effective) ruleCandidates.push({ file, id: rule.id, fact, want })
      else if (effective !== want) ruleProblems.push({ file, id: rule.id, fact, want, effective })
    }
  }
}

console.log('扫了 ' + files.length + ' 个分件、' + menus + ' 个菜单、' + options + ' 个选项；其中写支线收场的 ' + writers + ' 个（找法：递归整棵选项对象找 now，跳过嵌套 options、子菜单查注册表）')
console.log('问题（有效 block 不等于事实所属的支线块）：' + problems.length)
for (const row of problems) console.log('  ' + row.file + ' · ' + row.menu + '/' + row.option + ' 写 ' + row.fact + ' → 应属 ' + row.want + '，实际继承到 ' + row.effective)
console.log('候选（一条 block 都没有，无从判）：' + candidates.length)
for (const row of candidates) console.log('  ' + row.file + ' · ' + row.menu + '/' + row.option + ' 写 ' + row.fact + ' → 应属 ' + row.want)
console.log('规则那一侧：扫了 ' + rules + ' 条规则，其中 then 写支线收场的 ' + ruleWriters + ' 条（判据：effective = rule.block ?? file.block）')
console.log('规则问题（有效 block 不等于事实所属的支线块）：' + ruleProblems.length)
for (const row of ruleProblems) console.log('  ' + row.file + ' · 规则 ' + row.id + ' 写 ' + row.fact + ' → 应属 ' + row.want + '，实际 ' + row.effective)
console.log('规则候选（规则自己没有 block，也无从继承）：' + ruleCandidates.length)
for (const row of ruleCandidates) console.log('  ' + row.file + ' · 规则 ' + row.id + ' 写 ' + row.fact + ' → 应属 ' + row.want)
if (problems.length || ruleProblems.length) process.exitCode = 1