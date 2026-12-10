# 南仓一片：地方、人、键、时间点（a4 维护）

给别人用的速查。谁要接南仓的东西，看这一页就够，不用读十个分件。

> 维护：**只允许追加到末尾**（或整份重写）；追加后回读核对小节不重名。2026-11-30 核：22 小节无重名、无整段重复。

## 地方（下表是主要入口；饭铺有街口与灶房后门两个、盐行与后巷各有两条，盐仓与后巷之间接成回路）

| 地方 | 分件 | 怎么进 | 一句话 |
| --- | --- | --- | --- |
| 银冠城·南仓车马店 loc:capital_inn | a4-salt | 西门内侧拐进巷子 | 佟嫂的院子；两车盐进院以后的事都在这儿 |
| 银冠城·南仓巷口 loc:south_alley | a4-alley | 车马店豁口出去 | 石阶、锁着的盐行、挑豆子的老太太、挑担的老孙 |
| 银冠城·南仓盐行 loc:salt_shop | a4-shop | 巷口推开半扇门（要盐进过仓） | 钱四、柜台上的小秤、墙上各家木牌、套木盖的账箱 |
| 银冠城·南仓饭铺 loc:eatery | a4-eatery | 巷口推门（灶房后门通后巷） | 韩嫂、靠墙的老头、三个脚夫 |
| 银冠城·盐仓 loc:salt_store | a4-store | 车马店推开南墙根那扇仓门 | 老葛、横木上的刻痕、今年这一格 |
| 银冠城·南仓后巷 loc:back_alley | a4-backalley | 巷口往东绕（要先有人告诉你，或问钱四后门） | 四扇后门、墙上白印子、夜里那道车辙 |
| 银冠城·南仓巷·蒋嫂家的小院 loc:jiang_yard | a4-yard | 车马店往南走到巷子尽头 | 老蒋、塌了一头的晒架、三口缸 |

回路：车马店 ↔ 盐仓 ↔ 后巷 ↔ 巷口 ↔ 车马店。

## 人

- **佟嫂**（车马店掌柜）：算账、赊账、租条。走不走那条线在 branch:rent。
- **老宋**（赶车的）：两车盐的押车人，车走了以后在官道上还遇得到。
- **仓吏老陈**：一天来一趟，翻账，不肯替谁担。
- **老葛**（仓里搬盐的）：横木刻痕、今年这一格。
- **周麻子**（卖蓑衣的）：雨停以后有活干；她走了以后他烧水。
- **蒋嫂**（腌菜的）：在院子里等第一批盐；家门口的小院是老蒋。
- **钱四**（盐行掌柜）：账、赊、价、木盖箱。
- **韩嫂**（饭铺掌勺）：汤、锅底那层、涨价的账。
- **挑豆子的老太太**、**挑担的老孙**、**脚夫阿贵／小六／大顺**、**靠墙的老头**、**老蒋**。

## 键

- **我写的**：`salt_*`（salt_at_yard / salt_weighed / salt_sold_quietly / salt_dumped / salt_hauled_away / salt_seized / salt_money）、`seal_*`、`clerk_*`、`hay_settled / hay_debt_paid / bedding_taken`、`qz_*` 与 `zhou_*`、`jiang_*`、`qian_*`、`han_*`、`gui_*`、`liu_*`、`da_shun_*`、`tong_*`、`rent_*`、`ge_*`、`lamp_*`、`boil_*`。
- **我读别人的（只读，不写）**：a1 的 `rain_stopped`、`saw_king`、`regent_sealed`；a2 的 `caravan_crossed_bridge`、`caravan_forded`、`caravan_turned_back`、`barto_ride_promised`；a5 的 `north_gate_delivery`、`north_reported`、`ge_liu_dismissed`；a7 的 `water_rose`、`rooms_flooded`。
- **别人读我的**：a7 读了 `salt_weighed` / `salt_dumped` 给格蕾塔加了两句。

## 时间点（都是全局拍数）

口径：**每个动作花一拍；同区走一步也是一拍**（way 的 length 默认 1，我这片每条路都是 1）。下表是绝对拍数，不是「几拍以后」。


| 拍 | 事 |
| --- | --- |
| 15 / 26（每 24） | 南仓点灯 / 天亮。和 a7 市集同一个钟点，各写各的键（south_night） |
| 40（每 2；gated on caravan_crossed_bridge 或 caravan_forded） | 盐车进院 |
| 45 | 收草料的来：给钱或抱走被子 |
| 64 起每 8（只在盐车到过、还没有任何收场时） | 盐车装回去走了 |
| 26（每 24，gated on rent_tong_leaves + clerk_leaving_told + 玩家在院里） | 佟嫂交钥匙往北去 |

## 跨线接口（别人写的事件，在我这边的落点）

