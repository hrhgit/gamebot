// 把 `content/chatter.json` 接成规则：同一格里那两个人，自己聊一句。
//
// 三条约束（a3 定的）：
//   · **不许打断**：它只是多一行，玩家的动作照旧；
//   · **不许有用**：一句线索也没有；
//   · **要稀**：现在用“只在某个时辰、一辈子一次”来实现稀疏——
//     引擎还没有“隔 N 拍”的原语，等 a2 加了 `cooldown` 再改成每天一次。
//
//   node tools/gen-chatter-rules.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const chatter = JSON.parse(readFileSync(new URL('../content/chatter.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 每个地方各挑一个时辰：**会走动的人得挑他在的时辰**（wander 是常态，不走的才是少数）。
// 城堡外庭两人都不走动，所以放夜里（那两句本来就是一班岗上的话）。
// **对会走的人别加时辰**：加了只是把“他可能不在”换成“他可能不在，而且时辰也可能不对”。
// 不走的才可以按叙事挑时辰（比如城堡外庭那句哨岗的话要在夜里）。
const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
const wanders = id => Boolean(characters[id]?.wander && Object.keys(characters[id].wander).length)

const HOURS_BY_PLACE = {
  'loc:inn': 12,          // 玛尔塔和洛可都会走，12 点两人都在（实测）
  'loc:castle_outer': 21,  // 洛恩、洛德都不走动
  'loc:city_inn': 15,      // 巴托、奇普都不走动
  'loc:city_fountain': 12, // 提姆会走，偶数点他在喷泉
  'loc:market_east': 15,  // 佩尔、罗普都不走动
}

const rules = []
chatter.exchanges?.forEach((exchange, index) => {
  const turns = exchange.turns ?? []
  if (turns.length < 2) return
  const WORDS = ['inn', 'gate', 'stable', 'fountain', 'market', 'yard', 'lane', 'chapel']
  const key = `chatter:${WORDS[index] ?? 'other_' + index}`
  const [first, second] = turns
  const where = exchange.at

  // 第一句：两个人都在、时辰对、还没说过
  rules.push({
    id: `chatter_${index}_opens`,
    meaning: `背景音（${where}）：${first.say}`,
    who: first.who,
    when: { tick: true },
    if: [
      { fact: `at($self, ${where})` },
      { fact: `at(${second.who}, ${where})` },
      // 玩家得在场：不然他会在礼拜堂里听见客栈/外庭的闲话（试玩 36 玩家 1 撞到的
      //「洛恩：风向变了」插进小礼拜堂，就是这一条没写 `at(player, …)`）。
      { fact: `at(player, ${where})` },
      ...(wanders(first.who) || wanders(second.who)
        ? []
        : [{ compare: 'hour', of: 'world', op: '=', to: HOURS_BY_PLACE[where] ?? 12 }]),
      { fact: `not chattered(${key})` },
    ],
    then: [
      { say: `{tell: at($self, ${where})}`, to: second.who, text: first.say },
      { now: `chattered(${key})` },
    ],
  })

  // 第二句在听到指定角色的开场白时接上。
  const opening = `{tell: at(${first.who}, ${where})}`
  rules.push({
    id: `chatter_${index}_answers`,
    meaning: `背景音（${where}）：${second.say}`,
    who: second.who,
    when: { heard: opening },
    if: [
      { remembers: opening, by: first.who, earlier: false },
      { fact: `chattered(${key})` },
      { fact: `not answered(${key})` },
    ],
    then: [
      { say: `{tell: at($self, ${where})}`, to: first.who, text: second.say },
      { now: `answered(${key})` },
    ],
  })
})

let added = 0
let replaced = 0
for (const rule of rules) {
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }
}

writeJsonAtomic(path, doc)
console.log(`闲话：${chatter.exchanges?.length ?? 0} 对 → ${rules.length} 条规则（新增 ${added}、更新 ${replaced}），共 ${doc.rules.length} 条。`)
