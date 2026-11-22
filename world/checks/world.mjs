// 世界数据的自检。基础检查只看 api.mjs，看不到数据里的死路；这个检查直接读 data/world/*.json，
// 把"A 地方通向不存在的地方""有人站在不存在的地方""有词没有中文名""从起点走不到"这类问题揪出来。
//
// 运行：node checks/world.mjs        退出码 0 全过，1 有问题
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const dir = join(process.cwd(), 'data', 'world')
const problems = []
const warn = []
const bad = (text) => problems.push(text)

let files
try {
  files = readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
} catch {
  console.error(`没有 ${dir}，先跑 node content/build.mjs`)
  process.exit(1)
}
if (!files.length) {
  console.error(`${dir} 里没有 .json`)
  process.exit(1)
}

const world = { start: undefined, locations: {}, characters: {}, items: {}, names: {}, facts: [] }
for (const file of files) {
  let data
  try {
    data = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  } catch (error) {
    bad(`${file} 不是合法 JSON：${error.message}`)
    continue
  }
  for (const key of ['locations', 'characters', 'items', 'names']) {
    if (data[key]) Object.assign(world[key], data[key])
  }
  if (data.start) world.start = data.start
  if (Array.isArray(data.facts)) world.facts.push(...data.facts)
}

const locations = Object.keys(world.locations)
const characters = Object.keys(world.characters)
const items = Object.keys(world.items)
const exists = (id) => locations.includes(id) || characters.includes(id) || items.includes(id) || id === 'player'
// 角色和东西的中文名在它们自己的 name 字段里；names 表只用管 role:/mood:/secret:/trait: 这些词
const needsName = (term) => /^(role|mood|secret|place):/.test(term)

if (locations.length < 3) bad(`只有 ${locations.length} 个地点，至少要有 3 个`)
if (characters.length < 3) bad(`只有 ${characters.length} 个角色，至少要有 3 个`)
if (items.length < 3) bad(`只有 ${items.length} 件东西，至少要有 3 件`)

// 起点
if (!world.start) bad('没有 start')
else if (!world.locations[world.start]) bad(`start 指向不存在的地点 ${world.start}`)

// 同一区域内不能两格重位
const cells = new Map()
for (const [id, loc] of Object.entries(world.locations)) {
  if (loc.area === undefined || loc.x === undefined || loc.y === undefined) continue
  const cell = `${loc.area}:${loc.x},${loc.y}`
  if (cells.has(cell)) bad(`${cell} 上有两个地点：${cells.get(cell)} 和 ${id}`)
  else cells.set(cell, id)
}

// 出口都要真存在，而且成对（A 能到 B，B 要能回 A）
const dirs = ['north', 'south', 'east', 'west']
const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' }
// exits 的值可以是地点 id，也可以是 { to, gate, blocked }
const exitTo = (value) => (typeof value === 'string' ? value : value?.to)
for (const [id, loc] of Object.entries(world.locations)) {
  for (const [dir, raw] of Object.entries(loc.exits ?? {})) {
    const target = exitTo(raw)
    if (!dirs.includes(dir)) { bad(`${id} 的出口方向 "${dir}" 不认识`); continue }
    if (!world.locations[target]) { bad(`${id} 的 ${dir} 通向不存在的 ${target}`); continue }
    if (typeof raw === 'object') {
      const gate = raw.gate
      if (!conditionKnown(gate)) warn.push(`${id} 的 ${dir} 是个带条件的出口，条件写得看不懂：${JSON.stringify(gate)}`)
      if (!raw.blocked) warn.push(`${id} 的 ${dir} 有 gate 但没写 blocked，过不去时玩家只会看到一句默认的话`)
    }
    const back = exitTo(world.locations[target].exits?.[opposite[dir]])
    if (back !== id) {
      warn.push(`${id} 的 ${dir} 到 ${target}，但 ${target} 的 ${opposite[dir]} 是 ${back ?? '（没有）'}，走不回来`)
    }
  }
  if (!loc.name) bad(`${id} 没有名字`)
  if (!loc.desc) warn.push(`${id} 没有 desc`)
}

