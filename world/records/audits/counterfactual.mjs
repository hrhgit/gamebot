/*
 * 反事实实测：把「断言的守备对象」在内存副本里拆掉，看断言会不会红。
 *
 * **目的不是「验证断言有效」，是「验证某处有没有断言」**（a6 的发现）：拆掉前提后，
 * 于是这条断言永远绿、什么也没证明。**证据不是推演，是实测：副本里去掉前提 → 断言必须红 → 真库不动。**
 *
 * 这支脚本只做示范性的一条：雨神庙「还没答应守夜不能守着」与「没问出规矩不能答应守夜」两处。
 * 要加别的，照抄这两个 case 的形状：
 *   { 描述, 摘哪个条件, 那一屏的选项 id, 期望看到它出现 }
 *
 * 用法：node records/audits/counterfactual.mjs
 * 输出：每条「拆掉前提后它出现了 → 断言有效」；拆了还不出现 → 「断言可能是悬空的，去查」。
 * 真库一个字节都不动（loadWorld 在进程内拿副本）。
 */
import { loadWorld } from '../../engine/data.mjs'
import { getChoices, start, play } from '../../engine/simulation.mjs'

const cases = [
  {
    name: '还没问出规矩，答应守夜不该出现',
    menu: 'menu:shrine_keeper', option: 'agree_vigil',
    verdict: 'agreement should appear once its premise is gone',
  },
  {
    name: '还没答应守夜，「守着这盏灯」不该出现',
    menu: 'menu:shrine_keeper', option: 'keep_the_vigil',
    verdict: 'vigil entry should appear once its premise is gone',
  },
]

let broke = 0
for (const item of cases) {
  const w = loadWorld()
  const menu = w.menuById.get(item.menu)
  const option = menu.options.find(o => o.id === item.option)
  if (!option) { console.log('✗ ' + item.name + '：找不到 ' + item.menu + '/' + item.option); broke++; continue }
  delete option.shown_when
  const r = start(w, 1, {})
  const view = { ...r.state.view, facts: new Set([...r.state.view.facts, 'crossed_river']), places: { ...r.state.view.places, player: 'loc:rain_shrine' } }
  let s = { ...r.state, view }
  const entry = getChoices(w, s, {}).find(c => c.choice.id === 'open:char:shrine_keeper')
  if (!entry) { console.log('✗ ' + item.name + '：进不了庙祝菜单'); broke++; continue }
  s = play(w, s, entry, {}, {}).state
  const seen = getChoices(w, s, {}).some(c => c.choice.id === item.option)
  if (seen) console.log('✓ ' + item.name + '：拆掉前提后它出现了——断言有效')
  else { console.log('✗ ' + item.name + '：拆掉前提它仍不出现——断言可能悬空，去查'); broke++ }
}
console.log('')
console.log('扫了 ' + cases.length + ' 条反事实；有效 ' + (cases.length - broke) + ' 条、可能悬空 ' + broke + ' 条')
console.log('注：这支只验断言有效性，不改内容；真库一个字节没动。')
process.exitCode = broke ? 1 : 0