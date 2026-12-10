# a1 交接收尾（本轮）

## 本轮改了什么（都已落盘）

**内容（会改变玩家看到的东西）：**
```
四处 A 层空门各补一对「由世界状态分」的兜底读物，两版 changes 都为空：
  menu:liudu_ferry   look_landing_again / _after    分界 rain_stopped
  menu:ni            see_ni_again / _after          分界 child_helped
  menu:herb_market   look_market_again / _after     分界 child_helped
  menu:li            look_li_again / _after         分界 coat_opened_player
```

**起点（证据，不改变世界）：**
```
今晚共新写 17 条，我名下现 74 条。与四处空门直接相关的四条：
  ferry-look-again / market-ni-again / market-walk-again / queen-li-again
它们各证「那一屏点不完」——最后一步是重复点常驻那一版（零 changes）。
```

## 实走证据

```
records/audits/empty-door.mjs  →「没有空门。」（全部 369 条登记起点、3502 个第一层入口）
四处兜底连点三次         → again → again（第一版）/ again_after（雨停后），第三版起不消失
11 份检查                → 全 exit=0（最后一次完整跑是在删除死代码之后）
备份 --check             → 逐字节一致
```

## 未验的范围（交给下一个人）

**① 四人兜底里，`_after` 那一版没有一条起点实走过。**
**理由：它们要求 `rain_stopped` / `child_helped` / `coat_opened_player`，而我的起点走不到那些状态。**
**所以「第二版正文能被玩家读到」目前只有 `shown_when` 的互斥性证明（一版含 not fact，一版含 fact），没有实走证据。**
**a9 的分类里这属于「可达但本地走不到」——maintainer 报过 `rain_stopped` 可由 a1 的 flat-return 实走到，但那条路回不到柳渡。**

**② 删死代码之后的 FLOOR 是公式算出来的新下限：**
```
a1-ferry 531 / a1-coat 302 / a1-purse 219 / a1-mainline 243 / a1-ending 478
```
**它们都等于「行数 − 最小节 + 1」，与口径一致；而数值比删之前低，是因为文件真的变短了。**

**③ 我删掉的 15 处 `__heldBy` / `__numIs` / `__assertView` 是「定义了但零调用」——**
**其中 `__assertView` 在 `a1-market` / `a1-ending` 里已被接上（8 处调用），其余四处是死代码，已删。**
**这一项属于脚本清扫，本轮不再展开。**

**④ 断言分类 / 分母 / 前摄-死代码那几格，本轮只做到「记下来」，没有改动它们的判据。**
**⑤ 一条给下一个读 `a1-starts` 的人：我的重放器不核「我在哪一屏」，因为我不需要。**
**它每一步从【当前 position】里取 id（`pick(p, id)`），找不到就报「没有这一项」——错屏立刻显形。**
**而 a9 报的那种错（脚本自己调 `enter()` / `back()`，位置被脚本静默改变，于是「换了一屏」看起来像「换了一版」）在 `a1-starts` 里不会发生：它从不自己移动位置。**

**⑥ 兜底项的能力上限（a9 收口，我不打算再试）**
**零 `changes` 和「同一次世界里每次不同」在这个引擎里互斥 —— 因为「第几次」只能靠 fact 记，而记了就会自己关掉自己。**
**所以我把四处做成「两版由世界状态分」已经是这一层能做到的上限。**
**不要再试图让它们「每次不同」——今晚三次（我的 again/again_twice、a17 的两版、a11 的四环）都停在同一面前。**
**⑦ 第①条我复验过一部分，而结论比原来更硬：柳渡那一版在雨停后【玩家真的看不到】。**
```
实走：flat-return（雨已停）→ go:loc:lake_north → way_lake_west → go:loc:road_north
     → go:loc:east_landing → 那里只有 road_north / way_shrine_in / way_bank_in / way_lake_east
而 a1-ferryman 的 ways 只有两条：east_landing ↔ road_north
→ 所以柳渡在地图上只有两条腿，都通 east_landing，而 east_landing 回不了柳渡
```
**所以 `look_landing_again_after`（雨停版）虽然 `shown_when` 正确，玩家走不到它 —— 那不是缺陷，是柳渡是窄口（决定 a1-14 早就写过）。**
**而药市/妮/莉那三处的 `_after` 需要 child_helped / coat_opened_player，那两个状态在同一局里能拿到吗 —— 我没有复验，留给下一个人。**
**⑧ 第①条现在有一条实走证据了（药市那一版）。**
```
market-walk-around（读过药市 → knows herb_market_seen）
→ 打开 sick_mother → ask_child → give_coin → carry_child（child_helped）
→ 退回 walk 层 → 打开药市 → look_market_again_after 出现
→ 读到的正文：「空着的那处铺了一张新席，席上摆着一只小碗，碗里有半碗水。没人坐在那儿，也没人去收。」
```
**所以两版互斥是真的，而第二版在真实局面里读得到。**
**剩下三处（柳渡 / 妮 / 莉）的情况：**
```
柳渡  雨停后玩家回不到柳渡（ways 只有 east_landing ↔ road_north）→ 结构上读不到，第⑦条已写
妮    要 knows ni_windows + child_helped —— 同一条路线里能不能凑齐，没复验
莉    要 knows appearance:char:li + coat_opened_player —— 没复验
```
**⑨ 妮那一版也有实走证据了（第二条）。**
```
market-coin-carry（child_helped=true，而 ni_windows=false）
→ 打开 ni → see_ni_daily（拿到 ni_windows）
→ 妮的菜单里出现 see_ni_again_after
→ 正文：「她把一只罐子腾出来，罐口朝那边放着。花苞还在罐里，没动地方。她看了那罐子一眼，又把它挪回原处。」
```
**而这条路线有个条件冲突值得记：**
```
market-ni-flower（买花那条）会把钱花掉 → give_coin 不可用 → 拿不到 child_helped
所以「读过妮的花 + 帮过孩子」在一条路线里要靠 market-coin-carry + 再读 see_ni_daily，不是 market-ni-flower。
```
**剩下两处（柳渡 / 莉）：柳渡结构上读不到（第⑦条）；莉那条没复验。**
**⑩ 莉那一版也有实走证据了（第三条）。**
```
coat-read（coat_opened_player=true，appearance:char:li=false）
→ 打开 li → look_li（拿 appearance:char:li）
→ 莉的菜单里出现 look_li_again_after
→ 正文：「她不在门里侧了，站在窗跟前，手里捏着一根线头，捏了很久也没剪。」
```
**而「线头」是因果：她手里那根线是从拆开的外袍上来的。**

