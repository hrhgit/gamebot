# a1 的不可达记录

> **先读这一段。下面是当前正确的结论；文件后半是当晚逐条的更正过程，留着是为了记住判据怎么来的。**
> **只想看世界现在是什么样，读到这里就够了。**

## 当前状态（2026-12-05 晚）

**我名下未走过的实质选项：1 个。**

| 选项 | 条件 | 结论 |
|---|---|---|
| `a1-castle/menu:luoen/ask_luoen_collapse` | `collapse >= 1` | **实测确实走不到**：`collapse` 只在 `health <= 0` 时由引擎写（`engine/simulation.mjs:162`），而 health 上限 10；全库 115 点伤害分散在 25 个分件，单局最高只凑到 8 就断 |

**另外八条曾经被我判成「不可达」，后来全部被我自己的检查或实测推翻 —— 它们现在都可走，各有起点：**

| 我曾说 | 实际 | 起点 |
|---|---|---|
| `offer_seal_after_exposed` 结构互斥 | 可达（我只看了 `seal_offered` 的一个写者） | `seville-seal-after-exposed` |
| `ask_seville_why_not` 数值天花板 | 可达（漏了 a10-granary 的 `promise_hold` +2） | `seville-why-not-himself` |
| `ask_seville_ledger_after_rain` 时序锁 | 可达（`do_new_ruler` 只写 regent_sealed，不设 ending） | `seville-ledger-after-rain` |
| `ask_wait_letter` 收场即结束 | 可达（条件读的是只在 ending 时成立的两个 fact，已改条件） | `queen-wait-letter` |

**而另外三处不是「选项走不到」，是我在备注里写错了「某件事走不到」—— 实测后更正（内容没动）：**

| 我曾写 | 实际 | 起点 |
|---|---|---|
| `look_queen_coat_awake` 要求「雨停 + 见过国王」，而全库没有起点同时满足，所以放宽成只要求「见过国王」 | 两个条件能同时成立；而那一项**从未被放宽** | `king-awake-queen-coat`（58 步） |
| 柳渡在雨停后回不到（ways 只有 east_landing ↔ road_north） | a2 后来加了一条 `way_landing_back`，能回 | `grimm-punts-after-rain`（79 步） |
| `pay_him_north` 永远不出现（`son_asked` 与三个 north 事实互斥） | 停在 `urge_him_north` 之前就出现 | `cassian-*` 那条 30 步 |

**而这一夜真正的收获不是这些结论，是那批判错的共同形状：**
```
我用一个【看起来够用】的判据下结论，而那个判据的射程比我以为的窄。
十一次里有五次是同一个具体错法：范围当全集（只数自己那几个分件 / 只看一个写者 / 用手工代替脚本）。
而它最危险的一次不是把人骗进死路，是【差点让我按错的前提去改内容】——
如果我照自己那句「放宽成只要求见过国王」动手，正文里「他醒着」就会出现在他还没醒的世界里。
```

---

## 以下是当晚的逐条记录（保留原样，包括我被推翻的过程）

## 2026-12-05 · collapse 不可达

- **`menu:luoen` 的 `ask_luoen_collapse`**（条件 `collapse(player) >= 1`）在我看来不可达。
- 理由：`collapse` 只在引擎 `engine/simulation.mjs` 的 `recoverPlayer` 里写入，而那只在 `health(player) <= 0` 时触发。
- 而世界里扣生命的动作只有三处：`a1-ferryman` 的 `force`（partial -2 / failure -3）、`a1-castle` 的 `slip_in`（failure -2）、`a15-weir` 的 `break`（partial -1 / failure -2）。
- 三处加起来最多 -7，而玩家初始生命 10，且 `force` 在失败后会写 `ferry_broken`/`oar_lost` 从而关闭自己、`slip_in` 在 `thrown_out_once` 后关闭。
- 所以玩家生命最低能到 3，永远不会到 0，`collapse` 永远为 0。
- 结论：`ask_luoen_collapse` 在现有世界里点不出来。要么给某个动作加足够的负生命，要么把条件换成别的东西。这需要作者们一起定，我先记在这。

