// 第五个结局（a3 写的 `ending:the_bargain_cancelled`）需要一个"站在那儿能做的事"。
//
// 引擎里这种动作是**挂在地方的 trait 上的**（石滩的「伸手捧一捧水」就是 `lake_shallow` 这个 trait 的菜单项），
// 所以要做三件事：
//   1. `content/places.json` 给 `loc:lake_steps` 加一个 trait；
//   2. `behaviors/world_props.json` 给这个 trait 写菜单项（带 `shown_when`：不知道规矩的人看不见）；
//   3. 重建 `data/world/`。
//
//   node tools/wire-bargain-steps.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const placesPath = new URL('../content/places.json', import.meta.url)
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const steps = places.places.find(place => place.id === 'loc:lake_steps')
if (!steps) { console.error('没找到 loc:lake_steps'); process.exit(1) }

steps.traits = [...new Set([...(steps.traits ?? []), 'bargain_steps'])]
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n')

const behaviorsPath = new URL('../behaviors/world_props.json', import.meta.url)
const behaviors = JSON.parse(readFileSync(behaviorsPath, 'utf8'))
behaviors.traits.bargain_steps = {
  meaning: '水底下这道石阶，是当年照着规矩修下去的那一道',
  menu: [
    {
      label: '照着规矩做',
      does: 'do_the_bargain',
      // 不知道解约规矩的人，站在这儿只看见一道石阶
      shown_when: { fact: 'knows(player, secret:contract_terms)' },
    },
  ],
}
writeFileSync(behaviorsPath, JSON.stringify(behaviors, null, 2) + '\n')

console.log('loc:lake_steps 有了 bargain_steps 这个 trait，菜单里多一条「照着规矩做」')
