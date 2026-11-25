# monk-years 走过的路

任务：修伊尔玛（`char:cathedral_monk`）那三个试玩问题（`records/review-2026-11-24-r5.md` 第 31 行）。

## 一、先读，再量

读了 `rules/README.md`（175 行）、`checks/README.md`（378 行）、`records/decisions/a1.md` 最后 20 条，然后按任务给的三个位置去核：

- `rules/characters.json`：`voice_cathedral_monk_know`（8869 行，`if` 两条、`then` 只有 `{say}` 没有 `text`）、`does_not_know_cathedral_monk_in_own_words`（18600 行，好句子，留着）、`_again`（1821 行，任务是别改）、`monk_irma_admits_the_pages_were_taken`（3283 行，**这条是复述的真凶**，任务里没点它）。
- `rules/branch_chronicle.json`：76 行那条（「还」）本身没问题；50 行的「那个字我不能替你解」的「不能」是唯一一处把「不肯说」写软的。
- 他的两件内情在 `data/world/50_state.json` 里是硬编码的：`knows(char:cathedral_monk, secret:chronicle_gone)` / `secret:missing_records`。

**复现**（第一件事不是改，是让它出声）：用 `createGame` + `game.handle` 走菜单——open 伊尔玛 → 说话 → 问一问 → 问对方知不知道这件内情 → 先点人（`w0:char:cathedral_monk`）→ 再点内情：

```
=== ask secret:chronicle_gone
你问伊尔玛：「你知道年志那三页去哪了？」
伊尔玛回答：「我知道年志那三页去哪了。」
伊尔玛告诉你：「我怕塞维尔。」
=== ask secret:missing_records
你问伊尔玛：「你知道缺了三个月的那本年志？」
伊尔玛（点头）回答：「我知道缺了三个月的那本年志。」
```

两件内情，同一句形状。**而且 chronicle_gone 那一路连 `knows(player, secret:chronicle_gone)` 都没落下**——照 `content/story.json` 的 `clue:monk`，这件内情本该由他给出；玩家的账上一直没有它。顺手补上了。

## 二、第三件事（旁白「他也说不清」）是怎么找到的

先 grep 关键词：`说不清` / `拿什么` / `你自己想` / `说不上来`，`rules/` 里没有一处是修士说「他自己也说不清」。于是换问法：**这句话一定是玩家看得见的字，而不一定在规则里**。全库 grep `说不清` → `story/base.json` 第 307 行：

> 「雨还在下。他把手放回膝上，不再说话了。**缺的那一头他也说不清**——交换，是这件事里他唯一讲不出口的一段。」

它是 `cause` 段的 `arrive_text`：**没有主语、不绑地方**，阶段一推进就在那一屏打印。我用 `seat(['knows(player, secret:kings_sleep)')` 跑了一次「问你知道什么」，屏幕上原样出现：

```
你问伊尔玛：「你知道什么？」
伊尔玛：「不知道。记录里没有这一条——我查过。」
雨还在下。他把手放回膝上，不再说话了。缺的那一头他也说不清——交换，是这件事里他唯一讲不出口的一段。
```

「他」本来是布兰（手放回膝上的是跪在祭坛前那位），可它紧跟在一句对着伊尔玛的话后面，玩家读成伊尔玛。这就是试玩说的「说『那得你自己想』，旁白却写他自己也说不清」。

**这个文件不归我改**（`story/base.json` 在禁改清单里），所以：人话这边我做两件事（「不是我不知道」/「不能→不」），那份旁白写成落盘建议（决定文档 monk-years-7）。

## 三、写规则时的三次改法

1. **第一版**：三条规则，A 带一次性锁（`chronicle_the_monk_said_which_months_are_missing`）。跑第二遍问同一件事——`伊尔玛告诉你：「我知道缺了三个月的那本年志」`。**锁一开，就掉回 `ask_open_knows_found`（talk_fallback）那条 tell 句**，正是被投诉的形状。→ 把锁和那个事实整个删掉，宁可让他把同一段说两遍。
2. **让路给 b7**：A 和 `granary_*` 的三条同触发。第一版只挡了两条（`not the_chronicle_disagrees…`、`not the_granary_is_public`），第三格 `you_hold_his_three_years` 我用 `not you_hold_his_three_years` 让开——实测那一格（手里是原本、总管又没说「数目是抄出来的」）掉回「我知道…」。改成 `not the_steward_says_the_numbers_were_copied_out`：那一格由我接住，b7 真正要说的那一格（两条都成立）仍然归它。**四个状态逐个跑过**，听到的分别是三句 b7 原文 + 我的那一句。
3. **C 的分数**：第一版用 `{ask: knows($self, $secret)}`（specificity −2），对 `does_not_know_…_again`（−2,000 + 2）只赢 **1 分**。1 分的赢法等于「谁下次给 `_again` 加一条条件就静默失效」，于是把主语写成 `char:cathedral_monk`（specificity 0）→ 赢 2001 分。**而且这一改顺带把「点名问」那一档也接住了**（`$secret` 绑得上具体词），不用写孪生。

## 四、检查：两头都验

第五段四条断言（见决定文档）。反证做法照 `checks/README.md` 的「检查本身要能红」：把三条规则临时摘掉（先备份到 `_backup_branch_chronicle.json`）、跑、还原（`identical: true` 比过字节）。红出来的三条就是试玩报的那三句（原文抄在决定文档 monk-years-5）。**摘掉之后第五段只剩第 3 条绿**——说明「没有凭据就没有下文」那条本来就成立，不是新规则带来的假绿。

## 五、跑过的数与结果