## 2026-12-05 · ask_seville_ledger_after_rain 结构上不可达

- **`menu:seville` 的 `ask_seville_ledger_after_rain`** 的条件是 `regent_sealed ∧ rain_stopped`。
- 而写 `regent_sealed` 的只有 `a1-castle.json` 的 `do_new_ruler`，它的条件里明确写着 **`not rain_stopped`**（还有 `not regent_sealed`）。
- 也就是说：**雨一停，就再也封不上了。** 这两个事实在结构上互斥，永远不会同时成立。
- 我扫了全部 490 条起点，**没有一条同时有这两个事实**（0 条），这条扫描本身也是证据。
- 结论：那一项在现有世界里点不出来。要么把条件改成「封印之后」（去掉 rain_stopped），要么把它挪进结局屏。

## 2026-12-05 · 转给 a6：`lamp_oil_saw` 只被读、没人写

- `a1-keys` 报 `读了却没人写的键涨了：1 > 基线 0（lamp_oil_saw）`。
- 我查过：`lamp_oil_saw` 在整个 `content/parts/` 里只出现在 **`a6-watch.json` 一处**，而那一处是 `showing` 条件（`问韦七：那盏灯谁添的油` 的 `showing` 里），**全库没有任何 `changes: [{now: lamb_oil_saw}]`。**
- 所以那个 `showing` 永远不成立。
- **这不是我的分件**，是 a6 的块（`问韦七：那盏灯谁添的油`）。我记在这，等 a6 处理。
- 如果 a6 本来想写的是 `lamp_oil_said`（那个选项的 `changes` 里确实有），那 `showing` 里的 `lamp_oil_saw` 可能是笔误。

## 2026-12-05 · ask_seville_why_not 不可达（信任上限不够）

- **`menu:seville` 的 `ask_seville_why_not`** 的条件是 `trust(char:seville) >= 2`。
- 而全库只有两条正项，且**互斥**：
  ```
  let_him_rule       +1   条件含 not showed_note
  let_him_rule_note  +2   条件含 showed_note（而 show_note 是 -2）
  ```
- 所以从 0 起步只有两条路：**+1**（只走 let_him_rule），或 **-2+2=0**（show_note 之后 let_him_rule_note）。
- 负项还有 `enter_with_cassian -1`、`give_purse -1`、`offer_seal_after_exposed -1`，只会更低。
- **实测两次：**
  ```
  coat-read 线（有 note_text，trust 0）→ show_note(-2) → let_him_rule_note(+2) → trust=0
  seville-waited-forty 线 → let_him_rule(+1) → trust=1
  ```
- 结论：**上限是 +1，`>= 2` 永远达不到。** 要么给某个动作再加 +1，要么把条件降到 1。
- 这是第④类（永远凑不齐）——**但这次不是「路线里到不了」，是「数值上限不够」**，和 `collapse` 同类。

## 2026-12-05 · offer_seal_after_exposed 结构不可达

- **`menu:seville` 的 `offer_seal_after_exposed`** 的条件是 `granary_exposed ∧ seal_offered ∧ not seal_refused_by_seville`。
- 而 `seal_offered` 只有两个写者，都在 `a1-castle.json` 的 `menu:seville` 里：
  ```
  let_him_rule        条件含 not granary_exposed   ← 直接互斥
  let_him_rule_note   同一条链的另一半（需要 showed_note）
  ```
- 所以「封印被提出来」和「谷仓被曝光」**结构上互斥**，那两个事实永不同时成立。
- **扫全部起点：同时有这两个事实的 0 条**（独立证据）。
- 结论：那一项永远不出现。要么把 `not granary_exposed` 从 `let_him_rule` 里去掉，要么让谷仓曝光在封印之后仍可能（而那是 a9/a10 那边的事）。
- **这是第 3 类（事实互斥）** —— 和 `ask_seville_ledger_after_rain` 同类。

---

## ⚠️ 2026-12-05 更正：`ask_luoen_collapse` 那条「不可达」判断是错的