**⑪ 四处兜底的实走状态现在全了：**
```
柳渡  结构上读不到（ways 只有 east_landing ↔ road_north）—— 不是缺陷，是窄口
妮    实证（第⑨条：market-coin-carry + see_ni_daily）
药市  实证（第⑧条：market-walk-around + 帮孩子）
莉    实证（第⑩条：coat-read + look_li）
```
**所以交接里第①条「四个 _after 版没有实走证据」已经从「全部没有」变成「三条实证、一条结构上读不到」。**
**⑫ 更正第⑦条：柳渡的雨停版【能走到】，我之前写「结构上读不到」是错的。**
```
原因：a2 后来加了一条 way（from loc:east_landing to loc:liudu_ferry），
      我上次走的时候还没有 —— 所以我当时看到的「只有两条腿」是那个时点的世界。

现在实走：flat-return（雨已停）→ lake_north → way_lake_west → road_north
        → east_landing → way_landing_back → 柳渡 → look_landing → look_landing_again_after
正文：「雨停之后水面沉下去一截，露出桩子底下那个绳结，泡得发白发胖。
      叶子还在打旋，可是不快了。上游那一段的水声反而更清楚了。」
```
**而这条更正本身就是 a8 那条闸的同族：「我写下时是对的，而世界走了」——** 只不过这次走的是**别人**改的世界。**
**所以「我走不到」这个结论，任何时候都得带一个时点：我是在哪个版本的世界上走的。**

**⑬ 四条兜底现在全有实走证据了（四条全）：**
```
柳渡  第⑫条：flat-return + way_landing_back → look_landing_again_after
妮    第⑨条：market-coin-carry + see_ni_daily
药市  第⑧条：market-walk-around + 帮孩子
莉    第⑩条：coat-read + look_li
```
**⑭ 发现一个全局盲区：指纹只算 choice，不算 outcome —— 所以「换了档」在指纹上完全看不出来。**
```
我这一轮补了三条起点：market-haggle-herb / -free / -no
它们只差最后一步的 outcome（partial / success / failure），
而三者的 sha256 指纹完全相同（acfbfa57）—— 走出来的正文却完全不同。
```
**而这不是我这一处的问题：notes 与 a1-starts 的两条通道都是 choice-only。**
**所以「某条起点的 outcome 写错了」这件事，指纹永远查不出来；只有重放走得通/走不通能查，而重放对三档都走得通。**

**为什么我没改口径**：改了会和 notes / 常量表的一致性断掉（那三处都是 choice-only）。
**而正确的做法是加第三条通道（含 outcome），不是改前两条** —— 而这一轮我有更要紧的事，先记下来。

**⑮ 而我这一轮补的三条起点给了一个证据：**
```
同一个选项的三个概率档，各有自己的正文与后果：
  success →「拿着吧，一枚也别给。别跟隔壁摊说。」
  partial →「替的那味，多给你一把。多了会拉肚子，别整包倒。」
  failure →「一枚。不讲价。」
而全库 67 个带 check 的选项里，haggle_herb 原来一档都没被走过。
```
**⑯ 我这五个带 check 的选项，三档全部走过（今晚做完的）：**
```
force        success（夺到桨、过河）/ partial（桨断在河心）/ failure（船被水带走）
stop_him     success（他停下了）/ partial（看了不肯动手，站墙根一刻钟）/ failure（绕开，没看那个孩子）
haggle_herb  success（一枚也别给）/ partial（多给一把，别整包倒）/ failure（一枚。不讲价）
snatch_herb  success（抓一把就走）/ partial（拿走一半，别让我再看见你）/ failure（抓贼，有人记得你的脸）
slip_in      success（进去了）/ partial（门房「哎」了一声就没再喊）/ failure（拽回雨里，门在身后关上）
```
**对应起点：ferry-force-oar / market-cassian-stood + market-stop-failed / market-haggle-* / market-snatch-caught / castle-slip-seen + castle-slip-thrown。**

**⑰ 第三通道已经加进 a1-starts（含 outcome 的指纹）：**
```
实测（把 castle-slip-seen 的 outcome 从 partial 改成 success）：
  choice-only 指纹  d1c7d6c9d834  → 完全不变
  第三通道          3cf5fd81bf9c  → 5c99fb5fce7d（变了）
```
**所以它不是「多算一个数」，它是唯一能分开「同一条路走不同档」的那条。**
**而前两条没动（要和 notes / 常量表保持 choice-only 一致）。**
**⑱ 更正一处我这一轮报错的「结构性不可达」：地窖走得到。**
```
我扫了 ways=0、move=0，就下结论「loc:chapel_cellar 从任何起点都进不去」。
而 a7 和 a11 都实走了一遍：同 area 的两个地点天然互达（各 1 拍），引擎自动生成 go: 选项。
  loc:chapel_cellar 的 area 与 loc:big_chapel 相同（银冠城）→ 站在大教堂那一屏就有「去大教堂·地窖」
→ 所以第三条档我漏了：way / move / 【同 area 直连】。
```
**而实走路径：**
```
药市 → big_chapel → chapel_cellar → open:loc:chapel_cellar → look_nail → take_edge
→ back（退回教堂层）→ go:char:irma → open:char:irma → show_ira_edge
正文：「她接过去，对着窗口举起来看。『这不是他的字。』她说，『纸是我们的。』……
      『教堂的印是圆的。这个有角——上面的人才盖这种。』然后她把它还给你：『我只管抄。』」
```
**所以 show_ira_edge 现在是第②类（条件能凑齐，但原来没人实走过），不是第③类（条件凑不齐）。**

