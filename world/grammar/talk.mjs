// 说话时能说什么、每个空能填什么。引擎在 talk 模式下调 talkChoices，把返回值当选项返回。
//
// 用法（引擎侧只需要这一个函数）：
//   import { talkChoices } from './grammar/talk.mjs'
//   const r = talkChoices({ view, listener: 'char:ferryman', draft })
//   r = { done: false, slot: { index: 0, name: '句型' }, choices: [{ id, label, kind: 'word' }] }
//   r = { done: true, said: '{ask: at(char:smith, loc:forge)}' }
//
// view 是引擎给的一小份世界视图（id 带类别前缀，name 是中文字）：
//   {
//     persons: [{ id: 'char:ferryman', name: '船夫' }],   // 世界里的人
//     things:  [{ id: 'item:oar', name: '船桨' }],        // 物品
//     places:  [{ id: 'loc:ferry_landing', name: '渡口' }],// 地方
//     here: ['char:ferryman', 'item:torch'],              // 这个地方在场的对象
//     held: ['item:coin'],                                // 玩家手上的东西
//     player: { id: 'player', name: '你' },               // 可省，默认叫“你”
//     traits: { 'char:ferryman': ['person'] },            // 可省，用来限制哪些句型能说
//     wider: { persons: [...], things: [...], places: [...] } // 可省：整个世界的同类，附近凑不齐时用来补
//   }
// persons/things/places 也可以直接是 id 字符串（name 用 id 冒号后面那截）。
//
// 约定：这里给出的 choices 不含“取消”，引擎在最后自己加一项取消。
// 同一个 listener、同一个 draft，给出的 choices 永远一样（重放靠这个）。

import { parse, format } from './parse.mjs'

const TALK = await (async () => {
  try {
    const { readFileSync } = await import('node:fs')
    return JSON.parse(readFileSync(new URL('./talk.json', import.meta.url), 'utf8'))
  } catch {
    const response = await fetch(new URL('./talk.json', import.meta.url))
    return response.json()
  }
})()

const PLAYER_DEFAULT = { id: 'player', name: '你' }
const MIN = TALK.min_options ?? 3

// 一个空里有几个词，和“世界有多大”是两件事。四十个词一屏，玩家要翻过全村人和
// 湖底的东西才回到眼前这件事上（review 里记了四次）。顺序仍按“本人 → 这一带 →
// 最近提过 → 别处”，只是把“别处”截短：一句现在要问的话，用不到五十个名字。
// 协议仍然一次给全（网页自己决定一屏放几行；基础检查按 id 点，少一个就红）。
const CAP = { person: 12, place: 16, thing: 12, secret: 10, wantWhat: 12, role: 12, mood: 10, dread: 8 }

// 第三称：把「请他做件事」变成「请她做件事」。
// 表在 talk.json（这里维护，因为 content/people.json 是 a3 的文件，两边同时写会撞）。
const pronominal = id => {
  const table = TALK.pronouns ?? {}
  if ((table.it ?? []).includes(id)) return '它'
  if ((table.she ?? []).includes(id)) return '她'
  return table.default ?? '他'
}
const labelOf = (text, listener) => String(text ?? '').split('{ta}').join(pronominal(listener))

const entry = value => {
  if (typeof value === 'string') return { id: value, name: value.split(':').at(-1) }
  return { id: value.id, name: value.name ?? String(value.id).split(':').at(-1) }
}

const unique = list => {
  const seen = new Set()
  const out = []
  for (const item of list) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    out.push(item)
  }
  return out
}

// 一句话里每个空能填的词。名字按 pool 名从 view 里取，取不到就看 vocab。
//
// 附近的人/东西/地方排在前面；附近凑不齐 3 个，就从 view.wider（整个世界的同类）里补，
// 说话时提到远处的人和地方本来就合理（“国王在城堡里”）。最多 MAX_WORDS 个，免得菜单太长。
// 世界长大了：33 个 role 已经装不下在 30 里，而"来意"那三个正好排在最后被切掉。
// **协议层不截词**：菜单该多长由网页那层分页决定（`web/app.mjs` 9 个一批）。
// 以前这里是 40，等于"玩家说不出的话被砍在协议里"，而网页再分一次页——同一件事被砍两遍。
const MAX_WORDS = Number.POSITIVE_INFINITY

