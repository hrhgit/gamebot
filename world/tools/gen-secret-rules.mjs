// 把 a3 写的 `secret_tells`（玩家把某个秘密说破，听的人怎么反应）接进规则。
//
// 触发是 `heard: {tell: knows($who, secret:X)}`——不是“他知道这件事”，是“**他知道我知道**”。
// 条件要求玩家真的知道（`knows(player, secret:X)`）：没打听到就说，那是撒谎，不该按知道来处理。
//
// 这批句子都从“被说破的那一刻”开始，而且**不是所有人都慌**：巴托立刻转成谈生意、
// 格里姆撇清、老鸦反而松了口气。秘密是压力，压力见人。
//
//   node tools/gen-secret-rules.mjs

import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const examples = JSON.parse(readFileSync(new URL('../content/voice_examples.json', import.meta.url), 'utf8'))
const tells = examples.secret_tells ?? {}
const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 说破之后世界要变的地方。情绪别只停在台词上——她要真的让开，门要真的通。
const extras = {
  'secret:kings_sleep|char:queen': {
    extraText: '……（她往旁边让开半步。）门没锁。',
    effects: [{ now: 'queen_lets_you_in(player)' }],
  },
}

let added = 0
let updated = 0
for (const [secret, listeners] of Object.entries(tells)) {
  if (!secret.startsWith('secret:')) continue
  for (const [id, line] of Object.entries(listeners)) {
    if (!id.startsWith('char:') || !line) continue
    const short = id.split(':')[1]
    // 有的人对某个秘密的反应就是“结局本身”（比如告诉总管 = 卖掉真相）。
    // 那种手写规则的条件更少但模式更具体，会先赢；这里就不再生成一条永远轮不到的反应。
    const shadowed = doc.rules.some(item => item.who === id
      && item.when?.heard === `{tell: knows(player, ${secret})}`
      && JSON.stringify(item.then ?? []).includes('ending('))
    if (shadowed) continue

    const rule = {
      id: `secret_${secret.split(':')[1]}_told_to_${short}`,
      meaning: `玩家把这个秘密说给${line.slice(-20)}`,
      who: id,
      when: { heard: `{tell: knows($who, ${secret})}` },
      if: [{ fact: `knows(player, ${secret})` }],
      then: [
        { say: `{ask: knows($who, ${secret})}`, to: '$who', text: `${line}${extras[`${secret}|${id}`]?.extraText ?? ''}` },
        ...(extras[`${secret}|${id}`]?.effects ?? []),
      ],
    }
    const index = doc.rules.findIndex(item => item.id === rule.id)
    if (index >= 0) { doc.rules[index] = rule; updated++ } else { doc.rules.push(rule); added++ }
  }
}

writeJsonAtomic(path, doc)
console.log(`说破秘密：新增 ${added} 条，更新 ${updated} 条，共 ${doc.rules.length} 条规则。`)
