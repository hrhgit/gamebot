// 生成“问这个人自己的事”的规则：在哪、想要什么、是谁、怕什么。
//
// 每条都写成 `$self` 的问法（问的就是听话的这个人），答的时候用世界里的真实事实（at/wants/is/fears
// 绑出来的值），所以人走到哪儿、想要什么都对得上，而且不会和“问别人”的通用规则抢。
//
//   node tools/gen-voice-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 每个角色一个表情，充当腔调；没指定的用点头。
// 角色名单直接从 a3 的口吻范例里读——他加上一个人，我重跑一次就多四条规则。
const emotes = {
  'char:ferryman': 'nod',
  'char:smith': 'frown',
  'char:innkeeper': 'grin',
  'char:child_ti': 'grin',
  'char:old_priest': 'sigh',
  'char:bridge_troll': 'laugh',
}
const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const people = Object.keys(examples.characters ?? {})
  .filter(id => (examples.characters[id].lines ?? []).some(line => line.shape))
  .map(id => [id, emotes[id] ?? 'nod', id.split(':')[1]])

const shapes = [
  { kind: 'where', heard: '{ask: at($self, ?)}', fact: 'at($self, $where)', say: '{answer @: at($self, $where)}', about: '被问“你在哪”，用自己的位置答' },
  { kind: 'wants', heard: '{ask: wants($self, ?)}', fact: 'wants($self, $want)', say: '{answer @: wants($self, $want)}', about: '被问“你想要什么”，说出自己真要的东西' },
  { kind: 'role', heard: '{ask: is($self, ?)}', fact: 'is($self, $role)', say: '{answer @: is($self, $role)}', about: '被问“你是谁”，报自己的身份' },
  // 怕什么这条会**说出一个凭据**（别的线可能拿它当"玩家听过了"）。所以它既落一个通用事实
  // `heard_what_they_fear($self, $fear)`（任何线都能读），又拿它当一次性锁——同一件事问第二遍不再讲一遍。
  { kind: 'fear', heard: '{ask: fears($self, ?)}', fact: 'fears($self, $fear)', say: '{answer @: fears($self, $fear)}', remind: 'heard_what_they_fear($self, $fear)', about: '被问“你怕什么”，说出自己怕的事（说一次，并记下他说过了）' },
  { kind: 'request', heard: '{request: $what}', fact: null, say: '{refuse @: $what}', about: '被玩家请求一件事：用自己的腔调挡回去或者应下来' },
  { kind: 'know', heard: '{ask: knows($self, $secret)}', fact: 'knows($self, $secret)', say: '{answer @: knows($self, $secret)}', remind: 'knows(player, $secret)', about: '被问“你知道那件事吗”：说出自己知道的那一块（说出口就等于告诉了玩家）' },
]

let added = 0
let replaced = 0
// 角色数据里还没有 `fears` 字段时，不生成“问怕什么”的规则：宁可这个问题暂时没有，
// 也不要几十条条件永远不成立的死规则（玩家问了只会得到“他没说怕什么”）。
const hasFears = (() => {
  try {
    const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
    return Object.values(characters).some(person => Array.isArray(person.fears) && person.fears.length > 0)
  } catch { return false }
})()
for (const [id, emote, name] of people) {
  const short = id.split(':')[1]
  for (const shape of shapes) {
    if (shape.kind === 'fear' && !hasFears) {
      doc.rules = doc.rules.filter(item => item.id !== `voice_${short}_fear`)
      continue
    }
    const rule = {
      id: `voice_${short}_${shape.kind}`,
      meaning: `${name}：${shape.about}`,
      who: id,
      when: { heard: shape.heard },
      then: [{ say: shape.say.replace('@', emote) }],
    }
    if (shape.fact) rule.if = [{ fact: shape.fact }]
    // `remind`：这条答案说出了某个凭据，所以既要把"他说过了"记下来（任何线都能读），
    // 也拿它当一次性锁——同一件事问第二遍不再讲一遍。别动 `when`：分数只看 when/if。
    if (shape.remind) {
      rule.if = [...(rule.if ?? []), { fact: `not ${shape.remind}` }]
      rule.then.push({ now: shape.remind })
    }
    // “被请求”这条只是兜底腔调。这个人要是已经有一条自己的、同触发的反应规则
    // （比如队长一律按制度挡回去），就别再生成一条同分的，否则谁先生效看文件顺序。
    // 这个人要是已经有一条**具体的**“被请求某件事”的规则（从数据里的 line 生成），
    // 就别再生成“任何请求都挡回去”的兜底——不然他对任何事情都是同一句话。
    const specificRequest = shape.kind === 'request' && doc.rules.some(item => item.who === id
      && item.id !== rule.id && String(item.when?.heard ?? '').includes('request')
      && item.when.heard !== '{request: $what}')
    if (specificRequest) { doc.rules = doc.rules.filter(item => item.id !== rule.id); continue }
    if (shape.kind === 'request' && doc.rules.some(item => item.id !== rule.id && item.who === id
      && item.when?.heard === '{request: $what}' && (item.if ?? []).length === 0)) {
      doc.rules = doc.rules.filter(item => item.id !== rule.id)
      continue
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }
  }
}

