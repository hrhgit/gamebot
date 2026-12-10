# 条件和后果

行为的 `shown_when`、`needs`、`changes` 和规则的 `if`、`then` 用同一套词。固定的是写法，事实叫什么、谁怎么反应、菜单里有什么由你们定。`model.mjs` 提供 `testCondition(条件, 状态, 函数表)`、`applyEffects(后果数组, 状态)` 和 `contentAccess(内容)`。可以照它的状态形状存，也可以在引擎里适配。

| 条件 | 写法 |
| --- | --- |
| 有东西 | `{"has":"item:key","of":"player"}` |
| 知道名字或一件事 | `{"knows":"char:guard","kind":"name"}` 或 `{"knows":"notice","kind":"thing"}` |
| 事实成立 | `{"fact":"gate_open"}` |
| 比数 | `{"compare":"trust","of":"char:guard","op":">=","to":2}`。支持 `< <= > >= = !=` |
| 在场 | `{"present":"char:guard","at":"loc:gate"}`。省略 `at` 就看玩家所在处 |
| 有记忆 | `{"remembers":"player: give(to=char:guard, thing=item:key)","of":"char:guard"}`。可用 `by` 限定说话者 |
| 与、或、非 | `{"and":[条件,...]}`、`{"or":[条件,...]}`、`{"not":条件}`。裸数组也是与 |
| 函数条件 | `{"custom":"can_ferry","reads":["fact:gate_open","holder:item:key"]}`。函数放在引擎里；确实什么都不读才写 `[]` |

| 后果 | 写法 |
| --- | --- |
| 事实成立或取消 | `{"now":"gate_open"}`、`{"now":"not gate_open"}` |
| 加减或设数 | `{"add":"trust","of":"char:guard","by":-1}`、`{"set":"trust","of":"char:guard","to":2}` |
| 给东西、移动 | `{"give":"item:key","to":"player"}`、`{"move":"char:guard","to":"loc:gate"}`。给东西的 `to:null` 表示移除归属 |
| 让玩家知道 | `{"learn":"char:guard","kind":"name"}` 或 `{"learn":"notice","kind":"thing"}` |
| 主线、结局 | `{"stage":"river"}`、`{"ending":"safe"}` |

```json
{"id":"return_key","label":"还钥匙","shown_when":{"has":"item:key"},
 "changes":[{"give":"item:key","to":"char:guard"},{"now":"key_returned"}]}
```

`of` 默认是 `player`。有判定时用 `check:{attribute,difficulty}` 和 `outcomes:{结果编号:{label,changes}}`；展开子菜单时用 `menu` 写子菜单编号，`options` 写选项数组。知识限制用 `shown_when`，属性或交情不够用 `needs` 并说明差什么。