// 从起点能不能走到每个地方（带 gate 的出口也算能走：条件是玩家的状态，不是死路）
// reachable 留着给后面用：支线要的东西得在走得到的地方，否则玩家永远拿不到。
const reachable = new Set()
if (world.start && world.locations[world.start]) {
  const seen = new Set([world.start])
  const queue = [world.start]
  while (queue.length) {
    const id = queue.shift()
    for (const raw of Object.values(world.locations[id]?.exits ?? {})) {
      const target = exitTo(raw)
      if (world.locations[target] && !seen.has(target)) { seen.add(target); queue.push(target) }
    }
  }
  const orphans = locations.filter((id) => !seen.has(id))
  if (orphans.length) bad(`从 ${world.start} 走不到 ${orphans.length} 个地方：${orphans.slice(0, 8).join('、')}${orphans.length > 8 ? '…' : ''}`)
  for (const id of seen) reachable.add(id)
}

// 人和东西要站在真地方
const talkable = []
for (const [id, who] of Object.entries(world.characters)) {
  if (!who.at) bad(`${id} 没有 at`)
  else if (!world.locations[who.at]) bad(`${id} 站在不存在的 ${who.at}`)
  if (!Array.isArray(who.traits) || !who.traits.length) bad(`${id} 没有 traits`)
  if ((who.traits ?? []).includes('person')) talkable.push(id)
  if (!who.name) bad(`${id} 没有 name`)
  for (const key of ['is', 'wants', 'feels', 'likes', 'hates', 'knows']) {
    for (const term of [].concat(who[key] ?? [])) {
      if (needsName(term) && !world.names[term]) warn.push(`${id} 的 ${key} 里 "${term}" 没有中文名`)
      if (/^(char|item):/.test(term) && !exists(term)) warn.push(`${id} 的 ${key} 里的 ${term} 在世界上不存在`)
    }
  }
}

for (const [id, thing] of Object.entries(world.items)) {
  const where = thing.holder ?? thing.at
  if (!where) bad(`${id} 没写 at 也没写 holder`)
  else if (!exists(where)) bad(`${id} 放在不存在的 ${where}`)
  if (!Array.isArray(thing.traits)) bad(`${id} 没有 traits`)
  if (!thing.name) bad(`${id} 没有 name`)
}

// 说话要求：能说话的人够多，而且开局附近就得有
if (talkable.length < 3) bad(`能说话的人只有 ${talkable.length} 个，至少要 3 个`)
// 能说话的人身上得有话可说：is/wants/feels/knows 缺一样，规则就答不出"问什么"那一类
for (const id of talkable) {
  const who = world.characters[id]
  for (const key of ['is', 'wants', 'feels']) {
    if (![].concat(who[key] ?? []).length) bad(`${id} 是能说话的人，但没有 ${key}——问起来只能沉默`)
  }
  if (![].concat(who.knows ?? []).length) warn.push(`${id} 没有任何 knows，玩家问"知不知道"只能得到"不知道"`)
}
if (world.start && world.locations[world.start]) {
  const near = talkable.filter((id) => world.characters[id].at === world.start)
  if (!near.length) warn.push(`起点 ${world.start} 上没有能说话的人，玩家第一步会没话说`)
}

// 事实表里的词也要有名字
for (const fact of world.facts) {
  if (typeof fact !== 'string') { bad(`facts 里有一项不是字符串：${JSON.stringify(fact)}`); continue }
  if (!/^[a-z_]+\(.+\)$/.test(fact.trim())) bad(`事实写得不像事实：${fact}`)
}

// 主线：五个阶段都在，指路的话都是合法的句子
const story = JSON.parse(readFileSync(join(process.cwd(), 'story', 'base.json'), 'utf8'))
const stages = story.stages ?? []
if (stages.length < 3) bad(`主线只有 ${stages.length} 个阶段`)
// 最后一段没有"下一段"，所以它不需要 next_when——结局的触发条件就写在前一段上。
// （这条是踩过的：四个结局原本写在 ending 自己的 next_when 里，永远不被检查。）
const allEndingIds = stages
  .flatMap((stage) => stage.next_when ?? [])
  .map((entry) => (String(entry.fact ?? '').match(/ending\(story:main,\s*(ending:[a-z_]+)\)/) ?? [])[1])
  .filter(Boolean)
const lastStage = stages[stages.length - 1]
for (const stage of stages) {
  if (!stage.id || !stage.name) bad(`阶段缺 id 或 name：${JSON.stringify(stage).slice(0, 60)}`)
  if (!stage.leads?.length) bad(`阶段 ${stage.id} 没有指路的话`)
  if (!stage.next_when?.length && stage !== lastStage) bad(`阶段 ${stage.id} 没有 next_when（不是最后一段就必须有）`)
  for (const lead of stage.leads ?? []) {
    if (!lead.line) bad(`阶段 ${stage.id} 有一条 lead 没有 line`)
    if (lead.who && !lead.who.startsWith('trait:') && !world.characters[lead.who]) bad(`阶段 ${stage.id} 的 lead 给了不存在的 ${lead.who}`)
  }
}
if (allEndingIds.length < 2) bad(`结局少于 2 种（在任何一段的 next_when 里都找不到 ending(...)）`)
if (lastStage?.next_when?.length) bad(`最后一段 ${lastStage.id} 写了 next_when——它没有下一段，那几条永远不会被检查`)