// 主线起步：还是“听说”的阶段时，村里这几个常打交道的人，被玩家打一次招呼就把新闻说出来。
// 这么说出来的一行不带表情，引擎按句子本身认“国王睡着不醒”这句话，主线就能往前走。
// 世界数据（要看 greeting，避免“被招呼”那句和 greeting 一模一样）
const worldCharacters = (() => {
  try { return JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {} } catch { return {} }
})()

// 每个人被招呼时的第一句（shape 叫“被招呼”）
const greetings = Object.fromEntries(Object.entries(examples.characters ?? {}).map(([id, person]) => {
  const line = (person.lines ?? []).find(item => typeof item.shape === 'string' && item.shape.startsWith('被招呼'))
  const says = line?.says?.trim()
  const greeting = (worldCharacters[id]?.greeting ?? '').trim()
  return [id, says && says !== greeting ? says : undefined]
}).filter(([, says]) => says))

const newsTellers = ['char:child_ti', 'char:ferryman', 'char:smith', 'char:innkeeper', 'char:old_priest', 'char:tax_collector', 'char:minstrel', 'char:message_runner']
// 每个人说这件大事时的原话（同一条新闻，八个人八种说法）
const newsText = {
  'char:child_ti': '我告诉你，王上睡着了就没醒过！一个多月了！',
  'char:ferryman': '王上还睡着。船也不让往上游走了。',
  'char:smith': '王上还睡着，这都一个多月了。你说这叫什么事。',
  'char:innkeeper': '王上还没醒——你听说了吧？坐下说。',
  'char:old_priest': '王上还没有醒。……一个多月了。',
  'char:tax_collector': '王上安好。……税，今年缓收。别的我不能说。',
  'char:minstrel': '我唱一首歌给你听吧。歌里那个睡着的人，就是王上。',
  'char:message_runner': '我从王城来。王上还睡着，城堡里已经不太对劲了。',
}
for (const id of newsTellers) {
  const short = id.split(':')[1]
  const rule = {
    id: `news_${short}_passes_on_the_kings_sleep`,
    meaning: '还只是听说的阶段：被玩家打招呼时，回一句，再把这件大事说出来——村里谁见了都会提一句',
    who: id,
    when: { heard: '{greet: $what}' },
    if: [
      { compare: 'stage_index', of: 'story:main', op: '=', to: 0 },
      { fact: 'not told_news($self)' },
      // 白天才说这件事：夜里每个人有自己的夜间招呼（a3 的 night_greetings）。
      { compare: 'hour', of: 'world', op: '>=', to: 6 },
      { compare: 'hour', of: 'world', op: '<', to: 20 },
    ],
    then: [
      // 招呼那一句用这个人自己的“被招呼”（a3 给 46 个人各写了一句），没有就应一声
      { say: '{greet nod: $what}', text: greetings[id] ?? '嗯。' },
      { say: '{tell: asleep(char:king)}', text: newsText[id] },
      { now: 'told_news($self)' },
    ],
  }
  const index = doc.rules.findIndex(item => item.id === rule.id)
  if (index >= 0) { doc.rules[index] = rule; replaced++ } else { doc.rules.push(rule); added++ }

  // 不靠玩家开口：只要还停在“听说”的阶段、玩家站到他跟前，他就自己把这件大事说出来（每人一次）。
  const nearby = {
    id: `news_${short}_tells_when_you_come_near`,
    meaning: '玩家走到跟前、还只是听说的时候，他主动把王上的事说出来',
    who: id,
    when: { tick: true },
    if: [
      { compare: 'stage_index', of: 'story:main', op: '=', to: 0 },
      { fact: 'at(player, $where)' },
      { fact: 'at($self, $where)' },
      { fact: 'not told_news($self)' },
    ],
    then: [
      { say: '{tell: asleep(char:king)}', to: 'player', text: newsText[id] },
      { now: 'told_news($self)' },
    ],
  }
  const nearIndex = doc.rules.findIndex(item => item.id === nearby.id)
  if (nearIndex >= 0) { doc.rules[nearIndex] = nearby; replaced++ } else { doc.rules.push(nearby); added++ }
}

writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条，替换 ${replaced} 条，共 ${doc.rules.length} 条规则。`)