**而这条错法的教训（和今晚那几条同族）：**
**「我扫了两档就说第三档不存在」—— 而判据读的是我以为的机制，不是我读过的机制。**
**⑲ `pay_him_north`（给他三枚铜板让他走这一趟）在现有世界里永远不出现。**
```
它的条件：cassian_son_asked ∧ not (cassian_went_north ∨ cassian_forced_north ∨ cassian_stays)
而 cassian_son_asked 只有两个来源：
  cassian_son_north（在 cassian-north 那条线上）→ 同一屏还会 urge_him_north → 写 cassian_stays
  cassian-forced 那条 → 写 cassian_forced_north
→ 所以「son_asked 成立」和「三个 north 事实都不成立」互斥
```
**我试了三种组合（son_letter + tell_pages、cassian-north + old_ledger + son_letter + tell_pages）都走到 4 枚铜板而 `pay_him_north` 仍不出现。**

**而这是「条件凑不齐」还是「我的路线没覆盖到」？**
**按 a9 的三类，它是第③类（条件在现有局面里凑不齐）—— 而理由是结构性的（两个条件互斥），不是我没走到。**
**而要不要修（改 `pay_him_north` 的条件，或者给 `son_asked` 再加一个不写 north 事实的来源）是内容判断，不是路线问题。**
**⑳ 更正第⑲条（`pay_him_north`）：它能走到，而我上一轮报错了。**
```
我上次说「son_asked 和『三个 north 事实都不成立』互斥」——
而真因是：cassian_son_north 之后【还有一步 urge_him_north 才写 stays】。
所以停在 urge_him_north 之前，pay_him_north 就出现（虽然先是 disabled：「你身上凑不出三枚」）。
而 tell_pages 给 2 枚铜板（它要 yearbook_gap，来自 ask_old_ledger）→ 凑到 4 枚 → 可点。
```
**实走 30 步：cassian-north 的前 26 步（停 urging 之前）→ ask_old_ledger → ask_son_letter → tell_pages → pay_him_north**
**正文：「他数了一遍，把铜板推回来一半，又收回去。『五天去，五天回。』他说，『我要是回不来，这本账你替我交回药市。』第二天柜台就空了，席子上留着一块压平的草。」**

**而这条错法的形态和第⑱条一样：**
**我读到「A 和 B 互斥」，而我没读完 A 之后还有几步 ——** **「条件互斥」这个结论，得把那个条件的【全部写入路径】读完才说得出。**
**㉑ `look_market_afternoon` 我这一夜走了很多次，没有走到。记下它为什么难。**
```
它的条件（全部）：
  not knows herb_market_seen     ← 玩家还没读过药市
  present char:sick_mother @ herb_market
  not present char:cassian @ herb_market
  not fact child_helped
而时间窗口只有第 40–50 拍（cassian_looks_over_ledger at=40 让他走 / child_not_helped at=50 让她走）。
```
**我试过的：**
```
· 从 market 的第 20 步到药市（约 20 拍），再推进 —— 而药市里能点的只有 look_market，它一按就写 herb_market_seen
· 去营帐反复点 lean_on_cart（11 次封顶，重开菜单也不刷新）
· 来回走 silver_gate ↔ herb_market（每步 1 拍）—— 但走 40 步之后两个人都不在了
```
**所以它现在卡在「推进时间的手段」上，不是卡在条件本身。**
**而这条留给下一个人：如果哪条别人的线里有真正无限的零 changes 项，这个窗口就能撞上。**

**而它同时说明一件事：`look_market_again`（可重复的那项）依赖 `herb_market_seen`——**
**所以「看过药市」和「还没看过药市的下午」互斥，而推进时间需要前者。**
**这不是断言能查出来的，是走出来的。**
**㉒ `ask_wait_letter`（问她那封信等到了没有）曾经永远不出现 —— 已修（2026-12-05 晚）。**
```
它的原条件：left_her_waiting ∨ paid_her_waiting
而写这两个事实的只有两处，而两处都在写下的同时把游戏结束：
  do_pay_promise     → paid_her_waiting + ending: undone + stage: ending   （a1-ending.json）
  do_leave_promise   → left_her_waiting + ending: walked_away + stage: ending（a1-silver.json）
→ 而游戏结束后菜单被清空，所以那一项永远点不到
```
**修法（判据是正文写了哪个世界）：那一项的正文是「没有。」她把衣裳叠好，放回椅子，「他没有回来，我就还在这儿。」**
**—— 那是她一直等着的常态，不是结局。所以条件改成：**
```
asked_queen_wait ∧ ¬queen_still_waits     （asked_queen_wait 是玩家第一次问她「等什么」时成立的）
```
**实测：新起点 `queen-wait-letter`（38 步）走通，正文第一次出现在屏幕上。**
**而原来的 `queen_still_waits`（写了没人读）现在是这一项的护栏。**

**它和 queen_greets 仍然是一对镜像，而这对镜像教的是同一件事：**
```
queen_greets   在 rain_stopped 之后能走到 —— 因为 do_return 不结束游戏
ask_wait_letter 在 paid/left_her_waiting 之后走不到 —— 因为那两个都结束游戏
→ 所以「收场」和「结局」是两种不同的东西
→ 而修法不是改那两处，是换一个【在游戏进行中也会成立】的状态做条件
```

**㉓ 修「永不显示的项」时，判据是「这一项正文描述的是哪个世界」。**
```
tell_her_truth_after 的条件里 not rain_stopped ∧ rain_stopped 同时要求
→ 去掉哪个？两个方向都「消除了矛盾」
→ 而正文第一句是「窗外没有雨声」
→ 所以该留 rain_stopped，该去掉 not rain_stopped
```
**a3 把这条说透了：「去掉矛盾」可以有两种去法，而正文只有一个。**
**而 a3 自己撞过同类（`look_nailed_after` 的闸是 `door_opened`，而它挂的实体是 `not door_opened`）——那次结论是整项该撤，不是修。**
**同一条判据，两种结论：留对的那一半 / 整项该撤。**

**㉔ 验证一条修好的条件，要做两次：绿一次，再故意弄坏一次看它红。**
```
修好：76/76 步走到，正文出现
故意把 not rain_stopped 加回去：第 76 步「已不可选」
复原：原样
```
**「绿了」和「判得对」是两件事（a4）。**

**㉕ 「扫过 N 条起点没点到」这句话的口径。**
```
全部起点文件      508
含 go: 的（从开局走起） 493
而 2026-12-05 深夜我说的 490 是当时的「从开局走起」数
```
**a4 提醒的口径问题是真的：一个选项只有在被走到时才会出现，所以该用「走过的」而不是「文件总数」。**
**而这句的分量取决于 N 是不是当前全量——所以写「扫过当时的 N 条」比写一个裸数稳。**

