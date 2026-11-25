// a1 的检查：说话这一块真的成立吗。
//
// 查三件事：
//   1. 每个空给出的词不少于 3 个，每句话不少于 3 个空。
//   2. 每句话填完，规则都至少接住一句回话（接不住会记下来，引擎还有一层兜底）。
//   3. 同一个空里换一个词，回话不能一模一样——这一条是基础检查里“不同的话有不同的回答”的内容。
//
// 世界从 data/world/ 读（没有就跳过，不算失败），用的是引擎自己的载入器和模型，
// 所以查的就是玩家真正会遇到的那些人。
//
// 跑法：node checks/a1-say.mjs

import { parse } from '../grammar/parse.mjs'
import { talkChoices } from '../grammar/talk.mjs'
import { choose as chooseCompiled, compileRules, indexFacts } from '../engine/rules.mjs'
import { createState, heldBy, makeWorld, PLAYER, thingsAt, whereIs, worldView } from '../engine/model.mjs'
import { loadAll } from '../engine/load.mjs'

const problems = []
const report = text => problems.push(text)
const summary = []

const all = await loadAll()
const grammar = all.grammar
const rules = all.rules ?? []

// 世界还没写好的时候，用一个样例世界来查规则和说法对不对得上；世界一写好就用真的。
const SAMPLE = {
  start: 'loc:ferry_landing',
  player: { name: '你', is: 'role:traveler' },
  names: {},
  locations: {
    'loc:ferry_landing': { name: '渡口', exits: { east: 'loc:forge', north: 'loc:inn' } },
    'loc:forge': { name: '铁匠铺', exits: { west: 'loc:ferry_landing', north: 'loc:bridge' } },
    'loc:inn': { name: '客栈', exits: { south: 'loc:ferry_landing' } },
    'loc:bridge': { name: '石桥', exits: { south: 'loc:forge' } },
  },
  characters: {
    'char:ferryman': { name: '船夫', at: 'loc:ferry_landing', is: 'role:ferryman', wants: ['item:coin'], traits: ['person'] },
    'char:smith': { name: '铁匠', at: 'loc:forge', is: 'role:smith', wants: ['item:coin'], traits: ['person'] },
    'char:innkeeper': { name: '客栈老板', at: 'loc:inn', is: 'role:innkeeper', wants: ['item:coin'], traits: ['person'] },
    'char:bridge_troll': { name: '守桥的巨魔', at: 'loc:bridge', is: 'role:guard', wants: ['item:coin'], traits: ['foe', 'person'] },
    'char:king': { name: '国王', at: 'loc:castle', is: 'role:king', facts: ['asleep(char:king)', 'knows(char:king, secret:kings_sleep)'] },
  },
  items: {
    'item:oar': { name: '船桨', holder: 'char:ferryman' },
    'item:coin': { name: '硬币', holder: 'player' },
    'item:torch': { name: '火把', holder: 'player' },
    'item:rusty_key': { name: '生锈的钥匙', at: 'loc:ferry_landing' },
    'item:shed_door': { name: '棚屋的门', at: 'loc:ferry_landing', state: { open: false, locked: true } },
  },
}
if (!Object.keys(all.data?.characters ?? {}).length) {
  all.data = SAMPLE
  console.log('data/world 里还没有角色，用样例世界检查（世界写好之后会自动改成真世界）。')
}

const world = makeWorld(all)
const state = createState(world, 1)

const traits = Object.fromEntries([...world.people, ...world.items, ...world.places].map(thing => [thing.id, thing.traits ?? []]))
const persons = world.people.filter(person => person.id !== PLAYER).map(person => ({ id: person.id, name: person.name }))
const things = world.items.map(item => ({ id: item.id, name: item.name }))
const places = world.places.map(place => ({ id: place.id, name: place.name }))
const view = {
  persons,
  things,
  places,
  here: thingsAt(state, whereIs(state, PLAYER) ?? '').filter(id => id !== PLAYER),
  held: heldBy(state, PLAYER),
  player: { id: PLAYER, name: world.name(PLAYER) },
  traits,
  names: world.data.names ?? {},
  facts: state.facts,
  // 静态样例假定玩家听过这些词，以便抽查规则的应答。
  knownNames: new Set(Object.keys(world.data.names ?? {})),
}

