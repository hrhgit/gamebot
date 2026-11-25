# monk-years 的决定（伊尔玛那三处试玩问题）

这个文件只有 monk-years 写，别的成员只读。来源：`records/review-2026-11-24-r5.md` 第 31 行（I00610758、Id61a205a、Id6f0b11f）。
只动了 `rules/branch_chronicle.json`（8 条规则）和 `checks/a1-chronicle.mjs`（五段）；`rules/characters.json`、`content/**`、`story/base.json` 一个字没改——要落盘的两处写在最后一节。

## monk-years-1 三件事各自的落点（先量，再改）

| 试玩看到的 | 真正的落点 | 为什么会这样 |
|---|---|---|
| 问年志，他答成「我知道年志那三页去哪了」 | `rules/characters.json` 的 `monk_irma_admits_the_pages_were_taken`（0 条条件，`then` 两个 `say` 都没有 `text`） | 引擎在「没有 text」时把**问句原样念成陈述句**（`render.sentenceText`）。那条规则写得比生成的 `voice_cathedral_monk_know` 更具体（when 里点名了 `char:cathedral_monk` 和 `secret:chronicle_gone`），所以赢的是它，而它没有一句人话 |
| 缺了三个月的那本 | `voice_cathedral_monk_know`（同上，没有 `text`，只有 `{answer nod: …}`） | 同上。实测原话：`伊尔玛（点头）回答：「我知道缺了三个月的那本年志。」` |
| 「那得你自己想」与旁白「他也说不清」撞车 | `story/base.json` 第 307 行的阶段旁白（`cause` 段的 `arrive_text`） | 它是**没有主语的阶段旁白**，在玩家正跟伊尔玛说话的那一屏里打印时，「他」被读成伊尔玛；而「说不清」= 不知道 |

实测（改动之前的原样）：
```
你问伊尔玛：「你知道年志那三页去哪了？」
伊尔玛回答：「我知道年志那三页去哪了。」
伊尔玛告诉你：「我怕塞维尔。」
```

## monk-years-2 两条内情各答各的：句子写在规则里，不写在生成物里

新加两条，都在 `rules/branch_chronicle.json`（139 行起、168 行起），**各带自己的 `text`**——有 `text` 的 `say` 只打印 `text`，结构化那句只进记忆和 `replies`，所以「我知道…」的复述从屏幕上消失。

| 规则 | when（specificity） | if | 分 | 压过谁 |
|---|---|---|---|---|
| `chronicle_the_monk_copied_the_missing_months` | `{ask: knows(char:cathedral_monk, secret:missing_records)}`（+2） | 3 | 1,002,003 | `voice_cathedral_monk_know`（−2/2 条 = 998,002） |
| `chronicle_the_monk_gave_the_three_months_away` | `{ask: knows(char:cathedral_monk, secret:chronicle_gone)}`（+2） | 1 | 1,002,001 | `monk_irma_admits_the_pages_were_taken`（2000/0 条 = 1,002,000）——只差一条条件，正好 |

答的是两件事：
- **缺了三个月的那本**：他抄过（抄了三年）、缺口在他接手以前就有、缺的是大旱第三年的秋（三个月，三页）；他第一次翻到那儿**以为是虫蛀**——虫蛀的纸边是毛的，这一处的边平得像用尺子比着划的。（和 `item:old_chronicle` 的 `desc`/「下面少了三页，切口很整齐」对得上。）
- **那三页去哪了**：总管亲自来的、条子上押着王印（印泥还湿着）、他给了；**给完才想「我为什么要给」**。最后一句留了他的规矩：「条子是押了印的；可年志不出这间屋子，也是规矩。」

**B 故意不设一次性锁**：设了锁，第二遍问就会掉回 `ask_open_knows_found`（talk_fallback）那句「伊尔玛告诉你：『我知道缺了三个月的那本年志』」——正是被投诉的那句。让他在同一件事上**每次都说同一段**，比第二遍变成复述好。

**A 也不设锁**——第一版设了（`chronicle_the_monk_said_which_months_are_missing`），实测第二遍落回 `ask_open_knows_found`，又是一句「我知道…」。所以那个一次性事实整个删掉了，重复就重复。

## monk-years-3 「不肯说」而不是「说不清」：两处字

1. `chronicle_the_monk_says_the_word_out_loud`（原来 76 行那条，就是「把那个字说成『还』」的那条）——**它本身没错**，只补一句把人称钉死：
   - 原：「我不告诉你拿什么——那得你自己想。我告诉你的是：这一步不是求，是还。」
   - 现：「我不告诉你拿什么——那得你自己想。**不是我不知道**：这一步要你自己走到那儿，我说了，你只会照我说的做。我告诉你的是：这一步不是求，是还。」
   多加的这半句是**对着那条旁白说的**：他是有分寸，不是不知道。旁边那段阶段旁白一打印，玩家就能对上。
2. `chronicle_the_monk_will_not_explain_yet`：「那个字我**不能**替你解」→「那个字我**不**替你解」。「不能」是没本事，「不」是不肯——试玩读到的那层意思要的是后者。