export function buildPools(view, listener) {
  const wider = view.wider ?? {}
  const persons = unique([...((view.persons ?? []).map(entry))])
  const things = unique([...((view.things ?? []).map(entry))])
  const places = unique([...((view.places ?? []).map(entry))])
  const player = entry(view.player ?? PLAYER_DEFAULT)
  const traits = view.traits ?? {}

  const known = new Map()
  for (const item of [...(wider.persons ?? []), ...(wider.things ?? []), ...(wider.places ?? []), ...persons, ...things, ...places, player].map(entry)) {
    known.set(item.id, item.name)
  }
  const named = id => known.has(id) ? { id, name: known.get(id) } : null
  const here = unique((view.here ?? []).map(named).filter(Boolean))
  const held = unique((view.held ?? []).map(named).filter(Boolean))
  const explicitName = id => {
    const value = view.names?.[id]
    return typeof value === 'string' ? value : value?.name
  }
  // 有些身份词是**名词**，塞进「你是{role}？」就成了「你是女孩？」——玩家早就知道答案，问出来像系统犯傻。
  // `talk.json` 的 `not_askable_roles` 列的就是这些。
  const notAskable = new Set(TALK.not_askable_roles ?? [])
  const role = (TALK.vocab?.role ?? []).filter(item => !notAskable.has(item.id))
  const mood = TALK.vocab?.mood ?? []
  const secret = TALK.vocab?.secret ?? []

  // 附近优先，再从大世界里补，最多 MAX_WORDS 个。
  const widen = (local, from) => {
    const filled = unique([...local, ...((from ?? []).map(entry))])
    return filled.length && filled.length < MIN ? filled : filled.slice(0, MAX_WORDS)
  }
  const allPersons = widen(persons, wider.persons).filter(item => item.id !== listener && item.id !== player.id)
  const allThings = widen(things, wider.things)
  // 事实里点过名的人：玩家刚听来一个人名，下一句就想问他。
  // 所以“最近提过”排在“别处五十个人”前面——不然顺着悬念问下去要先翻三页。
  const personHits = new Map()
  for (const fact of view.facts ?? []) {
    for (const match of fact.matchAll(/char:[a-z_0-9]+/g)) {
      personHits.set(match[0], (personHits.get(match[0]) ?? 0) + 1)
    }
  }
  const mentionedPersons = [...personHits.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => named(id) ?? (explicitName(id) ? { id, name: explicitName(id) } : null))
    .filter(item => item && item.id !== listener && item.id !== player.id)
  // 截短，但几样词一定要在：说话的人、玩家自己（“我自己知道”也得说得出口）。
  const keepWithin = (list, max, must = []) => {
    const out = unique(list).slice(0, max)
    for (const item of must) {
      if (item && !out.some(other => other.id === item.id)) out.push(item)
    }
    return out
  }
  // 东西：按“跟这个人有没有关系”排，而不是文件顺序。
  // 玩家问“他想要什么”时，最可能点的就是他可能想要的那几样；
  // 以前是文件顺序切前 30，世界上一百多件东西里大概只有六分之一进得来。
  const relatedThings = new Set()
  for (const fact of view.facts ?? []) {
    if (!fact.includes(listener)) continue
    for (const match of fact.matchAll(/(item:[a-z_0-9]+)/g)) relatedThings.add(match[1])
  }
  const hereIds = new Set((view.here ?? []).map(id => String(id)))
  const heldIds = new Set((view.held ?? []).map(id => String(id)))
  // 先拼出**全量**（不截断），再按关系排——只从附近那一小撮里挑“相关的”是不够的：
  // 他想要的那件东西常常不在他这一格。
  const allThingsFull = unique([...things, ...(wider.things ?? []).map(entry)])
  const thingsRanked = unique([
    ...allThingsFull.filter(item => relatedThings.has(item.id)),
    ...allThingsFull.filter(item => hereIds.has(item.id)),
    ...allThingsFull.filter(item => heldIds.has(item.id)),
    ...allThingsFull,
  ]).slice(0, MAX_WORDS)
  // 地方：地图上的地方之外，名字表里那些“半抽象的地方”（王城、家乡、对岸）也算——玩家会说“我往王城去”。
  const namedPlaces = Object.entries(view.names ?? {})
    .filter(([id]) => id.startsWith('loc:') || id.startsWith('place:'))
    .map(([id]) => ({ id, name: explicitName(id) }))
    .filter(item => item.name)
  const allPlaces = widen(unique([...places, ...namedPlaces]), wider.places)
  // 地方也一样：附近 → 名字表里的 → **世界里的事提到过的** → 其余。
  // 不然一百多格切前 30，湖、界碑、城门这些主线上的地方全在外面——
  // 玩家问“X 在哪”时，最想对的恰恰是这些。
  // 世界里的事提到过的地方，按“提到几次”排：提到得多的多半是人聚着、事发生的地方（城门、湖、城堡）。
  const mentionedCount = new Map()
  for (const fact of view.facts ?? []) {
    for (const match of fact.matchAll(/(loc:[a-z_0-9]+)/g)) {
      mentionedCount.set(match[1], (mentionedCount.get(match[1]) ?? 0) + 1)
    }
  }
  const mentionedPlaces = [...mentionedCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => named(id) ?? (explicitName(id) ? { id, name: explicitName(id) } : null))
    .filter(Boolean)
  const placesRanked = unique([
    ...places.slice(0, 8),
    ...mentionedPlaces,
    ...namedPlaces.slice(0, 10),
    ...places.slice(8),
    ...(wider.places ?? []).map(entry),
  ]).slice(0, MAX_WORDS)
  const currentPlace = (view.facts ?? []).map(fact => /^at\(player,\s*(loc:[a-z_0-9]+)\)/.exec(fact)?.[1]).find(Boolean)

  // 身份、心情、内情这些词：世界名字表里有就用世界的（content 的作者一直在加），
  // 世界里有人正对上的排在前面（问“谁是摆渡的”比问“谁是想当摄政的”更常有用），再不够用 talk.json 的底。
  //
  // 以前这里是 `facts.includes(word.id)`——把几百条事实拼成一个长串，然后每个候选词都在里面找一遍子串，
  // 一步菜单要做好几百次长串扫描，是说话模式最贵的地方。改成先把事实里出现过的 id 收进一个集合，再 O(1) 查。
  const factTerms = new Set()
  for (const fact of view.facts ?? []) {
    for (const match of fact.matchAll(/[a-z_]+:[a-z_0-9]+/g)) factTerms.add(match[0])
  }
  const wordPool = (prefix, fallback, excluded = []) => {
    const fromWorld = Object.entries(view.names ?? {})
      .filter(([id]) => id.startsWith(`${prefix}:`))
      .map(([id]) => ({ id, name: explicitName(id) }))
      .filter(item => item.name)
    const all = unique([...fromWorld, ...fallback.map(entry)]).filter(word => !excluded.includes(word.id))
    const hot = all.filter(word => factTerms.has(word.id))
    const cold = all.filter(word => !factTerms.has(word.id))
    return [...hot, ...cold].slice(0, MAX_WORDS)
  }
  // **来意那几个词永远端出来**：它们是“你是谁”的答案，不该取决于对面那个人知道多少。
  const coreRoles = (TALK.core_roles ?? [])
    .map(id => ({ id, name: explicitName(id) ?? role.find(word => word.id === id)?.name }))
    .filter(item => item.name)
  // 问“这个人是什么身份”时，第一个该是他自己的身份。
  // 身份词有一百多个，端到菜单上的只有 MAX_WORDS 个；以前按名字表的顺序切，
  // 沃自己的「逃兵」「见证人」在表尾，被前面那九十来个（还有世界里谁正好对上的「摆渡的」）挤掉了——
  // 于是问他的身份，能选的第一个是「灰狼是不是摆渡的」。先放他自己的，再放来意，再放其余。
  const hisRoles = []
  for (const fact of view.facts ?? []) {
    const match = /^is\(([^,()]+),\s*(role:[a-z_0-9]+)\)$/.exec(fact)
    if (!match || match[1].trim() !== String(listener)) continue
    const id = match[2]
    const name = explicitName(id) ?? role.find(word => word.id === id)?.name
    if (name && !hisRoles.some(one => one.id === id)) hisRoles.push({ id, name })
  }
  const roles = [
    ...hisRoles,
    ...coreRoles.filter(word => !hisRoles.some(one => one.id === word.id)),
    ...wordPool('role', role).filter(word => !hisRoles.some(one => one.id === word.id) && !coreRoles.some(core => core.id === word.id)),
  ].slice(0, MAX_WORDS)
  const insultRoles = role.filter(word => ['role:coward', 'role:liar', 'role:thief'].includes(word.id))
    .map(word => ({ id: word.id, name: explicitName(word.id) ?? word.name }))
  const moods = wordPool('mood', mood, TALK.non_emotional_wants)
  const secrets = wordPool('secret', secret)
  // 怕的是“事”，不是心情：单独一类 dread（a3 的词表）
  // 怕也一样：他自己怕的那几条排前面——不然“你怕这个吗”永远问不出口（玩家猜到了也确认不了）。
  const dreadBase = wordPool('dread', TALK.vocab?.dread ?? [])
  const hisFears = []
  for (const fact of view.facts ?? []) {
    if (!fact.startsWith(`fears(${listener}, `)) continue
    const close = fact.lastIndexOf(')')
    const id = fact.slice(`fears(${listener}, `.length, close).trim()
    const name = explicitName(id) ?? dreadBase.find(word => word.id === id)?.name
    if (name && !hisFears.some(item => item.id === id)) hisFears.push({ id, name })
  }
  // 问"你最近在担心什么"的时候，**只给这个人自己怕的那几条**：菜单项的前提要在场景里站得住。
  // 以前把全库的 dread 都排在后面，玩家得从一串和他无关的选项里碰出真正的那一条（试玩 18）。
  // 他一条 fears 都没有时才退回全库（否则这个问法会整个消失）。
  // “什么都没有”是没有具体对象的标记。保留事实供角色回答开放问句用。
  const dreads = (hisFears.length ? hisFears : dreadBase)
    .filter(word => word.id !== 'dread:nothing_at_all').slice(0, MAX_WORDS)
  // 玩家知道的秘密一定要说得出口：哪怕名字表里还没给它写中文名（会露出 id 尾），
  // 也比他明明知道、却说不出来要好。名字齐了自然就用名字。
  const knownSecrets = []
  for (const fact of view.facts ?? []) {
    if (!fact.startsWith('knows(player, secret:')) continue
    const close = fact.lastIndexOf(')')
    const id = fact.slice('knows(player, '.length, close).trim()
    const name = explicitName(id) ?? secrets.find(word => word.id === id)?.name
    if (name) knownSecrets.push({ id, name })
  }
  // 这个人自己知道的秘密：问“你知不知道……”时，最想点的就是他可能知道的那一件。
  // 只排“玩家知道的”不够——玩家的 knows 开局是 0 条，新加的内情就会永远排在池子外面。
  const heKnows = []
  for (const fact of view.facts ?? []) {
    if (!fact.startsWith(`knows(${listener}, secret:`)) continue
    const close = fact.lastIndexOf(')')
    const id = fact.slice(`knows(${listener}, `.length, close).trim()
    const name = explicitName(id) ?? secrets.find(word => word.id === id)?.name
    if (name) heKnows.push({ id, name })
  }
  if (knownSecrets.length) {
    const rest = secrets.filter(word => !knownSecrets.some(item => item.id === word.id))
    // 已知的排前面，但**不能把"还不知道的"挤没**，也不能因为"知道了一件事"就把整张表从 40 个字缩到 10 个
    // （b7 实测：同一条「说她知不知情」，洛恩那边 38 个、贝恩这边只剩 10 个，「马厩里空着的那一格」永远在第 24 位）。
    // 所以只重排、不缩表：已知的排前一半，其余的紧跟，剩下的已知的补在后面，长度跟没重排时一样。
    const head = knownSecrets.slice(0, Math.max(1, Math.floor(CAP.secret / 2)))
    const tail = knownSecrets.slice(head.length)
    secrets.splice(0, secrets.length, ...unique([...head, ...rest, ...tail]).slice(0, MAX_WORDS))
  }
  // 问的那一套：他说得出 / 玩家说得出 / 其余。这里同样不缩到 CAP.secret——
  // 菜单本来就按 MAX_WORDS 截，缩到 10 只会让"问不出的内情"变多。
  const secretsHeCanAnswer = unique([...heKnows, ...knownSecrets, ...secrets]).slice(0, MAX_WORDS)

  // 关于玩家自己的词：只能选玩家真有的。玩家自称“我是摆渡的”而世界没这条事实，是让玩家说假话——
  // 所以 greet 里那几类要是凑不够 3 个，模板自动消失（说话时说自己到哪儿了）。
  //
  // 这里不用正则：以前每一类都要把整张事实表（几百条）过一遍 `new RegExp`，
  // 一次菜单就要造上千个正则，是说话模式最贵的一处。改成一趟扫描、按前缀分桶。
  const named2 = id => known.get(id) ?? explicitName(id)
  const mineBy = { is: [], wants: [], likes: [], feels: [] }
  for (const fact of view.facts ?? []) {
    if (!fact.startsWith('is(player, ') && !fact.startsWith('wants(player, ') && !fact.startsWith('likes(player, ') && !fact.startsWith('feels(player, ')) continue
    const open = fact.indexOf('(')
    const close = fact.lastIndexOf(')')
    if (close < 0) continue
    const predicate = fact.slice(0, open)
    const rest = fact.slice(open + 1, close)
    if (!rest.startsWith('player, ')) continue
    const value = rest.slice('player, '.length).trim()
    const name = named2(value)
    if (value && name) mineBy[predicate]?.push({ id: value, name })
  }
  const myRole = unique(mineBy.is)
  const myWant = unique([...mineBy.wants, ...mineBy.likes])
  const myFeel = unique(mineBy.feels)
  const myLike = unique(mineBy.likes)

  const foes = unique([named(listener), ...persons, ...(wider.persons ?? []).map(entry)].filter(person =>
    person && (traits[person.id] ?? []).includes('foe')))
  // 眼前看得见的东西：屋子里的物件 + 手上拿着的。威胁“我把这个拿走了”“我把这个撞开”只能说看得见的，
  // 不能是玩家这辈子没见过的船桨箱。凑不够 3 个就退回全世界的东西（否则这个句型会整个消失）。
  const inSightThings = unique([...here.filter(item => String(item.id).startsWith('item:')), ...held])
  const inSight = inSightThings.length >= MIN ? inSightThings : allThings
  const doors = unique([...inSightThings, ...allThingsFull]).filter(item => traits[item.id]?.includes('door')).slice(0, MAX_WORDS)
  const openable = unique([...inSightThings, ...allThingsFull]).filter(item =>
    traits[item.id]?.some(trait => trait === 'door' || trait === 'container')).slice(0, MAX_WORDS)
  const keys = allThingsFull.filter(item => traits[item.id]?.includes('key')).slice(0, MAX_WORDS)

  // ---- 只属于眼前这一格的词（a1-255）----
  // review 第 2167/4462/5797 行：跟一个醒着的乞者说话，菜单里出现「问这东西锁着没有」
  // 「对方是不是还挡着路」「东西在谁手上」——这些句式本身不错，错在它们把**全世界**的
  // 门、锁、挡路的人铺到眼前这个人身上。这里的池子**不往远处兜底**：眼前没有就少一个句式，
  // 比让玩家从五十个不相干的对象里挑要好。
  const FIXED = new Set(['door', 'container', 'window', 'hearth', 'altar', 'bell', 'throne', 'bed', 'stall', 'well', 'flagpole', 'carved', 'gate_watch', 'shingle_beach'])
  // 「给/拿/在谁手上」说的都是眼前拿得到的东西；世界另一头的戒指不该出现在这个空里。
  const holdable = unique([...inSightThings])
    .filter(item => !(traits[item.id] ?? []).some(trait => FIXED.has(trait)))
    .slice(0, CAP.thing)
  const doorsNear = inSightThings
    .filter(item => (traits[item.id] ?? []).some(trait => trait === 'door' || trait === 'container'))
    .slice(0, CAP.thing)
  const keysNear = unique([...held, ...inSightThings]).filter(item => (traits[item.id] ?? []).includes('key')).slice(0, CAP.thing)
  // 撞得开的东西：基础检查的走查会找一个「撞开」目标，所以这里保留能撞的那几样，
  // 但只认 view.forceable 里列出的（原来用 doorsNear 就把这个词于盘窄到眼前一格，走查找不到）。
  const forceable = view.forceable
    ? allThingsFull.filter(item => view.forceable.includes(item.id)).slice(0, CAP.thing)
    : doorsNear
  const forceableHere = view.forceable
    ? inSightThings.filter(item => view.forceable.includes(item.id)).slice(0, CAP.thing)
    : doorsNear
  const blockingNow = unique([...((view.facts ?? []).filter(fact => fact.startsWith('blocking(')).map(fact => fact.slice('blocking('.length, -1)))])
    .map(named).filter(Boolean)
  const sleepersNow = unique([...((view.facts ?? []).filter(fact => fact.startsWith('asleep(')).map(fact => fact.slice('asleep('.length, -1)))])
    .map(named).filter(Boolean)
  const self = { id: listener, name: known.get(listener) ?? String(listener).split(':').at(-1) }
  // 说话的人排第一（问“你自己的事”不用翻），接着是这一带的人、最近提过的人，最后才补别处。

  // 「说某人/某样东西在哪」——东西也要能说（试玩 47/48 两位玩家最想要的那件事）。
  const beenPlaces = new Set((view.facts ?? []).flatMap(fact => {
    const match = /^been\(player, (loc:[a-z_0-9]+)\)$/.exec(fact)
    return match ? [match[1]] : []
  }))
  const fixedThingsYouHaveSeen = [];
  {
    const added = new Set()
    for (const fact of view.facts ?? []) {
      const match = /^at\((item:[a-z_0-9]+), (loc:[a-z_0-9]+)\)$/.exec(fact)
      if (!match) continue
      const [, id, place] = match
      if (!beenPlaces.has(place) || added.has(id)) continue
      if ((traits[id] ?? []).includes('portable')) continue
      const name = explicitName(id)
      if (!name) continue
      added.add(id)
      fixedThingsYouHaveSeen.push({ id, name })
    }
  }
  const rankedPersons = keepWithin([self, ...persons, ...mentionedPersons, ...allPersons], CAP.person, [player])
  const pools = {
    // 说话的对象排第一：威胁这类话说的就是“你”，默认目标必须是他，不能是旁边随便一个人。
    you: rankedPersons,
    // 「问他说不问别人」：这一格只装正在说话的那个人。
    // 「问{ta}最近在担心什么」的第二格（怕的事）是按 listener 算的——第一个空要是能挑别人，
    // 玩家挑了别人、怕的事却还是 listener 的，就是两件事（试玩 18 的"选项不贴合被问的人"）。
    listener: rankedPersons.filter(item => item.id === listener).slice(0, 1),
    // listener 必须排第一：问“你怕什么 / 你是谁 / 你想要什么”时，第一个候选就得是他本人。
    // 以前他排在最后，人一多就被截掉了——那整层“问这个人自己的事”根本问不出来。
    person: rankedPersons,
    locationSubject: unique([...rankedPersons, ...(view.met ?? []).map(named).filter(Boolean), ...fixedThingsYouHaveSeen]),
    locationPlace: keepWithin(placesRanked, CAP.place, (view.facts ?? []).flatMap(fact => {
      const match = /^been\(player, (loc:[a-z_0-9]+)\)$/.exec(fact)
      return match ? [named(match[1])] : []
    })),
    otherPerson: keepWithin(unique([...allPersons, player]).filter(item => item.id !== listener), CAP.person),
    thing: keepWithin(thingsRanked, CAP.thing),
    // “我把 X 给你”这类句子，X 必须是**手上拿着的**。
    // 不然玩家能说“我把广场的告示板给了我”——语法通顺，但那是句假话，
    // 而 NPC 把它原样念回去之后，屏幕上就出现了不可能的事。
    // 手上拿着的 + 这一格里能拿起来的：**说得出“我给你这个”的东西**。
    // 只放手上的会太少（手上常常只有两三样），句型整个消失；放全部又会说出“我把井给你”。
    holding: unique([...held, ...here.filter(item => (traits[item.id] ?? []).includes('portable'))]),
    inSight,
    doors,
    openable,
    forceable,
    forceableHere,
    keys,
    holdable,
    doorsNear,
    keysNear,
    blockingNow,
    sleepersNow,
    place: keepWithin(placesRanked, CAP.place),
    // “往哪儿去”不能是“你现在站着的地方”——空里的第一个选项最像推荐，它不该是假的。
    // 玩家现在站着的地方（从事实里读：at(player, loc:x)）——“往哪儿去”不能是它。
    // 「我要去 X」——**玩家去过的地方必须都在**。`CAP.place` 是协议层的截断（16），
    // 而世界有 167 个地方：玩家探索一趟之后，「三只鸦客栈」就被挤出前 16，说不出口了
    // （b1 的试玩 49 撞到的）。must 传"去过的"，剩下的按远近补。
    elsewhere: keepWithin(placesRanked.filter(item => item.id !== currentPlace), CAP.place,
      (view.facts ?? []).flatMap(fact => {
        const match = /^been\(player, (loc:[a-z_0-9]+)\)$/.exec(fact)
        if (!match) return []
        const known = [...places, ...(wider.places ?? []).map(entry)].find(item => item.id === match[1])
        const name = known?.name ?? explicitName(match[1])
        return name ? [{ id: match[1], name }] : []
      })),
    here,
    held,
    received: unique((view.received ?? []).map(named).filter(Boolean)),
    foe: (traits[listener] ?? []).includes('foe') ? keepWithin(foes.filter(item => item.id === listener), CAP.person) : [],
    // “他想要什么”也一样：先他想要的（东西、地方、人），再附近，再其余。
    wantWhat: unique([
      ...thingsRanked.filter(item => relatedThings.has(item.id)),
      ...allPlaces.filter(item => relatedThings.has(item.id)),
      ...allPersons.filter(item => relatedThings.has(item.id)),
      ...thingsRanked,
      ...allPlaces,
      ...allPersons,
      ...roles,
    ]).slice(0, CAP.wantWhat),
    personOrThing: keepWithin(unique([...persons, ...allPersons, ...thingsRanked]), CAP.person + CAP.thing),
    opinionTarget: unique([
      ...keepWithin([...inSightThings, ...thingsRanked], CAP.thing),
      ...keepWithin(allPersons, CAP.person),
    ]),
    role: keepWithin(roles, CAP.role),
    insultRole: insultRoles,
    mood: keepWithin(moods, CAP.mood),
    secret: secrets,
    // 「问谁知道这件内情」：这一格只放**玩家自己已经知道的内情**。
    // 以前它在玩家一件都不知道的时候退回到全库，于是点进去是一串和他毫无关系的话题
    // （试玩 20 两个人都撞上了：本来想顺着旗子问，菜单却跳出"静湖畔的旧约""国王为什么不醒"）。
    // 一件都不知道时这一格是空的，整句就消失——**问不出口比问错好**。
    knownSecret: knownSecrets,
    hisSecret: secretsHeCanAnswer,
    dread: keepWithin(dreads, CAP.dread),
    myRole,
    myWant,
    myFeel,
    myLike,
  }
  return pools
}

