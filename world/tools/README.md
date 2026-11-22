# tools/

写规则、试对话时用的小程序。都不是引擎的一部分，引擎不 import 它们。

| 文件 | 干什么 |
|---|---|
| `probe-talk.mjs` | 走到某个人跟前、说完一句话，打印玩家看到的整段文字和对方的回话。`node tools/probe-talk.mjs char:ferryman`；加 `--teleport` 直接挪过去（世界大、路上有 gate 时用）。 |
| `audit-directives.mjs` | 报告：系统叙述里有没有句子在替玩家指路（该是空的）；角色嘴上的那句单列，不算问题。 |
| `audit-generic-lines.mjs` | 报告：**泛化的触发配专门的台词**（会红的报告，跑 `fix-request-voices.mjs` 修）。 |
| `transcript.mjs` | 一轮对话的完整记录（打招呼 → 问 → 请求 → 许诺），最后打印这个人的记忆和主线阶段。`node tools/transcript.mjs char:old_priest` |
| `menu-snapshot.mjs` | 看某个人的说话菜单三层长什么样。`node tools/menu-snapshot.mjs char:smith` |
| `debug-rule.mjs` | 为什么某句话不是我以为的那条规则接住的：打印选中的规则和相关事实。 |
| `debug-look.mjs` | 打量几个人，看“样子 + 手边在做什么（hands 旁白）”接得对不对。 |
| `bench-talk.mjs` | 量说话菜单算一次要多久：`node tools/bench-talk.mjs 200`。改 `talk.mjs` 前后各跑一次。 |
| `debug-gift.mjs` | 给几个人一样东西，看“道谢”那一层（`thanks`）接得对不对。 |
| `debug-threat.mjs` | 威胁几个人，看“被威胁的反应”（`threatened`）和玩家那句话读不读得通。 |
| `debug-variant.mjs` | 走真引擎验“结局 + 多一个条件”的台词（比如戒指留在祭台上时的走开结局）。 |
| `debug-secret.mjs` | 把某个秘密说给某个人听，看“被说破”那一刻的反应。 |
| `debug-quest.mjs` | 把八条支线要的东西分别交给对的人，看那句“了了”和奖励事实有没有落。 |
| `debug-drop.mjs` | 在某个地方放下某样东西，看落点、旁白和在场的人的反应。 |
| `debug-news.mjs` | 开局跟 8 个“会说新闻”的人各打一次招呼，看国王的事是不是真的说出来了——lint 说“有嫌疑”时用它实跑。 |
| `gen-voice-rules.mjs` | 生成“问这个人自己的事”（在哪/想要什么/身份/怕什么/被请求/知不知道）和“打个招呼就说国王的事”两类规则。 |
| `fix-request-voices.mjs` | **跑在 `gen-voice-rules` + `attach-voice-text` 之后**：把 `voice_*_request` 的泛化触发收窄到那句台词真正对应的事（“没铁我拿什么打”只在她被要铁锭时说），说不出的那几种改成泛化回答。 |
| `gen-greet-rules.mjs` | 用角色的口吻范例生成“被搭话时的回应”；回招呼的话**不能和 greeting 一样**（同句连说两遍最像程序）。 |
| `attach-voice-text.mjs` | 把 `content/voice_examples.json` 里的 `says` 挂到对应规则的 `text` 上（shape 按前缀认，括号里的说明不影响）。 |
| `gen-reaction-rules.mjs` | 从 `reactions` 生成“听玩家说一件事”的反应（真 / 假两种），带原话。 |
| `gen-hands-rules.mjs` | 从 `hands` 生成“被打量时手边在做什么”，`narration: true`（旁白，不加引号人名）。 |
| `gen-thanks-rules.mjs` | 从 `thanks` 生成“收到东西时怎么道谢”（正文记事实，`text` 是这个人的原话）。 |
| `gen-threatened-rules.mjs` | 从 `threatened` 生成“被威胁时怎么反应”（正文照旧记事实，`text` 是他的原话，**不复述玩家的话**）。 |
| `gen-doesnotknow-rules.mjs` | 从 `does_not_know` 生成“被问到自己不知道的事”怎么答（条件是 `not knows($self,$secret)`，比兜底多说一句人话）。 |
| `gen-secret-answer-rules.mjs` | 从 `secret_answers` 生成“被问到某一件具体的事”答哪一块（人和秘密都写死，才压得过主线里更具体的手写规则）。 |
| `gen-farewell-rules.mjs` | 从 `characters.*.lines` 的「告辞」生成每人一句道别（和 greeting 一样的跳过）。 |
| `gen-about-someone-rules.mjs` | 从「被问起某个人」生成规则（那几条自带 `line` 触发句）。 |
| `gen-doesnotcare-rules.mjs` | 从 `reactions.does_not_care` 生成“说了件与他无关的事”只应一声的规则（条件：`not likes($self,$who)`）。 |
| `gen-remaining-line-rules.mjs` | 按每条 `line` 字段兜底：只补“这句在该角色名下还没有任何规则说”的（带括号后缀的 shape 靠它）。 |
| `merge-secret-answers.mjs` | 把 `secret_answers` 的最新措辞并进已有的手写规则（保留改世界的动作）。 |
| `gen-want-answer-rules.mjs` | 从 `want_answers` 生成“被问到想要某一件东西”时他答哪一句（人和东西都写死）。 |
| `fix-daytime-greets.mjs` | 有夜间招呼的人，白天的招呼规则补“6 点到 20 点”两个条件（否则夜里它们还赢）。 |
| `gen-night-greet-rules.mjs` | 从 `night_greetings` 生成夜间招呼（三种 greet 形状 × 夜里两段）。 |
| `audit-unknown-echo.mjs` | 报告：`when` 里有空位（`?`）、回答又把整句念回去的规则——空位会变成“不知道”塞进句子（“在不知道手上”）。**不是检查**：条件绑上了那个变量的不算。 |
| `audit-info-beats.mjs` | 报告：一句话里塞了三件以上（数量/列举/总结腔/立场句/长句）的台词，按信息密度排。**不是检查**——判据是“人这时候会不会这么说”。 |
| `audit-night-crowds.mjs` | 报告：把“有夜景、又有人站着”的格子列出来（按“说了没有人/空着”排序），判给人。**不是检查**——`没有人收` 这种机器分不清。 |
| `gen-secret-rules.mjs` | 从 `secret_tells` 生成“玩家把某个秘密说破”时对方的反应（条件要求玩家真的知道）。 |
| `gen-quest-rules.mjs` | 从 `quests` 生成八条支线的“这件事了了”（正文记事实，`text` 是他的原话；**奖励在生成器里一条条写成结构**）。 |
| `gen-ending-rules.mjs` | 从 `after_endings` 生成“某个结局之后这个人怎么说”（一种结局一条，只在那个 `ending(...)` 成立时触发，放文件最前面）。 |

