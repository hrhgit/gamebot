// 报告：**有没有哪句话在替玩家决定“该去哪儿”。**
//
// a3 的试玩判据：
//
//   指令写给“我该去哪儿”，感觉写给“我注意到什么”。
//   而玩家只认第二种为“我自己发现的”。
//
// 旧句（两个人一起说“太直”）：「水洼那边好像还有一条缝能过去。」
// 新句：「……（风从背后低处吹过来，带着水的味道。）」——同样是提示，但它是感官。
//
// **分两栏**，因为危害不一样：
//   · **系统叙述**（动作三档的 text / 旁白）——这里出现“那边有…”，是游戏在指路；
//   · **角色嘴上**（规则里的 text）——人物会说“你可以去问别人”，那是人话，不是系统。
//
//   node tools/audit-directives.mjs
import { readdirSync, readFileSync } from 'node:fs'

const PATTERNS = [
  /那边(好像)?有/,
  /你可以(去|试|走|问)/,
  /往回走/,
  /(再|去)试试/,
  /走那条/,
  /不如(去|先)/,
  /应该(去|是)/,
]

const system = []
const speech = []
const scan = (bucket, where, text) => {
  if (typeof text !== 'string' || !text.trim()) return
  const hit = PATTERNS.find(pattern => pattern.test(text))
  if (hit) bucket.push({ where, text, hit: String(hit) })
}

for (const file of readdirSync(new URL('../behaviors', import.meta.url)).filter(name => name.endsWith('.json'))) {
  const doc = JSON.parse(readFileSync(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
  const walk = (node, path) => {
    if (Array.isArray(node)) return node.forEach((item, index) => walk(item, `${path}[${index}]`))
    if (!node || typeof node !== 'object') return
    scan(system, `${file}${path}`, node.text)
    scan(system, `${file}${path}`, node.narration)
    for (const [key, value] of Object.entries(node)) walk(value, `${path}.${key}`)
  }
  walk(doc, '')
}

for (const file of ['characters', 'talk_fallback']) {
  const doc = JSON.parse(readFileSync(new URL(`../rules/${file}.json`, import.meta.url), 'utf8'))
  for (const rule of doc.rules ?? []) {
    for (const effect of rule.then ?? []) scan(speech, `rules/${file}｜${rule.id}`, effect.text)
  }
}

const show = (rows, limit = 8) => {
  for (const row of rows.slice(0, limit)) {
    console.log(`\n· ${row.where}（命中 ${row.hit}）`)
    console.log(`  「${row.text.slice(0, 70)}」`)
  }
}

console.log(`【系统叙述】像在指路的句子：${system.length} 句——这一栏该是空的`)
if (system.length) show(system) 
else console.log('  没有：动作的结果只写他做了什么、感觉到了什么，没有一句在说“你该去哪儿”。')

console.log(`\n【角色嘴上】像在指路的句子：${speech.length} 句——这一栏是“人话”，不算问题`)
if (speech.length) show(speech, 5)

console.log('\n报告而已。这两栏的区别是“谁在说”：系统说的会变成指令，人说的只是建议。')
