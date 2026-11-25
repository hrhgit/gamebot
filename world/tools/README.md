# tools/

写规则、试对话时用的小程序。都不是引擎的一部分，引擎不 import 它们。

| 文件 | 干什么 |
|---|---|
| `probe-talk.mjs` | 走到某个人跟前、说完一句话，打印玩家看到的整段文字和对方的回话。`node tools/probe-talk.mjs char:ferryman`；加 `--teleport` 直接挪过去（世界大、路上有 gate 时用）。 |
| `audit-directives.mjs` | 报告：系统叙述里有没有句子在替玩家指路（该是空的）；角色嘴上的那句单列，不算问题。 |
| `audit-generic-lines.mjs` | 报告：**泛化的触发配专门的台词**（会红的报告，跑 `fix-request-voices.mjs` 修）。 |
| `format-rules.mjs` | 把一份规则 json 按这套手写格式重排（条件一行一条、`when` 一行、短对象一行）：`node tools/format-rules.mjs rules/xxx.json`；加 `--check` 只看不写。**别用 `JSON.stringify(…, null, 2)` 整体重写规则文件**——那会把所有人的手写格式洗掉、diff 全部作废（我干过两次）。跑完会核对解析结果与原数据完全一致，不一致就拒绝写。 |
| `audit-dead-scripts.mjs` | 报告：`tools/` 里哪些脚本**引用的东西已经不在世界里了**（`item:/char:/loc:/secret:…` 这些 id 收成一个集合，对每个脚本抓同样的形状，差集非空就是废件）。脚本现在跑起来只会报错，删之前人再看一眼是不是用法示例。 |
| `audit-vacuous-assertions.mjs` | 报告：检查里那些「某句不该再出现」的正则，**那句话在世界里还找不找得到**。找不到 = 这条断言现在永远成立（空过）：要么它守的东西删了、要么字被改过、要么它本来就该“永远不出现”（bug 守卫，不是状态闸门）。 |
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
| `write-json.mjs` | **原子写**：`writeJsonAtomic(path, doc)` = 先写 `同名.tmp-<pid>` 再 `rename` 过去。所有往 `rules/characters.json` 写的生成器都走它（49 个）。 |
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
| `gen-once-guards.mjs` | 给“玩家看一眼就说一句”的规则（`saw: player|$who: look/look_up/look_clothes/read(...)`、而且一条条件都没有）加一次性锁：`not heard_it_once_<id>(player)` + `now heard_it_once_<id>(player)`。判据：**观察是重复的，观察带出来的结论不是。** 幂等，可以反复跑；`--dry` 只看。 |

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




这几个生成器都重写 `rules/characters.json` 里的对应条目，**顺序有讲究**，因为后面的会覆盖前面写的 `text`。
**照这一段整段跑**（2026-11-23 补：原来漏了五个生成器，而且 `gen-secret-answer-rules` 排得太早——
它写的 `text` 会被后面按 shape 找的生成器串掉，`a1-layers` 会红。谁补了生成器，就加进这段）：

```
node tools/gen-voice-rules.mjs
node tools/attach-voice-text.mjs
node tools/fix-request-voices.mjs   # 把“被请求”的台词收窄到它真正对应的事
node tools/gen-greet-rules.mjs
node tools/gen-night-greet-rules.mjs # 夜里招呼：必须在 greet 之后（它清掉旧形状再写一遍）
node tools/gen-hands-rules.mjs
node tools/gen-reaction-rules.mjs
node tools/gen-thanks-rules.mjs
node tools/gen-threatened-rules.mjs
node tools/gen-variant-rules.mjs
node tools/gen-quest-rules.mjs
node tools/gen-doesnotknow-rules.mjs
node tools/gen-secret-rules.mjs
node tools/gen-farewell-rules.mjs
node tools/gen-about-someone-rules.mjs
node tools/gen-doesnotcare-rules.mjs
node tools/gen-remaining-line-rules.mjs
node tools/gen-inattention-rules.mjs # 「没人帮她」那条：给道谢规则补 setter
node tools/gen-chatter-rules.mjs
node tools/gen-dog-leaves.mjs
node tools/gen-retrievable-items.mjs
node tools/gen-news-by-stage.mjs
node tools/gen-quest-story.mjs
node tools/merge-secret-answers.mjs
node tools/gen-want-answer-rules.mjs
node tools/gen-secret-answer-rules.mjs # 放**最后**：它写的 text 最容易被别人按 shape 串掉
node tools/gen-ending-rules.mjs
node tools/gen-once-guards.mjs       # **最后一道**：给"看一眼就说一句"的规则加一次性锁（看第二眼不再重复同一句）
node rules/match.mjs --check rules/characters.json
node checks/a1-layers.mjs            # 唯一会发现“文本被换掉”的那条
node checks/a1-say.mjs
```