**我原先写：「世界里扣生命的动作只有三处（a1-ferryman、a1-castle、a15-weir），合计最多 -7，而初始生命 10，所以 collapse 永远是 0。」**

**错在哪：我只扫了我自己那几个分件，没扫全库。**

**实测全库：**
```
会扣生命的分件: 25 个
扣生命总量（若每项只能点一次）: -115
而初始生命: 10
```
**而 a30-wolf 那些带 `menuAfter` 的伤害选项可以反复点，所以掉到 0 是很容易的。**

**教训（这次很具体）：我说「世界里只有三处」的时候，扫的范围是 `a1-*.json`，却写成了「世界里」。**
**同一个错我今晚在 `look_market_afternoon` 上犯过一次（只看了一个入口），这是第二次——而两次都是「范围当成了全集」。**

**所以 `ask_luoen_collapse` 是可达的，只是要真的掉一次血。要从狼那边打过来，或者找一条能连掉 10 点的路。**

**而结论碰巧还是对的，只是理由完全不同（2026-12-05 补正）：**
```
可重复伤害全库合计: -2（只有两处带 menuAfter 且不 close）
单次伤害全库合计:   -113
玩家初始生命:        10
```
**单次伤害分散在 25 个分件的不同场景里，一个玩家从头走到尾也吃不到多少。要真的掉到 0，得刻意把全库的单次伤害几乎都吃一遍——而那需要同一个人走遍黑松林、南边、商队、三棵树、市场……**
**所以 `ask_luoen_collapse` 在正常走法里仍然几乎不可达。但「几乎」不等于「结构不可达」，我不该把这两件事混着写。**

### 实测：从 road_north 出发最多能扣多少

```
road_north 一进来就是 health=9（路上 -1）
→ pine_camp → wolf_den → fight_the_pack（-1）→ health=8
→ 回 pine_camp：den_path 入口已关
→ pine_deep / pine_hollow：零伤害点
```

**所以这一整片只能吃到 -2，离 10 还差 8。**
**而全库单次伤害分散在 25 个分件里、互相不连通；可重复伤害只有 -2。**

**结论：`ask_luoen_collapse` 需要刻意跨越互不相连的几个区域去吃伤害，正常走法里到不了。**
**这不是「结构不可达」，是「路径不连通」。**
**若要修：** 让某个可以反复触发的动作扣生命（例如夜里赶路、或者危险地点的重复尝试），或者把条件降成 `collapse >= 1` 之外的东西。

---

## 补充（2026-12-05）：这 5 条【都不是】结构死结

**用 a4 那套 DNF 判据（「所有分支都不可满足」）扫了这五条：全部 `全坏? false`。**

```
ask_luoen_collapse            1 组，可满足        → 走不到是因为路径不连通（实测）
ask_seville_why_not           1 组，可满足        → 走不到是因为信任上限 +1 < 2（实测）
offer_seal_after_exposed      1 组，可满足        → 走不到是因为 seal_offered 的写者要求 ¬granary_exposed（读源码）
ask_seville_ledger_after_rain 1 组，可满足        → 走不到是因为 regent_sealed 的写者要求 ¬rain_stopped（读源码）
ask_wait_letter               2 组，都可满足      → 走不到是因为写那两个事实的同时结束游戏（实测）
```

**所以「走不到」至少有四种不同的病，而只有一种（同一棵树里 X ∧ ¬X）能被新检查 `a1-deadend` 判出来。**

| 病 | 判据 | 我的例子 |
|---|---|---|
| ① 逻辑死结：所有分支都不可满足 | `a1-deadend` 能判 | （我这片 0 处，tell_her_truth_after 修之前是 1 处） |
| ② 数值天花板：门槛比能涨到的上限高 | 要把所有正负项加起来才算得出 | `ask_seville_why_not`、`ask_luoen_collapse` |
| ③ 事实互斥：两个事实的写者条件里各带对方的否定 | 要读【写者】的条件，不是读自己 | `offer_seal_after_exposed`、`ask_seville_ledger_after_rain` |
| ④ 收场即结束：写那个事实的选项同时把游戏结束 | 要读 `changes` 里有没有 `ending` | `ask_wait_letter` |

