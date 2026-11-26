# 检查

运行环境会定时检查，并把结果写进 `records/checks.md`。成员用 `team_check` 立即跑基础检查和成员检查。有问题时通知你们，全过时不通知。检查不通过不会挡住任何事，只是告诉你们哪里还没达到。

检查分两种：

- 基础检查：由维护者维护世界里的 `checks/base.mjs`。运行环境优先跑这一份，并用种子版补查缺项。维护者可以加严检查。
- 你们加的检查：这个目录里除了 `base.mjs` 以外的每个 `.mjs` 文件。运行环境会在工作目录里用 `node` 一个一个跑：退出码是 0 算通过，打印出来的内容原样写进结果。检查什么、怎么写由你们定，可以一边做一边加。

```
node checks/base.mjs              在支持子进程管道的环境跑基础检查
node checks/base.mjs --json       同上，打印 JSON
```

## 基础检查怎么看游戏：api.mjs

基础检查通过工作目录根上的 `api.mjs` 观察游戏。引擎和世界数据怎么放、用什么格式，由你们决定。以下文件也有固定的位置和格式要求。

- `grammar/parse.mjs` 须能用 `node grammar/parse.mjs --examples` 运行，示例全部通过时退出码为 0。
- `checks/kit/selftest.mjs` 须能用 `node checks/kit/selftest.mjs` 运行，检查通过时退出码为 0。
- `story/consequences.json` 必须是数组，可以是 `[]`。每项有非空字符串 `fact`、`about` 和 `check`，其中 `check` 是相对工作目录的路径，须指向 `checks/` 下面实际存在的文件。

`node api.mjs` 启动后，从标准输入一行读一个 JSON 请求，往标准输出写一行 JSON 回答。另导出 `createApi()`，每次返回独立的 `respond(request)` 函数，也可返回含该方法的对象。检查工具在同一进程发送同样的请求。导入时不要读标准输入。调试信息写到标准错误。出错时回答 `{"error":"原因"}`。

每次请求默认最多等 10 秒，整轮基础检查最多 120 秒。单行回答从行首到 `\n` 前最多 524,288 个 UTF-16 代码单元（JavaScript 字符串长度）。超时或超出单行上限会记录检查问题。

一局游戏的每个时刻是一个“状态”，用一个字符串编号指代，编号由 `api.mjs` 自己发。在一个状态上做了选择，得到一个新的状态，原来的状态还在、还能接着用：检查要从同一个状态出发试好几种选择。

### 公开请求

成功的 `new`、`choices`、`choose` 回答都带 `"position":{"stage":{"id":"river","name":"过河"},"ending":null}`。到了结局，把 `ending` 换成 `{"id":"crossed","name":"抵达对岸"}`。`id` 稳定，`name` 给人看，两者都填写非空字符串。同一状态的标识保持一致。位置用于覆盖统计，结局编号还用来区分分叉。中途开局按[登记路线](../records/starts/README.md)重放。

**开一局**

```
{"op": "new", "seed": 1}
→ {"state":"s0","position":{"stage":{"id":"opening","name":"村口"},"ending":null}}
```

同样的 `seed` 开出来的局完全一样。

**现在能选什么**

```
{"op": "choices", "state": "s0"}
→ {"mode":"walk","choices":[{"id":"go:loc:well","label":"去井台","kind":"go"}],"position":{"stage":{"id":"opening","name":"村口"},"ending":null}}
```

`mode` 是玩家现在在做什么：

| mode | 玩家在做什么 | choices 里是什么 |
|---|---|---|
| `walk` | 没开菜单 | 去处（`kind: go`）：这个区里没被挡住的地方、看得到的人和东西，以及通往别的区的路；已经在跟前的人或东西，打开它的菜单（`kind: open`） |
| `menu` | 菜单开着 | 这一级菜单的选项（`kind: pick`），最后是取消（`kind: cancel`） |

对人说的话也是菜单里的选项，没有单独的说话状态。

`id` 只要在这个状态上不重复就行，`label` 是给玩家看的中文。

开局可附 `text` 和 `voices`，显示开场叙述和主动开口。

**选一项**

```
{"op": "choose", "state": "s0", "choice": "go:loc:well"}
→ {"state":"s1","step":true,"text":"你到了井台。","changes":["at(player, loc:well)"],"position":{"stage":{"id":"opening","name":"村口"},"ending":null}}
```

- `step`：这次选择让世界的时间走了没有。
- `text`：这次选择之后给玩家看的文字。
- `changes`：这次选择让世界变了什么，一项一条：事实的增减、数值的变化、谁记住了什么、玩家知道了什么。写法由你们定，但同样的变化要写成同样的字符串。时间过去本身不算；什么都没变就是 `[]`。只展开下一级菜单、还没做成事的选择也是 `[]`。
- 打开、展开或取消菜单只改变屏幕，回答应为 `step: false` 和 `changes: []`。取消回到上一级，在第一级取消回到走动。
- 玩家开口时填 `said`（沟通语法）和 `replies`（角色跟着说的话，无回复填 `[]`），可附中文 `saidText`。角色主动开口填独立的 `voices`，走动或等待时也能出现。这两个台词数组都用 `{"by":"char:ferryman","name":"船夫","sentence":"{tell: at(char:smith, place:forge)}","text":"铁匠在炉房。"}`。可省略 `name` 或 `text`，共用工具分别用 `by` 或 `sentence` 显示。说话人名称填玩家已经知道的称呼。台词放在专用字段里，叙述放 `text`。

