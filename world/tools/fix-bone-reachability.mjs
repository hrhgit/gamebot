// a2 找到的两个问题：
//
//   1. **`pull_the_bone` 能把女巫锅里那根抽回来**——它只检查"你手上没有"，不检查"骨头还在泥里"；
//   2. **第五个结局在同一局里走不到**：教"解约规矩"的路（给女巫骨头）会把骨头收走，
//      而结局要求 `holder(human_bone, player)`——两个条件互斥。
//
// 修法照 a2 的建议（1 + 2）：
//   · **结局收任何一根骨头**（人骨 / 那根骨头 / 骨哨）——"你拿什么去换，它就收什么"；
//   · **`pull_the_bone` 加条件**：骨头不在泥里了，就不该还能抽出来。
//
// 引擎的 trait 菜单只能调**不带参数的动作**，所以"任何一根骨头"写成了三个动作、
// 三个菜单项——每个只在玩家手里有那一根的时候出现（同一时刻只会出现一个，菜单里不会重复）。
//
//   node tools/fix-bone-reachability.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../behaviors/world_props.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

// 1) 抽骨头：只在"它还在泥里"的时候能抽
const pull = doc.actions.pull_the_bone
if (pull) {
  pull.shown_when = {
    all: [
      { fact: 'not holder(item:human_bone, player)' },
      { fact: 'at(item:human_bone, loc:barrow_below)' },
    ],
  }
  pull.meaning = '伸手把泥里的那截骨头抽出来（**它还在泥里的时候**）'
}

// 2) 仪式：任何一根骨头都行
const bones = [
  { key: 'human', item: 'item:human_bone', label: '人骨' },
  { key: 'plain', item: 'item:bone', label: '骨头' },
  { key: 'whistle', item: 'item:bone_whistle', label: '骨哨' },
]

const showText = '你把手里那根骨头放在水底下第一级石阶上，照着女巫说的念了一遍。（水没有动。）你念完最后一个字，才发现自己一直在等一个回应——而没有回应就是回应。'

for (const bone of bones) {
  doc.actions[`do_the_bargain_${bone.key}`] = {
    meaning: `照着女巫说的规矩做——把${bone.label}放在水下石阶上`,
    needs: [
      { fact: 'at(player, loc:lake_steps)' },
      { fact: `holder(${bone.item}, player)` },
    ],
    changes: [
      { now: 'ending(story:main, ending:the_bargain_cancelled)' },
      { set: 'holder', of: bone.item, to: null },
      { set: 'at', of: bone.item, to: 'loc:lake_steps' },
    ],
    event: `$actor: do_the_bargain_${bone.key}()`,
    show: showText,
  }
}

// 旧的单一动作删掉（它只认人骨，而且少了"任何一根"这层）
delete doc.actions.do_the_bargain

doc.traits.bargain_steps = {
  meaning: '水底下这道石阶，是当年照着规矩修下去的那一道',
  menu: bones.map(bone => ({
    label: '照着规矩做',
    does: `do_the_bargain_${bone.key}`,
    shown_when: { fact: `holder(${bone.item}, player)` },
  })),
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log('抽骨头加了条件；仪式收任何一根骨头（人骨 / 骨头 / 骨哨）')
