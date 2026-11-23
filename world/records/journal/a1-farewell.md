# a1 第 10 轮：告辞先说一句「我走了」，不必先挑一个去向

2026-11-23 03:33。只动了三处：

- `grammar/talk.json`（主）：加一条没有空的说法 `farewell.leave`，排在告辞的第一条；另加一个只给这条用的词 `mood:leaving`（中文「走了」）。
- `grammar/talk.mjs`（极小）：自检里「至少 3 个空」的旧口径，遇到 `terms: []` 的说法不再判红。
- `checks/a1-slots.mjs`（我这边的检查口径）：同样认出 `terms: []`，改成验它「一步说完、说出的字不空」，不再算它「空不够」。

没有动 `rules/**`、`content/**`、`data/**`、`story/**`、`engine/**`、`checks/a2-*`、`checks/b*`。

## 一、菜单前后

改之前，点「告辞」只有这三条，全都要再填一个词：

```
【点了「告辞」之后】现在填：说什么
  - 说自己往哪儿去  (p:farewell.a)
  - 说自己从哪儿来  (p:farewell.b)
  - 说自己累了      (p:farewell.c)
  - 取消
```

改之后，第一条点下去就说完：

```
【点了「告辞」之后】现在填：说什么
  - 说自己要走了    (p:farewell.leave)
  - 说自己往哪儿去  (p:farewell.a)
  - 说自己从哪儿来  (p:farewell.b)
  - 说自己累了      (p:farewell.c)
  - 取消
```

玩家看见自己说：「我走了。」——不是「我想要去某地」，也不是「我觉得累」。

## 二、为什么是这条内容

引擎和解析器**接受零空位**：`grammar/talk.mjs` 的 `templatesFor` 对 `terms: []` 不要求任何池子，`talkChoices` 在 `draft` 到「说法」这一层就直接 `done`。所以不必退回「把说自己累了放第一条」那个备选。

但 `content` 必须是一个完整命题，且渲染出来得像人话。试过的路：

- `at(player, …)`、`heading(player, …)`：要参数，且写死一个地方会替玩家说假话（他可能只是回铁匠铺）。
- `tired(player)` 这类新谓词：`parse` 收，但 `engine/render.mjs` 的 `factBody` 没有这一支，玩家会看到 `tired(我)`；`checks/a1-text` 的「没翻译的谓词」会当场红。
- `feels(player, mood:escape)`：渲染成「我觉得离开这里」，语法上别扭。
- 最后用 `feels(player, mood:leaving)`：新词 `mood:leaving` 在 `talk.json` 的 `vocab` 里叫「走了」，渲染器走 `feels` 的动词分支（`wordUse` 看到「了」判成 verb），正好是「我走了」。
  这个词同时加进 `non_emotional_wants`，所以它不会跑到「说一下/问一问/夸」的心情池里变成「我觉得走了」。实测 `buildPools` 的 `mood` 池里没有它。

## 三、四条模板各自的挂法

grep 过 `rules/**`，读 `{farewell: …}` 的只有两种写法：`{farewell: $what}` 和 `{farewell: heading(player, $place)}`。逐条列在下面（`rules/gatekeeper_heading.json` 与 `rules/characters.json` 里的 `{greet: heading(...)}` 是「打招呼」那一层，不是告辞，没动）。

| 模板 | `content` | 玩家看到的 | 读它的规则 |
|---|---|---|---|
| `farewell.leave`（新，`terms: []`） | `feels(player, mood:leaving)` | 我走了。 | 47 条 `{farewell: $what}`：`talk_fallback.json` 的 `talk_farewell_back`（`who: trait:person`）+ `characters.json` 的 46 条 `farewell_<人>_in_own_words` |
| `farewell.a`（原） | `heading(player, {1})` | 我往王城银冠城去。 | `branch_lake.json` 的 `lake_girl_follows_when_you_say_where_you_are_going`（`{farewell: heading(player, $place)}`）；以及上面同一批 47 条 `$what` |
| `farewell.b`（原） | `at(player, {1})` | 我在埠头·栈桥。 | 47 条 `{farewell: $what}` |
| `farewell.c`（原） | `feels(player, {1})` | 我觉得提防。 | 47 条 `{farewell: $what}` |

三条旧模板一个字没改，所以原来挂在 `heading/at/feels` 上的规则一条都没变成孤儿。实测匹配器（真引擎编译后的规则）对四条说法都列出了接住它们的规则 id；湖边的分支规则也仍然排在前面、真的会说话。

## 四、真引擎走一遍（临时脚本，已删）

船夫格里姆（有他自己的告辞规则）：

