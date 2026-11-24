// 从 LIGHT 的对话里捞「跟我刚写的处境相近」的段落，用来对照人物说话是否像真人。
//
//   node tools/b2-light-look.mjs deserter        # 逃兵 / 逃走 / 兵役
//   node tools/b2-light-look.mjs witness         # 见证 / 我看见 / 剩下我一个人
//   node tools/b2-light-look.mjs guard           # 守卫 / 队长 / 命令 / 本子
//   node tools/b2-light-look.mjs name            # 刻着的名字 / 读得出名字的东西
//   node tools/b2-light-look.mjs ask-identity    # 「你是……吗」被反问
//
// 只打印命中的那几轮（带人物 persona 和地点），一次最多 6 段。
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const THEMES = {
  deserter: /desert|ran away|run away|fled|i left the army|coward|fight in the war|i was a soldier|war was over/i,
  witness: /i saw (it|them|him|her) (die|dying)|only one left|everyone else (is|was) dead|i watched them|i didn'?t look/i,
  guard: /orders|my captain|guard|report|record|not my business|it'?s done|closed case|i won'?t send/i,
  name: /carved|engraved|name on|scratched into|written on|the name says/i,
  'ask-identity': /are you (a|an|the) |you'?re (a|an|the) |what are you|who are you/i,
  hide: /hiding|i hid|in the woods|the forest for|for years|nobody knows i|don'?t tell anyone/i,
  return: /come back with me|come with me|go back to|turn yourself in|they'?ll hang|you should go home/i,
  dead: /he'?s dead|she'?s dead|they'?re all dead|the dead|buried|grave|i buried/i,
}

const theme = process.argv[2] ?? 'deserter'
const pattern = THEMES[theme]
if (!pattern) { console.error('可选：' + Object.keys(THEMES).join(' / ')); process.exit(2) }

const max = Number(process.argv[3] ?? 6)
let shown = 0
const lines = createInterface({ input: createReadStream('data/light/dialogues.jsonl', 'utf8'), crlfDelay: Infinity })

for await (const raw of lines) {
  if (shown >= max) break
  let entry
  try { entry = JSON.parse(raw) } catch { continue }
  const hits = (entry.turns ?? []).filter(turn => pattern.test(String(turn.speech ?? '')))
  if (hits.length < 2) continue
  shown++
  console.log(`\n=== ${shown}. ${entry.setting?.name ?? '?'}（${entry.setting?.category ?? ''}）`)
  for (const who of entry.characters ?? []) {
    console.log(`  ${who.name}：${String(who.persona ?? '').replace(/\s+/g, ' ').slice(0, 220)}`)
  }
  for (const turn of entry.turns) {
    const tag = hits.includes(turn) ? '★' : ' '
    console.log(`${tag} ${turn.actor}: ${String(turn.speech ?? '').replace(/\s+/g, ' ')}${turn.emote ? '  [' + turn.emote + ']' : ''}`)
  }
}
if (!shown) console.log('没有找到。')