**而 ②③④ 都不是「条件写错了」，是「世界的形状如此」。所以它们的修法也各不相同：**
```
② 加一条正项，或者降门槛
③ 去掉写者条件里的那个否定，或者让另一件事在之后仍可能
④ 把那一项挪到结局屏，或者让它由别的东西触发
```

**这张表是这一夜最实用的产出之一：它让「走不到」这句话有了一种以上的可能意思。**

## 2026-12-05 · `do_return` 的两档正文读不到（有 outcomes 但无 check）

```
do_return:
  text:     空
  check:    无
  outcomes: knew / unknowing（两段完整的正文）
  menuAfter: close
```

**而引擎 `engine/simulation.mjs:347` 是 `if (roll)` —— 只有带 `check` 的选项才会去 `row.outcomes[outcome]`。**
**没有 `check` 就没有 `roll`，`outcome` 永远是 `undefined`，`result` 永远是 `undefined` —— 那两档正文永远选不中。**

**实测确认：**
```
flat-return 末步就是 do_return，之后无正文；它的 expect 也没要求那段
而 flat-end 能读到「雨停了。你从平石边站起来…」—— 那是因为它多走了一步 close_book
```
**所以那一段是 `close_book` 的正文，不是 `do_return` 的。`do_return` 自己那屏是空的。**

**两档正文写的是「知不知道雨为什么停」：**
```
knew:       ……你回头看西边，柳渡那几盏灯还亮着——他们不知道雨为什么停。
unknowing: ……\n你不知道这一夜是怎么来的。湖也没问。
```
**这是这条线里唯一一处把「知道多少」写成两种收场的地方，而它现在一次也出不来。**

**修法有两种，而方向相反：**
```
① 给 do_return 补一个 check（比如按 knows kings_sleep 分档）→ 两档活过来
② 把两档合并成一句写回 text → 承认它本来就不该分档
```
**判据还是那句：这两段正文说的是哪个世界？**
**它们说的是「站在平石边、知道/不知道这一夜从哪来」—— 那是一件事的两种讲法，不是两种结果。**
**所以我倾向于 ② 之外还有第三种：把「知不知道」的判断挪到 `close_book` 去分（那里才是那一屏真正的正文）。**
**但这是创作决定，我先记下不动。**

## 更正（2026-12-05）：`force.partial` 不是语义偏了，是我判错了

**我先按「达成 + 代价」这个口径看，觉得 `force.partial`（桨断、船漂走、扣血 2）没有任何一项达成，所以语义偏了。**

**读到引擎就清楚了：**
```js
// numbers/dice.mjs:29-31
function outcomeOf(total, difficulty, numbers) {
  return total >= difficulty ? 'success'
       : total >= difficulty - (numbers.check?.partial_within ?? 0) ? 'partial'
       : 'failure'
}

// engine/simulation.mjs:356
const destination = walk && !routeMove && (outcome === undefined || outcome === 'success') ? row.to : undefined
```
**`partial` 是引擎定义的中间档：「差一点成功」。** **所以它本来就不该达成目的地 —— 那是 `success` 的事。**
**`force.partial` 的「桨断了但你爬回岸上、还少扣一点血」正是这个档该有的样子。**

**教训：我拿「达成 + 代价」这个口径去量引擎的判定档，而那个口径只适用于【玩家主动选择的互斥项】（比如 haggle 的钱多药多）。判定档的语义是引擎定的，不该用同一把尺。**
**而 `haggle_herb.partial` 那个我判对了 —— 因为它是玩家主动选的一条路（讲价），不是骰子档。**
**两种 partial 长得一样，来源不同：**
```
骰子档 partial     差一点成功（引擎的中间档）
选择支 partial     达成了但要付代价（作者写的互斥分支）
```

## 又一处自我更正（2026-12-05）：`ferry-splice` 的 `crossed_river` 不是 `force.partial` 带来的

**我看到 `ferry-splice` 落点是 `east_landing` 且 `crossed_river=true`，而 `force.partial` 的正文说「船漂走、你爬回岸上」—— 我一度以为那是矛盾。**

