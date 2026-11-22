// a3 的第五个结局：`ending:the_bargain_cancelled`（你自己解了）。
//
// `story/base.json` 那两处已经接好（阶段推进 + 那一句），差的是**一个能做出来的动作**：
// **静湖·水下石阶，「照着规矩做」**——不掷骰。
//
// a3 的原话：**"不掷骰——你已经付过代价。"**
//   而我把代价落到实处：**那根骨头留在石阶上**（他的 `after` 里写着"石阶上多了一样东西"）。
//
//   node tools/add-bargain-ending-action.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../behaviors/world_props.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const action = {
  meaning: '知道了解约的规矩，手里又有一根人骨：在静湖水下石阶照着做——**不掷骰，因为代价已经付过了**',
  needs: [
    { fact: 'at(player, loc:lake_steps)' },
    { fact: 'holder(item:human_bone, player)' },
  ],
  // 不知道规矩的人，站在这儿只会看见水底下有一道石阶
  shown_when: { fact: 'knows(player, secret:contract_terms)' },
  changes: [
    { now: 'ending(story:main, ending:the_bargain_cancelled)' },
    { now: 'not holder(item:human_bone, player)' },
    { now: 'at(item:human_bone, loc:lake_steps)' },
  ],
  event: '$actor: do_the_bargain()',
  show: '你把那根骨头放在水底下第一级石阶上，照着女巫说的念了一遍。（水没有动。）你念完最后一个字，才发现自己一直在等一个回应——而没有回应就是回应。',
}

doc.actions.do_the_bargain = action
writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log('静湖·水下石阶：「照着规矩做」加好了（不掷骰，直接走到结局）')
