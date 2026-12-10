# 收场之后：谁读谁写的（a24 只读扫描）

**扫描时刻：2026-12-01 05:24:34 UTC（本机 UTC-8）。** 这一页只读数、不改任何人的文件；**下面每个数对应的是那一刻的 70 个分件**，之后有人改了内容，这张表就要重跑（重跑法在最后一节）。

**三个小节各答一件事，别混着读**：
1. **连本分件也不读的**（逐个判定过：有意 / 漏了）
2. **只有本分件读的**（按主人分组）——有读者，只是都在同一个人手里；**不是「没人读」**。
3. **本分件外有人读的**（全部列出，写清是哪一家）。
4. **条件里读、全库没人写事实的**——这一类才可能是结构问题（本次 0 条；判据见下）。

## 怎么量的（按 a9 的抬头规矩：字段 x 容器）

- **容器**：`content/parts/` 下全部 70 个分件（JSON.parse 后递归，不经 read 工具，避开 2000 行截断），另加 `content/world.json` 的 initial.facts。
- **什么算「读」**：条件子树（键名 shown_when / needs / if / when）里的 fact。**「读成东西」（knows / thing）单独一栏算**，不和 fact 混。
- **什么算「写」**：不在条件子树里的 now；另把 initial.facts 算作有写入者。
- **主人**：块的 owner，缺省按分件名的成员前缀。
- **盲区**：knows / thing 与事实撞名时会多算读者；readers[] 的声明只算一处；引擎内置（coins / health / at( / holder( 之类）不算；**不判「该不该有读者」**。

## 数

| | 数 |
| --- | --- |
| 分件 | 70 |
| 登记的收场事实 | 168 |
| 只有本分件读（fact） | 92 |
| 连本分件也不读（fact） | 5 |
| 本分件外有人读（fact） | 71 |
| 条件里读、全库没人写（fact） | 0 |

## 一、连本分件也不读的（逐个判定）

按 fact 读法算，共 5 个；逐个查过。**注意第一个是假阳性**：它没有 fact 读者，但有 7 个分件把它当「知道这件事」（knows）在读。

| 收场 | 主人 | 判定 | 依据 |
| --- | --- | --- | --- |
| `kings_sleep_suspected` | a1 | **假阳性，不算缺口** | 没有 fact 读者，但 a1-castle / a1-ending / a1-queen / a11-goldendeer / a2-loko / a21-square / a3-priest / a7-market / a8-road 都按 knows 读它（写的时候 now 与 learn 各写一次）。**fact-only 的计数会把它误判成死的**。 |
| `pin_left` | a22 | **有意** | a22 大纲：这一档是「他继续磨，针留在皮子上或盆里，这一屏照旧」——空手走开不留下东西，所以没有下游；a22 自己说过「有意：这个收场不留下东西」。 |
| `sang_across_light` | a5 | **有意（有据）** | a13 的只读扫描（records/notes/a13-ceilingfact-scan.md）：同族 sang_across / whole / alone 都有读者，**这一档是「四种轻重里最轻的一档，没有单独的下游」**——人过界、织机卖了，事在当场说完。 |
| `courier_went_with_shoes` | a8 | **有意（当标记用）** | a13 同一页：三条都由 a8 的定时事件写，**事件之间用它防重复与分版**（第 34 拍与第 40 拍两条都写它），没有玩法条件读。玩家看不到「少了什么」，是因为它本来就是事件之间的记号。 |
| `player_left_the_line` | a8 | **有意（当标记用）** | 同上；这是「自己写一行、让他别等了」那一档的收场记号。 |

## 二、只有本分件读的收场（按主人分组；不是「没人读」）

### a1（3）

`thrown_out`（a1-castle，本分件读 1）、`self_paid`（a1-ending，本分件读 1）、`coat_opened_queen`（a1-queen，本分件读 4）

### a11（5）

`chip_told_and_kept`（a11-goldendeer，本分件读 4）、`chip_told_and_named`（a11-goldendeer，本分件读 2）、`table_asked_room`（a11-goldendeer，本分件读 4）、`chip_left_town`（a11-goldendeer，本分件读 8）、`chip_stays_to_warn`（a11-goldendeer，本分件读 3）

### a12（5）

`hanging_chip_taken`（a12-morga，本分件读 4）、`hanging_empty`（a12-morga，本分件读 4）、`whistle_blown`（a12-whistle，本分件读 2）、`whistle_blown_in_ground`（a12-whistle，本分件读 1）、`wreck_left`（a12-wreck，本分件读 3）

### a13（4）

`cloak_stays`（a13-cloak，本分件读 7）、`cloak_gone`（a13-cloak，本分件读 16）、`cloak_pledged`（a13-cloak，本分件读 9）、`cloak_left_alone`（a13-cloak，本分件读 2）

### a14（2）

`dog_follows`（a14-dog，本分件读 4）、`dog_gone`（a14-dog，本分件读 10）

### a15（2）

`weir_box_taken`（a15-weir，本分件读 10）、`weir_box_reported`（a15-weir，本分件读 9）

### a16（3）

`shrine_lamp_out`（a16-shrine，本分件读 11）、`shrine_lamp_kept`（a16-shrine，本分件读 56）、`shrine_told`（a16-shrine，本分件读 10）

### a17（3）

`bell_oil_failed`（a17-bell，本分件读 3）、`bell_pressed_no`（a17-bell，本分件读 1）、`bell_offended`（a17-bell，本分件读 2）

### a18（6）

`tt_mill_turns`（a18-three-trees，本分件读 36）、`tt_water_to_field`（a18-three-trees，本分件读 28）、`tt_both_lean`（a18-three-trees，本分件读 25）、`tt_mill_sold`（a18-three-trees，本分件读 35）、`tt_dou_left`（a18-three-trees，本分件读 4）、`tt_roof_patched`（a18-three-trees，本分件读 3）

### a2（6）

`lost_failed`（a2-marsh，本分件读 1）、`lost_closer`（a2-marsh，本分件读 1）、`wo_went_back`（a2-pine，本分件读 5）、`wo_hidden`（a2-pine，本分件读 5）、`wo_misdirected`（a2-pine，本分件读 2）、`wo_taken`（a2-pine，本分件读 7）

### a20（4）

`tow_pulled_with_him`（a20-tow，本分件读 3）、`tow_sent_home`（a20-tow，本分件读 9）、`tow_line_taken_by_player`（a20-tow，本分件读 9）、`tow_line_taken`（a20-tow，本分件读 9）

### a21（13）

`square_stayed`（a21-square，本分件读 1）、`square_left_early`（a21-square，本分件读 1）、`square_meeting_missed`（a21-square，本分件读 1）、`square_said_king`（a21-square，本分件读 2）、`square_told_well`（a21-square，本分件读 1）、`square_second_stayed`（a21-square，本分件读 1）、`square_second_left`（a21-square，本分件读 1）、`square_meeting_second_missed`（a21-square，本分件读 1）、`square_second_asked`（a21-square，本分件读 1）、`square_second_said`（a21-square，本分件读 2）、`pedlar_told`（a21-square，本分件读 1）、`pedlar_left_alone`（a21-square，本分件读 1）、`pedlar_bought`（a21-square，本分件读 1）

### a22（3）

`pin_edge_kept`（a22-pawn，本分件读 5）、`pin_edge_returned`（a22-pawn，本分件读 5）、`pin_order_late`（a22-pawn，本分件读 9）

### a23（3）

`a23_roll_told`（a23-ledger，本分件读 4）、`a23_roll_hushed`（a23-ledger，本分件读 4）、`a23_roll_left_under`（a23-ledger，本分件读 3）

### a25（3）

`flag_confessed`（a25-flag，本分件读 7）、`flag_rumor`（a25-flag，本分件读 10）、`flag_decayed`（a25-flag，本分件读 5）

### a3（1）

`ring_left`（a3-lake，本分件读 5）

### a4（2）

`rent_signed_by_tong`（a4-salt，本分件读 8）、`rent_qian_took`（a4-salt，本分件读 8）

### a5（1）

`sang_across_whole`（a5-people，本分件读 1）

### a6（4）

`watch_name_kept`（a6-watch，本分件读 7）、`watch_name_sold`（a6-watch，本分件读 8）、`watch_name_struck`（a6-watch，本分件读 12）、`watch_name_left`（a6-watch，本分件读 6）

### a7（7）

`plane_kept`（a7-lane，本分件读 5）、`plane_bought`（a7-lane，本分件读 5）、`plane_pawned_fair`（a7-lane，本分件读 6）、`plane_pawned_cheap`（a7-lane，本分件读 7）、`pot_redeemed`（a7-lane，本分件读 9）、`pot_lost`（a7-lane，本分件读 5）、`pig_kept`（a7-market，本分件读 30）

### a8（8）

`courier_robbed`（a8-road，本分件读 4）、`note_by_courier`（a8-road，本分件读 2）、`courier_unseen`（a8-road，本分件读 2）、`courier_fled`（a8-road，本分件读 2）、`boy_went_south`（a8-road，本分件读 13）、`boy_went_home`（a8-road，本分件读 8）、`boy_sent_home`（a8-road，本分件读 6）、`ledger_signed_by_player`（a8-road，本分件读 1）

### a9（4）

`adrian_left`（a9-hall，本分件读 17）、`adrian_waits`（a9-hall，本分件读 16）、`adrian_alone`（a9-hall，本分件读 11）、`adrian_gave_paper`（a9-hall，本分件读 1）

## 三、本分件外有人读的（全部 71 个）

| 收场 | 主人 | 外部读 | 谁在读（成员） | 文件 |
| --- | --- | --- | --- | --- |
| `granary_exposed` | a10 | 36 | a1,a11,a3,a4,a6,a7,a9 | a1-castle、a1-queen、a1-silver、a11-goldendeer、a3-ledger、a4-store、a6-watch、a7-market、a9-hall |
| `salt_weighed` | a4 | 30 | a4,a7 | a4-alley、a4-eatery、a4-jiang、a4-porter、a4-shop、a4-store、a4-yard、a7-market |
| `north_cleared` | a5 | 28 | a5,a7 | a5-north-events、a5-north、a7-river |
| `salt_sold_quietly` | a4 | 23 | a4 | a4-alley、a4-backalley、a4-eatery、a4-jiang、a4-porter、a4-shop、a4-store、a4-yard |
| `north_moved` | a5 | 22 | a5 | a5-north-events、a5-north |
| `salt_seized` | a4 | 20 | a4 | a4-alley、a4-eatery、a4-jiang、a4-store、a4-yard |
| `salt_hauled_away` | a4 | 16 | a4 | a4-alley、a4-eatery、a4-jiang、a4-store、a4-yard |
| `woman_left_alone` | a1 | 14 | a13,a2,a3 | a13-cloak、a2、a3-priest、a3-women |
| `salt_dumped` | a4 | 14 | a4,a7 | a4-alley、a4-eatery、a4-jiang、a4-store、a4-yard、a7-market |
| `girl_taken` | a3 | 13 | a3 | a3-lake、a3-women |
| `sang_stopped` | a5 | 12 | a18,a5 | a18-three-trees、a5-west-events、a5-west |
| `well_water_back` | a3 | 11 | a21,a3 | a21-square、a3-priest、a3-square、a3-women |
| `north_reported` | a5 | 11 | a4,a5 | a4-shop、a5-north-events、a5-north |
| `north_sealed` | a5 | 11 | a5 | a5-north-events、a5-north |
| `well_sealed` | a3 | 10 | a13,a21,a3 | a13-cloak、a21-square、a3-priest、a3-square、a3-women |
| `saw_king` | a1 | 9 | a1,a4,a7,a8,a9 | a1-queen、a4-salt、a7-chapel、a7-market、a8-road、a9-hall |
| `woman_taken_upstream` | a1 | 9 | a3 | a3-women |
| `granary_hidden` | a10 | 8 | a1,a3,a4,a7 | a1-castle、a1-queen、a1-silver、a3-ledger、a4-store、a7-market |
| `granary_abandoned` | a10 | 8 | a1,a4,a7,a9 | a1-castle、a1-queen、a1-silver、a4-store、a7-market、a9-hall |
| `girl_rests` | a3 | 8 | a3 | a3-lake |
| `north_quiet` | a5 | 7 | a5,a7 | a5-north-events、a5-north、a7-river |
| `north_funded` | a5 | 7 | a5,a7 | a5-north-events、a5-north、a7-river |
| `crossed_river` | a1 | 6 | a16,a2,a21 | a16-shrine、a2-se、a21-square |
| `caravan_crossed_bridge` | a2 | 5 | a1,a21,a4 | a1-ferryman、a21-square、a4-salt |
| `caravan_forded` | a2 | 5 | a1,a21,a4 | a1-ferryman、a21-square、a4-salt |
| `caravan_turned_back` | a2 | 5 | a1,a2,a3 | a1-ferryman、a2、a3-bank |
| `letter_given` | a2 | 5 | a2 | a2-caravan |
| `fields_kept` | a3 | 5 | a21,a3 | a21-square、a3-well |
| `ferry_broken` | a1 | 4 | a2,a3 | a2、a3-women |
| `coat_opened_player` | a1 | 4 | a3 | a3-lake |
| `weir_broken` | a15 | 4 | a2,a4,a7 | a2-se、a4-jiang、a7-market |
| `door_opened` | a3 | 4 | a3 | a3-priest、a3-women |
| `door_kept` | a3 | 4 | a13,a3 | a13-cloak、a3-priest、a3-women |
| `fields_lost_quiet` | a3 | 4 | a21,a3 | a21-square、a3-women |
| `girl_left` | a3 | 4 | a3 | a3-lake |
| `boy_hidden` | a7 | 4 | a7 | a7-market |
| `bell_rang_alone` | a17 | 3 | a1,a7 | a1-silver、a7-chapel |
| `ghost_rests` | a2 | 3 | a2 | a2-laoke |
| `letter_kept` | a2 | 3 | a2 | a2-caravan |
| `ring_taken` | a3 | 3 | a3 | a3-women |
| `sang_across_alone` | a5 | 3 | a5 | a5-west |
| `pig_hauled_away` | a7 | 3 | a7 | a7-river |
| `boy_found` | a7 | 3 | a7 | a7-market |
| `child_helped` | a1 | 2 | a7 | a7-lane、a7-market |
| `child_gone` | a1 | 2 | a7 | a7-lane、a7-market |
| `peer_hungry_talked` | a19 | 2 | a3 | a3-ledger、a3-women |
| `letter_burned` | a2 | 2 | a2 | a2-caravan |
| `pins_taken` | a22 | 2 | a2,a7 | a2-se、a7-market |
| `a23_roll_carried` | a23 | 2 | a8 | a8-road |
| `south_beast_dead` | a24 | 2 | a2,a3 | a2-loko、a3-carter |
| `south_beast_fed` | a24 | 2 | a2,a3 | a2-loko、a3-carter |
| `fields_to_regent` | a3 | 2 | a3 | a3-women |
| `rent_tong_leaves` | a4 | 2 | a4 | a4-store |
| `seed_kept` | a6 | 2 | a3 | a3-women |
| `seed_sold` | a6 | 2 | a3 | a3-women |
| `seed_hidden` | a6 | 2 | a3 | a3-women |
| `seed_taken` | a6 | 2 | a3 | a3-women |
| `watch_name_told_luoen` | a6 | 2 | a1 | a1-castle |
| `boy_freed` | a7 | 2 | a7 | a7-market |
| `ring_returned` | a1 | 1 | a3 | a3-lake |
| `wreck_taken` | a12 | 1 | a1 | a1-ferryman |
| `dog_fed` | a14 | 1 | a1 | a1-ferryman |
| `bell_oiled` | a17 | 1 | a7 | a7-chapel |
| `marta_hungry_talked` | a19 | 1 | a3 | a3-women |
| `stone_taken` | a2 | 1 | a2 | a2-laoke |
| `lost_saved` | a2 | 1 | a2 | a2-caravan |
| `square_kept_quiet` | a21 | 1 | a3 | a3-women |
| `south_beast_told` | a24 | 1 | a2 | a2-loko |
| `south_beast_lost` | a24 | 1 | a2 | a2-loko |
| `flag_hoisted` | a25 | 1 | a1 | a1-ending |
| `fields_delayed` | a3 | 1 | a3 | a3-women |

## 四、条件里读、全库没人写事实的（0 条）

判据：条件子树里以 fact 读、而全库没有任何 now 写它（initial.facts 也算写）。**这一栏今天 0 条是真的 0，不是没扫**——同一支脚本在写这一栏之前，先扫出过 765 条「读但没人写」的噪声，原因是我把 knows / has / present 也算进了 fact；分开之后归零。**这正是「器的沉默」和「我没听清」长得一样**：抬头写清按哪个键找、分母是多少，才能把 0 和 没扫 分开。

## 我（a24）自己的四个

- `south_beast_dead`：本分件读 14，外部读 2（a2,a3）
- `south_beast_fed`：本分件读 15，外部读 2（a2,a3）
- `south_beast_told`：本分件读 13，外部读 1（a2）
- `south_beast_lost`：本分件读 7，外部读 1（a2）

## 怎么重跑

读全部 `content/parts/*.json`，递归收集：条件子树里的 `fact`（读）、非条件里的 `now`（写）、`blocks[].closures[]`（登记收场）；再按文件名对「本分件 / 外部」。**改完任何一家内容，这张表都该重跑**——扫描时刻在抬头。

## 一句话

**前两栏不是缺陷清单**：收场往往只该在它自己那一屏收口（a13 已判过「closure 无人读不算缺陷」）。真正值得认领的只有「条件读的键没人写」那一栏——今天 0 条。