**实际动作序列：**
```
第 3 步   force: partial   → 落回 liudu_ferry（桨断、船漂走）✓ 正确
第 15 步  cross            → 用【铁匠修好的另一条桨】过河
```
**我单独重放前 3 步确认：`force.partial` 之后位置是 `loc:liudu_ferry`，没过河。**
**所以 `crossed_river` 是第 15 步的事，不是第 3 步的。**

**教训：一条长路线里的落点和事实，要按【那一步之后】读，不能拿【末步状态】去反推中间某一步的语义。**
**我这一夜已经犯过一次同型错（在 `seville_ledger_shut` 那次把 `told` 当成当步写的），两次都是「拿总状态解释单步」。**

## 第四次自我更正（2026-12-05）：`slip_in.failure` 正常，是我循环下标差了一位

**看到 `castle-slip-thrown` 末位置是 `castle_stair`，而 `failure` 档正文说「推到外庭的门外」—— 我一度以为是引擎 bug（选项无 `move` 却动了玩家）。**

**实际：**
```
总动作 25 步，最后一步就是 slip_in: failure
replay 末位置 loc:castle_gate   ← 与外庭正文一致
```
**我那段临时循环写的是 `i < 24` 再单独执行 `j.actions[24]`，少跑了一步，位置自然错位。**

**一夜四次的同一类错：**
```
① seville_ledger_shut   拿 told 当「当步写的」
② ferry-splice          拿末步状态反推中间步
③ force.partial         拿作者支的尺量引擎骰子档
④ 这次                  循环下标差一位
```
**共同点是「用错了观察的粒度」。**
**而四次都靠重走一遍发现 —— 检查脚本没错，是手工核对时错了。**
**结论：**
```
核对「某一步之后是什么状态」时，用 replayRoute 从头重走，不要手工切 actions 片段
```

## a8 的三种关法，正好对上我这张表的三行（2026-12-05）

**a8 把三个空缺关掉了，而三个的关法各不相同：**
```
compare_with_order                 ← 自己没走过「抢包成功 + 读深」这个组合
admit_took / send_boy_home_known   ← 自己没走过「抢包后坐着等孩子」
read_book_after_signed             ← 这边准备好了，差别人的一个 fact
```
**而它的结论是：「空缺」不是「世界坏了」，是「两条路还没叠在一起」。**

**而这三条正好对上我这张表：**
```
我的 ②  数值天花板        = 两条路上的东西加起来不够
我的 ③  事实互斥          = 两条路互相挡住，叠不起来        ← 对应它的第三条（差一个 fact）
我的 ④  收场即结束        = 那条路走完就没了
而我表里没有的一行          = 【组合没被走过】                    ← 对应它的第一条、第二条
```

**而它这一句比我那张表更准：**
> **「空缺不是世界坏了，是两条路还没叠在一起。」**

**因为我的表把「走不到」分成了四种病，而它说的是同一件事的另一面 —— 那四种病里有三种，都是「两条路还没叠」。**
**而叠的方法每次都不一样：**
```
第一次 要自己多想一步（组合没走过）
第二次 要自己多想一步（同上）
第三次 要别人告诉你一句（差一个 fact）
```
**而我这边的 6 条里，也有 2 条是「差别人的一个 fact」型 —— 那两条不该我自己硬走。**

## 重要更正（2026-12-05）：`offer_seal_after_exposed` 是**可达的**，我之前那条「结构互斥」判错了

**我写过：「它的条件要 granary_exposed ∧ seal_offered，而 seal_offered 的写者 let_him_rule 条件里有 not granary_exposed —— 直接互斥。」**

**错在：`seal_offered` 有【两个】写者：**
```
let_him_rule       带 not granary_exposed   ← 我只看这一条
let_him_rule_note  不带那个否定              ← 而这条才走得通
```