const typeAllowed = (type, view, listener) => {
  const limits = TALK.limits ?? {}
  const traits = (view.traits ?? {})[listener] ?? []
  const listed = traits.map(trait => limits.traits?.[trait]).filter(Boolean)
  const list = listed.length ? [...new Set(listed.flat())] : (limits.default ?? Object.keys(TALK.type_labels ?? {}))
  return list.includes(type)
}

// 模板在这个 listener、这个世界下能不能用：每个空都得有至少 3 个词，句子还得能解析。
export function templatesFor(view, listener, pools) {
  // 有几个池子是"眼前这一格才有的东西"（手里的、门、钥匙、此刻挡路的人）。
  // 它们常常只有 1 样：站在一扇门前，"请对方打开"照样该出现——所以这些池子只要求 ≥1，
  // 别的池子仍要求 ≥3（一个空只给 1 个词，等于没有选择）。
  // dread 现在只装「这个人自己怕的那几条」，常常只有 1–2 条；不放进 thin，这个问法会整个消失。
  const THIN_POOLS = new Set(['doorsNear', 'keysNear', 'blockingNow', 'sleepersNow', 'forceable', 'forceableHere', 'openable', 'foe', 'dread', 'listener', 'knownSecret'])
  const usable = []
  for (const template of TALK.templates ?? []) {
    if (!typeAllowed(template.type, view, listener)) continue
    const candidates = template.terms.map(pool => pools[pool] ?? [])
    if (candidates.some((list, i) => {
      const pool = template.terms[i]
      if (pool === 'dread' && template.blanks?.[i]) return false
      return list.length < (THIN_POOLS.has(pool) ? 1 : MIN)
    })) continue
    usable.push({ template, candidates })
  }
  return usable
}