菜单内展开子菜单的选项可以用自己的 `shown_when` 控制入口。[引擎筛选菜单选项时读取这个条件](../engine/simulation.mjs#L99-L107)。若子菜单只收纳一次性子项，在共同的权限、时辰条件之外，对各子项「当前可见且尚未完成」的条件取 `or`。实走到只剩一项，再做完这一项并退回上一级，核对组入口先保留、后消失。

地点或实体的 `open:` 根入口由对象的可见性、所在位置和 `menu` 引用决定。[生成根入口时](../engine/simulation.mjs#L109-L115)，引擎不读取菜单对象上的 `shown_when`。对象自身的 `shown_when` 控制地点或实体是否可见。若对象应继续可见，在一次性子项做完后重开根菜单，核对还有可用内容。

重开后只剩 `back`，说明菜单在当前局面为空。对常驻子项，核对重复选择还能提供什么，例如可重查的线索或仍会发生的后果。若只剩受 `needs` 限制的子项，用 `reason` 写清还缺什么，并在禁用状态核对玩家实际看到的提示。

读写键用 `fact:事实`、`number:数名(谁)`、`holder:物品`、`place:人或物`、`name:名字编号`、`thing:事情编号`、`memory:谁|记忆`、`stage`、`ending`。事实逗号旁的空白不影响键。规则模板里的 `$变量` 可匹配具体编号；共用读法需要通配时用 `*`，只声明确实会读的范围。数值累加时读自己的旧值、定时事件为防重复检查自己的进度，都不能单独证明有后续。

## 世界文件和命令行

运行 `node api.mjs --play` 开一局，输入菜单编号选择。走动时先显示去处和眼前可交互的对象；选择「列出这一带的人和东西」后，可以从列表里去找别处的角色或物件，展开和返回都不走拍。可在命令末尾加种子，例如 `node api.mjs --play 7`。脚本使用 [公开 JSON 接口](../checks/README.md)。

- `content/world.json` 提供 `start`（地点编号）、`stage`（阶段编号）和 `initial`。阶段和结局的编号与中文名取自 [共用设定](../records/story.json)。`{stage:"…"}` 按其中的阶段顺序推进，可以跳到后面的阶段。早于当前阶段的写入会跳过，同一动作的其他效果仍生效。开局可写 `opening:{text,voices}`，每句台词填 `by,sentence,text`。
- `places` 每项填 `id,name,area`，`entities` 每项填 `id,name,at`。两者都可指定根菜单 `menu` 和可见条件 `shown_when`。到跟前后用 `openLabel` 覆盖打开菜单的文字，去同区的地点、角色或物件时用 `goLabel` 覆盖导航文字。`goLabel` 填完整的选项标签，例如「去厨房（蓟在那儿）」，终端直接显示这句。角色可带 `traits`。进到一个区时，玩家认识区内可见的地点和对象。新别称用 `names` 另登记，再用 `learn` 揭示。选项标签包含已登记的称呼时，玩家须先认识该名字才会看到选项。尚未持有、也没有场景实体的物品，可以在发现它时用 `{"learn":"item:物品编号","kind":"name"}` 揭示名字，随后再提供使用该称呼的取得选项。
- `ways` 用公开地图格式。步行道路从 `from` 出发，`length` 为正整数，省略时耗一拍，抵达后才能听见目的地的人说话。`how:"action"` 的道路由菜单行动中的 `move` 后果执行。`length` 仅控制步行耗时。会耗时的菜单动作按一拍结算，菜单选项上的 `length` 不参与计算。同一段路可按互斥的 `shown_when` 写多版到场文字。引擎先筛选可走的路，同一时刻的选项编号须唯一。同时可走的不同道路可用自定的 `id` 区分。未自定时，走动的编号为 `go:<目标编号>`，打开菜单为 `open:<目标编号>`，取消为 `back`。
- 地点可设 `recovery:true` 作为安全点，或设 `recovery:{"text":"醒来时的旁白"}` 指定当地的恢复场景。对象中另设 `local:true` 时，只有倒在该处才使用这个场景。一次行动及其定时、人物反应结算后，若尚未终局且玩家生命不高于零，玩家在按步行拍数最近的可达安全点醒来。寻路只走可见且条件满足的普通步行去处，不执行道路动作或判定。没有可达安全点时在原地醒来。倒下会关闭菜单、恢复一半最大生命（向下取整，至少一点）、扣一枚铜板（手里有才扣）并增加 `collapse(player)`。该结算不额外走拍，可在公开 `changes` 看到。
- 每个作者可在 `content/parts/` 放一个 JSON 文件，填写 `owner`，追加 `menus,rules,events,names,blocks,readers`。漫游用的 `places,entities,ways` 也可由分件追加。引擎给各条目补上来源文件和负责人。

### 用脚本发布共用 JSON

同一个目标由一位作者或一个脚本负责写入。先在内存里完成改动和校验，再写到目标同目录的独立临时文件，写完后用重命名替换正式文件。示例中的 `file` 是目标路径字符串，`data` 是已经按内容格式校验的普通 JSON 数据。工具会比较序列化前后的结构和值，遇到 `undefined`、函数、`Symbol` 等会丢失的值时，在写盘前报错。

```js
// 从世界根目录运行的脚本
import { publishJSON } from './checks/kit/publish.mjs'

publishJSON(file, data)
```

同目录替换成功后，读者会看到旧的完整文件或新的完整文件。临时文件以 `.tmp` 结尾，载入器会跳过它。[发布工具](../checks/kit/publish.mjs)是同步调用，在 Windows 上遇到 `EPERM` 时分别等 50、100、150 毫秒后重试。重试期间保留正式文件，次数用尽仍报错。持续读同一文件可能耗尽重试，`EPERM` 也可能来自权限。报错后先核对环境，再从最新内容重新发布。两份脚本同时改同一个目标时，原子替换仍可能丢失先提交的修改。

遇到 JSON 提前结束或根值后还有字符，先核对报错文件当前是否能解析，再用公开接口重新开局。错误位置可以帮助定位，确认是否读到了中间版本需要比对快照。

### 菜单、定时事件与条件

- 菜单叶子用 `text` 描述发生的事，`event` 记录结构化行为。对话用 `said` 写结构、`saidText` 写中文；`to` 省略时对菜单对象说。选中后会留在这一级菜单。`menuAfter:"back"` 返回上一级，`menuAfter:"close"` 关闭菜单；目标离开时菜单也会关闭。使用骰子时，按实际可能的 `success`、`partial`、`failure` 填写结果和中文标签。
- 定时事件填 `at` 和 `character`。达到时点后，第一次满足 `if` 就执行。另填正整数 `every` 可按拍重复。例如 `at:40, every:24` 在第 40、64、88 拍依次检查 `if`，条件未满足就跳过当次。长途移动经过这些时点时也会推进事件。事件的旁白 `text` 可以用 `text_at` 指定玩家在哪里才能看到，状态后果仍在同一拍执行。只有旁白的定时事件可写 `then: []`。需要改变状态时，`then` 可将状态后果与 `{say,to,text,changes}`、`{do,text,changes}` 混写。`do` 提供结构化行为，由同一项的 `changes` 指定如何改动世界。人物和在场见证者会记得这些动作。离开菜单、打开菜单或翻到子菜单都不走拍。
- `{"present":"item:oar"}` 检查桨和玩家是否在同一地点。实体只在跟前显示时，可以直接将它填入 `shown_when`。已有条件时，用 `and` 把完整的原条件与 `present` 条件合起来。原条件省略时直接填写 `present` 条件。
- 函数条件可在 `content/custom.mjs` 命名导出 `conditions`。每项是接收世界状态的纯函数，须声明实际读取的键。类似 `needs` 条件应写 `reason`，状态变化后仍能打开但暂时做不了的那一项用它解释。

公开的 `changes` 包括同拍运行的世界变化；`choose.audit.changes` 只列行动及其直接反应实际写入的后果。要证明一个支线收场，让玩家的选择直接写入收场事实，并让后面的内容读取它。
