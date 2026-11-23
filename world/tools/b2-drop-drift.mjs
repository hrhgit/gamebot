// 审查 r2 的第二条实打实的问题：那条「拖久了就挪到更深处」的规则是按**世界绝对拍数**算的
// （step >= 120 = 开局五天），不是从「玩家拿到名册」起算，所以守时走路的玩家也会撞上——
// 到洼地时人已经没了，入口直接断。
// 决定：**删掉这条规则**（以及只给它用的「顺着压倒的草看」）。
// 理由：「世界因为你没做什么而变」这条我另有一条在用（喂过就走开之后他不等了），
// 而「还没见到面人就走了」等于把入口关掉——门不能关，人得在那儿。
import { readFileSync, writeFileSync } from 'node:fs'

const rulesPath = 'rules/branch_deserter.json'
const rules = JSON.parse(readFileSync(rulesPath, 'utf8'))
const before = rules.rules.length
rules.rules = rules.rules.filter(rule => rule.id !== 'he_moves_deeper_while_nobody_comes')
writeFileSync(rulesPath, JSON.stringify(rules, null, 2) + '\n', 'utf8')

const behavePath = 'behaviors/branch_deserter.json'
const doc = JSON.parse(readFileSync(behavePath, 'utf8'))
delete doc.actions.follow_the_trail
for (const trait of Object.values(doc.traits)) {
  trait.menu = trait.menu.filter(entry => entry.does !== 'follow_the_trail')
}
writeFileSync(behavePath, JSON.stringify(doc, null, 2) + '\n', 'utf8')

console.log(`规则 ${before} → ${rules.rules.length}，动作表里删掉 follow_the_trail`)