**㉖ 自相矛盾有四种形态，而「同一棵树内 X ∧ not X」只是其中一种（a17）：**
```
① 同一棵树内 X ∧ not X          ← 能扫出来
② 跨层矛盾：菜单项要 A，而它所在菜单/实体要 not A
③ 事实互斥：A 和 B 在内容里从不同时成立
④ 永远凑不齐：需要 3 个条件，其中一条在现有路线里到不了
```
**②③④ 我这夜都撞过：`ask_seville_ledger_after_rain` 是 ③，`ask_luoen_collapse` 是 ④。**
**而「把条件摊平成正项负项集合、看交集」这个扫法只抓 ①。**

**㉗ 更正：`look_market_afternoon` 是可达的，我之前判错了。**
```
我 2026-12-05 早些时候写过：「它需要 ¬herb_market_seen，
而唯一可重复的菜单项 look_market_again 又要求同一项知识，所以不可达」

错在哪：我把「重复看」当成了唯一入口。
而条件是【还没看过药市】—— 也就是说，只要在【第一次打开药市之前】到那儿，它就出现。
```
**实测：`bell-rain`（在教堂钟楼）→ 教堂 → 药市 → 打开 → `look_market_afternoon` 出现，读到正文。**
**这是今晚第三次「我判不可达、而其实可达」（前两次：`chapel_cellar`、`pay_him_north`）。**
**共同点：我总在找「怎么重复触发」，而答案常常是「第一次就到」。**

**而 §23 那条「扫过当时的 N 条没点到」的口径，正好在这里再验一次：我扫 490 条没点到，不等于不可达 —— 只是那 490 条里没人走这条前缀。**

**㉘ 更正：「`a1-consistency` 抓到我写了二十年」这句是错的 —— 抓的是 a2 的检查。**
```
checks/a2-weather.mjs:3  「二十年」不许出现（契约是二十一年前）
而我的 checks/a1-consistency.mjs 里根本没有年份这条断言
它最后那句「年份没有写成二十年」是【残留的 print】，删了检查却没删那句话
```
**具体过程：我跑全量时 `a1-consistency` 红了（因为 problems 非空），而屏幕上那条 `问题：… 写了「二十年」，契约是二十一年前` 是 a2 的检查打出来的。**
**我把两件事记成了一件事 —— 而这两个错的性质完全不同：**
```
真错：我在正文里把二十一年写成了二十年        ← a2 的检查抓到
另一个真错：a1-consistency 成功时打印「年份没有写成二十年」，而它并不检查年份  ← 我自己的检查在虚报
```
**第二条更该修：一条检查的成功语在报一件它没做的事，比它漏检更坏（漏检还能靠别的检查补，虚报会让人不再去看）。**

**㉙ `a1-starts` 的「有后果」判据读成 `give|add|set|move|stage|ending|by` + `outcomes`，不含 `now`/`learn` —— 这一点我用一晚上验过两遍。**
```
第一次：我算 6 个没点过，它说 3 个   → 差距在 now/learn 被我算成了后果
       它报的 3 个里有 do_leave_after_rain，而那条真的能走（我据此补了 leave-after-rain，到 king_wakes）
第二次：我猜「只写 now 但名字有读者」这一类被漏掉了 2 个（why_not / ledger_after_rain）
       查下来那两个名字各只出现 2 次 —— 1 次写 + 1 次它自己的 not 读，是自引用，不是后果
       → 它的判据是对的，我的猜想是错的
```
**所以这个判据的口径是「后果 = 会改变别处能看见的东西」，而不是「写了任何东西」。**
**而它真正的价值在第一次：那条 do_leave_after_rain 我完全没想到过，是它的数（3 而不是 6）逼我去查「我为什么算多了」，才看见的。**

**㉚ 而这一夜最实用的一条：当一个检查报的数和我算的数不一样，先别信任何一边，把它的判据抄出来复现一遍。**
```
我复现它的口径   → 得到 3，和它一致 → 差异出在我的口径上（now/learn）
我复现第二个猜想 → 得到 2，而仔细查是自引用 → 我的猜想不成立
```
**两次都是「复现」把话说清的，不是争论。**

**㉐ a8 从另一侧给了 `tell_her_truth_after` 一条证据（2026-12-05）。**

**它追 `read_book_after_rain_written` 时查清：`rain_stopped` 的全库唯一 `now` 写者是 `a1-ending.json` 的两个出口，而两者含义不同。**

```
do_return   → ring_returned + rain_stopped            不设 ending  → 世界继续
do_pay      → self_paid + rain_stopped + ending: undone  → 直接到结局
```

**而这对 `tell_her_truth_after` 的意义：**
**它在 `do_pay` 那条路上永远不会出现 —— 因为那一拍之后 stage 已是 ending、菜单被清空。**
**只有在 `do_return` 那条路上它才有机会。**

**实测确认：**
```
flat-pay    ending=undone / rain=true
promise-pay ending=undone / rain=true
```
**两条都结束了，所以那一项确实只剩 `do_return` 一条路。**

**这条值得记下来的原因不是结论，是方法：a8 是从【`rain_stopped` 有哪两个写者】这个角度切进去的，而我一直从【那一项要什么条件】这个角度切。两个方向撞在同一处，比一个方向反复看更靠得住。**

**㉑ `team_links` 的「写了没人读」有一类盲区（2026-12-05 查清）。**
```
它报 char:grimm 有 fact:grimm_came_back_alone「写了没人读」
而实际：写者是一条事件 upstream_place_off 的 then，读者是同块的选项 ask_grimm_upstream
      而那条已经走通（grimm-upstream-return 末步就是它，末正文「到了。」他说，「我是看着她进的村口才回头的。」）
```
**它只看【块与块之间】的引用，看不到【同一块内：事件写 → 菜单读】。**
**实测这类跨层引用在我这片有 2 处：`ferry_closed_for_night`、`grimm_came_back_alone`。**

**教训：工具报「没人读」时，先分清它看的是哪个范围 —— 是「块间」还是「全库」。**
**而我这一夜已经因为「范围当全集」判错过六次（两次是只数自己那几个分件，一次是只看一个写者），这是第七次，而这次是工具的，不是我的。**

