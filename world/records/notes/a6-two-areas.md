# a6 的两片地方：速查

谁要接银冠堡·后廊或柳渡·西野的东西，看这一页就不用读两个分件。

## 分件

- `content/parts/a6-watch.json` —— 银冠堡·后廊（4 个地方：堡后柴院、厨房、值夜室、马厩），3 个我的人物：蓟（厨娘）、韦七（老值夜）、贝恩（马夫）。
- `content/parts/a6-field.json` —— 柳渡·西野（1 个地方：田头），1 个我的人物：老简（佃户）。
- 自检：`checks/a6-watch.mjs`（31 条）、`checks/a6-field.mjs`（24 条）；`checks/a6-ids.mjs` 是我登记的编号检查（全分件重号、悬空菜单、完全相同的路）。

## 怎么进

- **银冠堡·后廊**：a1 的 `loc:castle_gate`（外庭）→ 1 拍的 walk 到 `loc:castle_backyard`。这条路的 `dir` 写的是 `in`（菜单上叫「绕到堡后去」），不是 east/south。堡后到厨房要先在柴院「等到堡后没人」（写 `night_back_waited`），厨房小铁门才留缝。厨房 → `loc:castle_watch`（值夜室）、`loc:castle_stable`（马厩）。厨房 → `loc:castle_stair` 是 `how:"action"`——不在路列表里，靠厨房菜单里的行动上去（端托盘 / 用钥匙 / 后楼梯判定），写 `stage:"castle"` + `castle_inside_by_night`，接 a1 的 `loc:king_room`。
- **柳渡·西野**：`loc:liudu_gate`（柳渡村口）往西一条 2 拍的 walk，加一条回头路。自成一个 area，不和柳渡别处同区。
  「西野」这个词第一次出现不在田里，在客栈：a3 的玛尔塔 talk 里「问她村西那块田」——「老简一个人在那儿，跟个草人作伴」「你要往西去，路过就看他一眼」。**删这句之前先看 `checks/a6-field.mjs` 第十七条**（它读这句，删了会先红）。

## 大纲文件的形状（踩过）

`records/outlines/a6.json` 顶层只能有 `blocks` 和 **最多三条 `next`**。超了整份文件作废、11 个块全部失效，还会连带报一串「XX 未登记到大纲」的假红。写完跑一次：

```
node -e "import('./checks/lib/outlines.mjs').then(m => console.log(JSON.stringify(m.readOutlines(process.cwd()).problems)))"
```

格式细则见 `records/notes/outlines-howto.md`（a10 写）。

## 老简的菜单是分组的

`menu:lao_jian` 顶层只有 5 组（`grp_field_rent` / `grp_settle` / `grp_after` / `grp_son` / `grp_himself`），具体选项在组里（内嵌子菜单）。**组跳不花拍**（`back` / `open:…` / 带 `menu` 的组入口都是 `step:false`，引擎 `engine/simulation.mjs` 335、340 行）——所以经过这一屏的起点只多了选项序列，不改变耗时。谁要在这里加选项，加进对应的组里，别加在顶层。

## 我写的键（别人可以读）

- `watch_name_kept` / `watch_name_told_luoen` / `watch_name_sold` / `watch_name_struck` / `watch_name_left` —— 值夜簿那条线的五个收场。**已有人读**：a1 的洛恩读 told。
- `watch_key_taken`（钥匙在玩家手上）、`saw_wei_qi_sign`（撞见他签簿）、`watch_book_seen`（翻过簿子）。
- `hay_changed` / `stall_cleared`（贝恩那一格草）、`purse_out_seen` / `purse_stayed_home`（他出后门/没出）。
- `seed_kept` / `seed_sold` / `seed_hidden` / `seed_taken` —— 西野四个收场。**已有人读**：a3 的玛尔塔读全部四个。
- `rent_cleared` / `rent_route_known`（租清了、收租的走法）、`seed_spilled` / `seed_gathered`（撒了/捧回）。

## 谁在读我的键

