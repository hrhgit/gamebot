// 一道门有几条路：`story/base.json` 每一站的 `next_when` 是谁让它成真的。
//
//   node checks/a1-ways.mjs
//
// DIRECTION 第 1 条：**每一道门要有几条路能过去**（一条判定失败还得有别的走法）。
// 这条检查不问"能不能过"（那是 a1-story 的事），只问**这道门由几处世界上的东西推开**：
//   · 有一条规则/菜单动作能落这个事实 = 一条路；
//   · 只有一处 = 独木桥（那一条判定失败、或那一个人不在，玩家就过不去）；
//   · 0 处 = 这门根本推不开（写错了名字，或者谁都没写）。
//
// 退出码：0 每道门至少两条路；1 有独木桥或死门；2 检查自己坏了。
import { readFileSync, readdirSync } from 'node:fs'

const problems = []
const lines = []
const say = text => lines.push(text)

process.on('uncaughtException', error => {
  console.log('这条检查自己坏了（不是世界坏了）：', error?.stack ?? error)
  process.exitCode = 2
})

const readJson = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'))
const story = readJson('story/base.json')
const stages = story.stages ?? story

// 收集"谁能让某个事实成真"。
const setters = new Map()
const add = (fact, where) => {
  const key = String(fact).trim()
  if (!key) return
  if (!setters.has(key)) setters.set(key, [])
  setters.get(key).push(where)
}
const changesOf = (changes, where) => {
  for (const change of changes ?? []) {
    if (change.now) add(change.now, where)
    if (change.fact) add(change.fact, where)
    if (change.set) add(change.set, where)
  }
}

for (const name of readdirSync(new URL('../rules', import.meta.url))) {
  if (!name.endsWith('.json')) continue
  const data = readJson(`rules/${name}`)
  for (const rule of data.rules ?? []) {
    const where = `${name} · ${rule.id}`
    for (const step of rule.then ?? []) {
      if (step.now) add(step.now, where)
      if (step.add) add(`add:${step.add}`, where)
    }
  }
}
for (const name of readdirSync(new URL('../behaviors', import.meta.url))) {
  if (!name.endsWith('.json')) continue
  const data = readJson(`behaviors/${name}`)
  for (const [actionId, action] of Object.entries(data.actions ?? {})) changesOf(action.changes, `${name} · 动作 ${actionId}`)
  for (const [menuId, menu] of Object.entries(data.menus ?? {})) {
    for (const item of menu.items ?? menu.choices ?? []) changesOf(item.changes, `${name} · 菜单 ${menuId}`)
  }
}

