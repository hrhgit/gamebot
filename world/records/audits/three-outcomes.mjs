#!/usr/bin/env node
// 三档判定的后果是否真的不同（DIRECTION 第 7 条：每种敌人有自己的几种办法，各带三结果）
//
// 为什么按 changes 判而不按 text 判：
//   文本可以编六种说法，而世界只动一次。a6-field 的 knead_the_soil 就是：三档正文写得挺好，
//   而 changes 三档全空。而「全空」这一档要看它是不是观察类——观察本来就不改世界。
//
// 第四个问题（a6 报的机制，我按引擎源码核过）：
//   simulation.mjs:70  results = Object.entries(chances).filter(([, chance]) => chance > 0)
//   → 某一档概率恰为 0 时，那一档从选项里直接消失，玩家永远读不到它的正文。
//   所以「写了三档」不等于「玩家看得到三档」。
//   **按「玩家实际属性」算**，不是「某个属性值」——内容里没有人改属性（全库 0 处），
//   numbers/base.json 的 example_person 那四项就是恒定的。
//
// 三个数，各有各的用法：
//   ① 三档 changes 完全相同 → 世界分不出成功与失败（缺陷）
//   ② 其中两档相同          → 常常是 partial 与 failure 混了（numbers/base.json：
//                             failure 是「没做成，还要吃亏」，partial 是「勉强」）
//   ③ 三档全空              → 动作类里是缺陷；观察类里正常，要人看
//
// 只读，不改任何文件。用法：
//   node records/audits/three-outcomes.mjs
//   node records/audits/three-outcomes.mjs content/parts/a30-wolf.json

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { odds } from '../../numbers/dice.mjs'

const root = process.cwd()
// 第二个参数可以是「一个分件」或「一个目录」（后者用来跑人造副本，不动真库）
const only = process.argv[2]
const defaultDir = path.join(root, 'content', 'parts')
const dir = only && !only.endsWith('.json') ? path.resolve(only) : defaultDir
const files = only && only.endsWith('.json')
  ? [path.basename(only)]
  : readdirSync(dir).filter(name => name.endsWith('.json'))

const numbers = JSON.parse(readFileSync(path.join(root, 'numbers', 'base.json'), 'utf8'))
const PLAYER = numbers.example_person?.attributes
// a18：把「我读到了什么」打在屏幕上，而不只是我脑子里相信的事。
// 注意两层：example_person.attributes 才是属性；直接取 example_person[attr] 会得到 undefined，
// 而 undefined 会让每一处判定「可见档数」静默跳过——输出「0 处」，看起来像全库都没问题。
const ATTRIBUTES = ['strength', 'agility', 'wits', 'charm']
const missingPlayer = ATTRIBUTES.filter(name => typeof PLAYER?.[name] !== 'number')
if (!PLAYER || missingPlayer.length) {
  console.error('读不到玩家默认属性（numbers/base.json 的 example_person.attributes）：' +
    (PLAYER ? '缺 ' + missingPlayer.join('/') : 'example_person.attributes 整块不存在') +
    '。可见档数这一项无法判断——不是「0 处」，是「没算」。')
  process.exitCode = 2
  process.exit(2)
}

const rows = []
for (const file of files) {
  let world
  try { world = JSON.parse(readFileSync(path.join(dir, file), 'utf8')) }
  catch (error) { console.log('跳过 ' + file + '：读不了（' + error.message.slice(0, 50) + '）'); continue }
  const walk = (node, menu) => {
    if (Array.isArray(node)) { node.forEach(child => walk(child, menu)); return }
    if (!node || typeof node !== 'object') return
    if (node.check && node.id) {
      const outcomes = node.outcomes ?? {}
      const sigs = ['success', 'partial', 'failure'].map(kind => JSON.stringify(outcomes[kind]?.changes ?? []))
      rows.push({
        file: file.replace(/\.json$/, ''),
        menu,
        id: node.id,
        label: node.label,
        kinds: Object.keys(outcomes),
        // 可见档数：按**玩家实际属性**算（属性在内容里不可改，所以这是玩家真会遇到的）
        visibility: (() => {
          const attribute = node.check?.attribute
          const value = PLAYER[attribute]
          if (typeof value !== 'number') return null   // 属性名不在玩家身上（比如用的别的 of）
          const probability = odds({ value, difficulty: node.check.difficulty }, numbers)
          return {
            attribute,
            value,
            difficulty: node.check.difficulty,
            live: Object.entries(probability).filter(([, chance]) => chance > 0).map(([kind]) => kind),
            probability,
          }
        })(),
        allEmpty: sigs.every(sig => sig === '[]'),
        allSame: new Set(sigs).size === 1,
        pairSame: sigs.length === 3 && (sigs[0] === sigs[1] || sigs[1] === sigs[2] || sigs[0] === sigs[2]),
        // partial 与 success 的差异形态（只分类，**不判「是不是代价」**——
        // 「代价」的形态是内容决定的：少拿东西、少拿钱、多一个坏记号、被记住、掉血，
        // 判据数不完。我第一版只列了四类，扫出 28 处，一核全是我漏的「多一个坏记号」。)
        diffKind: (() => {
          const succ = (outcomes.success?.changes ?? []).map(row => JSON.stringify(row))
          const part = (outcomes.partial?.changes ?? []).map(row => JSON.stringify(row))
          if (succ.length === 0 && part.length === 0) return 'partial与success都空'
          if (succ.join('|') === part.join('|')) return '完全一致'
          const onlyPart = part.filter(row => !succ.includes(row))
          const onlySucc = succ.filter(row => !part.includes(row))
          if (onlyPart.length && !onlySucc.length) return 'partial多写'
          if (onlySucc.length && !onlyPart.length) return 'partial少写'
          return '两边各有独有'
        })(),
        sizes: sigs.map(sig => sig.length),
      })
    }
    for (const value of Object.values(node)) walk(value, menu)
  }
  for (const menu of (world.menus ?? [])) walk(menu.options, menu.id)
}