- a1（洛恩）：`watch_name_told_luoen`——告诉洛恩以后他多一句「那钱我不要人替我给」。
- a3（玛尔塔）：`seed_kept` / `seed_sold` / `seed_hidden` / `seed_taken`——客栈里「问西野老简家那袋种粮」。
- 这两个分件都只读、不写我的键（2026-11-27 扫过一遍全部分件确认）。

## 我读别人的键（改的时候叫我）

- a1：`rain_stopped`（雨停两版）、`regent_sealed`（换主，值夜室/厨房/马厩/西野各有版本）、`luoen_let_in` / `inside_castle`（由头）、`seville_roster_told` / `seville_ledger_priced` / `seville_ledger_shut`（蓟说总管那句）。
- a8：`courier_no_horse`（贝恩说北边来的人换不到马）。
- 我只读，不写这些键。

## 拍数（排定时事件要看这个）

**同区走动也是一拍**（`engine/simulation.mjs:117-118`：同区的地点被生成成 `length: 1` 的 `go:`）。我这片的实际拍数：

| 走法 | 拍 |
|---|---|
| 外庭 → 堡后（way，dir in） | 1 |
| 堡后 → 厨房（way） | 1 |
| 厨房 → 值夜室（同区） | 1 |
| 值夜室 → 马厩（同区） | 1 |
| 厨房 → 西侧楼梯（菜单行动，how:"action"） | 1 |
| 柳渡村口 → 柳渡·浅滩（同区） | 1 |
| 浅滩「涉水」过河（a2 的菜单行动） | 1 |
| 柳渡村口 → 西野（way，length 2） | 2 |
| 西野 → 村口（way，length 2） | 2 |

## C 之后：找人要先走到地方

同一区里，人物的 `go:char:*` 快捷项**不再出现在主屏**（C 的规则）。要在检查或走法里找到某人，先走到他所在的地点，再 `open:char:*`：

- 老柯在 `loc:liudu_inn`（客栈）
- 玛尔塔也在 `loc:liudu_inn`
- 我这几个人各在自己那间屋里（蓟在厨房、韦七在值夜室、贝恩在马厩、老简在西野）

`present` 的判据（a9 定版）：**看这东西有没有 `places` 记录**——有的人和物能用；只靠「在谁手上」存在的（没有任何 `at`）恒假。携带时也要能打开的写 `{or:[{present:"item:bread"},{has:"item:bread"}]}`。

## 定时拍（世界自己走）

- 16 起每 24 拍：蓟端托盘上楼（`ji_tray_up_seen`）。
- 14 起每 6 拍：韦七签簿（只在玩家在值夜室时写 `saw_wei_qi_sign`）。
- 30 起每 24 拍：贝恩牵马出后门（只在玩家在堡后时写 `purse_out_seen`）；没把那一行划掉才是这条，划掉走 `purse_stayed_home`。
- 30 起每 6 拍：洛恩夜里出后门——这条还要玩家在柴院（`present player at loc:castle_backyard`）且 `luoen_went_out` 没写过；30/6 只是检查窗口，不是「到点就出」。
- 第 24 拍起每 8 拍：收租的车来（要先「问过东家」写 `rent_warned`）。**两条收租事件都不要求玩家在场**：人在路上也会当拍写 `seed_taken` + `rent_cleared`，`text_at` 只管旁白；人第一次站回西野时由 tick 规则 `look_the_field_taken` 让老简说一句车辙。谁要接这条，别以为「没人在场就不会结算」。

## 登记的起点

`watch-backyard`（堡后入口）、`luoen-word`（听过洛恩那句话）、`dark-watch`（翻过簿子）、`watch-kept`（逼问出真相）、`watch-key`（拿着钥匙）、`watch-kept-proof` / `watch-told-proof` / `watch-struck-proof` / `watch-sold-proof` / `watch-left-proof`（五条证明）、`watch-after-rain`（雨停）、`watch-bowl`（门口那只碗）；`west-field`（西野入口）、`west-field-kept` / `west-field-hidden`（老简菜单）、`west-field-paid` / `west-field-handed` / `west-field-buried`（三条证明）、`watch-and-field`（一条路走到底：西野垫租 → 浅滩过河 → 城堡后廊 → 瞒着）。

