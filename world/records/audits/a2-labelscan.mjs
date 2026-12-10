import { readFileSync } from 'node:fs'
// 标签格：world.json 里实体与地点的 openLabel / goLabel / name —— narration 扫描器不覆盖这一格
// 这是「字段 × 容器」乘积里漏掉的第二个容器（a9/a22 定版）
const w = JSON.parse(readFileSync('content/world.json', 'utf8'))
const MINE = /^(char:alma|char:se|char:loko|char:laoke|char:ghost|char:hake|char:barto|char:troll|char:wo|char:tun|char:morga|char:frog|char:lost|loc:liudu|loc:marsh|loc:barrow|loc:pine|loc:caravan|loc:stone_bridge|loc:east|loc:road_north)/
const RULES = [
  ['替玩家知道', /你先(就)?知道|你其实(早就)?知道|你早就知道/],
  ['替玩家想要', /你(应该|该|需要|得)去|你打算|你决定/],
  ['替玩家想', /你想了|你明白了|你想明白|你意识到|你猜到/],
  ['说出留白·沃为什么跑', /为什么跑|跑是因为|因为怕/],
  ['说出留白·鬼兵名字', /鬼兵(叫|名叫)/]
]
const rows = []
for (const e of w.entities ?? []) {
  if (!MINE.test(e.id)) continue
  for (const k of ['name', 'openLabel', 'goLabel']) if (typeof e[k] === 'string') rows.push([e.id + '.' + k, e[k]])
}
for (const p of w.places ?? []) {
  if (!MINE.test(p.id)) continue
  for (const k of ['name', 'openLabel', 'goLabel']) if (typeof p[k] === 'string') rows.push([p.id + '.' + k, p[k]])
}
let bad = 0
for (const [where, val] of rows) for (const [name, re] of RULES) if (re.test(val)) { bad++; console.log('✗ ' + name + ' @ ' + where + ' :: ' + val) }
const entities = (w.entities ?? []).filter(e => MINE.test(e.id)).length
const places = (w.places ?? []).filter(p => MINE.test(p.id)).length
console.log('覆盖闸：读到实体 ' + entities + ' 条、地点 ' + places + ' 条，可扫标签 ' + rows.length + ' 条 × ' + RULES.length + ' 条规则')
console.log('扫了标签格 ' + rows.length + ' 条（实体与地点）× ' + RULES.length + ' 条规则，命中 ' + bad + ' 处')
if (!entities || !rows.length) { console.error('✗ 覆盖闸：一个实体/标签都没读到，「0 命中」不算数'); process.exitCode = 2 }
console.log('（提示不是结论）')