## 改规则时的顺序

> **别单独跑其中一步。** 每个生成器都会重写 `rules/characters.json` 里的对应条目，
> **而“对应的”是按 shape 猜的，不是按 id 认的**——所以：
>
> - `attach-voice-text` 会把口吻范例里的 `says` 挂上去，**包括那些被 `merge-secret-answers` 改写过 text 的规则**（神父的招供就是这样变回“挡话”的）；
> - `gen-voice-rules` 报「替换 N 条」时，N 是它自己那几类，**但它读到的是整份文件**，中间任何一步顺序错了，结果就会串。
>
> **要跑就按下面整段跑，跑完立刻看 `a1-layers`**——它是唯一会发现“文本被换掉”的那条检查。
>
> **写一个新生成器之前，先问一句：我按什么找我要改的那几条？**
> **按 shape 猜的会串，按 id 认的不会。**




这几个生成器都重写 `rules/characters.json` 里的对应条目，**顺序有讲究**，因为后面的会覆盖前面写的 `text`：

```
node tools/gen-voice-rules.mjs
node tools/attach-voice-text.mjs
node tools/fix-request-voices.mjs   # 把“被请求”的台词收窄到它真正对应的事
node tools/gen-greet-rules.mjs
node tools/gen-reaction-rules.mjs
node tools/gen-thanks-rules.mjs
node tools/gen-threatened-rules.mjs
node tools/gen-variant-rules.mjs
node tools/gen-quest-rules.mjs
node tools/gen-doesnotknow-rules.mjs
node tools/gen-secret-answer-rules.mjs
node tools/gen-secret-rules.mjs
node tools/gen-farewell-rules.mjs
node tools/gen-about-someone-rules.mjs
node tools/gen-doesnotcare-rules.mjs
node tools/gen-remaining-line-rules.mjs
node tools/merge-secret-answers.mjs
node tools/gen-want-answer-rules.mjs
node tools/gen-ending-rules.mjs
node rules/match.mjs --check rules/characters.json
node checks/a1-say.mjs
```

手写的规则（角色各自的秘密、主线断点、结局触发）不在生成器管的范围里，不会被覆盖。

## 一个约定：`text` 是给人看的，`say` 是给引擎看的

规则里的 `say` 是结构化的一句话：进记忆、参与 `heard`/`saw` 匹配、进 `replies[].sentence`，基础检查比的也是它。
`text` 只决定玩家看到的那一行字。所以“不同的话有不同的回答”由结构保证，腔调由 `text` 保证，两边互不干扰。
