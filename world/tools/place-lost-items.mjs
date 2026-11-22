// 两样东西写在世界里、却哪儿都拿不到（复核第 76 条："王室的信和税簿没有确认能拿到"）。
//
//   · `item:royal_letter`：王城来的那封信——**放在值夜室**，值夜的人把它和其它记录搁在一处；
//   · `item:tax_ledger`：税簿——**放在收税的那张桌子旁**（市集东头）。
//
// 位置是我按设计稿推的（值夜室有排班表、税吏在市集东头），**a3 觉得不合适直接改 `at`**——
// 而 `a1-rewards` 现在会盯着"每样东西都拿得到"，改了也跑得掉。
//
//   node tools/place-lost-items.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../data/world/30_items.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const PLACE = {
  'item:royal_letter': 'loc:night_room',
  'item:tax_ledger': 'loc:market_east',
}

let placed = 0
for (const [id, at] of Object.entries(PLACE)) {
  const item = doc.items?.[id]
  if (!item) { console.log(`没找到 ${id}`); continue }
  if (item.at) { console.log(`${item.name} 已经在 ${item.at}，没动`); continue }
  item.at = at
  placed++
  console.log(`放好了：${item.name} → ${at}`)
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`放了 ${placed} 样。`)