// 引擎自己记的事实：`been(player, 某地)`、`at(...)`、`held(...)` 由引擎在走/在拿的时候落，
// 不靠哪条规则去推开。它们出现在门的条件里不算独木桥。
const ENGINE = /^(been|at|held|blocking|is|carrying)\(/

// 按站看门。
for (const stage of stages) {
  const gates = stage.next_when ?? []
  if (!gates.length) continue
  say(`\n站「${stage.name ?? stage.id}」（${stage.id}）`)
  // 结局那几道「门」其实是并列的去向，不是推开同一条门——单独数：几种结局。
  const outcomes = gates.filter(gate => /^ending\(/.test(String(gate.fact ?? '').trim()))
  if (outcomes.length) {
    say(`  结局：${outcomes.length} 种去向并列，各自一条就是各自的一扇门（不按「几条路」算）`)
    for (const outcome of outcomes) say(`      · ${outcome.meaning ?? outcome.fact}`)
  }
  for (const gate of gates) {
    const fact = String(gate.fact ?? gate.when ?? '').trim()
    if (!fact) continue
    if (/^ending\(/.test(fact)) continue
    if (ENGINE.test(fact)) {
      say(`  · ${fact}：引擎记的（${gate.meaning ?? ''}）`)
      continue
    }
    const ways = setters.get(fact) ?? []
    const unique = [...new Set(ways)]
    const meaning = gate.meaning ? `——${gate.meaning}` : ''
    if (!unique.length) {
      problems.push(`站 ${stage.id} 的门「${fact}」没有任何地方能推开${meaning}`)
      say(`  ✗ ${fact}：0 条路${meaning}`)
    } else if (unique.length === 1) {
      problems.push(`站 ${stage.id} 的门「${fact}」只有一条路（${unique[0]}）${meaning}`)
      say(`  ✗ ${fact}：独木桥——只有 ${unique[0]}${meaning}`)
    } else {
      say(`  ✓ ${fact}：${unique.length} 条路`)
      for (const way of unique.slice(0, 6)) say(`      · ${way}`)
      if (unique.length > 6) say(`      · ……还有 ${unique.length - 6} 条`)
    }
  }
}

// ---------- 附：同一个角色被几条支线改过处境 ----------
//
// 为什么看这个（b3 的建议）：一个角色被**两条**支线改过处境之后，两边会各写一套
// 「怕什么／想要什么」的补句——它们用同样的 `?` 触发、同样靠条件条数压过生成答案，
// 于是谁的条数多谁赢，玩家看到的是"同一个人两种心情"。
// 今天没有；有了就该让两个人商量一种说法，而不是各写一条往上压。
{
  const byBranch = new Map()
  for (const name of readdirSync(new URL('../rules', import.meta.url))) {
    if (!name.startsWith('branch_')) continue
    const data = readJson(`rules/${name}`)
    for (const rule of data.rules ?? []) {
      for (const step of rule.then ?? []) {
        if (!step.now) continue
        // 「你跟他谈过」这类记账不算「处境变了」——b3 的扫描就是因为这个过宽。
        if (/^(heard_|spoke_|told_|asked_|knows_|saw_|said_)/.test(String(step.now))) continue
        for (const match of String(step.now).matchAll(/char:[a-z_0-9]+/g)) {
          if (!byBranch.has(match[0])) byBranch.set(match[0], new Set())
          byBranch.get(match[0]).add(name)
        }
      }
    }
  }
  // 两个口径一起报（b3 的建议）：`char:` 参数算一个口径，事实名里含角色名算另一个。
  // 差额就是"落在玩家身上"的那些（`captain_vouches($speaker)` 这类）——两个都别当结论。
  const byName = new Map()
  for (const name of readdirSync(new URL('../rules', import.meta.url))) {
    if (!name.startsWith('branch_')) continue
    const data = readJson(`rules/${name}`)
    for (const rule of data.rules ?? []) {
      for (const step of rule.then ?? []) {
        if (!step.now) continue
        if (/^(heard_|spoke_|told_|asked_|knows_|saw_|said_)/.test(String(step.now))) continue
        for (const person of byBranch.keys()) {
          const short = person.split(':')[1]
          if (!String(step.now).includes(short)) continue
          if (!byName.has(person)) byName.set(person, new Set())
          byName.get(person).add(name)
        }
      }
    }
  }
  const shared = [...byBranch.entries()].filter(([, files]) => files.size >= 2)
  const sharedByName = [...byName.entries()].filter(([, files]) => files.size >= 2)
  say(`\n被两条以上支线改过处境的角色：按 char: 参数算 ${shared.length} 个；按「事实名里含角色名」算 ${sharedByName.length} 个（差额是落在玩家身上的那些，两个都别当结论）`)
  for (const [who, files] of shared) say(`  · ${who}：${[...files].join('、')}`)
  if (sharedByName.length > shared.length) {
    const extra = sharedByName.filter(([who]) => !shared.some(([other]) => other === who))
    if (extra.length) say(`  · 只按名字算进去的：${extra.map(([who, files]) => `${who}（${[...files].length} 个文件）`).join('、')}`)
  }
  if (!shared.length) say('  （今天没有——有了就该让两个人商量一种说法，而不是各写一条往上压）')
}
// ---------- 附二：作者写了 fear/want 的答案，玩家点默认那一项却听不到 ----------
//
// 玩家在菜单里问「你怕什么」，那个空默认给的是「直接问『什么』」——句子里发出去的是 `?`。
// 所以支线写「点名一件具体的事」时，**必须同时有一条 `?` 版的规则**：
//   · 点名版：`{ask: fears($self, dread:X)}` 或 `$var` 版 —— 只在玩家点具体那项时才出声；
//   · `?` 版：`{ask: fears($self, ?)}` + `fears($self, dread:X)` —— 点默认那项时才出声。
// 只有点名版 = **作者以为写了，玩家第一眼看不到**（b3 在塞维尔身上实测出来的）。
{
  const asks = new Map() // `char:人|fears` → { wildcard: number, named: [ids] }
  for (const name of readdirSync(new URL('../rules', import.meta.url))) {
    // 只看支线/故事文件。`characters.json` 里的 `wants_*_about_某样东西` 是"玩家点名问那样东西"，
    // 本来就该点名——把它们算进来只会淹掉真正的洞。
    if (!name.startsWith('branch_') && !name.startsWith('story_')) continue
    const data = readJson(`rules/${name}`)
    for (const rule of data.rules ?? []) {
      const heard = String(rule.when?.heard ?? '')
      const match = /^\{ask: (fears|wants)\(([^,]+), ([^)]+)\)\}$/.exec(heard)
      if (!match) continue
      const [, kind] = match
      // `$self` 版（生成的和作者补的 `?` 版都是这种）：说话人就是规则的 `who`。
      const who = match[2].includes('$') ? String(rule.who ?? match[2]) : match[2]
      if (!String(who).startsWith('char:')) continue
      const key = `${who}|${kind}`
      if (!asks.has(key)) asks.set(key, { wildcard: 0, named: [] })
      const target = String(match[3]).trim()
      // 能接住默认问法（发出去的是 `?`）的有两种：`?` 和 **`$变量`**（变量绑得上 `?`，b3 实测过）。
      // 只有**写死具体词**的才算点名版。
      if (target === '?' || target.startsWith('$')) asks.get(key).wildcard += 1
      else {
        // 只报「作者想替掉生成答案」的那种：条件里得有一条**处境事实**
        //（不是 self 的 want/fear，也不是那把我加的一次性锁）。
        // 光「点名问某样东西」（`wants_smith_about_iron_ingot` 这种）不算——玩家本来就会点那样东西问。
        const situation = (rule.if ?? []).some(step => {
          const fact = String(step.fact ?? '')
          if (!fact) return false
          if (/^(fears|wants)\(\$self,/.test(fact)) return false
          if (/^not heard_(what_they_fear|it_once)/.test(fact)) return false
          return /\(/.test(fact)
        })
        // 作者在 meaning 里注明「有意点名」的（"点具体那件事才该听见"）不进清单。
        const intentional = /有意点名/.test(String(rule.meaning ?? ''))
        if (situation && !intentional) asks.get(key).named.push(`${name} · ${rule.id}`)
      }
    }
  }
  const blind = [...asks.entries()].filter(([, info]) => info.wildcard === 0 && info.named.length)
  say(`\n「点了具体那项才听得到」的 fear/want 答案：${blind.length} 组（待人工核：有的是"作者想替掉生成答案"，有的是"玩家点名问那一样东西"，后者本来就该点名）`)
  for (const [key, info] of blind) {
    const [who, kind] = key.split('|')
    say(`  · ${who}｜${kind}：${info.named.length} 条点名版、0 条 ? 版 —— ${info.named.slice(0, 3).join('；')}`)
  }
  if (!blind.length) say('  （没有——每条点名版都有对应的 ? 版）')
}
console.log(lines.join('\n'))
console.log(problems.length ? `\n\n要补的门 ${problems.length} 道：` : '\n')
for (const text of problems) console.log(`  · ${text}`)
if (!problems.length) console.log('每道门都有两条以上的路。')
process.exitCode = problems.length ? 1 : 0
