// a2 数的：新 DIRECTION 说关口靠四样——**掷骰、东西、交情、知不知道**——
// 而"交情"一道关口也没有。`likes(...)` 被 55 条规则读着，**只是它不开门也不挡门**。
//
// 这里补一道最自然的那道：**大教堂门前 → 银冠堡外庭**。
//   现在：`holder(item:royal_seal, player)` 或 `castle_gate_passed(player)`——**都是"东西"和"说通了"**。
//   加上：`likes(char:royal_healer, player)`——**御医在城堡里当差，他记得你替他带过那瓶水。**
//
// 而它是有来路的：`quest_herb_is_done` 会设 `likes(char:royal_healer, player)`——
// **所以这道门是靠"你替他办过事"开的，不是靠运气。**
//
//   node tools/open-gate-by-liking.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../data/world/10_locations.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const exit = doc.locations?.['loc:cathedral_front']?.exits?.north
if (!exit || !Array.isArray(exit.gate?.any)) {
  console.error('没找到大教堂门前那道门')
  process.exit(1)
}

const already = exit.gate.any.some(condition => String(condition.fact ?? '').includes('likes(char:royal_healer'))
if (!already) {
  exit.gate.any.push({ fact: 'likes(char:royal_healer, player)' })
  writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
  console.log('大教堂 → 银冠堡：多一条"御医记得你替他带过水"（交情）')
} else {
  console.log('已经有这条了')
}