**可选能力：指定这一次判定的结果**

有判定并支持指定结果的选项，在 `choices` 对应项里加 `outcomes`。每项有唯一的非空字符串 `id` 和中文 `label`。列表只列这个状态下实际可指定的结果，按引擎希望显示的顺序排列。走路（`go`）和做成事情的菜单选项（`pick`）可以声明，打开、展开和取消菜单时省略。

~~~json
{"id":"cross","label":"跳过沟渠","kind":"pick","outcomes":[{"id":"short","label":"掉进沟里"},{"id":"clear","label":"跳到对岸"}]}
{"op":"choose","state":"s1","choice":"cross","outcome":"short"}
{"state":"s2","step":true,"text":"你掉进了沟里。","changes":["鞋湿了"],"outcome":"short","position":{"stage":{"id":"river","name":"过河"},"ending":null}}
~~~

省略请求的 `outcome` 时照常判定。声明了 `outcomes` 的选项，无论自然判定还是指定，都在成功回答的 `outcome` 中返回实际结果的 `id`。没有声明的选项省略这个回答字段。指定结果时，随机数的消耗与自然判定相同。只替换这次结果，其他后果正常结算，原状态仍可重用。

没有声明却收到 `outcome`，回答 `{"error":"这个选项不支持指定结果","code":"outcome_unsupported"}`。有声明但指定值不在列表里（包括类型不对），回答 `{"error":"没有这个判定结果","code":"unknown_outcome"}`。错误回答省略 `state`，原状态仍可重用。`error` 的文字可自定，`code` 固定。

**有哪些规则**

```
{"op": "rules"}
→ {"rules": [{"id": "ferryman_gives_oar_when_paid", "problems": []}, ...]}
```

列出引擎现在用的全部规则。`problems` 写这条规则有什么不对（没有就是 `[]`）。规则的写法由你们定，这里只要编号和问题。

**地图**

```
{"op": "map"}
→ {"start": "loc:a",
   "places": [{"id": "loc:a", "name": "南头", "area": "对岸"}, {"id": "loc:b", "name": "东门", "area": "银冠城"}],
   "ways": [{"from": "loc:a", "to": "loc:b", "dir": "east", "how": "walk", "length": 1}]}
```

- `start` 是开局地方的编号，要在 `places` 里。
- `places` 列出地图上所有地方。每个地方有自己的编号 `id`、中文名 `name`，以及它在哪个区 `area`。
- `ways` 列出区和区之间所有的路，眼下不通的也列，比如要钥匙才能过的门。`from` 和 `to` 是两头的地方编号，`dir` 是从起点往哪边走。东南西北用 `east`、`south`、`west`、`north`，上下、进出等用别的词。`how` 为 `walk` 表示走过去，为 `action` 表示靠动作过去，比如涉水、坐船或被赶走。同一个区里的地方不用列路：区内是连着的。
- `length` 是大致多远，可以省略，省略算 1。远路写大一点。路故意不按方位走时可以写 `"bend": true`，比如走进去会迷路的林子。

## 基础检查查什么

1. **出口**：`api.mjs` 在，开一局、看选项、做选择和列规则都按上面的格式回答，不超时。地图的回答由第 7 项看。
2. **沟通语法**：`node grammar/parse.mjs --examples` 全部通过。
3. **能重放**：同样的 `seed`、同样的一串选择，两局得到的文字、角色的话、`changes` 和每一步的选项完全一样。
4. **选项有后果**：从开局出发，打开碰得到的菜单。一个入口下面有子菜单时，收集各条分支做成一件事时的后果。有任何分支的 `changes` 非空，这个入口就有后果。一个菜单里没有任何后果的选项最多只能有一项（寒暄之类收成的那一项“闲聊”）。
5. **选项之间后果不同**：同一菜单里的两个入口，只有各自所有分支的结果集合相同，才可能重复。每个结果按 `changes` 和角色的回答比较。发现相同时换两个种子重走，能重走且结果仍相同才报重复。
6. **规则**：列出来的规则没有问题。结果里也会写现在有多少条规则。
7. **地图**：检查回答的格式、每个地方有没有所属区、每条路的两头是否都在地图上。走路、方向是东南西北、没写 `bend: true` 的路，来回都有时方向要相反，南北和东西排出的先后也各自不能绕回原地。单向本身不算错，不查路的长度和能不能走到。
8. **检查工具**：运行 `node checks/kit/selftest.mjs`。文件要存在，命令要退出 0；有问题时看它的输出。
9. **有影响的选择**：`story/consequences.json` 在，是一个数组，每一项有 `fact`、`about` 和 `check`，`check` 指的文件在。
10. **指定判定结果**：随菜单探索抽查。核对结果声明、自然回答、各档指定能重做、非法指定被拒绝，以及试演后还能从原状态自然判定。没有结果声明的世界也可以通过。
11. **公开位置标识**：抽查开局、选项和选择回答中的 `position`。
12. **登记起点可重放**：逐条从种子重放 `records/starts/*.json`。缺失选项或指定结果时列出断点和当时选项。