| 别人的键 | 我这边的落点 | 看不看得见 |
| --- | --- | --- |
| a5 `north_gate_delivery` | 账页上那行「北门·四斤」（她走以后翻账）；周麻子「墙根那几个穿的是我前年的蓑衣」；钱四「我记不清是谁拿的了」（要盐行开着） | 前两处不用盐 |
| a5 `north_reported` / `ge_liu_dismissed` | 钱四「那行字被人涂过，抹了。不是我抹的」 | 要盐行开着 |
| a7 `rooms_flooded` / `water_rose` | 大顺两句（柴浮起来、石头把碗端到床上；沙袋是几家一起垒的），登记起点 flood-to-diner | 实走 |
| a8 `letter_taken` / `relay_order` | 佟嫂收秋粮册（收下 grain_book_taken / 退回 grain_book_refused），登记起点 letter-to-inn | 实走 |

我写给别人读的：`salt_weighed`（a7 给格蕾塔用）、`grain_book_taken` / `grain_book_refused`（a8 在驿簿上各写一版）。
## 开口（有意留的，别急着填）

- 盐行账上「北门·四斤」那一行：a5 接了（四斤粗盐＋两把陈米），我这边只读、加了两句回响。
- 大顺的老婆孩子不出场：只写「水门底下那两间」。
- 院子没有第二个人搬进来：她走了以后就是空的，玩家可以替他烧水。

## 检查

`checks/a4-*.mjs` 共十个文件、119 条断言：salt（主线与周三支）、alley、jiang、shop、backalley、store、yard、eatery、climate（雨停前不许出现晴天的词）、consistency（写到佟嫂的选项必须按 tong_gone 收起 / give 要有出处）。

## 别人那几页速查（接活前先看一眼，免得撞）

- a1：`records/notes/a1-five-areas.md`——渡口、官道北段、西门/药市/大教堂/南仓旁、银冠堡外庭/楼梯/寝宫、静湖平石；我读他的 rain_stopped / saw_king / regent_sealed。
- a3：`records/notes/a3-liudu-jinghu.md`——柳渡/静湖/沿河三片。
- a6：`records/notes/a6-two-areas.md`——银冠堡后廊、柳渡西野。
- a7：`records/notes/a7-four-areas.md`——市集、城南河沿、药市后巷当铺、大教堂钟楼/地窖、水门外岔口。
- a8：`records/notes/a8-road-post-halt.md`——官道·旧驿亭（卡尔、阿桥）。
- 规矩：谁要接这几片的东西，看那一页就够；要改别人的键先 team_tell。

## 薄的地方（我自己标出来的，等统筹排）

- **空院子那组已收**（a9 第一批）：现在是三项——看这个空院子（冷/生火两版，含柜台、账页三笔赊、马、灶）、在空檐下等一会儿（四版轮换）、照看这一院子（喂马＋烧水/睡，冷/生火两版；之后可重复）。门闩上的钥匙要看过那一屏才出现。
- **小账太散**：半包盐差一文、挑担的「一百二十」、锅底那碗、老头那碗汤——四笔都是「欠着」的小账，现在各是一个独立小选项。
- **两条并列的路**：b21 里「求盐行掌柜记在他名下」与「守着就还给他们」同屏出现时略直接（试读意见，未改结构）。
- **沙袋/水位那两条（a7 的键）**没有实走路线，只在内容层钉住；北门那三条同样。

---

**从这里往下的判据与教训，已拆到 [`a4-判据与教训.md`](a4-判据与教训.md)**（2026-11-30 分页：原页 41KB 已接近 `read` 工具 50KB 上限）。
这条边界是 a13 实测的：`read` 工具约 50KB 截断，且 `totalLines` 照样报全量——不报错，只骗人。

**可玩性核验：七个地方全部可达（2026-12-03）**

**从零开局**：**玩家在柳渡（`loc:liudu_gate`），而我的七个地方不在开局选项里**——**这不是缺陷**，**因为世界是「先走主线到银冠城，才能进南仓」的。**

**从我的起点终点（`salt-night` → `loc:capital_inn`）**：
```
车马店可选：open:loc:capital_inn / open:char:jiang_sao / open:char:tong_sao / open:char:zhou_mazi
           open:char:song_che / open:char:cang_li / open:item:scale
           go:loc:south_alley / go:loc:silver_gate / go:loc:salt_store / go:loc:jiang_yard
→ south_alley ✓ / jiang_yard ✓ / salt_store ✓
```

**而从 south_alley**：
```
可选：open:loc:south_alley / go:loc:jiang_yard / open:char:dou_po / open:char:tiao_dan
     go:char:jiang_man / go:loc:capital_inn / **go:loc:eatery** / **go:loc:salt_shop**
→ 所以我先前把它们当「open:loc:」找是错的——它们是「go:loc:」（同一地点的入口用 go）
```

**而「看锁着的盐行」那一项不出现，是因为 `salt-night` 是「盐卖出去了」的世界**——**出现的是 `look_shop_later`（今日有盐那一版）✓ 两版互斥**

**结论**：**七个地方（车马店 / 南仓口 / 盐行 / 饭铺 / 蒋嫂家小院 / 盐仓 / 后巷）从各自的起点终点全部可达；而「从零开局直接去南仓」不可达——那是主线的选择，不是我的缺陷。**