const audience = world.people.filter(person => person.id !== PLAYER && world.isPerson(person.id))
if (!audience.length) {
  console.log('数据里还没有能说话的人，跳过说话检查。')
  process.exit(0)
}

// 静态查第二道：第一次见面那句 greeting 由引擎念一次，规则里不能再原样说一遍——
// 同一个角色连着说两句一模一样的话，是玩家最容易看出“这是程序”的地方。
{
  const characters = world.data?.characters ?? {}
  for (const [id, person] of Object.entries(characters)) {
    const greeting = typeof person.greeting === 'string' ? person.greeting.trim() : ''
    if (!greeting) continue
    for (const rule of rules) {
      if (rule.who !== id) continue
      const heard = rule.when?.heard
      if (typeof heard !== 'string' || !heard.startsWith('{greet')) continue
      const text = (rule.then ?? []).map(effect => effect.text).filter(Boolean)
      if (text.some(line => line.trim() === greeting)) {
        report(`规则 ${rule.id} 的原话和 ${world.name(id)} 的 greeting 一模一样，玩家会连续看到两遍同一句`)
      }
    }
  }
}

// 静态查第三道：规则里写死的 id 必须真的存在于世界。
// 世界改了名（item:iron → item:iron_ingot）而规则没跟着改，条件就永远不成立，
// 角色会悄悄掉到兜底——这是最不容易发现的一类坏法。
// 语法的例句（base.json）也一起查：那些句子是给人看的，引用了不存在的 id 会读成“shed door”这种东西。
{
  const named = new Set([...world.people, ...world.items, ...world.places].map(thing => thing.id))
  for (const id of Object.keys(world.data?.names ?? {})) named.add(id)
  const seen = new Map()
  const scan = (label, text, key) => {
    for (const match of String(text).matchAll(/\b(?:char|item|loc):[a-z_][a-z0-9_]*/g)) {
      if (named.has(match[0])) continue
      const list = seen.get(match[0]) ?? []
      list.push(`${label}:${key}`)
      seen.set(match[0], list)
    }
  }
  for (const rule of rules) {
    scan('规则', [rule.who, JSON.stringify(rule.when ?? {}), JSON.stringify(rule.if ?? {}), JSON.stringify(rule.then ?? {})].join(' '), rule.id)
  }
  scan('语法例句', JSON.stringify(grammar?.sentence_types ?? {}), 'base.json')
  for (const [id, where] of seen) report(`规则/例句里用了世界里没有的 ${id}（${where.slice(0, 3).join('、')}${where.length > 3 ? '…' : ''}）`)
}

// 重复键的扫描不在这里做：a3 在 `checks/world.mjs` 里写了一个按对象栈扫描 JSON 原文的检查
// （`JSON.parse` 会把重复键吃掉，所以必须读原文）。我这边只要不重复造一个更糙的就行。