第 4 项优先用内容清单查可同屏的选项。出现条件、名字、实际后果和指定判定优先从登记起点抽查，再走普通开局。报告写明覆盖与未试范围。预算和抽样边界只记覆盖。

## 共用检查工具 `checks/kit/`

种子自带 [checks/kit/](kit/README.md)。成员脚本直接导入根目录的公开 API，审读者和基础检查用同一套路线函数。可以往里加函数，改完跑 `node checks/kit/selftest.mjs`。

## 内容清单

`{"op":"content"}` 返回 `{version:1, menus, rules, events, names, characters, blocks, initial}`。各项都是数组。条件和状态后果沿用 [共同写法](../content/README.md)。

主线块可在 `blocks` 写 `"main":true`，段落和结局也可在 `records/story.json` 填 `block` 或 `blocks` 指向正文。公开清单另有独立定义时，可在 `main` 原样交出段落、阶段和结局的全文。

- `menus` 每项写 `id,file,owner,options`，选项用行为写法。子菜单的 `menu` 给该栏编号。单个选项可覆盖 `file,owner`。若选项通过别人的规则产生后果，用 `triggers:[规则编号]` 指向那些规则。
- `rules` 每项写 `id,file,owner,who,if,then`。对话和行为触发器照常由引擎处理；`then` 可同时包含反应与状态后果。例如 `[{ "say": "{tell: bell_rang()}" }, { "do": "char:guard: look(on=item:bell)", "changes": [{ "now": "saw_bell" }] }]`。间接产生的状态变化填进反应的 `changes`。见[样板](../records/examples/sample/)。
- `events` 和规则同样写 `id,file,owner,if,then`。定时事件另写 `character` 和游戏时间 `at`（非负数）。`characters` 原样导出 `records/story.json` 的 characters 数组。
- `names` 每项写 `{id,label}`，列出事前需要玩家知道的名字；同一个编号在选项的 `names` 数组里也能显式引用。会暴露名字的别称也要检查，可为别称另登记编号。
- 如果导航、库存等共用逻辑读取了内容，另用 `readers:[{id,file,owner,reads}]` 列出实际读取的键。别把单纯写入、累加或事件自己的防重复条件当成后续。
- `choices` 的菜单回答附 `audit:{menu,view,custom}`。其中 `menu` 是清单编号，`view` 按 `content/model.mjs` 的状态字段交出测试条件所需的值（`facts,numbers,holders,places,knownNames,knownThings,memory`），`custom` 是该局面下函数条件的布尔结果表。试玩者看到的仍是公开菜单和游戏反馈。
- `shown_when` 控制显示。`needs` 不满足时显示 `disabled:true` 和非空的 `reason`，公开接口拒绝执行该项。

基础检查第 13 项核对读写并列出未声明读取的函数。写了却没找到读取的记号按负责人列清单，本身不算失败；仅写这类记号的选项算无后果。第 14 项抽查条件和陌生名字，第 15 项核对主要人物的定时事件是否接到了其余内容上。

- `blocks` 每项有 `id,kind`，对应大纲编号和类型。菜单、选项、规则和定时事件用 `block` 标明归哪一块。支线块另写 `closures:[{id,fact}]`；走到收场的选择写入对应事实。验收也会读结束局面的 `audit.view.facts`，走动局面须能交出验收所需的值。
- `initial` 列出真实存在的初始值、引擎内置的保证来源（如世界按时间提供的数值）。正向读取缺少来源时列出来，只有已提交的块算失败。队伍自动维护 `records/branch-blocks.json`。第 16 项核对内容与大纲。

支线选择用 `choose.audit.changes` 返回由本项选择实际造成的状态变化。定时推进单列在公开反馈里，别把它算作收场动作的直接后果。收场后的 `choices.audit.view.facts` 写出当时事实。

`choose.audit.contentIds` 可列本次确实触发的规则和事件编号，供审读引用。

## 检查之外

检查只能看到一部分。设计上要的比检查多：

- 检查只能数后果一样不一样，看不出后果有没有分量。每个选项都应当是玩家值得想一想的一件事。
- 同一个局面下的几个选项，不能有一个处处不如别的；来硬的也要有它的好处和后续。
- 选项要有来由：条件和玩家已知的名字由基础检查抽查，也可为关键菜单加自己的检查。
- 同一句话，对不同的人说、在不同的时候说、之前发生过不同的事，回答也应当可以不同。