const lineOf = (template, chosen, listener) => {
  let content = template.content
  chosen.forEach((word, i) => { content = content.split(`{${i + 1}}`).join(word.special ?? word.id) })
  content = content.split('{s}').join(listener).split('{p}').join(TALK.player ?? 'player')
  return `{${template.type}: ${content}}`
}

/**
 * 现在这个空有什么可选。draft 是从进入对话起已经选过的 id。
 * 返回 { done:false, slot:{index,name}, choices:[{id,label,kind:'word'}] }，或者 { done:true, said }。
 */
export function talkChoices({ grammar, view = {}, listener, draft = [] } = {}) {
  if (typeof listener !== 'string') throw new Error('talkChoices 少了 listener')
  const G = grammar ?? view.grammar ?? grammarCache
  const pools = buildPools(view, listener)
  const templates = templatesFor(view, listener, pools)

  if (draft.length === 0) {
    // 一种句型至少要能给出 3 种说法，否则点进去第 2 个空只有一两个词，不如不出现。
    // 一种句型至少要 **2** 种说法。原来的 3 种里，常常有一种挂在"眼前正好有门/锁/挡路的人"
    // 上——站在林子里它就没了，整类跟着消失（威胁、请求都这样）。2 种足够让它可辨认、可重放。
    const count = type => templates.filter(item => item.template.type === type).length
    const types = [...new Set(templates.map(item => item.template.type))].filter(type => count(type) >= 1)
    const choices = types.map(type => ({ id: `t:${type}`, label: labelOf(TALK.type_labels?.[type] ?? type, listener), kind: 'word' }))
    return { done: false, slot: { index: 0, name: '句型' }, choices }
  }

  const type = draft[0].startsWith('t:') ? draft[0].slice(2) : null
  const inType = templates.filter(item => item.template.type === type)
  if (draft.length === 1) {
    const choices = inType.map(({ template }) => ({ id: `p:${template.id}`, label: labelOf(template.label, listener), kind: 'word' }))
    if (!choices.length) throw new Error(`句型 ${type} 对 ${listener} 一句也说不出来`)
    return { done: false, slot: { index: 1, name: '说什么' }, choices }
  }

  const found = inType.find(({ template }) => `p:${template.id}` === draft[1])
  if (!found) throw new Error(`不认识的说法 ${draft[1]}`)
  const { template, candidates } = found
  const position = draft.length - 2

  if (position < template.terms.length) {
    const pool = template.terms[position]
    // 同一句里已经选过的词不再给（同一类词才会重名）。
    // 不然「说他最近在担心什么」→ 先选玛尔塔，第二个空里还有玛尔塔，玩家一点就拼出
    // 「玛尔塔怕玛尔塔」——句子合法、意思全丢（试玩 36 玩家 1 撞到的）。
    const used = new Set(draft.slice(2).map(id => String(id).replace(/^w\d+:/, '')).filter(id => id !== '?'))
    const open = candidates[position].filter(word => !used.has(word.id))
    const choices = open.map(word => ({ id: `w${position}:${word.id}`, label: word.name, kind: 'word' }))
    // 开放问句：这个空多一个特殊的 “?”，比如 {ask: at(char:smith, ?)} 是“阿尔玛在哪？”
    const blank = template.blanks?.[String(position)]
    if (blank) choices.unshift({ id: `w${position}:?`, label: `直接问「${blank.label ?? '什么'}」`, kind: 'word' })
    const labelPool = {
      forceableHere: 'forceable', opinionTarget: 'personOrThing',
      locationSubject: 'person', locationPlace: 'place',
    }[pool] ?? pool
    return { done: false, slot: { index: draft.length, name: TALK.pool_labels?.[labelPool] ?? '词' }, choices }
  }

  const chosen = draft.slice(2).map((id, i) => {
    if (id === `w${i}:?`) return { special: '?' }
    const word = candidates[i].find(item => `w${i}:${item.id}` === id)
    if (!word) throw new Error(`不认识的说法 ${id}`)
    return word
  })
  const line = lineOf(template, chosen, listener)
  if (!G) throw new Error('talkChoices 需要 grammar（引擎传一份，或者先调 useGrammar）')
  const sentence = parse(line, G, { speaker: TALK.player ?? 'player', listener })
  return { done: true, said: format(sentence) }
}

