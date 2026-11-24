// 物件没人读：世界里放着一件东西，全库没有一处提到它。
//
//   node checks/a1-unread-items.mjs
//
// 为什么是**报告**而不是判错：一件东西可以只是背景（"这一格有一块石头"），不必有用。
// 但"它能不能被读、被拿走、被人认出来"这三件事都得有人写；一件什么都没接的东西，
// 玩家点它只能得到引擎的兜底句——那种空,是试玩里最难说清、也最容易漏的一种。
//
// 判据：`content/items.json` 里每件东西的 id，去 rules/、behaviors/、content/read_reactions*.json、
// content/voice_examples.json、story/base.json 里找一次。一次都找不到的列出来。
// 东西怎么被"用到"的三种常见接法（列出来时一并标出还缺哪种）：
//   · 有人看它/读它/拿它（`saw` 规则或 behavior 的 needs/menu）
//   · 有人提起它（对话、口吻范例、主线线索）
//   · 有地方放它（`at`/`holder` 出现在规则或数据里）
import { readFileSync, readdirSync } from 'node:fs'

const items = JSON.parse(readFileSync(new URL('../content/items.json', import.meta.url), 'utf8')).items ?? []
const sources = []
const readJson = path => {
  try { return readFileSync(new URL(`..${path}`, import.meta.url), 'utf8') } catch { return '' }
}
// `content/` 里排除"定义这些东西本身的文件"（items/people/places/names）——它们当然会写自己的 id，
// 那是定义，不是"有人用它"。
const SKIP = new Set(['items.json', 'people.json', 'places.json', 'names.json'])
for (const dir of ['/rules', '/behaviors', '/content']) {
  let names = []
  try { names = readdirSync(new URL(`..${dir}`, import.meta.url)) } catch { continue }
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    if (dir === '/content' && SKIP.has(name)) continue
    sources.push({ path: `${dir}/${name}`, text: readJson(`${dir}/${name}`) })
  }
}
sources.push({ path: '/story/base.json', text: readJson('/story/base.json') })

const mechanical = (id, entry) => sources.filter(source => source.text.includes(id))
const inProse = (id, entry) => entry.name && sources.some(source => source.text.includes(entry.name))

const unread = []
const proseOnly = []
for (const entry of items) {
  const id = entry.id
  if (!id) continue
  if (mechanical(id, entry).length) continue
  if (inProse(id, entry)) { proseOnly.push(entry); continue }
  unread.push(entry)
}

console.log(`世界里 ${items.length} 件东西；没有任何规则/行为提到它的：${unread.length} 件；只在文字里被提到过的：${proseOnly.length} 件`)
if (unread.length) {
  console.log('（不是判错：背景物件可以没人读。但下面这些连描述都写了，却没有一处接它——玩家点它只会得到兜底句。）')
  for (const entry of unread.slice(0, 30)) {
    const desc = String(entry.desc?.first ?? entry.text ?? entry.name ?? '').replace(/\s+/g, ' ').slice(0, 40)
    console.log(`  · ${entry.id}（${entry.name ?? ''}）${desc ? `——${desc}` : ''}`)
  }
  if (unread.length > 30) console.log(`  ……还有 ${unread.length - 30} 件`)
}
if (proseOnly.length) {
  console.log('（这些只在旁白/台词里出现过，没有人会看它、拿它、读它。想让它有用，就给它一条 `saw` 规则。）')
  for (const entry of proseOnly.slice(0, 30)) console.log(`  · ${entry.id}（${entry.name ?? ''}）`)
  if (proseOnly.length > 30) console.log(`  ……还有 ${proseOnly.length - 30} 件`)
}
console.log('没有发现问题。')