## monk-years-4 拒绝之后回来的路（`chronicle_the_monk_relents_when_you_come_back`，192 行）

- **触发**：`{ask: knows(char:cathedral_monk, $secret)}`（specificity 0）——同时接住默认那一问（`w1:?`）和点名问一件**他不知道**的内情。两句都走得到，不用写孪生。
- **条件 3 条**（分 = 3）：`answered_off_limits($self)`（他**已经拒过你**，这个事实是 `does_not_know_cathedral_monk_in_own_words` 落的，就是「不知道。记录里没有这一条——我查过。」那一句）＋ **凭据**（`any`：读过旧年志 / 读到收获节那一行 / 小蒂描出的那半行 / 手上那张干纸 / 已经听过年志被谁拿走）＋ 一次性锁 `chronicle_the_monk_opened_the_ledger(player)`。
- **分**：3，压过 `does_not_know_cathedral_monk_in_own_words_again`（−2,000 + 2）和 `ask_open_knows_found`（−1,000 + 1）。**不靠同分抢顺序**：它俩差 2001 分，谁再给 `_again` 加一条条件都压不过它（这一条是刻意的——上一版我想用 `$self` 写，只赢 1 分）。
- **他说的那句**：先认自己推回过（「我说『记录里没有这一条』——那是实话，我查过」），再说他查的时候翻见的那一处：**大旱那一年，年志少了三个月，三页，不是我撕的**。最后一句是分寸：「你回来问第二遍，我才敢说这一句。头一遍来问的人，多半是来拿东西的。」
- **凭据是那条路，不是时间**：手里什么都没有、只是再问一遍 → 仍是 `_again` 那句（「有的我管不着，有的我不想管」）。检查第五段断言的就是这个差。
- **注意「听过 `secret:chronicle_gone`」也算一样凭据**（任务点名的三样之一：小蒂描的那半行 / 读过旧年志 / 听过那三页被谁拿走）。所以真局里最常见的那条路是：先问「那三页去哪了」（他告诉你总管来要过）→ 再问「你知道什么」被推回 → 再问一遍 → 他补上那三个月。**一句话都没带、也没听他讲过的人**，问多少遍都还是推回去（第四步的 `_again` 那句）。这一条是我刻意的：他动的是「你是不是也查过」，不是「你来了几次」。

## monk-years-5 检查：五段，两头都验（`checks/a1-chronicle.mjs`）

原来四段（读到那一行 / 不知道原因先不说 / 知道原因才说那个字 / 学完要你别说）。新增第五段，四条断言：
1. 问「年志那三页去哪了」：回话**不是**「我知道…」的复述（判据：回话里不许出现 `「我知道`），且要有他自己的话（总管 / 王印 / 「我为什么要给」），并把 `knows(player, secret:chronicle_gone)` 落下来；
2. 问「缺了三个月的那本年志」：要有「抄过 / 虫蛀」，且和上一条**不是同一句**，`knows(player, secret:missing_records)` 要落下来；
3. 先问「你知道什么」：「我查过」那句；`answered_off_limits(char:cathedral_monk)` 要落下来；**手里没有凭据再问一遍，不许有下文**；
4. 当着他的面翻旧年志（真的 `open:item:old_chronicle` → `read`，不是塞事实），再问一遍：回话必须变、要说出「三个月」，且 `chronicle_the_monk_opened_the_ledger(player)` 落下来。
段末打数：`（第五段问了 5 次「你知道这件内情吗」…）`。

第三段还多钉了一条（monk-years-3 那半句）：他说那个字的时候，自己那句里必须有「不是我不知道」。反证跑过——把「不是我不知道：」这五个字从规则里删掉、跑、还原，第三段立刻红，而且**同一屏把那处撞车原样打了出来**：

```
伊尔玛：「……我不告诉你拿什么——那得你自己想。这一步要你自己走到那儿，我说了，你只会照我说的做。…」
往北的那条路，今天有人走。
雨还在下。他把手放回膝上，不再说话了。缺的那一头他也说不清——交换，是这件事里他唯一讲不出口的一段。
```

那就是 r5 第 31 行玩家看到的那一屏。所以这条断言盯的不是文案，是**两句话撞在一起时读成了什么**。

**反证（两头都验）**：把我这三条规则临时摘掉、跑一遍、还原——第五段立刻红三条，红的话就是试玩报的那三句：
```
· 五：问年志那三页去哪了，回话是把问句照抄成的陈述句：伊尔玛回答：「我知道年志那三页去哪了。」…
· 五：问年志缺的那三个月，回话也是把问句照抄成的陈述句：伊尔玛（点头）回答：「我知道缺了三个月的那本年志。」
· 五：带着凭据回来，他还是没多说一句（要说出年志少了三个月）：伊尔玛：「（他没有接你这句话。）你问的这些，有的我管不着，有的我不想管。」
```
还原后 `node rules/match.mjs --check rules/branch_chronicle.json` = 8 条 0 问题，检查回到 0。

