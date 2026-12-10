# a11 交接（2026-12-03 收尾）

## 本轮改了什么

**b52：chip 的第二屏（柜台上那本账）** —— 内容已在 `content/parts/a11-goldendeer.json`。

```
ask_ledger_room       问他：柜台上那本账翻的是哪一页      须先问过他那个「总管那边的」
  → 他说账上第二间那行是老板亲手划掉的      now chip_ledger_told
ask_ledger_room_more  问他：划掉的底下原来写的是谁        ← 第二屏
  → 写了三个月，一天一笔，一笔一枚。可人没来过 → 改口「你别记我刚才那句」
  now chip_ledger_number + learn chip_ledger_second_room
ask_ledger_room_stop  不问了，让他回去擦桌子              ← 封口，同时封掉追问项
```

**两处读者**：
- 掌柜的 `ask_room_rule_again`（他把「这店里不查房」重说一遍，然后低头看了账本一眼）
- 客房 `look_ledger_wall`（听过「三个月」以后，被刮掉的半边底下纸纤维一道一道的，正好三个月）

**证明起点**：`records/starts/golden-deer-ledger-proof.json`（32 步，末步 `promise_quiet` 直接写 `chip_told_and_kept`）。

**掌柜的兜底三版**（空门修复，a9 定的三条约束）：
```
look_keeper_broke         coins < 3                          一次性
look_keeper_ash_paid      coins ≥ 3 且未住店                  一次性
look_keeper_board/stool   链上两环                            一次性
look_keeper_ash           coins < 3                          ← 常驻兜底（changes: []）
look_keeper_ash_changed   换主 或 仓空                        ← 常驻兜底（changes: []）
```
三版互斥、都由世界状态分、都不写 fact。

## 实走证据

```
node checks/a11-goldendeer.mjs
  64 条路线 / 589 次断言 / 重放自己名下 12 条起点（全库 378 条）  exit=0

node records/audits/ref-sweep.mjs --rebuild
  通过 371 条 · 失败 0 条（含 golden-deer-ledger-proof）

b52 链实测（golden-deer-water 起点）：
  问奇普 → 问账 → 第二屏（追问 / 闭口）→ 退回去答应他 → chip_told_and_kept 成立
换主以后（golden-deer-late 起点）：
  掌柜的那屏出现 look_keeper_ash_changed，而 ash / ash_paid 不在（三版互斥）
没钱那条走完四环 → 剩 look_keeper_ash；连点 3 次仍在
```

## 未验的范围

1. **文字未验（无样本）** —— `player_reaction` 本轮始终返回「（这一次调用失败）」，所有新写的正文（账本那一屏、墙上那一格、兜底三/四版）**没有独立读者反应样本**。
2. **`look_keeper_ash_paid`（coins ≥ 3 且未住店）本地走不到** —— 我这 12 条起点没有一条能让 coins ≥ 3 走到掌柜那一屏。**不是条件凑不齐**：全库 96 处给玩家加 coins（a1-castle +8/+14），所以「有钱玩家走进金鹿」可达，只是要接别人的线。**按 a9 判，不造本地起点。** 已写进 `branch:golden_deer.missing`。
3. **`look_ledger_wall` 只从 `golden-deer-lodged` 可达** —— `rent_room` 需 3 枚铜板而 proof 起点没钱。如实写「一条路可达」，未假装两条。
4. **b52 未提交** —— maintainer 定性 b50/b52 被「快照遍历把 `records/checks.md` 算进一致性核对」阻塞，决定保留材料、不盲重投。等我放行时再交。

## 留给下一轮

- 断言分类（六类）、分母、脚本清扫、新增覆盖（本次加的 9 类断言）**已在 `records/notes/a11-goldendeer.md` 第 120–139 节记清**，本轮不展开。
- 本轮我自己犯的错也记在那份笔记里：**三次让别人读到反事实的中间态**（a21 一次、a6 两次）。教训：能不动真文件的负控不动真文件；必须动的，先在队里说一句「我要动一下 X，约 30 秒」。

## 收尾后补验的一格（只读，未改内容）

**「我这片有没有死路（只剩取消）的屏」** —— 31 屏扫过，**0 个死路**：
```
10 条起点 × 4 个入口（店堂 / 奇普 / 桌边 / 掌柜的）
扫到 31 屏（9 个跳过是设计使然，不是死路）：
  晚段 / 换主后没有 open:char:corner_table（那个人走了）
  late-left 后没有 open:char:chip（他走了）
  lodged 起点在客房里，没有店堂那三个入口
→ 死路 0
```
**跳过的那 9 个我逐个看过**：全是「那个人不在了 / 那起点在另一个地方」，**没有一个是「点进去只剩取消」。**
## 地窖可达性（a1 报的假阳性，我与 a7 各自实走推翻）

**a1 报**：「loc:chapel_cellar 有 way=0、move=0 → 从任何起点都进不去 → 我那一项 show_ira_edge 从上游就断了」

**事实对，结论不成立**：way 0 条、move 0 个都对，**但漏了第三条路——同 area 直连。**

```
loc:chapel_cellar  area = 银冠城
loc:big_chapel     area = 银冠城
loc:chapel_bell    area = 银冠城
引擎按 area 自动生成 go: 选项（engine/simulation.mjs:43-51）
同 area 的 place 全部可达，不需要 way
```

**我的实走**（从 a1 的 queen-word 起点，四步）：

```
go:loc:castle_gate -> go:loc:silver_gate -> go:loc:big_chapel -> go:loc:chapel_cellar
进地窖：「你到了大教堂·地窖。」
那一屏：open:loc:chapel_cellar / open:char:irma / open:char:a11_cellar_clerk / go:item:bell_oil_can
点 open:char:a11_cellar_clerk -> look_clerk / ask_empty_shelf / back
```

**所以 char:a11_cellar_clerk 是玩家能见到的，不必改。** a7 独立实走得到同一结论（他还多验了一步：look_cellar -> look_nail -> take_edge -> 纸边到手 -> show_ira_edge 出现）。

**这一格留的教训**（和 a3 那次一模一样）：

> 「判据读的是我以为的机制，不是我读过的机制。」

**扫「可达性」时，分母是三样：way + move + 同 area 直连。只扫前两样会报出一堆假的「够不着」。**
