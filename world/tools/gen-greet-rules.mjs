// 给每个角色生成一条“被人打招呼时的回应”规则。
//
// 分工（和 a2 定下来的）：
//   - `greeting`（第一次见的那句话）由引擎念，只说一次，规则里**不再重复**——重复过一次，玩家看得出来是程序。
//   - 玩家主动打招呼时，这条规则回一句**不一样**的话：用「我是<名字>，<身份>」，每个角色都不同。
//
// 结构化那句仍然是 `{greet nod: $what}`（带玩家的内容，所以“换个词说话回答不同”照样成立），
// 玩家看到的文字是 `text`。
//
//   node tools/gen-greet-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const characters = JSON.parse(readFileSync(new URL('../data/world/20_characters.json', import.meta.url), 'utf8')).characters ?? {}
const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8')).characters ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 回招呼用 a3 写的“告辞”那一句：那些句子本来就是被搭话时的短反应（“嗯。”“走！走！别在这站着！”），
// 比自我介绍像招呼。没有范例的人就应一声。
const replyFor = id => {
  const greeted = (examples[id]?.lines ?? []).find(line => typeof line.shape === "string" && line.shape.startsWith("被招呼"))
  // 和 greeting 一字不差的那句不能用：玩家会在点开他时看到一遍、打招呼时又看到一遍。
  if (greeted?.says && greeted.says.trim() !== ((characters[id]?.greeting ?? "").trim())) return greeted.says.trim()
  const lines = examples[id]?.lines ?? []
  const greeting = (characters[id]?.greeting ?? '').trim()
  const hit = lines.find(line => typeof line.shape === 'string' && line.shape.startsWith('告辞'))
  const says = (hit?.says ?? '').trim()
  // “告辞”里有一半是送人走的话（“走就走吧。门别摔。”“走啦？慢点。”），被搭话时说不通——那几句退回一声应。
  const talkingAboutLeaving = /^(走|你要走|慢走|去吧)|慢点|路上|别摔|别在这站着|告辞/.test(says)
  if (says && says !== greeting && !talkingAboutLeaving) return says
  return '嗯。'
}

let added = 0
let updated = 0
let skipped = 0
for (const [id, person] of Object.entries(characters)) {
  if (!(person.traits ?? []).includes('person')) { skipped++; continue }
  const reply = replyFor(id)
  const short = id.split(':')[1]
  const rule = {
    id: `greet_${short}_in_own_words`,
    meaning: `被人打招呼时的回应：${reply}`,
    who: id,
    when: { heard: '{greet: $what}' },
    then: [{ say: '{greet nod: $what}', text: reply }],
  }
  // 这个人已经有自己的“回招呼”规则了（比如“打个招呼就把新闻说出来”、铁匠顺口要铁料），
  // 就不再生成一条同触发、同条件的，免得整条规则库里出现“谁先生效看文件顺序”。
  // 结局台词（after_*）和新闻（news_*）也是 {greet 开头的，别把它们当成“这个人已经有回招呼了”。
  const already = doc.rules.some(item => item.id !== rule.id && item.who === id
    && !item.id.startsWith('after_') && !item.id.startsWith('news_') && !item.id.startsWith('night_greeting_')
    && typeof item.when?.heard === 'string' && item.when.heard.startsWith('{greet')
    && (item.if ?? []).length <= 1)
  if (!already) {
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  } else {
    doc.rules = doc.rules.filter(item => item.id !== rule.id)
  }

  // 这些人的“回招呼”规则（手写的）也用同一句回应，别原样复述 greeting
  for (const other of doc.rules) {
    // 这几条有自己的原话，别用招呼的那句覆盖：新闻、结局、结局变体（它们由各自的生成器写正文）。
    if (other.who !== id || other.id.startsWith('news_') || other.id.startsWith('after_')) continue
    const first = other.then?.[0]
    if (!first || typeof first.say !== 'string' || !first.say.startsWith('{greet')) continue
    if (other.id !== `greet_${short}_in_own_words`) first.text = reply
  }
}

writeJsonAtomic(path, doc)
console.log(`新增 ${added} 条，更新 ${updated} 条，跳过 ${skipped} 个（不是能说话的人），共 ${doc.rules.length} 条。`)