手写的规则（角色各自的秘密、主线断点、结局触发）不在生成器管的范围里，不会被覆盖。

## 写规则文件用 `writeJsonAtomic`，不要直接 `writeFileSync`

`rules/characters.json` 现在 850 KB。直接覆盖它的那几毫秒里，**所有人读到的都是半截 JSON**：
检查 exit 2「检查自己坏了」、试玩开局失败、审查台搜索器报「未找到」——2026-11-24 那一轮全队一起中过两次。

```bash
# 生成器里
import { writeJsonAtomic } from './write-json.mjs'
writeJsonAtomic(path, doc)   // path 可以是字符串或 file:// URL
```

同卷 rename 是原子的：读者要么看到旧的整份，要么看到新的整份。现在 `tools/` 里 49 个写 `characters.json` 的脚本都换成了它；
以后新写的生成器也照这个来。引擎那边还有一层兜底（`engine/load.mjs` 的 `readJson`：文件变过就立刻再读一次，最多三次），
但那是兜底——**写的一侧该保证读者永远看到完整的一份。**
## 道谢那一层：一句话，还是“什么时候这样说”

`content/voice_examples.json` 的 `thanks` 有两种写法，`gen-thanks-rules.mjs` 都认：

```json
"char:ferryman": "……嗯。（他没有马上收起来，先在手心里掂了掂。）",
"char:ferryman": { "text": "……够了。", "when": { "fact": "holder(item:coin, char:ferryman)" },
                   "then": [{ "now": "helped(char:ferryman)" }] }
```

- `when`：这一句什么时候才这么说。一枚铜币在船夫手里既是礼物也是船钱，两种意思要能分开（r5 的 I72cadf54）。
- `then`：道谢顺带记一笔世界事实。

```bash
node tools/gen-thanks-rules.mjs --dry            # 只报会改几条，不写文件
node tools/gen-thanks-rules.mjs char:ferryman    # 只重算一个人
```

**这两条规则被生成器整条覆盖：手工加在 `characters.json` 里的效果，重跑一次就没了。**
`thanks_waiting_woman_in_own_words` 就是这样丢过一条 `now: helped(char:waiting_woman)`——
那条 `now` 现在只有写在 `thanks` 的对象写法里才留得住。所以：**要加效果，交给 `then`，别改生成物。**

## 一个约定：`text` 是给人看的，`say` 是给引擎看的

规则里的 `say` 是结构化的一句话：进记忆、参与 `heard`/`saw` 匹配、进 `replies[].sentence`，基础检查比的也是它。
`text` 只决定玩家看到的那一行字。所以“不同的话有不同的回答”由结构保证，腔调由 `text` 保证，两边互不干扰。

## 一次性脚本（可以删，但删之前先核对世界）

这个目录现在有 360 多个文件，绝大多数是**跑过一次就废**的临时脚本。按名字分两类：

| 前缀 | 是什么 | 能不能删 |
|---|---|---|
| `gen-*`、`attach-*` | **生成器**：从 `content/` 生成规则。内容改了要重跑 | **不能删**，删了下次生成没人知道怎么生成 |
| `a3-*`、`add-*`、`fix-*`、`probe-*`、`debug-*`、`tmp-*` | **一次性**：改一处内容/规则、或探一次结果，效果已经落进世界 | 效果确认落进世界之后可以删 |

**删之前的三步核对**（缺一步都可能删掉还会被用的东西）：
1. `node rules/match.mjs --check` 全绿；
2. `node checks/world.mjs` 全绿；
3. 它引用的东西还在——**已经被删掉的动作/事实，那个脚本就是废的**。
   例：`add-tax-paper-*.mjs` / `fix-tax-paper-*.mjs` 引用 `read_the_tax_paper`，而这个动作在 a3 重构摊位菜单时已经没了，
   那几个脚本现在跑起来只会报错。

**不删也行，但别再加 undocumented 的散件**：加一个就往上面那张表里加一行，或者放进 `gen-*` 那条线。
`tools/` 是大家共用的工作台，不是草稿纸堆。

- `node tools/audit-dead-scripts.mjs`：扫 `tools/` 里引用“世界里已经不存在的 id”的脚本（a3 的写法，我做成了常设工具）。
  把 `data/world`/`content`/`behaviors`/`rules`/`story` 里所有 `item:/char:/loc:/secret:/role:/mood:/dread:/story:/ending:`
  形状的 id 收成一个集合（现在 599 个），再对每个脚本抓同样的形状，差集非空就是废件；**注释里的用法示例不算**（`char:y` 那种）。
  现在全绿：工具目录里没有引用死 id 的脚本。