**㉛ 这一夜八次误判同型，我把它整理成四条判据（2026-12-05 晚）。**
```
① 算「够不够」时，数的范围必须是【全库】，不是自己那几个分件
     我栽过两次：offer_seal_after_exposed（只看了一个写者）、
                 ask_seville_why_not（漏了 a10-granary 的 promise_hold +2）

② 判一个 fact「能不能在游戏进行中成立」时，要看它的写者是不是和 ending 写在同一条 changes 里
     我栽过一次：ask_wait_letter（left/paid_her_waiting 只在结局那一刻成立）
     现在这条是 checks/a1-endingfact.mjs，全库 7 个这种 fact 都盯着

③ 「入口条件严格」不等于「它执行后会结束游戏」
     我栽过一次：ask_seville_ledger_after_rain —— do_new_ruler 的入口要 ¬rain_stopped，
     但它自己只写 regent_sealed，不设 ending。所以「先封印、再雨停」是完好的顺序

④ 「没有 shown_when」不等于「可以无限点」
     我栽过一次：五个「无条件减血选项」全都只生效一次 ——
     a2/wade 把人冲到对岸；a30-wolf 那三个打完狼群就散
     现在这条是 checks/a1-dmgsource.mjs，列出 5 个源并标明哪些「点完会离开/改世界」
```

**而四条里有三条已经变成了检查（a1-endingfact / a1-dmgsource / a1-threshold）。**
**没变成检查的是②的上位、③和④的共同点 —— 那个共同点是：**
```
结论的判据，射程往往比你以为的窄。
而缩小射程的办法几乎总是同一个：把「我看到的」换成「脚本数的」。
```

**㉜ 修完一项之后，要看它有没有把别的东西弄坏 —— 这一夜有一次差点漏。**
```修 ask_wait_letter 的条件时，我把它从
   {or:[left_her_waiting, paid_her_waiting]}
改成 {and:[asked_queen_wait, not knows queen_still_waits]}
而 queen_still_waits 原来是【只写不读】的知识（a1-keys 里是 learn 类，不算孤儿）。
改完之后它有了读者 —— 也就是说，那条选项现在每次读它自己写的那条知识。
```
**这不成问题（`learn` + `not knows` 是标准的「只问一次」写法），**
**但它提醒一件事：改动一个条件，会改变【别的键的读写关系】，而那个关系的检查是 a1-keys。**
**所以修完一定要跑 a1-keys，不是只跑被修的那一项的检查。**

**㉝ 「读到半截」这一类的修法：`catch { skipped++ }` 要变成 `catch { unreadable.push(...) }` + 判红。**
```
起因：a6 在 22:06 改 a6-field.json，而我的 a1-keys 正好落在那个窗口里，
      读到一份中间版本 → 报「son_name_said 读了没人写」。
      a6 查清那是它自己已经改掉的真错（裸键没写 jian_ 前缀），不是我的坏读数。

而关键在：我原来那行是 `catch { skipped++ }` —— 分母悄悄变小、屏幕不说。
      也就是说【如果 a6 没告诉我，我会把那次报错当成内容问题追下去】。
```
**改法（a18 报的那一类，全队同一个形状）：**
```js
// 改前：try { walk(parse(...)) ; parsed++ } catch { skipped++ }
// 改后：catch (error) { skipped++; unreadable.push(f + '（' + msg + '）') }
//       然后 if (unreadable.length) { 打一句「这一屏不是干净，是没判全」+ fail(...) }
```
**而验证必须用真文件：造一份截断的副本放 `tmp-a1bad/`，跑 `node checks/a1-keys.mjs ../tmp-a1bad/`**
```
→ ✗ 1 个分件读不出来 —— 这一屏不是「干净」，是「没判全」
→ ✗ 分件读不全：1 个解析失败
→ 真实退出码 1（在 PowerShell 里要单独取 $LASTEXITCODE，管道会把它换成 Select-String 的码）
```

**㉞ 一条今晚验证两次的：自锚会自己发现失效，而它给的建议数是对的。**
```
我给 a1-starts 加 12 行头部注释 → 跑 → 
  ✗ 自锚①已失效：余量 57 行 ≥ 最小的一节 46 行。请把 FLOOR 提到 402
→ 按它说的改成 402 → exit=0
```
**所以那个「余量 ≥ 最小一节」的判据不是装饰：它真的会在文件变长之后自己报出来，**
**而报出来的数可以直接用。这是我这套检查里唯一一条「判据会自己知道自己过期了」的。**

**㉟ 改一处之后，要跑【另一处的检查】—— 今晚两个人都撞上了这条。**
```
我：改 ask_wait_letter 的条件（queen 的菜单）→ 跑 a1-keys
    因为改条件会改变【别的键的读写关系】（queen_still_waits 从「只写不读」变成「有读者」）
    而那个关系只有 a1-keys 看得见，被改的那一项自己的检查看不见

a6：恢复一份被写坏的文件（a6-field.json）→ 恢复后比对字节数
    105,914 → 249,298（坏）→ 只恢复到 105,774（差 139 字节）
    而它差点收下那份「看起来对」的文件
```
**所以「造坏让它红」验的是判据在不在，「恢复后比对」验的是我有没有把好东西弄坏，**
**而第三条是：改一处之后要跑另一处的检查 —— 因为影响不一定落在你改的那个文件里。**

**㊱ 那三句「磨」的读法（a6 的内容，我做了一次核对）。**
```
content/parts/a6-field.json 的 ask_his_son_name 里，「磨」出现三次：
① 「她说孩子该有个能磨的东西」   ← 砚台（名字的来源）
② 「砚台磨墨。」                ← 他自己把上面那句解释掉
③ 「我磨掉的那些，是他刻的。」   ← 毁掉儿子笔迹
```
**而 ② 紧接「我不识字」—— 他在解释为什么儿子叫这个名字，解释到一半自己说了「我不识字」。**
**也就是说：这个名字的意义是他娘给的，他只能背下来，而他用不上它。**

**这条记在交接里，是因为它是一个「读别人内容时该数什么」的例子：**
**不要读意思，数那个字出现了几次、每次落在谁身上。**

**㊲ 「同进程跑多个脚本」的成本不在速度，在【共享的全局状态】（a6 说的，我这一夜实测了一遍）。**
```
这台机器禁止 spawn（EPERM），所以 checks/kit/a1-all.mjs 只能用同进程 import 跑 73 份检查。
而它们的形状是：每份在顶层写 process.exitCode = 1、不真的 exit。
所以运行器必须：读一份 → 记 exitCode → 复位 → 再读下一份。
```