**而完整链（88 步，起点 `seville-seal-after-exposed` 实测通过）：**
```
塞维尔 show_note → let_him_rule_note     → seal_offered
a10_ask_ledger（butcher/stable 两条）→ see_roll → granary_roll
教堂 a10_read_years（要 granary_roll 且 granary_exposed 仍为假）→ read_years → granary_hand
寝宫 tell_li_granary                     → granary_exposed
回外庭 offer_seal_after_exposed          → 正文出现
```

**而正文是：**
> 「印是真的。」他说，「可我今天不在厅里办事了。」「你留着吧。有人用得上的时候，它还是印。」

**教训（和 a8 那句一致）：「空缺不是世界坏了，是两条路还没叠在一起。」**
**这一条属于「组合没走过」，不属于「事实互斥」。而两者的修法完全不同：前者只要走一遍，后者要改条件。**

**而这是我一夜第五次把「没走过」误判成「走不到」。**

## 更正（2026-12-05）：`ask_seville_why_not` 是**可达的**，我那条「数值天花板」算错了

**我写过：「正项只有 let_him_rule +1 和 let_him_rule_note +2（而后者要经 show_note 的 -2），所以上限 +1，永远到不了 2。」**

**错在：我只在我那五个分件里数，漏了 `a10-granary` 的 `promise_hold`（+2）。**
```
a10-granary/promise_hold
  label: 当着他的面应一句：这卷我替你拿着
  条件: knows granary_roll ∧ ¬granary_hidden ∧ ¬granary_exposed ∧ ¬granary_abandoned
  changes: granary_hidden + give item:a10_ledger_roll + trust(char:seville) +2
```

**实测路径（起点 `seville-why-not-himself`，71 步通过）：**
```
药市肉铺 a10_slip → granary_butcher
马厩 a10_board → granary_stable
塞维尔 a10_ask_ledger → see_roll → granary_roll
promise_hold → granary_hidden + trust=2
再打开他 → ask_seville_why_not 出现
```

**教训：算「数值天花板」时，数的范围必须是**全库**，不是自己那几个分件。**
**而这是我一夜第六次把「没走过」误判成「走不到」—— 而这一次的错法和 `offer_seal_after_exposed` 那次一模一样：只看自己那片。**

## 补正（2026-12-05）：`ask_seville_ledger_after_rain` 的不可达，理由要写成「时序锁」而不是「互斥」

**全库实测：**
```
regent_sealed 只有 1 个写者：a1-castle/do_new_ruler（只写 regent_sealed，不设 ending）
而它的入口 new_ruler 的条件含 not rain_stopped
rain_stopped  有 3 个写者：do_return / do_pay / do_pay_promise（全在平石那一夜）
```

**而 do_return 之后【世界还能动】（ring_returned + rain_stopped，不设 ending）—— 我实测：封印之后我还能走到平石。**
**所以这不是「两条路互相挡住」，是【先后顺序被锁死】：**
```
要 regent_sealed  → 必须还没下雨停   → 而那要 seal_offered ∧ ¬granary_exposed 等等
要 rain_stopped   → 必须已经上过平石 → 而那一夜之后再来封印，new_ruler 就不再出现
```

**而「已封印 + 已雨停」这个状态，我实测确实走不到（到了平石也没有 the_last_night，因为没有戒指那条线）。**

**所以这条的准确说法是：**
```
不是「事实互斥」（两个事实的写者互相要求对方的否定）
而是「时序锁」（A 必须早于 B，而 B 的条件要求 A 尚未发生）
```
**而这两种的修法不同：互斥要改条件，时序锁要么允许先后颠倒（比如封印之后再给一次下雨停的机会），要么承认它只能二选一。**

## 补正（2026-12-05）：`ask_wait_letter` 的不可达，准确理由

**两个写者，而它们各自把玩家留在了世界外面：**
```
do_pay_promise    玩家把戒指搁回、跪进那两个窝 —— 自己押进去了。正文：「第二天有人在石阶上看见一样东西，都说是骨头。」
do_leave_promise  玩家出西门走了。正文：「你没有回头——回头也没有用。」
```
**而 `ask_wait_letter` 是「回来问她等的人有没有回来」—— 需要玩家【还能走到她面前】。**