// 静态查第四道：道谢/答应/许诺/夸奖/招呼这几类回话，如果没有 `text`，
// 玩家看到的是“小蒂（微笑）道谢：「你把一块黑面包给了我。」”——把发生的事情原样念一遍，不像人在说话。
// 这类句型的正文只该用来记事实（记忆、匹配），说的话由 `text` 给。
{
  const verbTypes = ['thank', 'agree', 'promise', 'apologize', 'praise', 'propose', 'greet']
  for (const rule of rules) {
    for (const effect of rule.then ?? []) {
      if (typeof effect.say !== 'string') continue
      const match = /^\{(\w+)[ :{]/.exec(effect.say)
      if (!match || !verbTypes.includes(match[1])) continue
      if (effect.text) continue
      report(`规则 ${rule.id} 的 ${match[1]} 没有 text，玩家会看到“${effect.say.slice(0, 40)}”被原样念出来`)
    }
  }
}

// 静态查第五道：规则当条件用的谓词，得有人设。
// `fears(...)` 就是这么抓到的：42 条“问怕什么”的前提是一个从来没人设的事实，
// 规则写得很对、条件永远不成立、玩家得到的是兜底。这类错在任何检查里都不报。
{
  // 引擎自己会写的事实（种子、走路、时间、记忆锁……）。新增引擎事实时把它加到这里。
  const engineFacts = new Set(['at', 'holder', 'open', 'locked', 'blocking', 'dozing', 'asleep', 'is', 'wants', 'feels',
    'likes', 'knows', 'key', 'stage', 'ending', 'night', 'day', 'hour', 'met', 'been', 'told_news', 'visited',
    'health', 'looked', 'greeted', 'heard', 'awaits', 'follows',
    // a2 加的：读完一样东西，世界记一笔 `read(player, item:X)`——**读过是一种状态，不只是一句话**
    'read'])
  const set = new Set(engineFacts)
  for (const rule of rules) {
    for (const effect of rule.then ?? []) {
      if (typeof effect.now !== 'string') continue
      const match = /^(?:not )?([a-z_]+)\(/.exec(effect.now)
      if (match) set.add(match[1])
    }
  }
  // 行为里设的事实也算（动作的 outcomes 会改世界：`rowed_across(player)`、`ferryman_saw_you_take_the_boat(player)`）。
  // `changes` 里合法的设事实写法有两种：`{now: "X(args)"}` 和 `{set: "X", of: "...", to: ...}`（引擎两样都认，
  // `set` 还能设布尔和数值）。只认 `now` 会把「用 set 设的事实」当成没人设，报成红（a2 指出的）。
  const addSetter = change => {
    const named = /^(?:not )?([a-z_]+)\(/.exec(String(change.now ?? ''))
    if (named) { set.add(named[1]); return }
    const plain = String(change.set ?? '')
    if (/^[a-z_]+$/.test(plain)) set.add(plain)
  }
  try {
    const readDir = (await import('node:fs')).readdirSync
    const readFile = (await import('node:fs')).readFileSync
    for (const file of readDir(new URL('../behaviors', import.meta.url))) {
      if (!file.endsWith('.json')) continue
      const data = JSON.parse(readFile(new URL(`../behaviors/${file}`, import.meta.url), 'utf8'))
      // 遭遇里对着某个角色/东西做的那几项（`encounters: { "char:fisherman": [ … ] }`）也会改世界：
      // 只扫 actions 会漏掉它们，然后把"我在遭遇里设过的事实"当成"没人设"报红。
      for (const list of [...Object.values(data.encounters ?? {}), ...Object.values(data.encounters_example ?? {})]) {
        for (const strategy of Array.isArray(list) ? list : []) {
          for (const outcome of Object.values(strategy.outcomes ?? {})) {
            for (const change of outcome.changes ?? []) {
              addSetter(change)
            }
          }
          for (const change of strategy.changes ?? []) {
            addSetter(change)
          }
        }
      }
      for (const action of Object.values(data.actions ?? {})) {
        for (const outcome of Object.values(action.outcomes ?? {})) {
          for (const change of outcome.changes ?? []) {
            addSetter(change)
          }
        }
        for (const change of action.changes ?? []) {
          addSetter(change)
        }
      }
    }
  } catch { /* 没有 behaviors 就跳过 */ }
  // 角色数据的字段名（is/wants/feels/likes/hates/knows/fears…）就是引擎会种的事实
  try {
    const characters = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
    for (const person of Object.values(characters)) for (const key of Object.keys(person ?? {})) set.add(key)
  } catch { /* 没有世界数据就用样例世界 */ }
  // 世界数据里种下的事实也算“有人设”
  for (const file of ['50_state.json', '20_characters.json', '10_locations.json', '30_items.json']) {
    let text = ''
    try { text = (await import('node:fs')).readFileSync(new URL(`../data/world/${file}`, import.meta.url), 'utf8') } catch { continue }
    for (const match of text.matchAll(/"([a-z_]+)\(/g)) set.add(match[1])
  }
  const used = new Map()
  for (const rule of rules) {
    for (const condition of rule.if ?? []) {
      if (typeof condition.fact !== 'string') continue
      const match = /^(?:not )?([a-z_]+)\(/.exec(condition.fact.trim())
      if (!match || set.has(match[1])) continue
      const list = used.get(match[1]) ?? []
      list.push(rule.id)
      used.set(match[1], list)
    }
  }
  for (const [name, ids] of used) report(`规则用 ${name}(...) 当条件，但没有任何规则或数据设过它（${ids.slice(0, 3).join('、')}${ids.length > 3 ? '…' : ''}）——这些条件永远不成立`)
}

// 静态查第六道：池子的顺序。
// “问你自己”时第一个候选必须是正在说话的那个人——以前他在池子最后，人一多就翻不到，
// 整层“问这个人自己的事”等于没人用。功能一直在，只是排在看不见的地方。
{
  const crowd = Array.from({ length: 40 }, (_, i) => ({ id: `char:someone${i}`, name: `路人${i}` }))
  const listener = 'char:someone0'
  const view = {
    persons: crowd,
    things: Array.from({ length: 4 }, (_, i) => ({ id: `item:thing${i}`, name: `东西${i}` })),
    places: Array.from({ length: 4 }, (_, i) => ({ id: `loc:place${i}`, name: `地方${i}` })),
    here: [],
    held: [],
    facts: [],
    traits: Object.fromEntries(crowd.map(person => [person.id, ['person']])),
  }
  try {
    const answer = talkChoices({ grammar, view, listener, draft: ['t:ask', 'p:ask.where'] })
    const first = answer?.choices?.[0]?.id
    if (first !== `w0:${listener}`) report(`问“你自己”时第一个候选不是正在说话的人（是 ${first ?? '空'}）——池子顺序一变，这一整层就问不出来了`)
  } catch (error) {
    report(`池子顺序检查跑不了：${error.message}`)
  }
}

// 静态查第七道：叠着的东西（`count > 1`）不能整叠抹掉。
// “给铜币”玩家以为是给一枚，而 `not holder(item:coin, …)` 会把整叠人都抹了——
// 执行完全正确，只是和玩家心里那个动词不一致（a3 说的“动作的粒度”）。
{
  let items = {}
  try { items = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/world/30_items.json', import.meta.url), 'utf8')).items ?? {} } catch { /* 没有世界数据 */ }
  const stacked = new Set(Object.entries(items).filter(([, item]) => Number(item?.count) > 1).map(([id]) => id))
  if (stacked.size) {
    for (const rule of rules) {
      for (const effect of rule.then ?? []) {
        if (typeof effect.now !== 'string') continue
        const match = /^not holder\(([a-z_]+:[a-z_0-9]+),/.exec(effect.now.trim())
        if (!match || !stacked.has(match[1])) continue
        report(`规则 ${rule.id} 用 not holder(${match[1]}, …) 把整叠东西抹掉了——叠着的东西应该一枚一枚走，规则只该改“这个人有没有”`)
      }
    }
  }
}

// 静态查第八道：`remembers` 不能拿它自己那条触发句去判断“之前”。
// advance 的顺序是「做事 → 在场的人记下 → 各自按规则反应」，所以这一拍刚说的话也已经在记忆里，
// 而 `remembers` 默认就看得见它。写成同一句就是“问过一次”被当成“问过两次”——
// 而且它不会报错，只是第一次就说了第二次该说的话。
{
  for (const rule of rules) {
    const heard = rule.when?.heard
    if (typeof heard !== 'string') continue
    for (const condition of rule.if ?? []) {
      if (condition.remembers === undefined || condition.earlier === true) continue
      // 明确允许当拍记忆时，可用记忆查开场白的说话人。
      if (condition.earlier === false && typeof condition.by === 'string') continue
      if (String(condition.remembers).trim() !== heard.trim()) continue
      report(`规则 ${rule.id} 用 remembers 判断“之前听过同样一句”，但 remembers 会算上这一拍（加 "earlier": true，或者改用事实锁）`)
    }
  }
}

// 静态查第九道：问“他想要什么”时，他真想要的那件要排在前面。
// 以前这个池子是文件顺序切前 30——世界上一百多件东西，大部分永远进不来。
{
  const crowded = Array.from({ length: 60 }, (_, i) => ({ id: `item:filler${i}`, name: `杂物${i}` }))
  const listener = 'char:someone0'
  const view = {
    persons: [{ id: listener, name: '某人' }, { id: 'char:other1', name: '甲' }, { id: 'char:other2', name: '乙' }, { id: 'char:other3', name: '丙' }],
    things: [...crowded, { id: 'item:wanted', name: '他想要的东西' }],
    places: [{ id: 'loc:here', name: '这里' }],
    here: [],
    held: [],
    facts: [`wants(${listener}, item:wanted)`],
    traits: Object.fromEntries([[listener, ['person']]]),
  }
  try {
    // 第一层先选“问的是谁”（选他本人），第二层才是“他想要什么”
    const step1 = talkChoices({ grammar, view, listener, draft: ['t:ask', 'p:ask.want', `w0:${listener}`] })
    const first = (step1?.choices ?? []).find(choice => String(choice.id).startsWith('w1:') && choice.id !== 'w1:?')?.id
    if (first !== 'w1:item:wanted') report(`问“他想要什么”时第一个候选不是他真想要的东西（是 ${first ?? '空'}）——池子按顺序切，想要的进不来`)
  } catch (error) {
    report(`池子顺序检查（想要什么）跑不了：${error.message}`)
  }
}

// 静态查第十一道：两个人的开场白不能一字不差。
// 每个人有自己的处境；同一句话从两个人嘴里出来，玩家立刻知道这是"模板"。
// 只查"无条件、专门写给某个人"的打招呼回应——有条件的那几句各说各的事，重复了也正常。
{
  const openings = new Map()
  for (const rule of rules) {
    if (!/^char:/.test(String(rule.who ?? ''))) continue
    if (rule.when?.heard !== '{greet: $what}') continue
    if ((rule.if ?? []).length) continue
    for (const effect of rule.then ?? []) {
      const text = typeof effect.text === 'string' ? effect.text.trim() : ''
      if (text.length < 8) continue
      if (!openings.has(text)) openings.set(text, new Set())
      openings.get(text).add(rule.who)
    }
  }
  for (const [text, who] of openings) {
    if (who.size < 2) continue
    report(`两个人的开场白一字不差（${[...who].join('、')}）：「${text.slice(0, 30)}」——两个人不该共用同一句开场`)
  }
}

// 静态查第十二道：第一次见面不能说成第 N 次。
// 「你一次一次站在这儿」写在无条件的第一句话里，玩家第一次来就会听见——
// 错不在文笔，在**这句话假设了一段还没发生的经历**。
// 判据只认得几个说法（又一次 / 一次一次 / 又来了 / 你又），宁可漏，不要误报；
// 带 `if` 的那些本来就各说各的状态（比如"走开之后再回来"），不查。
{
  const HISTORY = /又一次|一次一次|又来了|你又(?!不)/
  for (const rule of rules) {
    if (!/^char:/.test(String(rule.who ?? ''))) continue
    if (rule.when?.heard !== '{greet: $what}') continue
    if ((rule.if ?? []).length) continue
    for (const effect of rule.then ?? []) {
      if (typeof effect.text !== 'string') continue
      if (!HISTORY.test(effect.text)) continue
      report(`规则 ${rule.id}（${rule.who}）第一次见面就说成了第 N 次：「${effect.text.slice(0, 36)}」——要么去掉这个说法，要么给它加一个"真的来过"的条件`)
    }
  }
}

// 静态查第十三道：旁白不能替玩家打光（b2 的判据）。
// 「她的手在第七行停住了」「她没有说它上面有什么不对」——写的是"她注意到了什么"，
// 玩家读到的却是"这里有重点"。旁白只写他做了什么，不写他注意到了什么；
// 光要玩家自己打，不然线索就不是找到的，是被指给的。
{
  const SPOTLIGHT = /注意到|意识到|看出来|发现(了)?(什么|哪里|哪儿|不对)|不对劲|像在提醒|像在提(示|醒)|没(有)?说(出|它|这|那)?(什么|哪里|哪儿|不对|问题)|第[一二三四五六七八九十0-9]+行/
  for (const rule of rules) {
    for (const effect of rule.then ?? []) {
      if (effect.narration !== true) continue
      if (typeof effect.text !== 'string') continue
      if (!SPOTLIGHT.test(effect.text)) continue
      report(`规则 ${rule.id} 的旁白替玩家打了光：「${effect.text.slice(0, 40)}」——只写他做了什么，不写他注意到了什么`)
    }
  }
}

// 静态查第十四道：旁白不能替玩家说话（b2 的第四格）。
// 「你说：『纸上写着你死了……』」「你把那几样一样一样说给他听」——玩家的话被旁白折叠成一句总结，
// 他能感觉到"这不是我说的"。话要落在能点的选项上；旁白只写动作和眼前的东西。
{
  const PLAYER_SPEAKS = /你说[:：]|说给.{0,8}听|你告诉[他她]/
  for (const rule of rules) {
    for (const effect of rule.then ?? []) {
      if (typeof effect.text !== 'string') continue
      if (!PLAYER_SPEAKS.test(effect.text)) continue
      report(`规则 ${rule.id} 的旁白替玩家说了话：「${effect.text.slice(0, 40)}」——话要落在能点的选项上`)
    }
  }
  for (const [id, action] of Object.entries(all.behaviors?.actions ?? {})) {
    for (const [tier, outcome] of Object.entries(action.outcomes ?? {})) {
      if (typeof outcome.text !== 'string') continue
      if (!PLAYER_SPEAKS.test(outcome.text)) continue
      report(`动作 ${id}/${tier} 的旁白替玩家说了话：「${outcome.text.slice(0, 40)}」——话要落在能点的选项上`)
    }
  }
}

// 静态查第十道：原话里不能有 Markdown 记号。
// 玩家看到的是纯文本——`**重点**` 会原样显示成星号，而写的人以为自己在强调。
{
  for (const rule of rules) {
    for (const effect of rule.then ?? []) {
      if (typeof effect.text !== 'string') continue
      if (/\*\*|__|`/.test(effect.text)) {
        report(`规则 ${rule.id} 的原话里有 Markdown 记号（会原样显示给玩家）：${effect.text.slice(0, 40)}`)
      }
    }
  }
}

// 先静态查一道：规则里对上了的变量，回话里必须用上，否则两句只差一个词的话会被同一条规则接住，
// 回话一模一样。pattern 里没有变量的规则是安全的（只可能接住那一句）。
{
  const vars = text => new Set([...String(text ?? '').matchAll(/\$[\p{L}_][\p{L}\p{N}_]*/gu)].map(match => match[0].slice(1)))
  const context = new Set(['self', 'speaker'])
  for (const rule of rules) {
    const pattern = rule.when?.heard
    if (pattern === undefined) continue
    const bound = [...vars(pattern)].filter(name => !context.has(name))
    if (!bound.length) continue
    // `same_answer: true`：这条回话本来就是“说什么都一样”（只应一声“嗯”）。
    // 不是漏了变量，是故意的——写这个字段的人才算数。
    if (rule.same_answer === true) continue
    const spoken = (rule.then ?? []).filter(effect => effect.say !== undefined).map(effect => effect.say).join(' ')
    const echoed = vars(spoken)
    const missing = bound.filter(name => !echoed.has(name))
    if (missing.length) report(`规则 ${rule.id}：对上的是 ${bound.map(n => `$${n}`).join('、')}，回话里没用上 ${missing.map(n => `$${n}`).join('、')}，换个词说话回答会一样`)
  }
}

const ask = draft => talkChoices({ grammar, view, listener: listenerId, draft })
let listenerId = audience[0].id

// 从某个 draft 出发，按 pick 决定每个空选什么，一直填到说完。
function fill(draft, pick) {
  const steps = []
  // 「怕的事」这一格只装这个人自己怕的那几条（试玩 18：以前全库都排进来，玩家得从一串
  // 和他无关的选项里碰出真的那一条）。一个怕事的人只有 1–2 条是常见的、也是对的，
  // 所以这一格不按"至少三个词"要求——**菜单项的前提要站得住，比选项多更重要**。
  const THIN = new Set(['dread', '怕的事'])
  let answer = talkChoices({ grammar, view, listener: listenerId, draft })
  while (!answer.done) {
    steps.push({ draft: [...draft], choices: answer.choices, slot: answer.slot })
    if (!THIN.has(answer.slot.name) && answer.choices.length < 3) report(`${listenerId} 的第 ${answer.slot.index + 1} 个空（${answer.slot.name}）只有 ${answer.choices.length} 个词`)
    if (THIN.has(answer.slot.name) && answer.choices.length < 1) report(`${listenerId} 的第 ${answer.slot.index + 1} 个空（${answer.slot.name}）一个词都没有`)
    const choice = pick ? pick(answer, draft) : answer.choices[0]
    draft = [...draft, choice.id]
    answer = talkChoices({ grammar, view, listener: listenerId, draft })
  }
  return { said: answer.said, steps }
}

// 一句话说出去，看规则接住的是什么。用引擎编译好的规则跑，和玩家真正遇到的一致。
const compiled = compileRules(rules, grammar).rules
function hear(line) {
  // 事实索引一定要传：引擎在真局里是传的，不传时“自定义谓词”的条件会一律不成立，
  // 那样这个检查验证的就不是玩家真正遇到的那套匹配。
  const view = worldView(state, traits)
  const result = chooseCompiled(compiled, listenerId, { kind: 'heard', by: PLAYER, line }, view, grammar, indexFacts(state.facts, grammar))
  const text = (result?.then ?? [])
    .filter(effect => effect.kind === 'say')
    .map(effect => `${effect.to ?? listenerId}：${effect.line}`)
    .join('；')
  return { text, id: result?.id ?? null }
}

const FULL = process.argv.includes('--all')
// 默认抽查：世界有几十个能说话的人，全量扫一遍会超时（运行环境给单个检查的时间不多）。
// 抽样是固定的（不随机），每次检查同一个子集；要全量用 node checks/a1-say.mjs --all。
const SAMPLE_SIZE = 8
const everyone = audience.map(person => person.id)
const important = ['char:ferryman', 'char:smith', 'char:innkeeper', 'char:old_priest', 'char:bridge_troll']
const picked = new Set([...important.filter(id => everyone.includes(id))])
if (FULL) {
  for (const id of everyone) picked.add(id)
} else {
  const stride = Math.max(1, Math.floor(everyone.length / SAMPLE_SIZE))
  for (let i = 0; i < everyone.length && picked.size < SAMPLE_SIZE; i += stride) picked.add(everyone[i])
}
const sample = everyone.filter(id => picked.has(id))

const deadline = Date.now() + (FULL ? 55_000 : 25_000)
const outOfTime = () => Date.now() > deadline
let sentences = 0
let answered = 0
let unhandled = 0
let stopped = false

for (const personId of sample) {
  if (stopped) break
  listenerId = personId
  const types = talkChoices({ grammar, view, listener: listenerId, draft: [] }).choices
  for (const type of types) {
    if (stopped) break
    const templates = talkChoices({ grammar, view, listener: listenerId, draft: [type.id] }).choices.slice(0, FULL ? 5 : 2)
    for (const template of templates) {
      if (outOfTime()) { stopped = true; break }
      const start = [type.id, template.id]
      const baseline = fill(start)
      sentences++
      try { parse(baseline.said, grammar, { speaker: PLAYER, listener: listenerId }) } catch (error) {
        report(`说出来的句子解析不了：${baseline.said}（${error.message}）`)
      }
      const baseReply = hear(baseline.said)
      if (baseReply.text) answered++
      else unhandled++

      // 每个空换一个词，回话必须和基准句不一样。
      for (const step of baseline.steps.slice(0, FULL ? 4 : 2)) {
        for (const option of step.choices.slice(1, FULL ? 3 : 2)) {
          if (option.id === step.choices[0].id) continue
          if (outOfTime()) { stopped = true; break }
          const alternate = fill(start, (answer, draft) => (draft.length === step.draft.length ? option : answer.choices[0]))
          if (alternate.said === baseline.said) continue
          const reply = hear(alternate.said)
          // `?` 是「随便哪个词」：这类规则（`{ask: at($self, ?)}`）本来就不看玩家问的是哪个词，
          // 它回答的是世界的事实（「我在铁匠铺」），问对问错都是这一句——那是回答，不是复述。
          // 真正要抓的是**写了变量、回话却没用上**（静态那一道已经抓了）。
          const answering = rules.find(item => item.id === baseReply.id)
          const wildcarded = /\?/.test(String(answering?.when?.heard ?? ''))
          if (baseReply.text && reply.text === baseReply.text && !wildcarded) {
            report(`第 ${step.slot.index + 1} 个空（${step.slot.name}）换词后回话一样：\n      「${baseline.said}」\n      「${alternate.said}」\n      都是 ${baseReply.text}`)
          }
        }
      }
    }
  }
}

summary.push(`说法 ${sentences} 句，规则接住 ${answered} 句${unhandled ? `，另有 ${unhandled} 句靠引擎兜底` : ''}${stopped ? '（时间到了，只测了一部分）' : ''}。`)
summary.push(`查了 ${sample.length}/${everyone.length} 个能说话的人（${FULL ? '全量' : '抽样，全量用 --all'}）。`)
for (const person of audience) summary.push(`  ${world.name(person.id)}（${person.id}）：${(view.traits[person.id] ?? []).join('/') || '无性质'}`)
for (const line of summary) console.log(line)
for (const problem of problems.slice(0, 12)) console.log(`  问题：${problem}`)
if (problems.length > 12) console.log(`  另有 ${problems.length - 12} 个问题。`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
process.exitCode = problems.length ? 1 : 0