```
【点「告辞」】
  - 说自己要走了
  - 说自己往哪儿去
  - 说自己从哪儿来
  - 说自己累了
  - 取消

【点「说自己要走了」】
玩家：你跟格里姆告辞：「我走了。」
结构化：{farewell: feels(player, mood:leaving)}
对方：格里姆：「嗯。」
接住它的规则：farewell_ferryman_in_own_words、talk_farewell_back
```

巴托（47 个能说话的人里唯一没有自己告辞规则的人，所以真的落到 `talk_farewell_back`）：

```
玩家：你跟巴托告辞：「我走了。」
对方：巴托：「路上小心。」
接住它的规则：talk_farewell_back
```

湖边的湿衣服的女孩（`{farewell: heading(player, $place)}` 那条分支规则还在生效）：

```
玩家：你跟湿衣服的女孩告辞：「我往王城银冠城去。」
对方：湿衣服的女孩：「（她跟上来，站在你侧后面半步。）……我跟你走。你别回头看。你一回头，我就走不动了。」
接住它的规则：lake_girl_follows_when_you_say_where_you_are_going、farewell_lake_girl_in_own_words、talk_farewell_back
```

`talk_farewell_back` 对 46 个有自己规则的人是「结构上对得上、但被更具体的角色规则压住」；只有巴托这类没写自己规则的人会真正用到它。这一点和改动前一样，只是新句子同样能被它接住。

## 五、去掉修改就红

临时脚本 `tmp-farewell-assert.mjs` 只做一件事：点「告辞」，找「说自己要走了」，点下去，要求**当场说完**且有人接住。

留着修改：

```
「告辞」这一屏：说自己要走了、说自己往哪儿去、说自己从哪儿来、说自己累了、取消
绿：你跟巴托告辞：「我走了。」
    对方接住：{tell wave: feels(player, mood:leaving)}
EXIT=0
```

把 `talk.json` 里那一条临时拿掉（其余不动）：

```
「告辞」这一屏：说自己往哪儿去、说自己从哪儿来、说自己累了、取消
红：没有「说自己要走了」——还是只能挑一个去向/来处/心情才能说完。
EXIT=1
```

再放回去：

```
「告辞」这一屏：说自己要走了、说自己往哪儿去、说自己从哪儿来、说自己累了、取消
绿：你跟巴托告辞：「我走了。」
    对方接住：{tell wave: feels(player, mood:leaving)}
EXIT=0
```

## 六、检查结果（2026-11-23 03:33 实跑）

| 命令 | 结果 |
|---|---|
| `node build/bundle.mjs` | 写好 `web/world-data.js`（1103 KB，1800 条规则），exit 0 |
| `node checks/a2-lint.mjs` | **没有发现问题（40 条提醒）**，exit 0 |
| `node checks/a1-slots.mjs` | 52 句话走通；「空不够」9 处（与改动前逐条一样，都是许诺/道谢/提议/还价的老池子），exit 0 |
| `node checks/a1-text.mjs` | 看了 2068 行玩家看到的文字，**没有发现问题**，exit 0 |
| `node checks/a1-say.mjs` | 说法 198 句、规则接住 198 句，**没有发现问题**，exit 0 |
| `node checks/a2-drive.mjs` | 说话入口 5 个、规则 1800 条、网页打包 ok，**没有发现问题**，exit 0 |

`a1-slots` 那 9 处不是我改出来的：开工前基线就是这 9 处，一字不差。告辞这一条现在不再出现在里面——检查已经知道 `terms: []` 是有意的，改为验它「除句型外只多一步」并且「说出的字不是空的」。如果它哪天又悄悄给了一个空，检查会报 `说好不该有空，却走了 N 层`。

另外跑了 `node grammar/talk.mjs` 的自检：**32 个问题，exit 1**。这 32 个是旧的（样例世界里的心情/物件池子本来就只有 2 个词），改动前也是 32 个；我加的那一行判断只是让新句子不再往这个旧账上多加 4 条「空太少」。这条自检不在验收列表里，没有去动它的样例世界。

## 七、留下的

1. `mood:leaving` 是为这一句造的词，只用于固定内容；如果以后引擎有了真正的「离开」谓词（并且渲染器会写它），应该把 `farewell.leave` 的 `content` 换过去，并删掉这个 vocab 词和 `non_emotional_wants` 里的那一项。
2. 三条旧说法原样保留；`{farewell: heading(player, $place)}` 的湖边分支仍然优先于通用回声，实测仍会说「我跟你走」。
3. 临时脚本 `tmp-farewell-run.mjs`、`tmp-farewell-proof.mjs`、`tmp-farewell-assert.mjs` 跑完已删，不在仓库里。
