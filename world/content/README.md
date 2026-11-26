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

读写键用 `fact:事实`、`number:数名(谁)`、`holder:物品`、`place:人或物`、`name:名字编号`、`thing:事情编号`、`memory:谁|记忆`、`stage`、`ending`。事实逗号旁的空白不影响键。规则模板里的 `$变量` 可匹配具体编号；共用读法需要通配时用 `*`，只声明确实会读的范围。数值累加时读自己的旧值、定时事件为防重复检查自己的进度，都不能单独证明有后续。
