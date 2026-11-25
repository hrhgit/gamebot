
# chip-cond 走过的路

## 2026-11-24 16:55–17:40 奇普的三个试玩问题

先按要求的顺序读了三份：`rules/README.md`（算分那一节：`specificity*1000 + if 条数`，点名值 1000）、`checks/README.md`（尤其是「兜底的作用域」「按玩家默认的那一步验」「检查本身要能红」三节）、`records/decisions/a1.md` 最后 20 条。

### 先自己复现，不照抄根因

1. 读了 `rules/branch_chip.json`——**只有 2 条规则**（任务里写「20 条左右」，实际是 2 条；没有别的文件写 `char:tavern_boy`，grep 过 `branch_*.json`）。
2. 读了生成物里的三句：`thanks_tavern_boy_in_own_words`（`rules/characters.json:14959`）、`farewell_tavern_boy_in_own_words`（`19808`）、`does_not_care_tavern_boy_in_own_words`（`22054`）。三条都是 **0 条 `if`**。
3. 走查工具走不到金鹿客栈：`node tools/a3-play.mjs '["goto:loc:city_inn","?"]'` 在**埠头·栈桥**卡住——那条路要坐格里姆的渡船（「船不是白坐的」）。改用 `checks/kit` 的 `openGame` + `game.go`（a1-chip 本来就这么走），OK。另：这台机器上 `tail`（msys）起不来（`couldn't create signal pipe, Win32 error 5`），别拿管道截输出，直接看整段。
4. 写了个临时探针 `.probe-chip.mjs`（已删）把三种动作都走了一遍，**三个症状一次全复现**：
   - 没打招呼直接给铜板 → 「谢了。你要是问最里面那张桌子，我什么都没看见。」
   - 打过招呼（听过桌子）再给 → 那句话（但里面**没有**那张桌子）。
   - 说「巴托在金鹿客栈」→「要点什么？快点说，我这儿忙。」
   - 另外自己加验了告辞（review 没提）：没听过桌子时「走了？走快点，别回头看里面那张桌子。」——同一个病。

### 查清的三件事（都不是「哪条规则写错了字」）

- 全库 146 处 `knows(player, secret:…)`，**没有 `steward_watcher` 这一条**。也就是说「玩家知道那张桌子」这个状态从来没被记过；`branch_chip.json` 那条用 `chip_told_you_about_the_back_table` 近似，只能回答「他说过没有」。
- `tavern_boy_whispers_about_the_corner_table`（`characters.json:3316`）是问「你知道那件事吗」的那条，**只 `say` 不 `now`**——从这条路学到桌子的人，任何「你知不知道」的判据都不成立。这是没做完的那一半（见决定 chip-cond-8）。
- review 里的「马草闲聊」是 `content/chatter.json:22-27` 的背景音（巴托问马喂过了没有、奇普答它踢了他一下），不是我这条线的字。

### 动手的顺序

1. 先改数据：`chip_tells_you_about_the_back_table` 的 `then` 里加 `knows(player, secret:steward_watcher)`。
2. 再写变体（先跑一遍 `node rules/match.mjs --check`，第一种写法就红了一次：**`$thing` 在那两条里没绑上**——它们的 when 写死 `item:coin`，`say` 里却用了 `thing=$thing`；改成 `thing=item:coin` 就好了。a1-50 记过「变量绑不上整条 say 会被静默丢掉」，`--check` 拦得住这一类）。
3. 删掉一条我自己写的死规则 `chip_says_where_he_actually_is`（when 是 `at(char:caravan_master, $place)`，而巴托只在一处、那一处已经被点名规则占了 → 永远不生效）。**写完先问一句「它什么时候会赢」**，比等 a1-orphans 告状便宜。
4. 改 `checks/a1-chip.mjs`：从两段扩到七段，并让每条断言都**两面都验**（没听过不提 / 听过才提；听过之后提 / 没听过不提；不是通用话 / 有巴托 / 有那张桌子）。
5. 三次反证（改条件 → 跑 → 还原），每次还原后都跑一遍 `match --check` 确认 9 条 0 问题。

