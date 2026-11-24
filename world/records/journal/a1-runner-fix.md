# a1-runner：回程走不通（只改检查，不动世界）

`node checks/a1-runner.mjs` 退出码 1，四条问题：追不上卡尔 / 屏上没有卡尔 / 四 / 五。
下面按「探针看到的事实 → 试过的走法 → 最后怎么改」记。

## 11:35 先看那一屏（`tmp-runner-*.mjs`，用完已删）

照 a1 的走法从开局走到马厩，再原样抄一遍 `travel`（含「被挡住就挑过桥动作」那段）跑回程，
每一步的 `go` 都打出来。事实：

1. **去程被挡在石桥·南段 `loc:bridge_span_s`，那一屏就是引擎的遭遇菜单**：

   ```
   mode: menu   encounterTarget: { id: 'char:bridge_troll', name: '戈姆', blocking: true }
   付过桥费（一枚就够） / 猜它的谜语 / 跟它讲道理 / 硬闯 / 取消
   ```

   `game.go` 在这里给的是 `steps: []`、`next: { label: '硬闯', ... }`、`reason: '下一步需要掷骰'`。
   也就是说 a1 原本那行 `game.execute(current, trip.next, { want: 'success' })` **本来就能过桥**，
   一趟就是「硬闯」成功。走完之后 `blocking(char:bridge_troll)` 从事实里消失了，
   所以回程走桥心根本不会再遇一次戈姆——「桥挡住回程」是误判。

2. **真正的堵点是银冠堡厨房门 `loc:castle_kitchen_door`**：

   ```
   exits: 北→塔梯(gated) 东→城·东南角楼(gated) 南→厨房 西→大厅
   那一屏：往北走 / 往东走 / 往南走 / 往西走 / 城堡侧门 / 在这儿站一会儿 …
   ```

   东边那道口子 `to: loc:city_corner_se`，`gate: { fact: 'not locked(item:lock)' }`，
   也就是**那扇锁着的小铁门**（`blocked` 文案就是「厨房后面那扇小铁门锁着」，屏上的「城堡侧门」是 `open:item:lock`）。
   `game.go(state, 'loc:road_2')` 的 BFS 只认地图连通、不认闸门，所以它每次的第一条边都是「往东走」，
   而「往东走」的结果是 `steps: ['往东走']`、`next: null`、`reason: '被拦住'`、**地点没变**。
   旧 `travel` 里 `if (!trip.steps.length) return current` 判的是 `steps.length`——这里是 1，不是 0，
   于是循环继续，`go` 又指同一扇锁着的门，空转到 800 步预算用完。
   回程停在厨房门 → `findCarl` 走不到 `loc:road_2` → 「追不上卡尔」「屏上没有卡尔」；
   后面「四」和「五」都是这一条倒下去的。

3. 顺带确认：从城堡外庭往南（`castle_outer → cathedral_front`）是**没有闸门**的，
   走这条出去再往南过桥，`go` 一路给 `next: null`，人和钱都不掉（生命 10、铜币 3）。
   所以绕开那扇门不是作弊，是把路走对。

## 11:40 试过、不通的走法

- **在 `travel` 里正则挑「过桥/给它/硬闯…」再按成功走**：那一屏上确实有「付过桥费（一枚就够）」，
  正则能命中，但 `game.select` 自然走会打开「用哪一样？」的挑选菜单（`pick`），
  地点不变；带 `{ want: 'success' }` 又直接抛「没有这个可指定的玩家判定」。
  何况这条路在用得着它的地方（回程）根本不出现——挡住回程的不是遭遇。这条已经换成 `passEncounter`：
  先自然走一步，若开了挑选菜单就挑一样，**允许「人没挪窝、局面变了」**（付钱本来就不挪窝）。
- **摆渡（`loc:wharf_jetty` 的「问他能不能带我过去」/「自己划过去」）**：要先走到栈桥，
  而从城堡出来第一道坎就是那扇门；绕这一圈只是把同一个问题换个地方。
- **去程先过桥、让回程不再被挡**：去程本来就过了（硬闯），`blocking` 已经清掉；这条已经不成立。
- **开门（打开 / 撞开）**：那是另一条支线（还要判定，记录里还有「开门后没有通往门外的路」这条旧问题），
  这条检查要的是「回南边、追上卡尔」，没有理由在这里赌判定。

## 11:45 改了什么（只动 `checks/a1-runner.mjs`）

`checks/a1-runner.mjs:33-91`，两处：

1. 新增 `passEncounter(state)`（33-46）：眼前是遭遇时，从遭遇菜单里挑一项自然走一步；
   如果挑完开出「用哪一样？」这种挑选菜单，再挑第一样。返回 `null` 表示这一屏没有可用的遭遇选项。
