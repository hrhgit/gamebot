# 游戏检查工具

这是一组接上引擎的函数：开局、看局面、做选择、赶路、展开一个动作的各种掷骰结果、保存和重做一段走法。写检查、试玩、核对修改都用它，不用各自去读引擎的数据。

放在游戏的 `checks/kit/`，从 `checks/kit/index.mjs` 导入，需要 Node.js 22。

几个词：

- **选择记录**：一个选项或一串选项（例如“付过桥费 → 铜币”）存成的对象，可以保存下来、换一个局面再执行。由 `option()` 或 `actionSpec()` 生成。
- **稳定标识**：选项的 `id`，同一个局面上每次都一样。文字可能重名，拿不准时用它。
- **分档**：一次掷骰的结果，`success`（成功）、`partial`（勉强）、`failure`（失败）。
- **rollAt**：一个动作里有几次掷骰时，指的是第几次，和分档一起用来指定“让这一次失败”。

## 常用

| 导出或方法 | 参数与返回 |
| --- | --- |
| `openGame(world?)` | 异步打开一份游戏，返回带下面这些方法的对象。省略路径时打开这套工具所在的游戏。 |
| `start(seed)` | 开局。返回 `{ state, text }`。 |
| `view(state)` | 返回位置、场景、遭遇对象、可见的人和东西、库存、属性、时间、事实和角色记忆。返回值按只读用；要改了再断言，先 `structuredClone(game.view(state))`。 |
| `choices(state)` | 返回 `{ mode, slot, slotIndex, choices }`。每项有稳定 `id` 和显示 `label`。 |
| `select(state, idOrLabel, options?)` | 按标识或文字执行当前菜单的一项。返回选择记录 `option`、新 `state`、前置 `prefixes`、反馈 `text` 和判定 `rolls`。`{ want: 'failure', rollAt? }` 指定分档。无法核对整步骰流时标 `unverifiedDice`。 |
| `objectMenu(state, id)` | 打开某个人或某样东西（包括自己身上的）的菜单。返回 `{ state, path }`，`path` 是打开它经过的选项，可以接在 `actionSpec` 前面。打不开时报错。 |
| `go(state, place, options?)` / `find(state, target, options?)` | 赶路到一个地方，或去找一个人、一样东西。遇到拦路、说话等事件会停下。返回 `{ state, steps, target, next, elapsed, reason, lines, displayed }`；停在玩家判定前时 `next` 是那一步的选择记录。可用 `allowed` 限定地方、`visibleOnly` 只找眼前的人。 |
| `save(state, file)` / `load(file)` | 把局面写成 UTF-8 JSON，或读回并校验。 |
| `createCoverage()` | 返回 `add(result)` 和 `report()`，统计见过多少不同的反馈（`distinctLines`）和不同的分档（`distinctOutcomes`），重复的只算一次。 |

## 进阶

| 导出或方法 | 参数与返回 |
| --- | --- |
| `option(state, idOrLabel)` | 取当前菜单一项的选择记录，不执行。 |
| `actionSpec(path)` | 把一串菜单选项变成选择记录。 |
| `execute(state, option, options?)` / `alternatives(state, option)` | 执行一条选择记录；或列出它每种分档的结果（带 `want`、`probability`、`rollAt` 和试演的 `result`，掷不出的分档没有 `result`）。多级菜单用这两个。 |
| `expand(state, idOrLabel)` | 只展开当前菜单的一项，同 `alternatives`。打开东西的选项只会打开子菜单。 |
| `tryWorst(state, option)` | 把每次玩家判定都定成失败或掷得出的最差分档。返回 `{ result, fallbacks }`，`fallbacks` 记下掷不出失败的那几次；无法核对时返回 `{ reason }`。 |
| `resultRecord(state, result)` | 把一次执行的反馈、状态变化、下一屏菜单和判定写成可保存的记录。 |
| `replay(state, steps, offset?)` | 按记录一步步重做（每步至少有 `{ option }`），核对传入的记录，对不上会指出第几步。返回 `{ state, results }`。 |
| `repeatComparable(state, option, recorded)` | 在另一个局面上重做一条已有记录，尽量掷出记录里的分档。 |
| `restore(snapshot)` / `proof(state)` | 校验内存里的快照；或算出局面的校验值，用来判断两个局面是不是同一个。 |
| `route(from, to, allowed?)` / `sameRoll(a, b)` | 地图上两地之间的出口路径（走不到时为 `null`）；判断两次判定是不是同一个动作里的同一次掷骰。 |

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

引擎改了，这里跟着改，改完运行 `node checks/kit/selftest.mjs` 确认还能用。

## 已知边界

- `testChanges` 和 `arrangeGame` 是测试用接口，作者不要依赖。