| 命令 | 结果 |
|---|---|
| `node rules/match.mjs --check rules/branch_chronicle.json` | 8 条规则，0 个问题（exit 0） |
| `node checks/a1-chronicle.mjs` | 五段全绿（exit 0）；摘掉我的三条 → 3 条红（exit 1） |
| `node checks/a1-say.mjs` | 说法 198 句 / 接住 198 句、查了 8/51 人，「没有发现问题」（exit 0） |
| `node checks/a1-facts.mjs` | 一开始绿（设了 1573 种 / 读了 1773 种，没有「设了但没人读」）；最后跑成 **exit 1**，但两条死事实是 `branch_hunter.json` 的（`hunter_heard_about_your_wolf`、`hunter_told_you_where_the_wolf_waits`，只在那个文件里设、没人读）。**摘掉我三条规则重跑，还是那两条**——不是我的；我的两个事实（`knows(player, secret:…)` 与 `chronicle_the_monk_opened_the_ledger(player)`）都在自己的 `if` 里被读。闸门死条件 0 |
| `node checks/a1-brackets.mjs` | 看了 2539 段玩家会看到的字，括号都收好了（exit 0） |
| `node checks/a1-layers.mjs` | **现在 0 句漏（385 句比对，8 句靠触发现有规则放行，exit 0）**。我改的那段时间它是红的（`secret_answers.char:queen/maid.secret:kings_last_words`、`char:steward.secret:castle_sealed`，来自 17:05 有人改的 `content/voice_examples.json` 与 17:08 重生成的 `rules/characters.json`）；我把三条规则摘掉重跑，红的一样在，所以那份红不是我的。之后别人补完生成链，它自己回到 0 |
| `node checks/a2-lint.mjs` | 12 个问题 + 40 条提醒，全是 `voice_*_request` 的 `$what` 没值（别人的生成物）；我的三条只出现在一条信息性的「同触发排在第 4 位之后」清单里，而那三条与它**互斥**（我三个 `not`），不是饿死 |
| `node build/bundle.mjs` | 写好了 `web/world-data.js`（1626 KB，2417 条规则），exit 0 |

## 六、别的成员同时在改，撞了三次

- `rules/branch_hunter.json`（`JSON.parse` 报 line 617）、`rules/story_sealed_door.json`（line 24 字面量里有换行）——两次 `createGame` 起不来，都不是我的文件；按 `engine/load.mjs` 的报错原文判断是「有人正在写它」，等一会儿再跑。
- `rules/characters.json` / `content/voice_examples.json` 在我这段时间里被重写过两次（17:05、17:08），所以 `a1-layers`/`a2-lint` 的绝对数字每跑一次都在变。**报别人名下的红，要能证明跟自己无关**——我的做法是「把自己的改动摘掉，看那个红还在不在」。

## 七、走查（真的一步一步走）

`tools/a3-play.mjs '["goto:loc:cathedral"]'` 走不到：渡口那道闸门（`east_bank_wharf`，格里姆收钱）`goto` 不会替你谈。所以用 `createGame` + 真菜单从开局走到大教堂：**16 步**，闸门那一格用「问他能不能带我过去」（`place:0`）把话说完，他让开了，才过得去。到了之后（天已经黑了）原样演一遍，真局里的顺序：

```
北: 你往北走到了大教堂。彩窗变成几块深色的方。长椅上没有人，只有最前面那个位置还跪着一个人，一动不动。
伊尔玛：「这里要安静。……你也是来要东西的？」

一、问「你知道年志那三页去哪了」
   伊尔玛：「（他把手里那张纸放下，压平。）不是我一个人经手的。总管亲自来的。…给完我才想——我为什么要给。」
   -> knows(player, secret:chronicle_gone): true   ← 原来这一路什么都不落
二、问「你知道缺了三个月的那本年志」
   伊尔玛：「（他没有马上答，先把桌面上的纸对齐。）抄过。…缺的是大旱第三年的秋——三个月，三页。…我以为它是虫蛀。」
   -> knows(player, secret:missing_records): true
三、问「你知道什么」（默认那一项）
   伊尔玛：「不知道。记录里没有这一条——我查过。」
   -> answered_off_limits: true
四、再问一遍（这一步他身上已经有凭据了：刚听过「那三页被谁拿走」）
   伊尔玛：「（他把笔搁下，先看你，再看门口。）上回我推回去了。…查的时候，我翻见一处不对：大旱那一年，年志少了三个月，三页。」
   -> opened_the_ledger: true
五、当着他的面翻旧年志（真的 open → read）
   「……秋，大旱第三年。王祷于静湖。归而雨。」下面少了三页。…
六、再问一遍 -> 「（他没有接你这句话。）你问的这些，有的我管不着，有的我不想管。」（回来路只说一次）
```

补一条反证记在这里：把「不是我不知道：」从规则的 text 里删掉（其余不动），第三段立刻红，**红的那条消息里同屏就有**「我不告诉你拿什么——那得你自己想」+「缺的那一头他也说不清」——试玩说的那句撞车，被检查原样打了出来。还原后 `identical` 比过字节。

**这一步发现了一件我没预料的事**：第四步就响了，因为「听过那三页被谁拿走」也算一样凭据——所以真局里最常见的那条路，是「先问年志、再被推回、再问一遍」。检查里那条「手里什么都没有再问一遍 → 不许有下文」是在**干净的局面**上验的（第五段开头 `seat()` 什么都不塞），两条都对：**凭据是那条路，不是次数**。已经写回决定文档 monk-years-4。

**这不是「把人挪过去」的验法**：玩家自己在路上走过一遍，到大教堂时天已经黑了；后面那四问全是在这一局里接着说的。