const line = row => '  ' + (row.file + ' · ' + row.id).padEnd(34) +
  (row.allEmpty ? 'changes 三档全空' : 'changes 长度 ' + row.sizes.join(' / '))

console.log('扫了 ' + files.length + ' 个分件；带 check 的选项 ' + rows.length + ' 处')
const missing = rows.filter(row => !['success', 'partial', 'failure'].every(kind => row.kinds.includes(kind)))
console.log('')
console.log('缺档（不是三档齐）的：' + missing.length)
for (const row of missing) console.log(line(row) + '  有：' + row.kinds.join('/'))

const same = rows.filter(row => row.allSame && !row.allEmpty)
console.log('')
console.log('① 三档 changes 完全相同（世界分不出成没成）：' + same.length)
for (const row of same) console.log(line(row))

const empty = rows.filter(row => row.allEmpty)
console.log('')
console.log('③ 三档 changes 全空（动作类是缺陷，观察类正常——要人看）：' + empty.length)
for (const row of empty) console.log(line(row) + '  标签「' + String(row.label ?? '').slice(0, 16) + '」')

const pairs = rows.filter(row => row.pairSame && !row.allSame && !row.allEmpty)
console.log('')
console.log('② 其中两档相同（常常是 partial 与 failure 混了）：' + pairs.length)
for (const row of pairs) console.log(line(row))

// partial 与 success 的差异形态（只分类，不判「是不是代价」——代价的形态是内容决定的）
const diffKinds = new Map()
for (const row of rows) diffKinds.set(row.diffKind, (diffKinds.get(row.diffKind) ?? 0) + 1)
console.log('')
console.log('partial 与 success 的关系（**只分类，不判「是不是代价」**）：')
for (const [kind, count] of [...diffKinds.entries()].sort((a, b) => b[1] - a[1])) {
  console.log('  ' + kind.padEnd(18) + count)
}
const identical = rows.filter(row => row.diffKind === '完全一致')
if (identical.length) {
  console.log('')
  console.log('其中「完全一致」的是真缺陷（世界分不出成与勉强）：' + identical.length)
  for (const row of identical) console.log(line(row))
}

// 第四个问题：可见档数（a6 报的机制，我按引擎源码核过）
// simulation.mjs:70 —— 概率恰为 0 的档从选项里消失，玩家永远读不到它的正文。
// **按玩家实际属性算**（内容里没有人改属性：全库 0 处 add/set 属性名）。
// 「我读到了什么」——这一行必须打出来（a18），否则「读错了层」和「全库没问题」同形。
// a1 的补充：**打出来的必须是「实际用来算的那个变量」，不是「我以为它来自的那条路径」。**
// 所以这里不列 numbers 里那四个属性，而是列**这次真的参与了计算的**那几个（从 rows 里取）。
const usedAttributes = [...new Set(rows.filter(row => row.visibility).map(row => row.visibility.attribute))].sort()
console.log('')
console.log('窄判据实路：算的时候真正用到的属性 → ' +
  (usedAttributes.length
    ? usedAttributes.map(name => name + '=' + PLAYER[name]).join(' / ')
    : '（一处都没用到——所有判定都读不到属性，见下）'))
console.log('  （取值处：numbers/base.json 的 example_person.attributes；numbers 里另有 ' +
  ATTRIBUTES.filter(name => !usedAttributes.includes(name)).join('/') + ' 这几个属性本次没参与计算）')
const noAttr = rows.filter(row => !row.visibility)
if (noAttr.length) {
  console.log('· 有 ' + noAttr.length + ' 处判定读不到对应属性（属性名不在玩家身上），未纳入窄判据：' +
    [...new Set(noAttr.map(row => row.visibility === null ? row.id : row.id))].slice(0, 6).join('、'))
}
const blind = rows.filter(row => row.visibility && row.visibility.live.length < row.kinds.length)
console.log('')
console.log('④ 按玩家实际属性算，可见档数少于声明档数的：' + blind.length)
for (const row of blind) {
  const v = row.visibility
  console.log('  ' + (row.file + ' · ' + row.id).padEnd(38) +
    v.attribute + '=' + v.value + ' 难度' + v.difficulty +
    ' | 声明 ' + row.kinds.length + ' 档，可见 ' + v.live.length + '（' + v.live.join('+') + '）')
}
if (blind.length) {
  console.log('  ↑ 这些档的正文玩家永远读不到。判据：不要求「每个属性值都三档」，')
  console.log('    因为高属性对低难度本就必成（引擎固有行为）；但**玩家实际那个属性值**下，三档得都在。')
}

console.log('')
console.log('判据（numbers/base.json）：success = 做成了；partial = 勉强（成但有代价）；failure = 没做成，还要吃亏。')
console.log('四个数都是候选——「这一档该不该改世界」取决于这一项是不是动作，脚本看不出来。')
