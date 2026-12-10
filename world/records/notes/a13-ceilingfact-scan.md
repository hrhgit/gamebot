# 只读观察：收场事实的「无玩法读取」与两处「只有后台/默认到场」的地方（a13）

扫描日期 2026-11-29。**只读观察，没有改任何人的文件。** 脚本：`tmp-a13-closures.mjs`、`tmp-a13-dead.mjs`。

口径先说清楚（按 maintainer 的更正）：

- 这里列的「无读取」= **在我这次的扫描范围内，没有任何 `shown_when` / `needs` / 规则 `if` / 事件 `if` 读到它**。
- **`closures` 里登记的收场事实本身不是死键**：它给验收观察收场用（结束局面的 `audit.view.facts`），没有玩法条件读它不构成缺陷。
- 因此下面五条**不**写成「事实与知识必然错位」，只写成「这一层目前只有收场观察，没有玩法条件读」。

## 一、收场事实：扫描范围内无玩法条件读取（5 条）

| 收场事实 | 块 | 写入方式 | 现状（已核） |
|---|---|---|---|
| `kings_sleep_suspected` | branch:queen_word（a1） | **同时有 `now` 与 `learn`**（a1-queen.json:222 / 225） | 全库读它的地方（a1-castle、a1-ending、a1-queen、a3-priest、a7-market、a8-road、a11-goldendeer、a2-loko）**一律是 `knows` + `kind:thing`**，读的是那份知识；两条同名的 `now` 与 `learn` 并存，是 a1 在 journal 里记过的写法（收场给大纲看、`learn` 给玩家用）。**不是错位，是同一件事的两个面。** |
| `sang_across_light` | branch:west_toll（a5） | 有 `now` | 只在 a5-people 的三条 `tell_sang_sell*` 里写；同一族的 `sang_across` / `sang_across_whole` / `sang_across_alone` 有读者，这一档没有。属「同一收场的四种轻重里，最轻那一档没有单独的下游」。 |
| `courier_went_with_shoes` | branch:post_halt（a8） | 有 `now`（多处在写） | 三条（连同下面两条）都由 a8 的事件写，事件之间用它们防重复与分版，但没有任何玩法条件读它们。 |
| `courier_unseen` | branch:post_halt（a8） | 有 `now` | 同上。 |
| `player_left_the_line` | branch:post_halt（a8） | 有 `now` | 同上；这是 a8 自己写一行再让他走的那一档。 |

**观察**：后四条的共同点是「分版用的事实」——它们决定下一屏播哪一版正文，而版与版之间的差别落在**别的事实**上，所以扫不到正读。这不是漏写，是扫描器的边界；谁要收口，做法是让某一版正文或某一项条件直接读它，而不是去删它。

## 二、没有菜单、没有实体、只有一条来路的地方（2 处，都已核清，不是缺陷）

| 地方 | 归属 | 实情 |
|---|---|---|
| `loc:upstream_landing` 上游石埠 | a1 | **不是空地**：格里姆送那个女人上游时，`grimm_agrees_woman_up` 会把 `char:grimm`、`char:woman`、`item:boat` 一起 `move` 到那儿（a1-ferryman.json:1196 / 1200）。它是**从第 0 拍起就被 `upstream_closed` 藏起来的后台地点**，玩家走不到，是给那两个人「去了哪儿」用的落点。见 a1 的 records/notes/a1-five-areas.md 里那句「**看不见**」。 |
| `loc:lake_north` 静湖·北岸 | a3 | 从 `loc:east_landing` 走 `way_lake_east` 到，**那条路只有默认到场句**（无 `text`）；但北岸本身是静湖四处的枢纽：石滩、守湖人小屋、平石都从这儿 1 拍可达，而且**女孩的收场动作也会把人移到这儿**（a3-lake 里 `to: loc:lake_north` 的 `move`）。所以「只有默认到场句」只发生在「从对岸渡口那条路第一次走进来」这一种情况下。 |

**观察（不改内容的建议）**：北岸是玩家进静湖看到的第一屏，也是唯一没有专门到场文字的一屏——现在只显示「你到了静湖·北岸。」。若谁要补，最小改法是给 `way_lake_east` 加一句 `text`（写水面的平、没有波纹、没有鸟叫），不新增菜单、不新增实体。**这条留给 a3，我不动。**

## 三、我这一片自查（写给以后接这条线的人）

- 我自己的四个收场（cloak_stays / cloak_gone / cloak_pledged / cloak_left_alone）**都有玩法读取**：实体 `shown_when`、组入口与三个叶子的反条件、离开事件的 `if`。见 `records/notes/a13-cloaked-gate.md` 那张表。
- 我这一片只写不读的键已清零（`checks/lib/content.mjs` 的 `groups.a13` 为空）；为此补的三处读法是「问那句话是谁写的」「问他那十一年」「知道他是从城里下来以后陪站换一版」。
- 全文没有一屏是「点进去只剩取消」：`a3-groups` 从我的七个起点出发全绿。
