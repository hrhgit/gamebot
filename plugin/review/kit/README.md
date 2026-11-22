# 游戏检查工具

把目录放在游戏的 `checks/kit/`。检查脚本统一从 `checks/kit/index.mjs` 导入。运行需要 Node.js 22。

| 导出 | 参数与返回 |
| --- | --- |
| `openGame(world?)` | 异步打开一份游戏，返回下表中的操作对象。省略路径时使用这套工具所在的游戏。 |
| `actionSpec(path)` | 把菜单选项对象组成的路径变成可保存的选择记录，包含稳定标识、原显示文字和动作对象。 |
| `createCoverage()` | 返回 `add(result)` 和 `report()`。每次添加一个执行结果。报告的 `distinctLines` 是不同反馈行数，`distinctOutcomes` 是各判定点见过的不同分档数之和，`checks` 列出各点的分档。重复结果只计一次。 |

### 操作对象

| 方法 | 参数与返回 |
| --- | --- |
| `start(seed)` | 开局。返回 `{ state, text }`。 |
| `view(state)` | 返回位置、场景、遭遇对象、可见人和物、库存、属性、时间、事实及角色记忆。部分字段直接引用快照（例如 `facts`、`memory`），整个返回对象按只读使用。要改数据做断言，请先 `structuredClone(game.view(state))`。 |
| `choices(state)` | 返回 `{ mode, slot, slotIndex, choices }`。每项有稳定 `id` 和显示 `label`。 |
| `option(state, idOrLabel)` | 取一个可保存的选择记录。名称有歧义时用稳定标识。 |
| `select(state, idOrLabel, options?)` | 按标识或文字执行当前菜单项。返回实际选择记录 `option`、新 `state`、前置 `prefixes`、反馈 `text` 和判定 `rolls`。无法核对整步骰流时标记 `unverifiedDice`。用 `{ want: 'failure', rollAt? }` 指定分档，另可选 `success`、`partial`。 |
| `expand(state, idOrLabel)` | 只展开当前菜单的这一项。点选物入口只会打开子菜单。每个判定分档带 `want`、`probability`、`rollAt` 及试演 `result`，不可达分档没有 `result`。普通动作只返回自然结果。 |
| `execute(state, option, options?)` / `alternatives(state, option)` | 接收 `option()` 或 `actionSpec()` 生成的选择记录，适合一次执行或展开多级菜单路径。 |
| `go(state, place, options?)` / `find(state, target, options?)` | 沿可走路线前进。返回 `{ state, steps, target, next, elapsed, reason, lines, displayed }`。遇到拦路、说话等事件会停下。玩家判定前给出 `next` 选择记录，其他角色的判定随当前步结算。可用 `allowed` 限定地名标识集合、`visibleOnly` 限定眼前人物、`displayed` 传入已显示过描写的地点标识。 |
| `save(state, file)` / `load(file)` | 写入 UTF-8 JSON 快照，或读回并校验后返回状态。 |
| `restore(snapshot)` / `proof(state)` | 校验内存中的快照，或生成用于核对局面的校验值。 |
| `resultRecord(state, result)` | 生成可序列化的反馈、状态变化、下一屏菜单和判定记录。 |
| `replay(state, steps, offset?)` | 每步至少传 `{ option }`。也可传 `resultRecord` 的字段以及执行后 `proof`。重放会核对传入的记录，返回 `{ state, results }`，对不上会指出步数。 |
| `repeatComparable(state, option, recorded)` | 在新局面复作已有记录。找得到原判定时会尝试达到指定分档，返回执行结果。 |
| `tryWorst(state, option)` | 把路径里的每次玩家判定指定为失败或最差可达分档。返回 `{ result, fallbacks }`，其中 `fallbacks` 按判定序号记录掷不出失败的情况。无法核对时返回 `{ reason }`。 |
| `route(from, to, allowed?)` / `sameRoll(a, b)` | 返回地图出口路径或 `null`，以及比较两次判定是否处于同一个动作位置。 |

以下示例可放在游戏根目录运行。

```js
import assert from 'node:assert/strict'
import { openGame } from './checks/kit/index.mjs'

const game = await openGame()
let { state } = game.start(1)
for (let i = 0; i < 16 && !game.view(state).encounter; i++) {
  const trip = game.find(state, '戈姆')
  state = trip.state
  assert.ok(trip.steps.length, trip.reason)
}
assert.equal(game.view(state).encounterTarget?.name, '戈姆')
const failed = game.select(state, '硬闯', { want: 'failure' })
assert.match(failed.text, /桥栏/)
```

在上例已经停在戈姆的遭遇菜单时，可以接着运行下面的代码选物付费。

```js
const pay = game.choices(state).choices.find(item => item.label === '付过桥费')
assert.ok(pay)
const { state: picking } = game.select(state, pay.id)
const coins = game.choices(picking).choices.find(item => item.label.startsWith('铜币'))
assert.ok(coins)
const path = game.actionSpec([pay, coins])
const variant = game.alternatives(state, path).find(row => row.want === 'success' && row.result)
assert.ok(variant)
const paid = game.execute(state, path, { want: variant.want, rollAt: variant.rollAt })
assert.ok(paid.rolls.some(roll => roll.forced && roll.outcome === 'success'))
```

普通人物也可以从开局直接尝试给东西。

```js
const { state: start } = game.start(1)
const child = game.view(start).people.find(person => person.name === '小蒂')
assert.ok(child)
const menu = game.objectMenu(start, child.id)
const give = game.choices(menu.state).choices.find(item => item.label === '给东西')
assert.ok(give)
const { state: pickingGift } = game.select(menu.state, give.id)
const bread = game.choices(pickingGift).choices.find(item => item.label.includes('黑面包'))
assert.ok(bread)
const gifted = game.execute(start, game.actionSpec([...menu.path, give, bread]))
console.log(gifted.text)
```

用 `expand` 展开单项所得的 `rollAt`，只用于从同一个子菜单执行。多级路径的 `rollAt` 取自同一路径的 `alternatives`，可直接传给 `execute`。

引擎改了、这里跟着改。运行 `node checks/kit/selftest.mjs` 能确认它还能用。

## 已知边界

- `testChanges` 和 `arrangeGame` 是测试用接口，作者不要依赖。