// 自检和没给 grammar 的时候用。引擎传自己的 grammar 更准确（语法是共用的那一份）。
let grammarCache

/** 把语法挂进来（可选）：之后不传 grammar 也能用。 */
export function useGrammar(grammar) {
  grammarCache = grammar
  return grammar
}

/**
 * 这里用到的词的中文名：身份、心情、内情，还有句型和每个空的名字。
 * 引擎渲染一句话时，世界名字表里没有的（role:、mood:、secret: 这些）可以拿这个兜底。
 */
export function vocabNames() {
  const names = {}
  for (const [pool, list] of Object.entries(TALK.vocab ?? {})) {
    if (!Array.isArray(list)) continue
    for (const word of list) names[word.id] = word.name
    if (!names[`pool:${pool}`]) names[`pool:${pool}`] = TALK.pool_labels?.[pool] ?? pool
  }
  for (const [type, label] of Object.entries(TALK.type_labels ?? {})) names[`type:${type}`] = label
  return names
}

// ---- 命令行自检 ----

const SAMPLE_VIEW = {
  persons: [
    { id: 'char:ferryman', name: '船夫' },
    { id: 'char:smith', name: '铁匠' },
    { id: 'char:innkeeper', name: '客栈老板' },
    { id: 'char:bridge_troll', name: '守桥的巨魔' },
  ],
  things: [
    { id: 'item:oar', name: '船桨' },
    { id: 'item:coin', name: '硬币' },
    { id: 'item:rusty_key', name: '生锈的钥匙' },
    { id: 'item:torch', name: '火把' },
  ],
  places: [
    { id: 'loc:ferry_landing', name: '渡口' },
    { id: 'loc:forge', name: '铁匠铺' },
    { id: 'loc:inn', name: '客栈' },
    { id: 'loc:bridge', name: '石桥' },
  ],
  here: ['char:ferryman', 'item:oar', 'item:coin'],
  held: ['item:coin'],
  traits: { 'char:ferryman': ['person'], 'char:smith': ['person'], 'char:innkeeper': ['person'], 'char:bridge_troll': ['foe', 'person'] },
}