2. `travel`（48-91）：
   - 加 `shut`（走过、但眼下过不去的口子目的地）与 `detour()`（`game.locations` 去掉这些）；
     第二次 `go` 起传 `{ allowed: detour() }`，让 `go` 绕开锁着的门重新找路。
   - 判定用 `game.route(standing, place, …)` 的第一条边 + `game.exitReady(current, edge.dir)`：
     这正是 `go` 会走的那条边、也正是「闸门过不过得去」的引擎判定，不猜、不硬编码地名。
   - 顺序：`next`（需要掷骰）→ 遭遇（`encounterTarget`）→ 闸门（`exitReady` 为假就记进 `shut` 并重找）→
     都没辙才停。另加 `idle` 计数，同一屏连着 5 次没挪窝就停下，不再空转预算。
   - 原来的 `if (!trip.steps.length) return current` 保留，但只在闸门那条也不成立时才生效。

`checks/kit/*` 一行没改（`navigation.mjs` 里 `route` 不认 `gate` 是一处真的弱点，
但 a2-*/b* 都还在用它，这次只在 a1 自己身上绕开）。

## 11:50 证据

- `node checks/a1-runner.mjs` 连跑 3 次：五次陈述全出，`一条路走通了…`，退出码 0（三次输出一字不差；这个检查固定 `game.start(121)`，不吃种子参数）。
- 换种子另跑（一次性探针，已删）：seed 121 / 7 / 42 / 2024 / 31337，
  五个种子都是 `一✓ 二✓ 三✓ 回程到 loc:road_2 五到 loc:inn`——说明修的是走法，不是某一次的骰子。
- `node checks/a2-play.mjs`：退出码 0（最后落在「结局 断约」）。
- `node checks/b2-deserter.mjs`：退出码 0（「八种走法都走得通」）。

## 12:00 同类第二件：a1-story「属性只涨了 1 次」

`node checks/a1-story.mjs` 退 1，唯一断点是 `一路上属性涨了 1 次：wits 1→2`（下限 2）。
先按「世界少了一处成长」查：全库涨属性的点只有 10 处（`rules/characters.json` 神父那条、
`behaviors/base.json` 的 `force`、`world_props` 的 `row_boat`/`decipher`/`beg_queen`/`wade`、
`branch_deserter`/`branch_fisher`/`branch_hunter`），带 `once` 的锁都还在，没被别的事实顶掉。

**探针（临时在 `noteGrowth` 里打日志，跑完删掉）看到整段脚本里属性只变了 4 次：**

```
[debug] 记到一次：wits 1→2  step=6 stage=method      ← old_priest_confesses_at_the_cause（grew(player, once:truth)）
[debug] 被 step<=1 吞掉：step=1 wits 2→1 stage=ending  ← 换了一局（seed 9），基线不同
[debug] 被 step<=1 吞掉：step=1 agility 2→3 stage=rumor ← row_boat 的 success（once: rowed_a_boat），就在「划了两次船」那段
[debug] 被 step<=1 吞掉：step=0 agility 3→2 stage=rumor ← 又换一局（seed 23）
```

- 世界没少成长点：`row_boat` 那条还在，同一段自己的记账还在打印「划了 2 次船：敏捷 2 → 3」。
- 脚本走的路也没变：主线该走的神父→旧约还是走到 `stage=method`，`wits 1→2` 照旧记到。
- **是检查自己的账漏了**：`noteGrowth` 拿 `game.get(state).step <= 1` 猜「这是新开的一局、重取基线」，
  于是新一局**第一拍**要是正好涨属性，那一次就被当成「重取基线」吞掉。划船那一拍现在落在 `step=1`
  （开船的菜单不计拍），成长就没了；以前它落在 `step=2`，所以能记上。**数字掉下来不是因为世界变了，
  是因为账本用「第几拍」去分辨「第几局」。**

改了什么（只动 `checks/a1-story.mjs`）：

- `checks/a1-story.mjs:32-49`：删掉 `step <= 1` 那个猜测；新增 `restart(seed)`——换局时显式
  `state = game.newGame(seed)` 并立刻 `lastAttrs = attrs()` 重取基线；`noteGrowth` 只做「和上一拍比、变了就记」。
- 10 处 `state = game.newGame(N)` 改成 `restart(N)`（280/310/339/404/457/491/555/597/619/651 行）。
- `GROWTH_FLOOR = 2` **没动**，`rules/**`、`behaviors/**`、`engine/**`、`checks/kit/**` 一行没动。

证据：`node checks/a1-story.mjs` 连跑 3 次，退出码 0、56 行输出一字不差，尾巴是
`一路上属性涨了 2 次：wits 1→2，agility 2→3` + `主线这一段是通的。`——和生成器重跑之前那个数一样。
`node checks/a2-play.mjs` 退 0；`node checks/a1-priest-bridge.mjs` 退 0（「布兰这条第二路：全部走通」）。
