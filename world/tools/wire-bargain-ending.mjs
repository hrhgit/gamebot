// a3 的第五个结局：`ending:the_bargain_cancelled`（你自己解了）。
// 它写在 `content/story.json` 的 `endings` 里，而引擎要的三处在这里：
//
//   1. `story/base.json` 的阶段 `ring.next_when` —— 不写进去，阶段不会往前走；
//   2. `story/base.json` 里那个 `arrive_text`（键是结局名的对象）—— 走到时读到的那一句；
//   3. 一个**能做出来的动作**（见 tools/add-bargain-ending-action.mjs）。
//
//   node tools/wire-bargain-ending.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const storyPath = new URL('../story/base.json', import.meta.url)
const story = JSON.parse(readFileSync(storyPath, 'utf8'))
const design = JSON.parse(readFileSync(new URL('../content/story.json', import.meta.url), 'utf8'))
const ending = (design.endings ?? []).find(item => item.id === 'ending:the_bargain_cancelled')
if (!ending) { console.error('content/story.json 里没有这个结局'); process.exit(1) }

let changed = 0

// 1. 阶段推进
const ring = story.stages.find(stage => stage.id === 'ring')
if (ring && Array.isArray(ring.next_when)) {
  const spelled = 'ending(story:main, ending:the_bargain_cancelled)'
  if (!ring.next_when.some(item => item.fact === spelled)) {
    ring.next_when.push({ fact: spelled, meaning: '玩家自己照着规矩解了约' })
    changed++
  }
}

// 2. 到达结局时读到的那一句（找那个“键是结局名的对象”，不是字符串）
const carrier = story.stages.find(stage =>
  stage.arrive_text &&
  typeof stage.arrive_text === 'object' &&
  !Array.isArray(stage.arrive_text) &&
  'king_wakes' in stage.arrive_text)
if (!carrier) { console.error('没找到那组 arrive_text'); process.exit(1) }
if (!carrier.arrive_text.the_bargain_cancelled) {
  carrier.arrive_text.the_bargain_cancelled = ending.last_line
  changed++
}

writeFileSync(storyPath, JSON.stringify(story, null, 2) + '\n')
console.log(changed ? `story/base.json：接上了 ${changed} 处（阶段推进 + 那一句）` : '已经接过了')