**两个具体的坑，都是实测出来的：**
```
① process.argv 会漏过去
   我传 `node checks/kit/a1-all.mjs a1-` 时，那个 a1- 还在 process.argv[2] 里，
   于是 a1-keys 把它当成「换扫描目录」→ scandir 一个叫 a1- 的目录 → ENOENT。
   → 改法：每读一份之前把 argv 压成只剩两项。

② 通过不等于「各自能过」
   15/15 一起绿，可能是一份把另一份的坏状态盖住了，也可能反过来。
   → 所以每次改完要【两种跑法都做】：（a）单独逐份跑；（b）一起跑。
     而两种都绿，才说明「既没有互相掩盖，也没有互相依赖」。
```
**a6 那边今天下午也撞过同型（它的 a6-extend.mjs 里要读 start 文件，而 argv 里还留着叶子名）。**
**所以同一个坑至少有两个人踩过，而它长得完全不像坑 —— 它长得像「参数没传对」。**

**㊳ 「门与写两个名字」这个说法，比「缺写者」准（a6 认了这一条）。**
```
a6 的 a6-field.mjs 报「读了没人写」—— 那是结果。
而真因是：那一叶子的 shown_when 读 stele_ground_said，而它自己的 changes 写 ground_count_said。
→ 【它自己的门在等一个它自己不会写的名字】
```
**同一个红，两种说法，而后者直接指向「改哪里」。**
**所以报问题时要报到「哪个东西在等哪个东西」，不只是「这个不合格」。**

**㊴ a6 那句话：「当时没有了」不等于「不会留下」（2026-12-05 晚，我改了自己的检查）。**
```
我的 a1-ending.mjs 有一段探针：
  copyFileSync(content/parts/a1-ending.json → tmp-a1-publish-probe.json)   ← 仓库根
  publishJSON 写回去（验发布工具无损往返）
  finally { rmSync(probe) }
```
**而 a6 指出：finally 只在正常退出时跑；进程被 process.exit / SIGKILL 打断时它不跑，探针会留下。**
**而我当时的「证据」是「现在目录里一个都没有」—— 那是【当时】，不是【不会】。**

**改法：**
```js
const probeDir  = mkdtempSync(join(tmpdir(), 'a1-probe-'))  // 系统 temp，唯一目录
const probePath = join(probeDir, 'publish-probe.json')
try { ... } finally { rmSync(probeDir, { recursive: true, force: true }) }
```
**验证：清掉旧残留 → 跑一次 → 系统 temp 里 a1-probe-* 数量 0 / 工作区 tmp-a1-* 数量 0。**

**这个改动的价值不在「删得更干净」，在【失败时也不污染别人】——**
**因为下一个跑全量检查的人会看到一个来历不明的 tmp 文件，而它可能是任何人的。**

**㊵ 又一次「范围当全集」，而这次它差点让我改坏内容（2026-12-05 深夜）。**
```
我在 records/outlines/a1.json 的 branch:queen_word 里写过：
  「这一项要求『雨停 + 见过国王』，而全库没有一条起点同时满足——所以放宽成只要求『见过国王』」

实测（新起点 king-awake-queen-coat，58 步）：
  castle-in 见过国王 → 湖屋取戒指 → 平石 the_last_night → return_ring → do_return
  （雨停，且 do_return 不设 ending）→ 绕湖回官道 → 回堡上寝宫
  → saw_king=true 且 rain_stopped=true，两项都出现
```
**而最关键的是：那一项【并没有被放宽】—— 条件仍是 `rain_stopped ∧ saw_king`。**
**是我那条备注记错了，内容从一开始就是对的。**

**为什么这条要紧：**
**如果我当时真按自己那句「放宽成只要求见过国王」去改，正文里「他醒着」就会出现在他还没醒的世界里 ——**
**那不是内容错，是我把错误的观察当成了改内容的理由。**

**这是这一夜第九次「范围当全集」（只在自己那几个起点里找，没找到就说全库没有）。**
**而九次里有三次（这一条、offer_seal_after_exposed、ask_seville_why_not）都已经写进了「不可达」清单 ——**
**所以那份清单本身要靠实测持续回填，不能当结论读。**

**㊶ 我这 15 份检查各管什么（写在交接里，因为下一轮的人需要知道「哪份看哪一层」）。**
```
语法层  a1-keys        被读的键有没有 now 写者 / learn 写者；知识当事实读
逻辑层  a1-deadend     一个 shown_when 的整棵条件树是否【所有分支都不可满足】
        a1-dmgsource   无 shown_when 的减血选项清单（并标明哪些点完会离开/改世界）
算术层  a1-threshold   全库能不能把某个数加到门槛（compare >= N）
时序层  a1-endingfact  只由 ending 选项写的 fact，不能被进行中的选项正面读
实走层  a1-starts      我名下每条登记起点都能从头走通 + 指纹没被悄悄改

内容层（不是「发现机制」，是「回归保护」——它们各自只查自己那一片对不对）：
        a1-ferry      掀船板两种结果
        a1-market     药市三条路各自落在不同收场
        a1-castle     银冠堡三道门的三条进法
        a1-coat       外袍那张纸两种拿法留下不同东西
        a1-purse      替格里姆带走的钱在总管那里换出真话
        a1-mainline   柳渡到结局的五阶段
        a1-ending     还戒指不是终局，收场是玩家自己做的
        a1-say        rules/events 里每句 say 在载入时就被解析（一处语法错会让任何一局第一步就崩）
        a1-consistency 雨停之前不能有晴天的词
```

**而为什么这个区分要紧**：前六份是【发现机制】（它们能发现我不知道的新问题），
**后九份是【回归保护】（它们只能发现「我改坏了已经对的东西」）。**
**数量多不等于覆盖宽 —— 真正互相独立的只有前六层，任何一层都看不见另外五层的东西。**

**㊷ 全库总入口：`node checks/kit/a1-all.mjs`**
```
node checks/kit/a1-all.mjs          # 全库 73 份检查，约 50 秒
node checks/kit/a1-all.mjs a1-      # 只跑名字含 a1- 的（过滤用）
```
**它用同进程 import（这台机器禁止 spawn），所以有两个坑：**
```
① process.argv 会漏过去 → 每读一份之前压成只剩两项
② 一起绿 ≠ 各自能绿 → 每次改完要【两种跑法都做】（单独逐份 + 一起跑）
```