## monk-years-6 给 b7 的谷仓线让路（我逐个状态跑过，不是推理）

`secret:missing_records` 这一问上，`branch_granary.json` 有三条同触发的规则。我三个 `not` 让开，让它们各自赢：
- `granary_the_monk_points_at_the_door_where_someone_waits`（`the_chronicle_disagrees_with_the_seals`）→ 我让开；
- `granary_the_monk_will_write_down_who_reported_it`（`the_granary_is_public`）→ 我让开；
- `granary_the_cathedral_copy_will_stay_short`（`you_hold_his_three_years` + `the_steward_says_the_numbers_were_copied_out`）→ 我用 `not the_steward_says_the_numbers_were_copied_out` 让开（**不是** `not you_hold_his_three_years`：第一版用它，结果「手里那一卷是原本、总管又没说那是抄出来的」那一格掉回「我知道…」的复述；换成现在这条，那一格由我接住，b7 那格照旧是它的）。
四个状态各跑了一遍，听到的分别是 b7 的三句原文和我的那一句。

## monk-years-7 要你落盘的两处（我没动手）

### 一、`rules/characters.json` 第 3283–3298 行：`monk_irma_admits_the_pages_were_taken` 现在是死规则

原文（两个 `say` 都没有 `text`）：
```json
{ "id": "monk_irma_admits_the_pages_were_taken", "who": "char:cathedral_monk",
  "when": { "heard": "{ask: knows(char:cathedral_monk, secret:chronicle_gone)}" }, "if": [],
  "then": [ { "say": "{answer: knows(char:cathedral_monk, secret:chronicle_gone)}" },
            { "say": "{tell: fears(char:cathedral_monk, char:steward)}" } ] }
```
**建议：整条删掉。** 我的 `chronicle_the_monk_gave_the_three_months_away` 比它多一条条件，同触发上永远先赢；留着它就是一条永远不响的规则，而且是「我知道…」那句的出处。
如果不想删，最小改法是给它补 `text`（但那会和我那条抢同一句，所以**不推荐**）：
- 原文：无 `text`
- 新文案：「（他把手按在书脊上。）总管亲自来的，拿的是押了王印的条子。那三个月我给了他。（停了一会儿。）给完我才想——我为什么要给。」

### 二、`story/base.json` 第 307 行（`cause` 段的 `arrive_text`）

- 原文：「雨还在下。他把手放回膝上，不再说话了。**缺的那一头他也说不清**——交换，是这件事里他唯一讲不出口的一段。」
- 建议新文案：「雨还在下。他把手放回膝上，不再说话了。**缺的那一头他留着没说**——交换，是这件事里他唯一不肯讲的一段。」
- 理由：这段没有主语、又不绑地方，会在玩家正跟伊尔玛说话的那一屏里打印；「说不清」=不知道，和修士那句「我不告诉你拿什么——那得你自己想」直接打架（r5 第 31 行的第二件事）。改成「留着没说 / 不肯讲」，只剩分寸，不剩无知；布兰自己的线也仍然成立（他讲不出口）。
- 附：同一段「他把手放回膝上」的「他」是布兰，不是伊尔玛。若想更稳，可以给它加 `arrive_when` 里的位置条件，或在句首点名——但那是改结构，超出我这一格。

### 三、（说明，不是请求）`voice_cathedral_monk_know` 我没给它补 `text`

他的两件内情现在都由我这两条接住，那一条对修士已经打不出来（对别的 47 人照旧）。补 `text` 也没有玩家听得到它的路径，所以不动；同理 `content/voice_examples.json` 里**不建议**给 `char:cathedral_monk` 加「问某件内情」那一行——`a1-layers` 要求每句 `says` 都能在规则的 `text` 里找到，加了反而多一句没人说的话。

## monk-years-8 还剩什么

1. **点名问一件修士不知道的内情（例如 `secret:kings_sleep`）之后，回来的路**：我的 C 是 `$secret` 版，理论上一并接住；实测也接住了（默认那一问与点名那一问都跑到过）。**但**：C 需要一个「他答过这一格」+ 凭据 + 没说过。若玩家点名问的那件内情是**他知道**的，A/B 分数更高，会正常答——所以不存在「被 C 抢掉」的情况。
2. **`a1-facts` 现在那两条死事实不是我的**：`hunter_heard_about_your_wolf`、`hunter_told_you_where_the_wolf_waits`（只在 `branch_hunter.json` 里设、没人读）。摘掉我三条规则重跑，还是那两条。（`a1-layers` 在我改的这段时间里红过，是 `secret_answers.*` 那批；别人补完生成链后它自己回到 0 句。）
3. **`a2-lint` 的 12 个问题是别人的**：全是 `voice_*_request` 的 `$what` 没值（生成物）。我的三条只出现在一条信息性的「同触发排在第 4 位之后」清单里——那条清单点名的是 `granary_the_monk_will_write_down…` 前面排着我，但那三条和它**互斥**（我三个 `not`），所以不是饿死。
