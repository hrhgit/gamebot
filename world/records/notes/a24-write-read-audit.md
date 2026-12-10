# 写、读、守：三类对账（a24，只读，2026-12-01 05:39 UTC）

**只读数、不改任何人的文件。** a9 点的活：把「写了没人读」「读的不是同一栏」「读的键没人写」合成一张按作者分列的表。

## 怎么量的（字段 x 容器 x 三栏）

- **容器**：`content/parts/` 全部 70 个分件（JSON.parse 后递归），另加 `content/world.json` 的 initial。
- **三栏分开数，不混**：**事实**（写 now / 读 fact）、**东西/知识**（写 learn / 读 knows 或 thing）、**数**（写 add 或 set / 读 compare）。
- **读的范围**：条件子树（shown_when / needs / if / when）里的键；不在条件里的都不算读。
- **作者**：按分件名的成员前缀。
- **盲区**：①引擎自己写的数（collapse）不在内容里；②readers[] 声明的读取只算一处；③**「没人读」是静态事实，不是运行时证明**——某个键可能只在 301 条起点没走到的状态里被读。

## 数

| 类 | 数 |
| --- | --- |
| 一·写了没人读（事实） | 28 |
| 一·写了没人读（东西/知识） | 65 |
| 一·只 learn 了名字（显示用，不算缺陷） | 12 |
| 一·写了没人读（数） | 3 |
| 二·永真的闸（三条件同时成立） | 0 |
| 三·读了没人写（事实） | 0 |
| 三·读了没人写（东西/知识） | 0 |

## 二、永真的闸（0）

判据三条同时成立：**now 写过**、**learn 从没写过**、**有人用 not knows 守它**。少任何一条都不是（a1 的 kings_sleep_suspected 三条件里少了「learn 没写过」那半，所以不算）。

**今天 0 条。**（a18 的 tt_flour_given 修好之后归零。）

## 三、读了没人写（0）

**今天 0 条**（事实与东西两栏都是）。

## 一、写了没人读（按作者）

### 事实（28）

- **a1**：`door_man_suspects(a1-castle)`、`oar_mended(a1-ferryman)`、`grimm_came_back_alone(a1-ferryman)`、`walked_away_from_kingdom(a1-silver)`、`market_day(a1-silver)`、`cassian_healed(a1-silver)`、`haggled(a1-silver)`
- **a11**：`a11_clerk_paper(a11-cellar)`、`man_came_back_next_day(a11-goldendeer)`、`chip_hands_seen(a11-goldendeer)`
- **a15**：`weir_second_visit(a15-weir)`
- **a2**：`loko_said_about_the_beast(a2-loko)`
- **a20**：`tow_looked_upstream(a20-tow)`、`tow_looked_upstream_late(a20-tow)`
- **a21**：`square_after_seen(a21-square)`
- **a22**：`pin_left(a22-pawn)`
- **a3**：`marta_asked_zhou(a3-women)`
- **a5**：`sang_across_light(a5-people)`、`vouched_for_sang(a5-people)`
- **a8**：`courier_went_with_shoes(a8-road)`、`player_left_the_line(a8-road)`、`letter_broken(a8-road)`、`boy_left_with_token(a8-road)`、`boy_left_after_shoes(a8-road)`、`boy_greeted(a8-road)`、`boy_followed_courier(a8-road)`、`boy_went_home_left(a8-road)`、`boy_left_with_bundle(a8-road)`

### 东西/知识（65）

- **a1**：`luoen_after_seal(a1-castle)`、`order_from_seville(a1-castle)`、`seville_on_cassian(a1-castle)`、`who_shouted(a1-castle)`、`oar_joint(a1-ferryman)`、`queen_waits(a1-queen)`、`queen_healer(a1-queen)`、`queen_folds_by_eye(a1-queen)`、`queen_will_wait(a1-queen)`、`queen_still_waits(a1-queen)`、`market_after_rain(a1-silver)`、`healer_after(a1-silver)`、`cassian_counts_the_stall(a1-silver)`、`ni_on_theft(a1-silver)`
- **a11**：`table_saw_mud_note(a11-goldendeer)`
- **a12**：`hanging_rule(a12-morga)`、`hanging_smoke(a12-morga)`
- **a15**：`geng_bucket(a15-weir)`、`geng_on_lost(a15-weir)`
- **a23**：`a23_tong_advice_told(a23-ledger)`、`a23_tong_advice_hushed(a23-ledger)`、`a23_half_coin_meaning(a23-ledger)`
- **a3**：`girl_after(a3-lake)`
- **a4**：`empty_inn_heard(a4-salt)`、`ledger_last_page(a4-salt)`、`ledger_full_seen(a4-shop)`
- **a5**：`north_funded_told(a5-north-people)`、`north_promise(a5-north-people)`、`shao_funded_told(a5-north-people)`、`patrol_told(a5-north)`、`stone_reported(a5-north)`、`dig_told(a5-north)`、`sang_sold_loom(a5-people)`、`sell_gone_told(a5-people)`、`sign_down_told(a5-people)`、`permit_written(a5-people)`、`boy_tired_seen(a5-west)`、`xm_settle_told(a5-west)`
- **a7**：`weir_down_known(a7-market)`、`granary_nailed_seen(a7-market)`、`granary_cooper_after(a7-market)`、`granary_slip_gone(a7-market)`、`granary_slip_new(a7-market)`
- **a8**：`post_halt_place(a8-road)`、`city_wall_seen(a8-road)`、`post_halt_dry(a8-road)`、`relay_restart_notice(a8-road)`、`relay_requisition(a8-road)`、`road_traffic(a8-road)`、`city_shut(a8-road)`、`relay_log(a8-road)`、`relay_dead(a8-road)`、`boy_note(a8-road)`、`book_line_truth(a8-road)`、`book_line_lie(a8-road)`、`book_line_courier(a8-road)`、`relay_log_dry(a8-road)`、`relay_gate_truth(a8-road)`、`relay_ledger_housed(a8-road)`、`relay_ledger_refused(a8-road)`、`boy_second_line(a8-road)`、`relay_refusal_truth(a8-road)`、`relay_token(a8-road)`、`boy_road(a8-road)`
- **a9**：`queen_in_hall_seen(a9-hall)`

### 数（3）

- **a20**：`trust(char:tow_five)(a20-tow)`
- **a3**：`trust(char:peer)(a3-ledger)`
- **a8**：`trust(char:relay_boy)(a8-road)`

## 一句话

**这一栏全是「0 也要抬头写清」的那类**：表里每一行都是静态事实，**不是运行时证明**。二、三类今天都是 0；一类是长尾，各自看自己那几行——**有些「写了没人读」是对的**（收场记号、事件防重复），**有些不是**（数、交情、给玩家看的东西）。