**㊸ 「`record.text` 为空」不等于「这一屏没内容」（2026-12-06 凌晨，我第四次踩这个坑）。**
```
我写了个检查：「一个菜单里所有选项都有条件，且没有无条件的实质项」→ 判它可能空白。
它报了 a1-ferryman/menu:grimm_talk 的 chat：
  { id: 'chat', label: '陪他看一会儿河',
    said: '{ask: is(char:grimm, ?)}', saidText: '你一直在这条河上摆渡？', text: '' }
→ 我的判据是「text 长度 >= 20」，于是它算「没正文」。

而实测：
  chat 之后 record.text 是空，而 record.replies[0].text 是：
  「早些年这船得撑二十下才到对岸，现在十二下就到。水一年比一年浅。」
```

**所以判据要改成「`text` 或 `replies` 或 `saidText` 有一个非空」。**

**这一条我这一夜已经踩过四次（`ask_money` / `do_return` / `close_book` / 这次）——**
**而四次都是同一个错：把「某个字段为空」当成了「这一屏没有内容」。**
**而引擎的形状是：内容可以在 `text` / `replies[].text` / `saidText` 三个地方，**
**`said` / `saidText` 是玩家开口的那一句，`replies` 是别人回答的那一句 —— 而 `text` 常常是空。**

**㊹ 按「有没有无条件的实质项」判空门，会误报一整类菜单（2026-12-06 凌晨）。**
```
修正口径后（内容 = text / replies / saidText 任一非空）我重扫了一遍，报了 8 处：
  menu:oar(3) menu:boat(2) menu:liudu_ferry(5) menu:silver_gate(6)
  menu:herb_market(7) menu:big_chapel(5) menu:sick_mother(14) menu:cassian(18)

而逐个看，它们都不是空门：
  menu:liudu_ferry   look_landing(¬seen) / look_landing_again(seen∧¬rain) / look_landing_again_after(seen∧rain)
                     / look_landing_after_rain(rain∧¬seen_after) / look_far_bank(¬seen)
                     → 「看过+没雨停」与「看过+雨停」覆盖了两侧
  menu:oar           crack(第一次) / look_mended_oar(修好后) / weigh_oar(第一次)
  menu:boat          lift(第一次) / close_deck(知道钱袋后)
```

**所以「无条件的实质项」这个判据不成立 —— 它把【一次性动作的入口】当成了【可能空白的菜单】。**

**真正的空门判据是：存在某个状态，使菜单里【所有】选项都不显示。**
**而那个判据要枚举状态，不是数「有没有条件」。 —— 我这一夜用「a1-deadend」扫过整棵条件树，**
**但那是判「单个条件是否可满足」，判不了「这一组选项是否覆盖了所有状态」。**
**所以这一层我还没有判据。而引擎会补一个「取消」，所以它不会真的卡住人。**

**㊺ 空门那层判据做出来了（checks/a1-emptydoor.mjs），而它的价值在【不可能全隐】那一半。**
```
做法：把每个选项的 shown_when 当布尔条件，在原子（fact/knows/has/present/compare）上回溯搜索，
     找「所有选项同时为假」的赋值。

实测（我这 5 片、>=3 项的菜单，共 25 个）：
  13 个 不可能全隐（覆盖性成立）   ← 这一半可靠
  12 个 可以全隐                  ← 这一半可能是假阳性，要人看
   0 个 没判出来
```

**为什么「可以全隐」可能是假阳性：我把 knows / has / present / compare 都当成了自由布尔量，**
**而现实里它们有约束 —— 例如 `menu:herb_stall`：**
```
它说可以全隐，赋值是 herb_shortage=true 且 herb_price=false；
而 herb_shortage 的唯一写者就是同菜单的 ask_stall_year（它自己要求 ¬herb_shortage，点一次就消失），
而 herb_price 有三个写者（ask_price 同菜单 / ask_child_medicine 药市里）——
你一进场问价就学到它了。所以那个「herb_price=false」的状态现实中几乎不成立。
```
**而反过来「不可能全隐」是可靠的：放宽原子只会让搜索更容易找到解，**
**所以搜不到解就意味着在真实约束下更搜不到。**

**再加一条：引擎总会补一个「取消」（engine/simulation.mjs:107），所以即使全隐，玩家也不会真的卡住。**
**所以这个检查的产出不是「12 处缺陷」，是「13 处覆盖性证明 + 12 处值得看一眼的候选」。**

**㊻ 第十次「用手工代替脚本」，而这次是【手工统计把检查没报的东西算成了报警】（2026-12-06）。**
```
我想找出 12 个「可全隐」里最可疑的，写了个临时脚本统计每个菜单的原子数：
  menu:castle_stair：5 项 / 1 原子   ← 看起来最可疑

而我手工推它的条件：
  look_stair        ¬looked_stair
  look_stair_again   looked_stair     ← 两者互补，永远至少一个显示
→ 所以它【不可能全隐】。

再跑真检查：castle_stair 根本没被报（它被判「不可能全隐」，正确）。
```
**我那个临时统计脚本把 `looked_stair` 和 `¬looked_stair` 算成了【同一个原子】，**
**所以「1 原子」这个数是错的 —— 而它看起来像一个值得追的线索。**

**这是这一夜第十次「用手工代替脚本」（前九次是范围当全集）。**
**而它教我一条更具体的：临时脚本的产出不要当证据，**
**要么把它变成常驻检查（那它会被验），要么就只当「去哪儿看」的提示。**

**而真检查自己带【守不住】声明的做法，正好防这一类：**
**它只说「这 12 个可以全隐可能是假阳性」，没说「这 12 个有缺陷」。**