// 支线和线索里的角色要真存在
const design = JSON.parse(readFileSync(join(process.cwd(), 'content', 'story.json'), 'utf8'))
for (const clue of design.clues ?? []) {
  if (!world.characters[clue.from]) bad(`线索 ${clue.id} 来自不存在的角色 ${clue.from}`)
  if (clue.at && !world.locations[clue.at]) bad(`线索 ${clue.id} 在不存在的地点 ${clue.at}`)
  if (clue.gives && !(clue.gives in (design.secrets ?? {}))) bad(`线索 ${clue.id} 给出了没定义的秘密 ${clue.gives}`)
}

// story.json 是设计说明，people.json 的 knows 是世界里的事实。两边会漂——
// 说明里写"某某知道这件事"、而世界里的他没有这条事实，下一个人会照着说明写一条走不通的规则。
for (const [id, entry] of Object.entries(design.secrets ?? {})) {
  const actual = characters.filter((charId) => (world.characters[charId]?.knows ?? []).includes(id)).sort()
  const declared = (entry.holders ?? []).slice().sort()
  if (JSON.stringify(actual) !== JSON.stringify(declared)) {
    bad(`秘密 ${id} 的 holders 和实际的 knows 对不上（说明：${declared.join('、') || '无'}；实际：${actual.join('、') || '无'}）`)
  }
}

for (const quest of design.side_quests ?? []) {
  if (!world.characters[quest.who]) bad(`支线 ${quest.id} 的 ${quest.who} 不存在`)
  // needs：这条支线真正要的那件东西。说明里可能写着"在某某处"，但只有这里才是能查的。
  if (quest.needs) {
    if (!exists(quest.needs)) bad(`支线 ${quest.id} 要的 ${quest.needs} 不存在`)
    else {
      const thing = world.items[quest.needs]
      const at = thing?.at
      const holder = thing?.holder
      if (at && !reachable) bad('（可达性未计算）')
      else if (at && reachable && !reachable.has(at) && holder !== PLAYER) {
        bad(`支线 ${quest.id} 要的 ${quest.needs} 在 ${at}，从起点走不到`)
      }
      if (!at && !holder) bad(`支线 ${quest.id} 要的 ${quest.needs} 既不在任何地方，也不在任何人手上（玩家永远拿不到）`)
      // 拿不起来的东西不能当支线条件：玩家看着它，但拿不走。
      const traits = world.items[quest.needs]?.traits ?? []
      if (at && !traits.includes('portable') && !traits.includes('fixed')) {
        bad(`支线 ${quest.id} 要的 ${quest.needs} 没有 portable，玩家拿不起来`)
      }
    }
  } else {
    warn.push(`支线 ${quest.id} 没写 needs，检查不知道它要哪件东西`)
  }
}
for (const ending of design.endings ?? []) {
  for (const need of ending.needs ?? []) {
    if (/^(item|char|loc):/.test(need) && !exists(need)) bad(`结局 ${ending.id} 需要不存在的 ${need}`)
  }
}

// ---- 菜单和对付办法会不会变成死代码 ----
// 教训：我给 char:lake_spirit 在 flesh/encounters 里写了两个"对付办法"，但那个角色的 traits 里
// 既没有 foe、也没有任何 opens:"strategies" 的性质，于是"对付"菜单根本开不出来，那两条永远点不到。
const behaviors = []
try {
  const files = readdirSync(join(process.cwd(), 'behaviors')).filter((f) => f.endsWith('.json')).sort()
  // base.json 先，其他按文件名（和引擎的合并顺序一致）
  files.sort((a, b) => (a === 'base.json' ? -1 : b === 'base.json' ? 1 : a < b ? -1 : 1))
  for (const file of files) {
    try { behaviors.push(JSON.parse(readFileSync(join(process.cwd(), 'behaviors', file), 'utf8'))) }
    catch (error) { bad(`behaviors/${file} 不是合法 JSON：${error.message}`) }
  }
} catch { warn.push('没有 behaviors/ 目录，跳过菜单检查') }

