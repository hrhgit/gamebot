// 量一下说话菜单算一次要多久（a2 说它占了整局 60% 的 CPU，说话模式一次 2.9ms）。
//
//   node tools/bench-talk.mjs [次数]
import { createGame } from '../engine/game.mjs'

const game = await createGame()
const id = game.newGame(1)
const state = game.get(id)
// 用引擎自己的 viewOf，保证量到的和真跑一致
const listener = 'char:ferryman'
const view = game.viewOf(state, listener)

const { talkChoices } = await import('../grammar/talk.mjs')
const grammar = game.world.grammar
const rounds = Number(process.argv[2] ?? 200)

const drafts = [[], ['t:ask'], ['t:ask', 'p:ask.where'], ['t:ask', 'p:ask.where', 'w0:char:smith'], ['t:ask', 'p:ask.where', 'w0:char:smith', 'w1:loc:forge']]

for (const draft of drafts) {
  const start = performance.now()
  for (let i = 0; i < rounds; i++) talkChoices({ grammar, view, listener, draft })
  const each = (performance.now() - start) / rounds
  console.log(`空 ${draft.length}：${each.toFixed(3)} ms/次（${rounds} 次）`)
}
