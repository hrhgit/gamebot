import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))
const all = doc.actions.tell_him_there_is_a_man.shown_when.all
const at = all.findIndex(one => one.fact === 'been(player, loc:pinewood_hollow)')
if (at < 0) throw new Error('没找到条件')
// been(...) 在引擎里是"到过"的记录，走传送/检查时不一定为真；
// 所以放宽成"他信你，或者你真的到过那儿"——两种情况都说明你见过他。
all[at] = { any: [{ fact: 'wals_trusts(player)' }, { fact: 'been(player, loc:pinewood_hollow)' }] }
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('告发前提：信你 或 到过洼地')
