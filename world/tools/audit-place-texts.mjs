// 查一件事：**地方的字里有没有写"会走路的人"**。
//
// 为什么：b2 在逃兵线上撞到的根因不是刷新，是「把人写进了地方的字里」——洼地的夜景写着「火只剩一层红，
// 把他的影子投在树干上……他不睡，也不动」，人一走进荆丛，这段话就成了假话。
// review 第 2 轮里「等船人走了、渡口夜景还说她坐在包袱上」是同一类。
//
// 判据：一个地方要是提到一个**会移动的角色**的名字，那它只在那个角色碰巧在的时候才是真的——
// 而地方的段落不认在场。会动的角色 = 有 `wander` 的、被规则 `move` 搬的、`active` 自己走位的。
//
//   node tools/audit-place-texts.mjs          只看问题
//   node tools/audit-place-texts.mjs --all    连"这个人站在这儿"的提示也打出来
import { readFileSync, readdirSync } from 'node:fs'

const places = JSON.parse(readFileSync('content/places.json', 'utf8')).places
const people = JSON.parse(readFileSync('content/people.json', 'utf8')).characters
// 谁"会走路"：有 wander 的、active 的、或者自己身上有一条 `move` 规则（`do: "$self: move(...)"`）。
// 上一版我拿整份规则文本去 includes，把 50 个人全判成会走——**判据宽松到这种程度，等于没有判据。**
const movers = new Set()
for (const name of readdirSync('rules').filter(file => file.endsWith('.json'))) {
  let data
  try { data = JSON.parse(readFileSync(`rules/${name}`, 'utf8')) } catch { continue }
  for (const rule of data.rules ?? []) {
    if (!rule.who?.startsWith('char:')) continue
    const moves = (rule.then ?? []).some(effect => typeof effect.do === 'string' && effect.do.includes('move('))
    if (moves) movers.add(rule.who)
  }
}

const walkers = new Map() // id -> 名字
for (const person of people) {
  const wander = Array.isArray(person.wander) && person.wander.length > 0
  const active = person.active === true
  if (wander || active || movers.has(person.id)) walkers.set(person.id, person.name)
}

const descFields = ['first', 'after', 'night', 'history']
const hits = []
for (const place of places) {
  const texts = []
  if (typeof place.desc === 'string') texts.push(['desc', place.desc])
  else for (const field of descFields) if (place.desc?.[field]) texts.push([`desc.${field}`, place.desc[field]])
  for (const [index, line] of (place.wait ?? []).entries()) texts.push([`wait[${index}]`, line])

  for (const [where, text] of texts) {
    // history 是过去的事（"阿尔玛的男人把它改成铁匠铺那一年"），过去的人不会走掉——不算假话。
    if (where === 'desc.history') continue
    for (const [id, name] of walkers) {
      if (!text.includes(name)) continue
      // 名字是别人的名字的一部分时（"老周" 与 "周"），仍然算命中——这种更容易骗人
      hits.push({ place: place.id, name: place.name, id, walker: name, where, text })
    }
  }
}

console.log(`会移动的角色：${walkers.size} 个（有 wander / active / 被规则搬走）`)
console.log(`提到他们的地方段落：${hits.length} 处\n`)
for (const hit of hits) {
  console.log(`· ${hit.name}（${hit.place}）${hit.where} 提到「${hit.walker}」`)
  console.log(`    ${hit.text.slice(0, 120)}`)
}
// 第二条判据（b2 报的盲区）：**关于在场的断言**也要查。
// 有些段落一个名字都不提，却断言"这一格是空的"——它和"这里有人：某某"在同一屏上打架。
// 判据：段落里有这类词，同时这一格站着一个有 `person` 性质的角色。
// 只认**关于在场**的说法（"人走了""里面没人"）；"没有人收""没人愿意数"说的是别人在做什么，不算。
// 上一版我把"没人"一股脑收进来，又犯了同一个错：判据太宽＝没有判据。
const emptyWords = /人走了|一个人也没有|看不见人|里面没人|一个人都不在/
const occupants = new Map()
for (const person of people) {
  if (!(person.traits ?? []).includes('person') || !person.at) continue
  if (!occupants.has(person.at)) occupants.set(person.at, [])
  occupants.get(person.at).push(person.name)
}

const conflicts = []
for (const place of places) {
  const texts = []
  if (typeof place.desc === 'string') texts.push(['desc', place.desc])
  else for (const field of ['first', 'after', 'night']) if (place.desc?.[field]) texts.push([`desc.${field}`, place.desc[field]])
  for (const [index, line] of (place.wait ?? []).entries()) texts.push([`wait[${index}]`, line])
  const here = occupants.get(place.id)
  if (!here) continue
  for (const [where, text] of texts) {
    if (!emptyWords.test(text)) continue
    // 说“远处”“那边”“外面”的是别处，不是这一格（荒丘的「那边一个人也没有」说的是林子里）。
    if (/远处|那边|外面/.test(text)) continue
    conflicts.push({ place: place.id, name: place.name, where, who: here.join('、'), text })
  }
}

console.log(`\n关于在场的断言（"人走了／没有人／空的"）× 这一格有人：${conflicts.length} 处`)
for (const c of conflicts) {
  console.log(`· ${c.name}（${c.place}）${c.where} 说"空的"，但${c.who}站在这里`)
  console.log(`    ${c.text.slice(0, 120)}`)
}
if (!hits.length && !conflicts.length) console.log('没有发现。地方的字都在写"这一格"，没写在"这一格里的人"。')