### 最后的数（都是我这台机器上跑的）

| 命令 | 结果 |
|---|---|
| `node rules/match.mjs --check rules/branch_chip.json` | 9 条规则，0 个问题 |
| `node checks/a1-chip.mjs` | 退出码 0；**7 条回话 / 7 段走法**；0 问题（原来 2 段） |
| `node checks/a1-layers.mjs` | 退出码 0；比对了 **378 句**（和 `records/checks.md` 记的一样，没动） |
| `node checks/a1-say.mjs` | 退出码 0；说法 **198 句**，规则接住 198 句（同上，没动） |
| `node checks/a1-facts.mjs` | 退出码 0；设了 **1531** 种 / 读了 **1720** 种（同一时刻把文件换回原来那 2 条再跑是 1530/1719——**我的净增量就是那一条具体事实** `knows(player, secret:steward_watcher)` 和被它读到的那一处），没人读的 0 |
| `node checks/a2-lint.mjs` | 退出码 0；输出里 grep `chip|tavern_boy|caravan_master` **一条都没有**（没新增同分） |
| `node checks/a1-orphans.mjs` | 退出码 0；孤儿 0、自给自足 0、走不到的兜底 5 条（都是别人的通用兜底） |
| `node build/bundle.mjs` | `web/world-data.js` 写好了（当时 **2350** 条规则；二十分钟后别人又在写，收到 **2403** 条——见下面「别人的世界在动」） |

### 17:10 别人的世界在动（这条要记住）

收尾时再跑一遍，`a1-layers` 从 0 变成 **1**（16 句 `secret_answers.*` 没接上），`bundle` 从 2350 跳到 **2393** 条规则。查了文件的修改时间：

```
content/voice_examples.json   17:05:20
rules/characters.json         17:06:18
rules/branch_chronicle.json   17:06:22
rules/branch_chip.json        17:05:03   ← 我
```

是**别人正在生成 secret_answers 那一层**（`voice_examples` 先写、`characters.json` 后生成，中间有一段时间两边对不上）。16 句里**没有一句是奇普的**，我的规则里也没有一个字进 `voice_examples`——所以这条红不是我的。

同一时刻 `a2-lint` 也从 0 变成 **1**：它报的是 `voice_*_request` 的 `say` 用了 `$what` 而 when 里没绑（smith、innkeeper、caravan_master、queen……一长串），是**重新生成的那一批**；`a2-lint` 输出里 grep `chip`/`tavern_boy` 一条都没有。

中间还有一分钟更糟：`rules/branch_hunter.json` 正被写一半（`ConvertFrom-Json` 抓不到、`node -e` 一次说好一次说坏），于是 `a1-chip` 直接退 **2**（`openGame` 加载规则时 JSON 报错，被这条检查自己的 `uncaughtException` 接住，判成「检查自己坏了」）、`a1-layers`/`a1-say`/`a1-facts` 各退 1，报的都是同一行 617 的 SyntaxError。**看到一整排检查同时红、报的是 JSON 语法错、而 `match --check` 你的文件还是 0 问题——先等一分钟再跑，不要去改世界。**

**判据**：这种时候不要「顺手修别人的红」，也不要把它算进自己的交付里；把**时间戳和那些红都是谁的（规则 id）**写下来，交给人看。我这边同一时刻 `a1-chip` 仍然 0（重新生成过的 `characters.json` 里那两句还是原文，我的规则照旧压着它们）。

### 一句话的复盘

这三处听起来是三个 bug，其实是**同一个**：这条线没有「玩家知道什么」的状态，于是所有「他该不该说」都靠*某一条规则有没有跑过*来近似。补上那个事实之后，三处都变成「一条 when + 两条互斥的 if」，既不用凑条件，也不用抢文件顺序。