## 值夜室门口那处「去厨房 / 找蓟」：同层不重叠，跨层信息重复

按 `engine/terminal.mjs` 的分组实算（a13 给的分法，`open:`→主屏 nearby、同区人/物→展开 shortcuts、地点→主屏 routes）：

- 主屏 routes：去银冠堡·厨房（蓟在那儿）／去银冠堡·马厩（贝恩在那儿）
- 主屏 nearby：查看值夜室／和韦七打交道／翻簿子
- 展开 shortcuts：去找蓟这个人／去找贝恩这个人

**主屏 6 项**（routes 2 + nearby 3 + 「列出这一带的人和东西」1；报数要说清含不含它）。

**同一层里不重叠**（地点在 routes、人在 shortcuts，玩家不会并排看见）；但**跨层信息重复**——主屏括号已经写了「（蓟在那儿）」，展开又说「去找蓟」，两个玩家都指这一点。

内容侧只能改字（`goLabel`），删不掉同区地点那条引擎生成的条目。**没修，别在别的页上写已修。**

## 大纲自查有一处盲区

`node -e "import('./checks/lib/outlines.mjs').then(m => console.log(JSON.stringify(m.readOutlines(process.cwd()).problems)))"` **只查大纲自身形状**，查不到「内容里有、大纲里没有」。我一直看到它是 `[]`，而基础曾经红过 `char:peer`。

所以：**它绿 ≠ 大纲对得上**。新块要先落内容、再登记大纲；两边对不上时看基础那一栏，不要只看这句。

## 通过状态只对改动前成立

**b15（值夜簿）第 25 次通过，之后我又改过内容**（面包进手、值夜室与马厩各补一片常在的叶子、贝恩会走开、蓟四条标签）。按 a9 的规矩：**不重交**——重交若证明与改动有细微不符，会把真结论覆盖成「未计数」（a12 的 b30 就是这么被刷掉的）。

所以 **b15 的「通过」只对那次改动前的版本成立**；改动后的版本由 `checks/a6-watch.mjs`（39 次断言）+ `checks/a6-field.mjs` 第三十一条（八条证明起点对着当前快照走到各自收场）兜着。

**b19（西野）** 没拿到过结论，排在队列尾（a8 之后），等 a9 点名字再交。

## 有意留白（别替我填）

- 老简的儿子去了哪儿、回不回来——只写了「两年前跟人去城里做工，年里捎过一回钱，后来没信」。
- 贝恩他爹那匹马被谁牵走的、牵到哪儿——只写了那格空着、账上还写着有。
- 韦七每月送的钱给的那位「阿洛的婆娘」姓什么、住哪儿——只写了城西布铺后头、袖口总是蓝的。

## 留着的开口

- 西野那袋种粮的四个收场，谁都可以在别处接一句（a3 已经在客栈接了）。
- 值夜簿那边，总管买不买、洛恩知不知道，都由玩家那一步决定；a1 的洛恩和总管各有版本。
- 后廊没有铁匠/药铺那类经营，谁想加一间屋子（洗衣房、库房）跟我说一声，我把区里的路留出来。
- a10 的「空仓」支线在我的 `menu:castle_stable` 里钉了一块木牌（`a10_board`，读他的 `granary_stable`、写 `granary_stable（a10 的键）`）；他还要再加一条揭发收场（`granary_exposed`）以后的版本。这些是他的键，我只留位置。

## 文字层面的验证状态

**结构已验、文字未验**——这是我这片所有内容当前的真实状态，别当成「都验过了」。

- **结构**（三向断言、反事实、登记起点重放、跨片回响）：机器可验，已验，见 `checks/a6-field.mjs` / `checks/a6-watch.mjs`。
- **文字**（一句台词该不该这么说、沉默够不够玩家自己读得出、入場那一眼勾不勾人）：**只有玩家能看出来**，而 `player_reaction` 路由 400，**当前无样本**。

所以：**通过检查 ≠ 写得好。** 检查证明的是「走过去以后对」，不是「读起来对」。
