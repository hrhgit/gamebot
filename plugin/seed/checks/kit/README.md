# 共用检查工具

把下面放在 `checks/ferry.mjs`，在世界目录运行 `node checks/ferry.mjs`。编号用 `position.menu.choices` 里的公开编号。

```js
import { openGame, openPosition, choose, walk, expand, openRegistered, saveRoute, replayRoute } from './kit/index.mjs'

const api = await openGame()
const opening = await openPosition(api, 1)
console.log(opening.menu.choices)

const start = await openRegistered(api, 'ferry')
const option = start.position.menu.choices.find(row => row.id === 'ask')
console.log((await expand(api, start.position, option)).map(row => row.position.record))
const next = await choose(api, start.position, option)
console.log(next.menu.choices)
const run = await walk(api, start.position, ['ask', 'board'])
await saveRoute('ferry-route.json', 1, [...start.actions, ...run.actions])
console.log((await replayRoute(api, 'ferry-route.json')).position.menu.position)
```

指定判定可用 `choose(api, position, option, 'success')`，或在 `walk` 里写 `{choice:'cross', outcome:'success'}`。展开从同一局面试自然结果和各指定档。保存的是选择路线。可往 kit 里加函数，改完用 `node checks/kit/selftest.mjs` 验证。

一次展开支线时，用同一套机器探索：

```js
import { branchMaterial, buildSituationGraph } from './kit/index.mjs'

const content = await api.content()
const scope = branchMaterial(content, 'branch:ferry')
const closures = content.blocks.find(row => row.id === 'branch:ferry').closures
const graph = await buildSituationGraph(api, start.position, { seed: 1, prefix: start.actions, content, scope, closures })
console.log(graph.issues, graph.omitted)
```

## 批量命令

把 JSON 作为一个参数。默认世界是当前目录，也可加 `--world <目录>`。加 `--json` 得到结构化数据。每次命令从种子或登记起点独立运行。

```powershell
node checks/kit/cli.mjs walk '{"startId":"ferry","actions":["ask","board"]}'
node checks/kit/cli.mjs expand '{"seed":1,"actions":["open"],"depth":2,"limit":40}'
node checks/kit/cli.mjs find '{"startId":"ferry","ending":"crossed","limit":3}'
node checks/kit/cli.mjs compare '{"startId":"ferry","choices":["ask","leave"]}'
node checks/kit/cli.mjs refs '{"key":"asked"}'
node checks/kit/cli.mjs material '{"block":"branch:ferry"}'
node checks/kit/cli.mjs export '{"startId":"ferry","actions":["ask","board"],"id":"ferry-proof","author":"a1","name":"渡口","why":"核实收场","expect":"抵达对岸","file":"ferry-proof.json"}'
```

行动也可以写成 `{"choice":"roll","outcome":"success"}`。找路目标还可用 `choice` 或 `conditions`，选项须在重放末屏可执行。展开与找路可用 `block` 指定范围。比较两条路线用 `routes` 数组。没有可重放见证时写“未证实”。比较里的引用来自内容声明，是否能在该路线后看到仍需核实。