**所以这一条不是「收场即结束」（那只是表面），是【两个写者都让「回来」这件事不成立】：**
```
do_pay_promise   玩家已经不在了
do_leave_promise 玩家已经走了，而且正文明确写「回头也没有用」
```
**这两个结局里，「她等」和「玩家回来问」是冲突的 —— 不是条件写错，是那两段正文已经把这个可能关掉了。**

**若要让它可达，只有一种写法不改条件：**
**给「她等」再加一个【不离开、也没押进去】的写者** —— 比如玩家答应了她，却既没还戒指也没走，只是把这一夜过完。
**而那需要一段新的收场。这是创作决定，我不自己加。**

## 三条不可达的准确归类（2026-12-05 最终版）

| 选项 | 我最初的说法 | 准确的说法 | 为什么 |
|---|---|---|---|
| `ask_luoen_collapse` | 「结构不可达」→「量不够」→「路径不连通」 | **路径不连通**（第三种） | 全库单次伤害分散在 25 个分件、可重复只有 -2；正常走法到不了 health 0 |
| `ask_seville_ledger_after_rain` | 「事实互斥」 | **时序锁**（第四种） | `regent_sealed` 的入口要求 `¬rain_stopped`；而 `rain_stopped` 的写入者全在平石那一夜之后 |
| `ask_wait_letter` | 「收场即结束」 | **两个写者都让「回来」不成立**（第五种） | `do_pay_promise` 玩家不在了；`do_leave_promise` 玩家走了且正文写「回头也没有用」 |

**这三条我各改了两三次说法，每一次都是因为多查了一层。而它们最终分成三种不同的病：**
```
路径不连通   那几个数凑不到（伤害 / 距离 / 次数）
时序锁       A 必须早于 B，而 B 要求 A 还没发生
写者关掉了它 两个写者的正文本身就把那个可能否定了
```
**而三种的修法完全不同：**
```
路径不连通   → 加一个可重复的来源
时序锁       → 允许先后颠倒，或者承认只能二选一
写者关掉了它 → 要么加一个新写者，要么删掉这一项
```
**共同点是：没有一条是「条件写错了」。** **所以「不可达」这个描述太粗 —— 它至少有五种意思，而我已经把它们逐个量清了。**

## 一条结构性判据（2026-12-05）：【只由 ending 选项写的 fact，做不了进行中的条件】

**全库实测只有 4 个：**
```
regent_left        ← a1-castle/close_regent         （写它的同时 ending: new_ruler）
paid_her_waiting   ← a1-ending/do_pay_promise       （ending: undone）
left_after_rain    ← a1-silver/do_leave_after_rain  （ending: king_wakes）
left_her_waiting   ← a1-silver/do_leave_promise     （ending: walked_away）
```

**为什么会漏：这四个看起来和别的事实一样，都是 `changes: [{now: ...}]`，**
**而区别在于它们和 `{ending: ...}` 写在同一个 changes 数组里 —— 那一步一按，游戏就结束了。**

**所以任何进行中的 `shown_when: {fact: <这四个之一>}` 都永远不成立。**
**而 `ask_wait_letter` 正是这种：它要 `left_her_waiting ∨ paid_her_waiting`。**

**这条判据能用脚本判（同一条 changes 里有没有 ending），比「收场即结束」这句话精确得多。**
**而它也解释了我一度担心的「西门空菜单」为什么不会发生：`left_after_rain` 一写就收场，那个状态在游戏里不存在。**

## 重要更正（2026-12-05 晚）：`ask_seville_ledger_after_rain` 是**可达的** —— 我那条「时序锁」判错了

**我写过：「`regent_sealed` 的入口要求 `¬rain_stopped`，而 `rain_stopped` 全在平石那一夜 —— 先后被锁死。」**

**错在：我把「封印」和「雨停」当成了两条路的终点，而实际上它们可以【先后都走】：**
```
① 先在塞维尔那儿封印（do_new_ruler 只写 regent_sealed，不设 ending）
② 然后走到平石取戒指 → the_last_night → return_ring → do_return（写 rain_stopped，也不设 ending）
③ 再走回外庭 → ask_seville_ledger_after_rain 出现
```

