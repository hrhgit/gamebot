// 把 a3 写的口吻范例（content/voice_examples.json 里的 says）挂到规则的 say 上，作为 text。
//
// 规则的 say 是结构化的一句话（进记忆、参与 heard/saw 匹配、进 replies），text 只决定玩家看到的文字。
// 引擎还没认 text 的时候，这个字段是被忽略的，不影响任何检查；认了之后立刻生效。
//
//   node tools/attach-voice-text.mjs

import { readFileSync, writeFileSync } from 'node:fs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 范例里的 shape → 规则 id 的后半截
// 范例里的 shape → 规则 id 的后半截。a3 会在括号里写具体是哪件事（“问知不知道某件事（戒指）”），
// 所以按前缀认，不要求一字不差。
const shapes = {
  '问在哪': 'where',
  '问想要什么': 'wants',
  '问是什么身份': 'role',
  '问怕什么': 'fear',
  '被请求': 'request',
  '问知不知道某件事': 'know',
}
const kindOf = shape => {
  if (shapes[shape]) return shapes[shape]
  const hit = Object.keys(shapes).find(key => shape.startsWith(key))
  return hit ? shapes[hit] : null
}

let attached = 0
const missing = []
for (const [id, person] of Object.entries(examples.characters ?? {})) {
  const short = id.split(':')[1]
  for (const line of person.lines ?? []) {
    const kind = kindOf(line.shape)
    if (!kind) continue
    const rule = doc.rules.find(item => item.id === `voice_${short}_${kind}`)
    if (rule && rule.then?.length) {
      rule.then[0].text = line.says
      // “被请求”那类要跟着范例的态度走：他说“行”就记成 agree，他说“不行”就记成 refuse
      if (kind === 'request' && typeof rule.then[0].say === 'string') {
        const agreeing = typeof line.line === 'string' && line.line.startsWith('{agree')
        const emote = /\{(?:refuse|agree)\s+(\w+):/.exec(rule.then[0].say)?.[1]
        rule.then[0].say = `{${agreeing ? 'agree' : 'refuse'}${emote ? ` ${emote}` : ''}: $what}`
      }
      attached++
    } else {
      missing.push(`voice_${short}_${kind}`)
    }
    // “问知不知道”这一类，很多角色早就有自己手写的规则（问的是具体某件秘密），
    // 它们比生成的那条更早、会先赢；把这些规则的正文也换成同一句原话。
    if (kind === 'know') {
      const own = new RegExp(`^\\{ask: knows\\(${id}, secret:`)
      for (const other of doc.rules) {
        if (other.who !== id || other.id === `voice_${short}_know`) continue
        if (typeof other.when?.heard !== 'string' || !own.test(other.when.heard)) continue
        if (!other.then?.[0]?.say) continue
        other.then[0].text = line.says
        attached++
      }
    }
  }
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`挂上 ${attached} 句口吻；没有对应规则的：${missing.length ? missing.join('、') : '无'}`)