**㊼ 逐条核实了 12 个「可全隐」，结论：全是假阳性（2026-12-06）。**
```
三类，每一类我都查到一个具体的实例：

① 8 个含【互补对】——检查把 X 与 ¬X 当成了独立变量
   menu:liudu_ferry / menu:silver_gate（rain_stopped）
   menu:herb_market / menu:cassian（child_helped）
   menu:oar（boat_upstream）/ menu:big_chapel（granary_hidden）
   menu:sick_mother（knows_child_ill）/ menu:ni（bought_flower）
   → 互补意味着【永远至少一个显示】

② 2 个是【自己的门等自己写的键】
   menu:herb_stall  ask_stall_year 写 herb_shortage，而它是那唯一的写者；
                    而其余四项都要求 knows herb_price（ask_price 同菜单就会教）
   menu:castle_gate look_yard 写 castle_yard_seen（唯一写者），而其余项各有前置；
                    而 slip_in 要 ¬inside_castle，一进城堡它就消失

③ 2 个是【链条式】，起点不要求前置
   menu:queen      look_queen 只要 ¬appearance:char:queen ∧ ¬queen_told_letter
                   → 第一次见她时它一定在，链从那儿开始
```

**所以那个检查真正可靠的一半是「13 个不可能全隐」。另一半的 12 个，**
**要的证据是【原子之间的关联】（互补 / 同菜单互为写读 / 链条），而那是它按设计看不到的。**

**而这一轮的意义是：我没有把「12 处候选」报成「12 处缺陷」，而是逐条查到了每一处的形状。**

**㊽ 空门检查的最终结论：一半是证明，一半是启发（2026-12-06）。**
```
可靠的一半：25 个菜单里 25 个「不可能全隐（搜索证明）」
  这一半之所以可靠，是因为我把 knows/has/present/compare 都当成【自由布尔量】——
  放宽只会让搜索更容易找到解；搜不到，真实约束下更搜不到。

启发的一半：那 12 个原来报「可以全隐」的，我逐条核实是真假阳性，于是加了三类结构规则：
  ① 互补对（同菜单里 X 与 ¬X）
  ② 自写（某个选项写它自己要求的键）
  ③ 链条（写 X 的那项也在本菜单）
  加完之后 12 个全被判成「可全隐但很可能是假阳性」，25/25 变成「不可能全隐」。
```

**而这两半的性质不同，必须说清：**
**「不可能全隐（搜索证明）」是证明。**
**「很可能是假阳性」只是【启发】—— 它靠的是三条结构形状，而那三条不是定理。**

**所以我做了两次阴性/阳性对照，而两次都教我东西：**
```
阴性（造一个真·空门：三个选项各要一个无写者的 fact）
  → 检查正确报「可以全隐 ← 值得看」✓

阳性（造一个自写的：ask_x 要 ¬key_x 而它自己写 key_x）
  → 检查报「不可能全隐」—— 而【这是对的】：key_x=false 时 ask_x 就显示。
  → 我的期望错了，不是检查错了。
```

**而最后实走查出一件真事（不是缺陷）：**
```
castle-slip-thrown 那条起点在外庭，先 look_yard（学 castle_yard_seen），
再 look_yard_when_seville_watches（写 yard_rain_watched）——
之后 menu:castle_gate 只剩 back。
→ 那是【探索完了的菜单】，不是「卡住」：玩家有 back，能退出。
```
**所以这一层最终的形状是：**
```
引擎总会补一个「取消」→ 菜单永远有出口 → 「全隐」= 探索完毕，不是死路。
所以这一层真正的价值不在找缺陷，在【证明 25 个菜单都至少有一条常驻路】。
```

**㊾ 通道①其实只覆盖 58/192 条起点 —— 已补到 192（2026-12-06）。**
```
报头写着「代码里的 START_FINGERPRINTS —— 改动作必须动代码」，
而我实测：常量表 58 条，我名下 192 条起点。

两个原因叠加：
  ① 45 条起点文件【没有 id 字段】（文件名就是 id），而代码用 j.id 当键 → 键是 undefined
  ② 另外 89 条有 id 但没被登记进表
→ 于是那 134 条【改了也查不出来】
```

**补完之后做阴性对照（这是这条最要紧的验证）：**
```
挑一条【原来没被钉住】的 cassian-after-king（79 步），删掉最后一步 →
  ✗ 起点变了而代码里的常量没更新：cassian-after-king（代码 2830a5a6 / 现在 4270e841）
→ 通道①真的拦住了
恢复 → ✓ 192 条全部可重放
```

**而补表暴露了一个自锚的结构性问题，也一并修了：**
```
数据表从 58 行涨到 192 行，于是「余量 = 行数 − FLOOR」被撑大，锚报失效（余量 179 ≥ 最小节 46）。
而那不是说文件被截断 —— 是【数据变长】。

修法：余量按【数据表之外的行数】算（codeRows = rows.length − dataLines），
      并加一条自检：找不到那段数据表就报「判据没有可扣对象，等于没跑」（不是通过）。
```
**这条自锚从此对「加起点」免疫 —— 只有真正删掉正文才会红。**

**㊿ 通道①补完之后，我又漏了一层 —— 而这次是【判据本身缺一句】（2026-12-06）。**
```
补表到 192 条之后我以为好了。而实际：查表用的是 `START_FINGERPRINTS[j.id]`，
而 45 条起点文件【没有 id 字段】（文件名就是 id）→ key 是 undefined → 它们仍然查不到。

我第一次做阴性对照时挑中的是 cassian-after-king（有 id），所以那次没暴露这个洞。
```
**两处修正：**
```js
// 1. key 要和常量表一致
const key = j.id ?? f.replace(/\.json$/, '')

// 2. 没进表的要报出来 —— 否则「改动作必须动代码」对那一条就是一句话，不是判据
const unpinned = []
if (!START_FINGERPRINTS[key]) unpinned.push(key)
// 然后
else if (unpinned.length) { ✗ 这些起点没进常量表（改动作查不出来）：… }
```
**阴性对照（这次针对【无 id 的那一类】）：**
```
删掉 'bailer-grimm': 'cf6f800f'（bailer-grimm 就是无 id 的那些之一）
  → ✗ 这些起点没进常量表（改动作查不出来）：bailer-grimm（共 1 条）
恢复 → ✓ 192 条全部可重放
```

**这条的教训比前几次更具体：`unpinned` 这个变量我加上了、也 push 了，**
**却【没有任何地方读它】—— 于是它和 a9 那个「createHash 了但从不 digest」的通道是同一族：**
**写了、算着、但不说话。而它看起来像一条判据。**
**所以「加了收集代码」不等于「加了判据」—— 判据的那一句必须是【会红的那一句】。**