const traits = {}
const actions = new Set()
const encounters = {}
for (const file of behaviors) {
  Object.assign(traits, file.traits ?? {})
  for (const name of Object.keys(file.actions ?? {})) actions.add(name)
  Object.assign(encounters, file.encounters ?? {})
}
const opensStrategies = (traitId) => (traits[traitId]?.menu ?? []).some((item) => item.opens === 'strategies')
const canOpenStrategies = (who) => (who.traits ?? []).some((t) => t === 'foe' || opensStrategies(t))

for (const [id, ways] of Object.entries(encounters)) {
  if (!world.characters[id]) { bad(`encounters 里的 ${id} 不是世界里的角色`); continue }
  if (!canOpenStrategies(world.characters[id])) {
    bad(`encounters 给 ${id} 写了 ${ways.length} 种对付办法，但它的 traits（${world.characters[id].traits.join('/')}）里既没有 foe、也没有 opens:"strategies" 的性质——玩家永远点不到`)
  }
  if (!Array.isArray(ways) || ways.length < 2) warn.push(`${id} 的对付办法只有 ${ways?.length ?? 0} 种，太单薄`)
}

// 物品菜单里 does/then 的动作要真存在（opens 的不是动作，跳过）
for (const [traitId, trait] of Object.entries(traits)) {
  for (const item of trait.menu ?? []) {
    for (const key of ['does', 'then']) {
      const name = item[key]
      if (name && !actions.has(name)) bad(`性质 ${traitId} 的菜单项「${item.label}」用了不存在的动作 ${name}`)
    }
  }
}

// 口吻数据：每个能说话的人都要有"说什么"和"手边在做什么"，否则他答什么都一样
try {
  const voice = JSON.parse(readFileSync(join(process.cwd(), 'content', 'voice_examples.json'), 'utf8'))
  const noLines = talkable.filter((id) => !voice.characters?.[id])
  const noHands = talkable.filter((id) => !voice.hands?.[id])
  const noReact = talkable.filter((id) => !voice.reactions?.[id])
  const noThanks = talkable.filter((id) => !voice.thanks?.[id])
  const noThreat = talkable.filter((id) => !voice.threatened?.[id])
  // secret_answers：按"谁 × 哪一件"写的回答。写了但那个人其实不知道，就是一句永远不会被用的话。
  for (const [id, map] of Object.entries(voice.secret_answers ?? {})) {
    if (!id.startsWith('char:')) continue
    for (const secret of Object.keys(map)) {
      if (!(world.characters[id]?.knows ?? []).includes(secret)) {
        bad(`voice_examples.secret_answers：${id} 写了 ${secret} 的回答，但他并不知道这件事`)
      }
    }
  }
  if (noLines.length) warn.push(`这些能说话的人没有口吻范例（答什么都一样）：${noLines.slice(0, 6).join('、')}`)
  if (noHands.length) warn.push(`这些能说话的人没有 hands（没什么可说的时候只能沉默）：${noHands.slice(0, 6).join('、')}`)
  if (noReact.length) warn.push(`这些能说话的人没有 reactions（玩家说一件事之后只会回声）：${noReact.slice(0, 6).join('、')}`)
  if (noThanks.length) warn.push(`这些能说话的人没有 thanks（给了东西只会回一句记账）：${noThanks.slice(0, 6).join('、')}`)
  if (noThreat.length) warn.push(`这些能说话的人没有 threatened（被威胁只会复述玩家的话）：${noThreat.slice(0, 6).join('、')}`)
  for (const [id, entry] of Object.entries(voice.reactions ?? {})) {
    if (!id.startsWith('char:')) continue
    for (const key of ['true_but_more', 'false', 'does_not_care']) {
      if (!entry[key]) bad(`voice_examples 的 reactions.${id} 缺 ${key}`)
    }
  }
  // 结局之后的反应：结局名必须和 story/base.json 里的一致，否则那条永远不会触发
  const endingIds = allEndingIds
  for (const [id, entry] of Object.entries(voice.after_endings ?? {})) {
    if (!id.startsWith('char:')) continue
    if (!world.characters[id]) { bad(`voice_examples.after_endings 里的 ${id} 不是世界里的角色`); continue }
    for (const key of Object.keys(entry)) {
      if (!endingIds.includes(`ending:${key}`)) bad(`voice_examples.after_endings.${id} 用了不存在的结局 "${key}"（story 里有：${endingIds.join('、')}）`)
    }
  }
  // “我觉得X”这句只在 X 是形容词时成立；动词性的心情词会被渲染成“我觉得盯着”
  const names = world.names
  for (const id of talkable) {
    for (const mood of [].concat(world.characters[id].feels ?? [])) {
      const name = names[mood]
      if (name && /^(觉得|在|把|赶|等|钻|盯|不动|睡着)/.test(name)) {
        bad(`心情词 ${mood} 是"${name}"，接在"我觉得"后面不通顺（${id} 会用它）`)
      }
    }
  }
} catch (error) {
  if (error instanceof SyntaxError) bad(`content/voice_examples.json 不是合法 JSON：${error.message}`)
  else warn.push('没有 content/voice_examples.json，跳口吻检查')
}