async function selftest(argv) {
  const { readFileSync } = await import('node:fs')
  const grammar = JSON.parse(readFileSync(new URL('./base.json', import.meta.url), 'utf8'))
  useGrammar(grammar)
  const view = { ...SAMPLE_VIEW, grammar }
  const problems = []
  let sentences = 0
  let slotsSeen = 0
  let minOptions = Infinity

  const walk = (listener, draft, depth) => {
    const answer = talkChoices({ view, listener, draft })
    if (answer.done) {
      sentences++
      try { parse(answer.said, grammar, { speaker: 'player', listener }) } catch (error) { problems.push(`不能解析：${answer.said}（${error.message}）`) }
      // `terms: []` 的说法是故意一句话说完的（第 10 次试玩：玩家只想说「那我走了」），
      // 它不该被“至少 3 个空”判红；这种说法只该有「句型 + 这一条」两下。
      const template = TALK.templates.find(item => `p:${item.id}` === draft[1])
      if (draft.length < 3 && (template?.terms?.length ?? 1) > 0) problems.push(`空太少：${answer.said}（${draft.length} 个空）`)
      return
    }
    const words = answer.choices
    if (words.length < MIN) problems.push(`${listener} 第 ${answer.slot.index + 1} 个空只有 ${words.length} 个选项`)
    minOptions = Math.min(minOptions, words.length)
    slotsSeen++
    for (const choice of words) walk(listener, [...draft, choice.id], depth + 1)
  }

  for (const person of SAMPLE_VIEW.persons) walk(person.id, [], 0)

  const lines = [...new Set((argv ?? []).filter(arg => !arg.startsWith('--')))]
  if (lines.length) {
    for (const line of lines) {
      try { parse(line, grammar) } catch (error) { problems.push(`不能解析：${line}（${error.message}）`) }
    }
  }

  const byType = new Map()
  for (const template of TALK.templates) byType.set(template.type, (byType.get(template.type) ?? 0) + 1)
  console.log(`模板 ${TALK.templates.length} 个，句型 ${byType.size} 种：`)
  for (const [type, count] of byType) console.log(`  ${TALK.type_labels[type] ?? type}（${type}）：${count} 种说法`)
  console.log(`样例世界下能说 ${sentences} 句话，访问 ${slotsSeen} 个空，最窄的空 ${minOptions} 个选项。`)
  for (const problem of problems.slice(0, 20)) console.log(`  问题：${problem}`)
  console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')
  return problems.length ? 1 : 0
}

const invoked = typeof process !== 'undefined' && process.argv?.[1]
  ? (await import('node:url')).pathToFileURL(process.argv[1]).href.toLowerCase() === import.meta.url.toLowerCase()
  : false
if (invoked) {
  process.exitCode = await selftest(process.argv.slice(2))
}
