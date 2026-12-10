import { readFileSync, readdirSync } from 'node:fs'
/*
 * `then` 的合法形状（2026-12-01 定版，a1/a18/a3 实测 + 我复核）
 *
 * 判据原文（maintainer）：then 每行要么是「恰好一个 effectKeys 里的键」，
 *   要么是 {say} / {do} / {lead} 单独分支；纯 {text} 落到 effectWrite 会抛错。
 *
 *   effectKeys = now / add / set / give / move / learn / stage / ending
 *   of / by / to / kind 不在里面 —— 所以 {add, of, by} 只算 1 个 op。
 *
 * 判据必须按这个数组数键，不按「对象有几个键」数（a18 的误报就是按键数）。
 *
 * 合法：{say, to, text, changes:[{now}]}   ← 实测三个 changes 全生效（alma_offers_bread）
 * 丢弃：{say, now}（同一层）               ← now 静默丢，不报错
 * 抛错：{text}                             ← 「须填写一个操作」，全库起点连坐
 */
const EFFECT = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
const TALK = ['say', 'do', 'lead']
const dir = process.argv[2] ?? 'content/parts'
const prefix = process.argv[3] ?? 'a2'
const files = readdirSync(dir).filter(f => new RegExp('^' + prefix + '(-|\\.)').test(f) && f.endsWith('.json'))
const problems = []
let rows = 0, units = 0
for (const f of files) {
  const p = JSON.parse(readFileSync(dir + '/' + f, 'utf8'))
  for (const r of [...(p.rules ?? []), ...(p.events ?? [])]) {
    for (const row of r.then ?? []) {
      units++
      const keys = Object.keys(row)
      const eff = keys.filter(k => EFFECT.includes(k))
      const talk = keys.filter(k => TALK.includes(k))
      rows++
      if (!talk.length && keys.includes('text') && !eff.length) problems.push(f + ' ' + r.id + ' :: 纯 text（会抛错）')
      else if (talk.length && eff.length) problems.push(f + ' ' + r.id + ' :: ' + talk[0] + ' 与 ' + eff.join('+') + ' 同层（effect 会被静默丢弃）')
      else if (eff.length > 1) problems.push(f + ' ' + r.id + ' :: 一行多个 effect: ' + eff.join('+'))
    }
  }
}
for (const w of problems) console.log('✗ ' + w)
// 分母闸（a22）：扫到 0 个分件 / 0 行 then 时「0 问题」不算数
if (!files.length || !units) { console.log('✗ 分母为零：分件 ' + files.length + ' / then 行 ' + units + '——「0 问题」不算数'); process.exitCode = 2 }
else { console.log('本闸覆盖：静态读全部 rules/events 的 then 行；**不覆盖运行时生成的 then**（引擎没有这种）。三层都扫。')
console.log('扫了 ' + files.length + ' 个分件 / ' + units + ' 行 then；问题 ' + problems.length + ' 处'); process.exitCode = problems.length ? 1 : 0 }