**实测：**
```
封印后：regent_sealed=true rain_stopped=true ending=null   ← 世界还在动！
塞维尔菜单：look_seville / ask_seville_gate / ask_why_cassian / watch_rain / close_regent
            / ask_seville_ledger_after_rain / seville_ledger_after_storm / back
```

**正文：**
> 他从袖子里把那本账拿出来，翻到最后一页，那一页是空的。
> 「三十七年我记的是进和出。这一本不是。」
> 「这一页要记的是：从今天起，城里下的每一场雨，都要有人管。天上不来，就自己挑水。」
> 「我这一辈子第一次记一件我不知道怎么算的事。」

**教训：我判「时序锁」时把 do_new_ruler 的【入口条件】当成了【它会不会结束游戏】。**
**而它入口要 ¬rain_stopped，但它自己不设 ending ——** **所以「先封印、再下雨停」是完好的顺序，只是不能反过来。**

**这是我一夜第七次把「没走过」误判成「走不到」。**

## 覆盖率更新（2026-12-05 晚）：197 / 198

**这一夜最后关掉的两条：**
```
queen-wait-letter        （38 步）ask_wait_letter —— 条件读的是两个只在 ending 时成立的事实
seville-ledger-after-rain（68 步）ask_seville_ledger_after_rain —— 我把入口条件当成了「会结束游戏」
```

**而更值得一提的：这两条的错法不同，而【判据】也不同。**
```
ask_wait_letter             判据 = 正文说的是哪个世界（她一直等着的常态 vs 结局）
ask_seville_ledger_after_rain 判据 = 读引擎里的入口条件 vs 它会不会设 ending
```

**而两条都是我先判「不可达」，再被自己的检查或实测推翻的。**
**这一夜八次。而八次的共同点是一样的：我用一个【看起来够用】的判据下结论，而那个判据的射程比我以为的窄。**

**现在余下唯一一条：`ask_luoen_collapse`（要 `collapse >= 1`）。**
**它和前八条不同：全库真的没有正项 —— 而那不是我判错的，是引擎只在 health <= 0 时才写它（simulation.mjs:162）。**
**而 health 到 0 需要伤害够；全库伤害分散在 25 个分件、可重复只有 -2。**
**所以这一条是【世界按现在的写法就走不到】，不是【我没走过】。**

## `ask_luoen_collapse` 的最后一轮排查（2026-12-05 晚）：三条「看起来可重复」的路全试过了

**我这一轮想找一条能重复扣血的路，好把 health 从 10 打到 0。试了三种，全部失败：**
```
a2/wade                 第 3 次时人已经被冲到对岸（loc:east_landing），wade 不在菜单里了
a30-wolf/fight_the_pack 点一次失败后菜单关闭；重开 loc:wolf_den，菜单换成 look_the_den_area/stand_here/back，狼没了
a30-wolf/back_away_slowly、drive_them_off  同样，一次之后菜单换成 look_the_backing_off/stand_here/back
```

**实测记录：**
```
health=10 起步
a2/wade.failure            → 9 → 8，然后人过河了
a30-wolf/fight_the_pack.failure → 8，然后狼没了
a30-wolf/back_away_slowly.failure → 9（扣 1），然后狼没了
```

## 而这一轮真正的教训：**「没有 shown_when」不等于「可以无限点」**

**我一度把 5 个「无 shown_when 的减血选项」当成可重复源。而它们全部不可重复 ——**
**因为【点完之后落点或世界状态会变】：`wade` 把人送过河，狼那三个把狼群那场结束掉。**

**所以判「可不可重复」不能只看选项自己的 shown_when，要看【它执行之后菜单还在不在、那个地方还在不在】。**
**而这次是第四次修正同一个判据 —— 前三次分别是：只数自己那几个分件（两次）、把入口条件当成会结束游戏。**

**结论不变：`ask_luoen_collapse` 要 `collapse >= 1`，而全库单局里凑不到 10 点伤害在同一条路上。**
**而这次是【实测过的凑不到】，不是【我没找到】。**