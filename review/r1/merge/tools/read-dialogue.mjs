// 把一局里“别人对你说的话”收集起来，按人分组、去掉重复，打成一张可读的清单。
//
// 不是检查：**是让人读一遍的**。今天最好的几个发现（面包说硬币、给钱涨魅力、
// 神父三档像打卡）全是读出来的，不是查出来的——而“读”需要先有个地方能读。
//
//   node tools/read-dialogue.mjs [步数] [种子]
import { createGame } from '../engine/game.mjs'

const steps = Number(process.argv[2] ?? 1200)
const seed = Number(process.argv[3] ?? 5)
const game = await createGame()
const world = game.world

let id = game.newGame(seed)
let rng = seed * 7919
const roll = n => { rng = (rng * 1103515245 + 12345) % 2147483648; return rng % n }

const lines = new Map() // 说话人 → Set(句子)
const narrations = new Set()

const note = text => {
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const match = /^([^：]{1,12})：「(.+)」$/.exec(line)
    if (match) {
      const [, who, said] = match
      // 玩家的句子不进清单（那是玩家选的，不是别人对你说的）
      if (/^(你|你跟|你问|你请|你说|你告诉|你向|你对着)/.test(who)) continue
      if (!lines.has(who)) lines.set(who, new Set())
      lines.get(who).add(said)
      continue
    }
    if (!/^你/.test(line) && line.length > 6) narrations.add(line)
  }
}

for (let i = 0; i < steps; i++) {
  const answer = game.handle({ op: 'choices', state: id })
  if (!answer?.choices?.length) break
  const pool = answer.choices.filter(choice => !String(choice.id).startsWith('cancel'))
  const list = pool.length ? pool : answer.choices
  const choice = list[roll(list.length)]
  if (!choice) break
  const next = game.handle({ op: 'choose', state: id, choice: choice.id })
  if (!next || next.error) break
  note(next.text)
  id = next.state
}

let total = 0
console.log(`这一局走了 ${steps} 步（种子 ${seed}），听见 ${lines.size} 个人说话。\n`)
for (const [who, said] of [...lines].sort((a, b) => b[1].size - a[1].size)) {
  console.log(`· ${who}（${said.size} 句）`)
  for (const line of said) { total++; console.log(`  ${line}`) }
}
console.log(`\n一共 ${total} 句不同的台词；世界里的旁白 ${narrations.size} 条。`)
console.log('（这只是给人读的清单，不是检查。）')
