# 规则和记忆

`base.json` 是规则和记忆的基础：时间怎么走，角色记住什么，一件事发生或一句话说出来之后角色怎么反应。`match.mjs` 是照着它写的参考程序，能检查规则、能试着跑规则。

## 时间

没有真实时间。玩家移动时按路的远近走时间，在菜单里做成一件事、说一句话各走一拍。玩家不动，世界也不动。

一拍里的顺序：玩家的事生效 → 在场的角色记下来 → 在场的每个角色按规则反应，最多用一条 → 没反应过的角色再看一遍 `tick` 规则。
顺序要固定，这样同样的种子、同样的一串行为，结果完全一样。

## 记忆

每个角色有自己的一份记忆，是一条条按时间排的记录，只有两种：

```
{ "step": 14, "saw": "player: give(to=char:ferryman, thing=item:coin)" }
{ "step": 15, "said": "{promise: player: give(to=char:ferryman, thing=item:coin)}", "by": "player", "to": "char:ferryman" }
```

`saw` 是看见的一件事，就是 `behaviors/` 里那件事记下来的 event。`said` 是一句说出来的话，按 `grammar/` 的语法写。
角色只记它在场时看见、听见的，和自己做过、说过的。不在场的事它不知道，除非有人告诉它。

## 规则

一条规则写四样：是谁的（`who`）、什么时候看（`when`）、还要满足什么（`if`）、怎么反应（`then`）。

```json
{
  "id": "ferryman_gives_oar_when_paid",
  "who": "char:ferryman",
  "when": { "heard": "{request: $self: give(to=$speaker, thing=item:oar)}" },
  "if": [
    { "fact": "holder(item:oar, $self)" },
    { "remembers": "$speaker: give(to=$self, thing=item:coin)" }
  ],
  "then": [
    { "say": "{agree nod: $self: give(to=$speaker, thing=item:oar)}" },
    { "do": "$self: give(to=$speaker, thing=item:oar)" }
  ]
}
```

意思是：有人向船夫要船桨，船桨在船夫手上，而且船夫记得这个人给过自己硬币，船夫就点头答应，并且真的把船桨给他。

- `who`：一个角色（`char:ferryman`），或者有某种性质的所有角色（`trait:person`）。
- `when`：`heard`（有人对它说了一句对得上的话）、`saw`（它看见了一件对得上的事）、`tick`（每一拍都看）三种里写一种。
- `if`：条件沿用 [共同写法](../content/README.md)，用 `not` 写否定。
- `then`：`say`（说一句话）、`do`（做 `behaviors/` 里的一件事）、`now`（让一个事实成立或不再成立）、`add`（加减一个数）、`lead`（说一句往主线上引的话，见 `story/`）。
- 以 `$` 开头的是变量。`$self` 是规则的主人，`$speaker` 是说话的人，别的名字随便起，在前面对上了什么，后面就代表什么。
  一句话的内容可以整个写成一个变量：`{request: $what}` 是不管请求什么都对得上。

几条规则都对得上的时候只用一条：先用写明是这个角色自己的，再用条件多的，再用写在前面的。所以泛泛的规则是兜底，具体的规则写细。

每种写法的完整说明在 `base.json` 的 `rule_shape` 里，七条示例规则在 `rules_example` 里。

其中一条演示主线自己在发生：王城的告示传到渡口以后，同在渡口的人会说起这条新消息。看的是世界里发生了什么，玩家有没有去追主线不影响告示到达。

## 参考程序

```
node rules/match.mjs --check            检查 base.json 里的示例规则
node rules/match.mjs --check 某个文件    检查分件、规则数组或含 rules / rules_example 的 JSON 文件
node rules/match.mjs --tries            把 base.json 里的几个例子跑一遍，打印每次用了哪条规则、反应是什么
```

`content/parts/` 下的分件可以省略 `rules`，此时检查按 0 条通过。填写 `rules` 时须使用数组。

`--check` 查的是：每句话能不能被 `grammar/parse.mjs` 解析，句型对主语的规定守没守，`then` 里用的变量前面有没有出现过，`do` 的事是不是 `behaviors/` 里有的。

引擎里可以直接 `import { check, match, fill, choose } from './rules/match.mjs'`。
`choose` 查世界时用的是 `base.json` 里 `world_example` 的形状，只为演示。引擎里世界怎么存由你们定，那时换掉 `choose` 里查世界的那几处。

## 怎么改

这里只有七条规则，演示了听见、看见后的反应，以及世界有新消息后在场的人怎么开口。还没有的：

- 角色自己的打算：没人理它的时候它去做什么、想要的东西怎么自己去弄。
- 一来一回超过一轮的对话：讨价还价、追问、答应了之后反悔。
- 记忆的淡忘、转告、传闻；角色之间互相说话。
- 心情和关系的深浅怎么随着事情变。
- 世界自己发生的事（天黑、涨水、商队到了）。

`then` 的状态后果与行为共用词汇。说话和派发行为仍用本页的 `say`、`do`、`lead`。
规则会很多（每个角色、每类事都有），怎么分文件、怎么批量生成和检验，由你们定。