// 条件可以是单条（fact/saw/heard/compare），也可以是 any / all / not 的组合——要递归看进去
// 用 function 而不是 const：它在后面才定义，但前面（出口检查）就用到了，靠提升。
function conditionKnown(cond) {
  if (typeof cond === 'string') return true
  if (!cond || typeof cond !== 'object') return false
  if (cond.fact || cond.saw || cond.heard || cond.compare) return true
  for (const key of ['any', 'all']) {
    if (Array.isArray(cond[key])) return cond[key].length > 0 && cond[key].every(conditionKnown)
  }
  if (cond.not !== undefined) return conditionKnown(cond.not)
  return false
}
// ---- JSON 里的重复键：JSON.parse 会静默丢掉前一个，一句错都不报 ----
// 教训：往 after_endings 里按人名补句子时写重了键，前面那一份被悄悄吃掉，
// 结构完全合法、所有检查都过，只是内容少了三句。
function duplicateKeys(text, label) {
  const found = []
  const stack = []          // 每层是 { seen: Set, expectKey: bool }
  let i = 0
  const n = text.length
  const readString = () => {
    let out = ''
    i++ // 开头的引号
    while (i < n) {
      const c = text[i]
      if (c === '\\') { out += text[i + 1] ?? ''; i += 2; continue }
      if (c === '"') { i++; return out }
      out += c; i++
    }
    return out
  }
  const skipSpace = () => { while (i < n && /\s/.test(text[i])) i++ }
  while (i < n) {
    const c = text[i]
    const top = stack[stack.length - 1]
    if (c === '{' || c === '[') {
      stack.push({ seen: new Set(), expectKey: c === '{', array: c === '[' })
      i++
      continue
    }
    if (c === '}' || c === ']') { stack.pop(); i++; continue }
    if (c === ',') { if (top) top.expectKey = true; i++; continue }
    if (c === ':') { if (top) top.expectKey = false; i++; continue }
    if (c === '"') {
      if (top && top.expectKey && !top.array) {
        const line = text.slice(0, i).split('\n').length
        const key = readString()
        const before = i
        skipSpace()
        if (text[i] === ':') {
          if (top.seen.has(key)) found.push(`${label}:${line} 重复的键 "${key}"`)
          top.seen.add(key)
        }
        i = before
      } else {
        readString()
      }
      continue
    }
    i++
  }
  return found
}

for (const dir of ['content', 'data/world']) {
  let names
  try { names = readdirSync(join(process.cwd(), dir)).filter((f) => f.endsWith('.json')).sort() }
  catch { continue }
  for (const file of names) {
    const text = readFileSync(join(process.cwd(), dir, file), 'utf8')
    for (const line of duplicateKeys(text, `${dir}/${file}`)) bad(`${line}（JSON 会静默只留最后一个，前面那份内容会丢）`)
  }
}

// 第一行就写结论：只看输出开头的人（包括我自己）也不至于误判成“干净”
if (problems.length) {
  console.log(`有 ${problems.length} 个问题${warn.length ? `、${warn.length} 条提醒` : ''}——清单在这个输出的最后。`)
} else if (warn.length) {
  console.log(`0 个问题，${warn.length} 条提醒。`)
}
console.log(`世界：${locations.length} 个地点，${characters.length} 个角色（${talkable.length} 个能说话），${items.length} 件东西，${world.facts.length} 条事实，主线 ${stages.length} 个阶段。`)
if (warn.length) {
  console.log(`\n提醒 ${warn.length} 条（不挡路）：`)
  for (const text of warn.slice(0, 40)) console.log(`  · ${text}`)
  if (warn.length > 40) console.log(`  · 另有 ${warn.length - 40} 条`)
}
if (problems.length) {
  console.log(`\n问题 ${problems.length} 条：`)
  for (const text of problems) console.log(`  × ${text}`)
  process.exitCode = 1
} else {
  console.log('\n没有发现问题。')
}
