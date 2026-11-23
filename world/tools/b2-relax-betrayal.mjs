// 主人转来的第 10 次试玩卡点：名册页没真的到手 → 沃和王后门口的选项全走不通。
// 复查结果：页子的转移是好的（拿菜单一点就真的到了玩家手上），
// 但"告发他"这一项原来要求 **他信你** —— 于是玩家一旦没拿到页（或没攒到信任），
// 整条线就只剩"看着"，一个收场都走不到。
// 改成：**你去过洼地、见过他**，就能去跟队长说。背叛不该以受害者的信任为前提。
import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(path, 'utf8'))
const all = doc.actions.tell_him_there_is_a_man.shown_when.all
const at = all.findIndex(one => one.fact === 'wals_trusts(player)')
if (at < 0) throw new Error('没找到 wals_trusts 条件')
all[at] = { fact: 'been(player, loc:pinewood_hollow)' }
doc.actions.tell_him_there_is_a_man.meaning = '把"林子里住着一个人"告诉队长（**去过洼地见过他就行**，不需要他信你——背叛不该以他的信任为前提）'
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8')
console.log('告发的前提：wals_trusts → been(洼地)')
