/*
 * a8 快速扫分件：把本片每一句 say / said / event 过一遍解析器。
 *
 * 它查什么：rules/events 的 then.say、菜单选项的 said / event。
 * 它不查什么：判定变体（option.outcomes[*].said / .event）与 then[].do —— 请用下面两条共用命令补全：
 *
 *   node rules/match.mjs --check content/parts/<分件>.json   规则语法、变量、后果
 *   node checks/authored-speech.mjs                          菜单、判定变体、定时事件（349 条那一套）
 *
 * 关于时机（别把它当「载入期」）：静态规则报告在 loadWorld 构建时就出；
 * 但 then 里的 say 是在**规则命中后**才解析并填变量。所以「new 通过」不覆盖它——
 * 改完还要走一步真耗拍的路（a9-40 的第③关）。
 *
 * 变量这条的定版（a16 两层实测 + a8 自己验过）：**问题不是「能不能用变量」，是「这个变量有没有来历」**，
 * 而判「有没有来历」的只有正式 --check 那一层。三条：
 *   ① 没开 variables（正文、本脚本这类抽查）里出现 $self → 报「不能用变量」，属**假红**，所以这里跳过并计数；
 *   ② 开了 variables 但写了未绑定的 $missing → parse 本身不拦，**由 rules/match.mjs --check 报**「用了变量但前面没出现过」；
 *   ③ 规则 then.say 里放**已绑定**变量（$self / $speaker，任何位置，含第二项）→ **完全合法**
 *      （rules/match.mjs:303 就是把 $self 当已绑定的说话人传进去的）。
 * 所以：$ 相关问题只信两条正式命令；本脚本含 $ 一律跳过并计数，它不下这个结论。
 *
 * 用法：node records/audits/a8-say-parse.mjs [分件名，默认 a8-road]
 * 只读；无论结果都 exit 0（失败时看输出里的 ✗ 行）。
 */
import { readFileSync } from 'node:fs'
import { parse, parseContent } from '../../grammar/parse.mjs'

const arg = process.argv[2] ?? 'a8-road'
const name = arg.replace(/\.json$/, '')
const grammar = JSON.parse(readFileSync(new URL('../../grammar/base.json', import.meta.url), 'utf8').toString())
const part = JSON.parse(readFileSync(new URL('../../content/parts/' + name + '.json', import.meta.url), 'utf8'))

let bad = 0
let checked = 0
let skipped = 0
const tryOne = (label, text, fn) => {
  // 规则里的 $self / $speaker / $actor 是「规则里才用」的变量；本脚本没开 variables，
  // 把它们判非法是假红（a9 今晚点了 a3/a1/a16 三处，全是这一类）。跳过并单独计数。
  // 含 $ 变量的句子一律跳过，不判真假：
  // 同样是 $self，{agree nod: $self: ...} 是合法主语、{tell: holder(item:iron, $self)} 是错位，
  // 这个区别只有开了 variables 的正式解析器判得准。本脚本不开 variables，就不该替它下结论。
  if (/\$(self|speaker|actor|topic|place)\b/.test(text)) { skipped++; return }
  checked++
  try { fn(text) } catch (e) { bad++; console.log('✗ ' + label + ' | ' + e.message + ' | ' + text) }
}

for (const r of [...(part.rules ?? []), ...(part.events ?? [])]) {
  for (const t of r.then ?? []) {
    if (typeof t.say === 'string') tryOne('say:' + r.id, t.say, s => parse(s, grammar))
    if (typeof t.event === 'string') tryOne('event:' + r.id, t.event, s => parseContent(s, grammar))
    if (typeof t.do === 'string') tryOne('do:' + r.id, t.do, s => parseContent(s, grammar))
  }
}
const walk = opts => {
  for (const o of opts ?? []) {
    if (typeof o.said === 'string') tryOne('said:' + o.id, o.said, s => parse(s, grammar))
    if (typeof o.event === 'string') tryOne('event:' + o.id, o.event, s => parseContent(s, grammar))
    for (const [tier, branch] of Object.entries(o.outcomes ?? {})) {
      if (typeof branch?.said === 'string') tryOne('outcome-said:' + o.id + '/' + tier, branch.said, s => parse(s, grammar))
      if (typeof branch?.event === 'string') tryOne('outcome-event:' + o.id + '/' + tier, branch.event, s => parseContent(s, grammar))
    }
    if (o.options) walk(o.options)
  }
}
for (const m of part.menus ?? []) walk(m.options)

console.log(name + '：过了 ' + checked + ' 句，失败 ' + bad + ' 句，跳过 ' + skipped + ' 句（含 $self 等规则变量）。')
if (bad) console.log('注意：本脚本没开 variables——含 $self / $speaker 的规则 say 会误报，以 rules/match.mjs --check 为准。')
else console.log('没发现格式问题（判定变体与 then.do 也已覆盖；完整自查仍看那两条共用命令）。')
process.exitCode = 0