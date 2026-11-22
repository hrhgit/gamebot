<!-- 自动生成，改了会被覆盖 -->
# 检查结果

基础检查的格式和用法见 [base-checks.md](base-checks.md)。

检查时间（UTC） 2026-11-22T12:55:00.356Z

## 基础检查

### 未通过 · 出口

- choices：请求收到错误回答

### 通过 · 沟通语法

### 通过 · 能重放

### 通过 · 说话时的空和选项

### 通过 · 不同的话有不同的回答

### 通过 · 规则

### 通过 · 地图

### 通过 · 检查工具

### 通过 · 菜单入口、选项与取消

### 通过 · 物品数量与转交

### 未通过 · 说话选词与回应

- 没法检查：api.mjs 不可用

### 通过 · 动作结果与时间

### 通过 · 昼夜交界与停留描写

### 通过 · 渡河动作与到达场景

### 通过 · 遭遇退场与后续场景

### 通过 · 结局切换与可见结算

规则条数：1333

## 成员的检查

### 通过 · a1-facts.mjs

退出码：0

~~~

真的会出现的事实：边走边收，补了 8 种静态清单里没有的。

once 名字：动作里 6 个、规则里 9 个。
  没有重名。
设了的事实：298 种；读了的：360 种。
没有“设了但没人读”的事实。

看了没留下：观察动作 5 个里，关于人的 1 个（pet）

闸门里的死条件：0 条（写了这条过法，而全库没有一处让它成真）

~~~

### 通过 · a1-layers.mjs

退出码：0

~~~
该接的 shape 里，没有规则说的：0 句（比对了 358 句；其中 13 句是靠“这个触发现有规则”放行的，不是靠 text 对上的）
素材（写着备用、不要求被说到）：0 句；其中 0 句是“语法里生不出来的 shape”
其余层（reactions / hands / thanks / threatened / quests / secret_* / does_not_*）没接上的：0

~~~

### 通过 · a1-map.mjs

退出码：0

~~~
地图：167 个地方，从「柳渡·岔口」走得到 167 个。

区块：12 个；裂成两半以上的：0 个
关口靠什么：东西 3 ｜ 知不知道 1 ｜ 交情 2 ｜ 做过的事 11

门：8 道；只有一条过法的：3 道（看一眼：卡住了还有没有别的路）
  · 银冠堡·厨房门 往north：{"fact":"night(world)"}
  · 塔梯 往north：{"fact":"night(world)"}
  · 地洞·前厅 往east：{"any":[{"fact":"cleared_the_rubble(player)"}]}

会走动的人：6 个（玛尔塔、老柯、提姆、老塞、洛可、恩德）
没有人一边走动、一边被别人按位置断言——**这一条现在是空的，空就是它的价值**。

~~~

### 通过 · a1-orphans.mjs

退出码：0

~~~

自给自足的规则：0 条（要求的事实只有它自己在设，永远不会响）

他永远到不了那个地方：0 条（saw 等的事，那个人一辈子碰不到）

走不到的兜底：6 条（每个人自己都有同触发的规则，今天没人会用到它们）
  · person_answers_greetings_with_what_it_is
  · person_shows_its_mood_when_told_news
  · talk_tell_acknowledged
  · talk_greet_back
  · talk_threaten_back
  · person_thanks_for_a_gift
孤儿规则：0 条（数据里的话删了，规则还挂着）
没有孤儿规则。

~~~

### 通过 · a1-props.mjs

退出码：0

~~~
查了 239 样东西/地方（72 件东西、167 个地方）。
没有发现问题。

再打量一眼是空的（值得看一眼的那几类）：0 样

手上的数量与清单一致：查了 360 次；不一致的 0 次

每一级菜单都有取消：查了 438 级；缺取消的 0 级

~~~

### 通过 · a1-quests.mjs

退出码：0

~~~
支线能不能收场：8/8 条走通
办完之后回声会不会响：8/8 条走通

~~~

### 通过 · a1-rewards.mjs

退出码：0

~~~
支线奖励：4 样东西被塞进玩家手里。
每一样都有人跟进：有人因为它说别的、或者它开了一道门。

支线四段：8 条；缺段的 0 条
  （dog 的经过是“给不给”的决定，不是判定——不算缺）

办完了世界不知道的支线：0 条

~~~

### 通过 · a1-say.mjs

退出码：0

~~~
说法 136 句，规则接住 136 句。
查了 8/47 个能说话的人（抽样，全量用 --all）。
  格里姆（char:ferryman）：person
  阿尔玛（char:smith）：person
  玛尔塔（char:innkeeper）：person
  布兰（char:old_priest）：person
  小蒂（char:child_ti）：person
  老柯（char:old_soldier）：person
  洛恩（char:watchman）：person
  戈姆（char:bridge_troll）：foe/person
  伊瑟（char:queen）：person/royal_person
  塞维尔（char:steward）：person
  卡西安（char:royal_healer）：person
  洛德（char:captain）：person
  巴托（char:caravan_master）：person
  苔丝（char:herb_woman）：person
  莫尔佳（char:witch）：person
  老鸦（char:lake_keeper）：person
  水下的东西（char:lake_spirit）：person/spirit/ritual
  一个没有名字的兵（char:ghost_soldier）：person/spirit
  蓟（char:kitchen_girl）：person
  佩尔（char:tax_collector）：person
  伊尔玛（char:cathedral_monk）：person
  提姆（char:city_child）：person
  奇普（char:tavern_boy）：person
  贝恩（char:stable_hand）：person
  图恩（char:hunter）：person
  老呱（char:swamp_frog）：person/animal
  哈克（char:grave_digger）：person
  湿衣服的女孩（char:lake_girl）：person/spirit
  罗普（char:iron_monger）：person
  卡尔（char:message_runner）：person
  老塞（char:fisherman）：person
  妮（char:flower_girl）：person
  沃（char:deserter）：person
  洛可（char:minstrel）：person
  一个坐在城门口的人（char:beggar）：person
  一个披斗篷的人（char:king_courier）：person
  阿德里安（char:noble）：person/noble
  莉（char:maid）：person
  一个走丢了的人（char:lost_traveler）：person
  恩德（char:cooper）：person
  格蕾塔（char:butcher）：person
  一个坐在界碑上的人（char:border_guard）：person
  一个跪着的人（char:pilgrim）：person
  一个抱着孩子的人（char:patient）：person
  一个在岸边等着的人（char:waiting_woman）：person
  老周（char:leaving_man）：person
  一个靠着门洞打盹的守卫（char:gate_guard）：person
没有发现问题。

~~~

### 通过 · a1-slots.mjs

退出码：0

~~~
说话："48" 句话走通了；空不够的：0 处

~~~

### 通过 · a1-stats.mjs

退出码：0

~~~

增长的写法：18 处
  涉及的数值：wits、charm、strength、agility、health

每种属性有几条涨的路：
  strength：3 条（规则 quest_iron_is_done、规则 quest_bone_is_done、force/success）
  agility：5 条（规则 quest_letter_is_done、row_boat/success、wade/success…）
  wits：5 条（规则 old_priest_confesses_at_the_cause、规则 quest_notice_is_done、规则 quest_tally_is_done…）
  charm：4 条（规则 quest_oar_is_done、规则 quest_dog_is_done、beg_queen/success…）

平衡表（成 / 勉强 / 败；最后一列“过去”= 成+勉强）：
  属性  难度 8  难度 9  难度 10
  0    42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）         17%/ 25%/ 58%（过  42%）
  1    58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）
  2    72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）
  3    83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）
  4    92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）
  5    97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）
世界里带判定的动作：19 个（strength、agility、wits、charm）
  force：strength 难度 10；属性 0 时成  17%，属性 5 时成  83%
  row_boat：agility 难度 8；属性 0 时成  42%，属性 5 时成  97%
  decipher：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  beg_queen：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  wade：agility 难度 10；属性 0 时成  17%，属性 5 时成  83%
  talk_way_in：charm 难度 10；属性 0 时成  17%，属性 5 时成  83%
  climb_wall：agility 难度 9；属性 0 时成  28%，属性 5 时成  92%
  ask_ferry：charm 难度 8；属性 0 时成  42%，属性 5 时成  97%
  cross_check：wits 难度 9；属性 0 时成  28%，属性 5 时成  92%
  beg_witch：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  plead_priest：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  heave_rubble：strength 难度 10；属性 0 时成  17%，属性 5 时成  83%
  hammer_band：strength 难度 8；属性 0 时成  42%，属性 5 时成  97%
  scoop_water：agility 难度 8；属性 0 时成  42%，属性 5 时成  97%
  sift_the_ash：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  pull_the_bone：strength 难度 8；属性 0 时成  42%，属性 5 时成  97%
  haggle_iron：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  pick_the_paper：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  heave_the_tally_stone：strength 难度 9；属性 0 时成  28%，属性 5 时成  92%
  难度范围：8–10
  按阶段变难的能力还没有关口用——所有关口的难度都是固定的

一局（随机走 400 步，只用来抓乱值，量不出成长）：属性 {"strength":2,"agility":2,"wits":1,"charm":1} → {"strength":2,"agility":2,"wits":1,"charm":1}，成长 0 次
用到的属性：4/4（strength、agility、wits、charm）
没有发现问题。

~~~

### 通过 · a1-story.mjs

退出码：0

~~~

结局写好了但没有接到路上：0 条（定义了，而阶段不会因为它往前走）
—— 村子 ——
跟小蒂打招呼，阶段：road
—— 看看自己 ——
你把眼下的自己过了一遍。 / 力气 2　手快 2　脑子 1　嘴 1　生命 10/10
—— 城堡 ——
队长回话：{answer: knows(char:captain, secret:order_book)}
问过队长之后，本子在玩家手上：true
从王后门前往北，到了 国王寝宫
打量过睡着的国王，阶段：cause
—— 查原因 ——
请他开口：（掷出 7，难度 9：勉强） / 你知道它为什么睡着了。可知道原因不会让它醒——你还得知道该拿什么去换。
神父回话：（没有）
问过神父之后，玩家知道了真相：true，阶段：method
—— 问怎么解 ——
求她先开口：（掷出 9，难度 9：成了）
求过之后，玩家知道怎么解了：true，阶段：ring
—— 了结 ——
戒指交出去之后：ending 有没有 true，主线进到“了结”这一段 true，国王还睡着 false
—— 另一局：走到西关界碑 ——
走到 西关·界碑、还不知道真相：ending(walked_away) 有没有 true，主线进到“了结”这一段 true
—— 另一局：把旧约断了 ——
断了旧约之后：ending(the_bargain_cancelled) 有没有 true，主线进到“了结”这一段 true，骨头留在石阶上 true
—— 另一局：new_ruler ——
在 值夜室 拿起了王印：拿到了
王印交给塞维尔之后：ending(new_ruler) 有没有 true，主线进到“了结”这一段 true
—— 另一局：secret_kept ——
把真相告诉总管之后：ending(secret_kept) 有没有 true，paid_off 有没有 true，主线进到“了结”这一段 true
—— 另一局：等天黑走进塔梯 ——
白天往北：楼梯口站着个厨房的杂役，手里拿着一把菜刀在刮指甲。他抬眼看了你一下，没让开。；还在原地 true
站了 12 拍，夜了吗：true
天黑了再往北：到了 塔梯
—— 另一局：王后的门（第二条路） ——
没有本子、也没有人情，往北：还在原地 true
说破之后：queen_lets_you_in 有没有 true
让路之后再往北：到了 国王寝宫
—— 另一局：那半张信换来的床 ——
在半张信那儿：拿起来了吗 true
交给玛尔塔之后：can_rest_at 有没有 true
床上有“睡一觉”吗 true
睡了一觉：第 1 天 10 点 → 第 2 天 8 点
—— 站着 60 拍 ——
60 拍没动：stage(story:main, stage:road)；新事实 10 条
—— 什么都不做，站着等 ——
30 拍没动：stage(story:main, stage:road)；新事实 5 条
—— 同一件事做两次 ——
划了 2 次船：敏捷 2 → 3
—— 给东西时的道谢 ——
给面包：（他把面包掰成两半，一半塞进自己嘴里，一半揣进怀里。）「上来吧。」他说。「今天风小。」
走了 186 拍、记了 48 行。
一路上属性涨了 2 次：wits 1→2，agility 2→3
主线这一段是通的。

~~~

### 通过 · a1-text.mjs

退出码：0

~~~
  （夜里没走到 19 个有夜景的地方：黑松林·老树、黑松林·空地、黑松林·深处、黑松林·枯枝、对岸·渡口、静湖·守湖人小屋…）
看了 1895 行玩家看到的文字（3 个种子 × 400 步 + 一遍夜里 684 行 + 一遍定向巡游，19 个东西的菜单）。
没有发现问题。

~~~

### 通过 · a1-worst.mjs

退出码：0

~~~
最差玩法（种子 1）：21 拍，走到 loc:west_boundary｜ending(story:main, ending:walked_away)
最差玩法（种子 2）：21 拍，走到 loc:west_boundary｜ending(story:main, ending:walked_away)
最差玩法（种子 3）：21 拍，走到 loc:west_boundary｜ending(story:main, ending:walked_away)
  不讨好任何人、不办任何支线，也有一条路走到结局。

~~~

### 通过 · a2-drive.mjs

退出码：0

~~~
长局 1200 拍：快照 50102 → 60815 字节、事实 657 → 657、记忆 255 → 434
等 120 拍：新事实 10、消失 6、走动的人 5、主线 rumor → road
重放 41 步、说话入口 5 个、规则 1333 条、网页打包 ok；看过的：句型 11、问出内情 47、问出想要的 45、问出怕的 47、读物 2、长局抽样 3、地图 497、等 120 拍 21、读过的东西 5、菜单 115。
没有发现问题。

~~~

### 通过 · a2-fuzz.mjs

退出码：0

~~~
三个种子各 400 下：共 1200 步，走过 33 个不同的地方，说了 32 句话，掷了 15 次骰子，走到过的阶段：rumor、castle。
没有发现问题。

~~~

### 通过 · a2-lint.mjs

退出码：0

~~~
  · 同一个触发下排在第 4 位之后的规则：46 条（要等前面那些各说一次才轮到——after_walked_away_border_guard（999001）前面还排着 3 条没有锁的：after_walked_away_border_guard_variant、after_king_wakes_border_guard、after_new_ruler_border_guard…）
  · 同一个触发被“0 条件 + 没有锁”的规则占着的：0 处
内容自检：167 个地方、50 个角色、72 件东西、1333 条规则、3 组敌人办法。
  · ⚠ 这 6 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：after_new_ruler_innkeeper、after_king_wakes_innkeeper、after_secret_kept_innkeeper、after_walked_away_innkeeper、news_innkeeper_after_the_castle、news_innkeeper_after_the_cause
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：innkeeper_asks_about_her_husband、innkeeper_mentions_the_woman_who_stopped_waiting
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：person_shuns_someone_who_hit_it、person_remembers_a_gift_and_agrees、person_helps_people_it_likes
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）（其中 person_warns_about_what_blocks_the_road、ask_blocking_yes 跟同组的其它规则不互斥）：person_warns_about_what_blocks_the_road、ask_blocking_yes、ask_blocking_no
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_tally_is_done、ghost_soldier_reads_his_own_tally
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：witch_asks_for_the_thing_she_named、witch_reminds_you_of_the_task
  · 这 4 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：priest_speaks_for_you_after_the_kneel、read_reaction_cathedral_bell、priest_asks_about_the_old_chronicle、priest_asks_about_the_pulse
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_story_oar_echo、innkeeper_offers_a_bed_to_a_messenger、innkeeper_asks_which_family_you_came_for
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：watchman_noticed_you_copying、watchman_asks_about_the_roster、read_reaction_castle_bell
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：read_reaction_sealed_note_gate_guard、gate_guard_mentions_the_lantern_again
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_story_notice_echo、old_soldier_teaches_you_to_ask_by_name
  · 在别处把东西设到手上的动作：3 处（scoop_water 在静湖·石滩把静湖的水（本来在静湖·湖心岛）设到手上；sift_the_ash 在南街把烧了一半的信（本来在小礼拜堂·祭坛）设到手上；pull_the_bone 在荒丘·旧壕把一根人骨（本来在荒丘·坡下）设到手上）——是“生产”（捧水、从灰里找信）就没事；是“挪”的话，那样东西可能从别处被拿过来
  · 有 25 个地方的出口通到同名的地方，玩家那一行会重复同一个名字（是故意的就没事）：loc:village_road_north（村道×2）；loc:village_road_mid（村道×2）；loc:south_lane_north（南街×2）；loc:chapel（南街×2）；loc:south_lane_west_end（南野×2）；loc:south_lane_w2（南街×3）……
没有发现问题（13 条提醒）。

~~~

### 通过 · a2-outcomes.mjs

退出码：0

~~~
三档的世界后果：19 道判定，三档都留下不同的后果。
force（被钉死的门）：成 / 勉强 / 没成
  成：open(item:sealed_door)、grew(player, once:forced_a_door)、力气=3
  勉强：door_weakened(player)
  没成：door_would_not_budge(player)、health=9、-health=10
row_boat（渡船）：成 / 勉强 / 没成
  成：at(player, loc:east_bank_wharf)、at(item:ferry_boat, loc:east_bank_wharf)、rowed_across(player)
  勉强：at(player, loc:east_bank_wharf)、at(item:ferry_boat, loc:east_bank_wharf)、rowed_across(player)
  没成：saw_the_current(player)
decipher（靠墙的石板，位置是摆出来的）：成 / 勉强 / 没成
  成：knows(player, secret:seven_witnesses)、grew(player, once:read_the_carving)、脑子=2
  勉强：knows_the_deepest_strokes(player)
  没成：lost_the_strokes(player)
beg_queen（伊瑟，位置是摆出来的）：成 / 勉强 / 没成
  成：queen_lets_you_in(player)、grew(player, once:talked_the_queen)、嘴=2
  勉强：queen_will_hear_you_again(player)、queen_lets_you_in(player)
  没成：queen_had_you_watched(player)、said_she_was_told(char:queen)
wade（静湖·石滩）：成 / 勉强 / 没成
  成：at(player, loc:lake_island)、waded_to_island(player)、grew(player, once:water_legs)
  勉强：at(player, loc:lake_island)、waded_to_island(player)、lake_noticed_you(player)
  没成：keeper_led_you(player)、grew(player, once:water_legs)、手快=3
talk_way_in（大教堂·门前）：成 / 勉强 / 没成
  成：castle_gate_passed(player)
  勉强：castle_gate_passed(player)、seen_by_guards(player)
  没成：castle_gate_passed(player)、admitted_by_force(player)、refused_at_gate(player)
climb_wall（教堂后巷）：成 / 勉强 / 没成
  成：at(player, loc:castle_outer)、been(player, loc:castle_outer)、-at(player, loc:cathedral_lane)
  勉强：at(player, loc:castle_outer)、seen_by_guards(player)、been(player, loc:castle_outer)
  没成：knows_the_handholds(player)
  最差之后：从教堂后巷到银冠堡·外庭还有 5 步
ask_ferry（埠头·栈桥）：成 / 勉强 / 没成
  成：ferries_free(player)、grew(player, once:talked_the_ferryman)、likes(char:ferryman, player)
  勉强：ferries_free(player)、owes_ferryman(player)、likes(char:ferryman, player)
  没成：asked_and_refused(player)
cross_check（队长的小本子，位置是摆出来的）：成 / 勉强 / 没成
  成：knows(player, secret:kings_sleep)、saw_the_pattern(player)、stage(story:main, stage:method)
  勉强：saw_the_pattern(player)
  没成：saw_the_pattern(player)、noticed_you_copying(player)
beg_witch（巫婆屋）：成 / 勉强 / 没成
  成：knows(player, secret:ritual_cure)、stage(story:main, stage:ring)、-stage(story:main, stage:road)
  勉强：knows(player, secret:ritual_cure)、witch_wants_something(player)、stage(story:main, stage:ring)
  没成：knows(player, secret:ritual_cure)、witch_set_you_a_task(player)、stage(story:main, stage:ring)
plead_priest（小礼拜堂·祭坛）：成 / 勉强 / 没成
  成：priest_told_you(player)、knows(player, secret:kings_sleep)、stage(story:main, stage:method)
  勉强：priest_told_you(player)、knows(player, secret:kings_sleep)、priest_hesitates(player)
  没成：priest_told_you(player)、knows(player, secret:kings_sleep)、priest_prays_for_you(player)
heave_rubble（地洞·前厅）：成 / 勉强 / 没成
  成：cleared_the_rubble(player)
  勉强：cleared_the_rubble(player)、hurt_shoulder(player)
  没成：rubble_would_not_budge(player)
hammer_band（铁匠铺）：成 / 勉强 / 没成
  成：holder(item:iron_band, player)、-at(item:iron_band, loc:forge)
  勉强：holder(item:iron_band, player)、smith_finished_it_for_you(player)、-at(item:iron_band, loc:forge)
  没成：band_cracked(player)
scoop_water（静湖·石滩）：成 / 勉强 / 没成
  成：holder(item:lake_water, player)、-at(item:lake_water, loc:lake_island)
  勉强：holder(item:lake_water, player)、spilled_the_lake_water(player)、-at(item:lake_water, loc:lake_island)
  没成：spilled_the_lake_water(player)
sift_the_ash（南街）：成 / 勉强 / 没成
  成：holder(item:burnt_letter, player)、-at(item:burnt_letter, loc:chapel_altar)
  勉强：holder(item:burnt_letter, player)、ash_on_your_hands(player)、-at(item:burnt_letter, loc:chapel_altar)
  没成：ash_on_your_hands(player)
pull_the_bone（荒丘·旧壕）：成 / 勉强 / 没成
  成：holder(item:human_bone, player)、-at(item:human_bone, loc:barrow_below)
  勉强：holder(item:human_bone, player)、bone_slipped(player)、-at(item:human_bone, loc:barrow_below)
  没成：bone_slipped(player)
haggle_iron（市集·东头）：成 / 勉强 / 没成
  成：holder(item:iron_ingot, player)、-at(item:iron_ingot, loc:market_east)
  勉强：holder(item:iron_ingot, player)、roup_likes_you(player)、-at(item:iron_ingot, loc:market_east)
  没成：roup_price_went_up(player)
pick_the_paper（大教堂）：成 / 勉强 / 没成
  成：holder(item:blank_paper, player)、-at(item:blank_paper, loc:cathedral)
  勉强：holder(item:blank_paper, player)、checked_the_paper(player)、-at(item:blank_paper, loc:cathedral)
  没成：checked_the_paper(player)
heave_the_tally_stone（荒丘·乱葬）：成 / 勉强 / 没成
  成：holder(item:tally_stone, player)、-at(item:tally_stone, loc:barrow_graves)
  勉强：holder(item:tally_stone, player)、stone_would_not_lift(player)、-at(item:tally_stone, loc:barrow_graves)
  没成：stone_would_not_lift(player)

~~~

### 通过 · a2-play.mjs

退出码：0

~~~
ept)
结局 真相换钱：ending(story:main, ending:secret_kept)｜最后一句：你手上多了一袋钱，比来的时候重。这座城里没有一个人知道你今天做过什么。这就是你要的。
=== 六、说服王后（不拿本子） ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 10，难度 10：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 11，难度 10：成了））
种子 1：掷出 11，难度 9：成了 → 进去了｜后果：queen_lets_you_in(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 12，难度 10：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
种子 2：掷出 8，难度 9：勉强 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 5，难度 10：没成））
种子 3：掷出 7，难度 9：勉强 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 9，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
种子 4：掷出 11，难度 9：成了 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 10，难度 10：成了））
种子 5：掷出 10，难度 9：成了 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 6，难度 10：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
种子 6：掷出 9，难度 9：成了 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 3，难度 8：没成））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 12，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
种子 7：掷出 11，难度 9：成了 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
种子 8：掷出 7，难度 9：勉强 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
八颗种子：成 5、勉强 3、不成 0；后果 4 种
=== 七、不问神父：拿御医的记录 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在静湖·石滩试了「蹚过去」（掷出 10，难度 10：成了），之后在静湖·湖心岛）
记录到手：true
读完记录：知道原因 true，阶段 method
=== 八、从后巷翻墙进城堡 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 10，难度 9：成了），之后在银冠堡·外庭）
种子 1：掷出 11，难度 9：成了 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 12，难度 9：成了），之后在银冠堡·外庭）
种子 2：掷出 8，难度 9：勉强 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在教堂后巷试了「翻墙过去」（掷出 10，难度 9：成了），之后在银冠堡·外庭）
种子 3：掷出 6，难度 9：没成 → 现在在 教堂后巷
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 9，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在教堂后巷试了「翻墙过去」（掷出 8，难度 9：勉强），之后在银冠堡·外庭）
种子 4：掷出 9，难度 9：成了 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 7，难度 9：勉强），之后在银冠堡·外庭）
种子 5：掷出 10，难度 9：成了 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在教堂后巷试了「翻墙过去」（掷出 7，难度 9：勉强），之后在银冠堡·外庭）
种子 6：掷出 9，难度 9：成了 → 现在在 银冠堡·外庭
=== 九、把契约断了（第五个结局）===
  （在荒丘·旧壕试了「把里面那截骨头抽出来」（掷出 7，难度 8：勉强））
人骨到手：true（试了 0 次）
  （在巫婆屋试了「求她先开口」（掷出 7，难度 9：勉强））
  （在巫婆屋试了「求她先开口」（掷出 6，难度 9：没成））
知道规矩：true
普通骨头到手：true
  付了过路费
你把一块骨头放在水底下第一级石阶上，照着女巫说的念了一遍。（水没有动。）
结局：ending(story:main, ending:the_bargain_cancelled)
结局 断约：ending(story:main, ending:the_bargain_cancelled)｜最后一句：天亮之后，石阶露出来了。水位比昨天低了一级，城里没有人提起这件事。

~~~

输出已截断。

### 通过 · a2-stats.mjs

退出码：0

~~~
只看一样属性的门：力量 5 道、敏捷 4 道、机智 4 道、魅力 6 道
一道门有几种过法：8 处带闸门的出口
  埠头·栈桥 往east：5 种闸门［holder(item:coin, char:ferryman)←引擎自带的动作；ferries_free(player)←ask_ferry/规则 quest_oar_is_done/规则 ferryman_watched_you_take_the_boat/等 4 个；rowed_across(player)←row_boat；knows(player, secret:boats_stopped)←规则 ferryman_mentions_the_boats_staying；likes(char:ferryman, player)←row_boat/talk_way_in/ask_ferry/等 4 个］
  静湖·石滩 往east：2 种闸门［waded_to_island(player)←wade；keeper_led_you(player)←wade］
  静湖·东岸 往north：2 种闸门［waded_to_island(player)←wade；keeper_led_you(player)←wade］
  大教堂·门前 往north：3 种闸门［holder(item:royal_seal, player)←引擎自带的动作；castle_gate_passed(player)←talk_way_in；likes(char:royal_healer, player)←规则 quest_herb_is_done］ + 动作 climb_wall
  银冠堡·厨房门 往north：等时辰
  王后寝宫外 往north：2 种闸门［holder(item:order_book, player)←引擎自带的动作；queen_lets_you_in(player)←beg_queen/规则 secret_kings_sleep_told_to_queen/规则 queen_gives_way_the_second_time］
  塔梯 往north：等时辰
  地洞·前厅 往east：1 种闸门［cleared_the_rubble(player)←heave_rubble］
数值自检：4 项属性（0–5）、2d6、要掷骰的动作 19 个、三档文案 57 句

成功率（属性 → 难度）
  属性  难度8  难度9  难度10
  1     58%/25%/17%  42%/31%/28%  28%/31%/42%
  2     72%/19%/8%  58%/25%/17%  42%/31%/28%
  3     83%/14%/3%  72%/19%/8%  58%/25%/17%
  4     92%/8%/0%  83%/14%/3%  72%/19%/8%
  5     97%/3%/0%  92%/8%/0%  83%/14%/3%
  （成/勉强/不成）
  「力量」有 3 条增长来源，上限 5
  「敏捷」有 5 条增长来源，上限 5
  「机智」有 5 条增长来源，上限 5
  「魅力」有 4 条增长来源，上限 5

没有发现问题。

~~~

### 通过 · a2-web.mjs

退出码：0

~~~
网页假件跑了一遍：日志 30 行、最后一屏 41 个选项。
没有发现问题。

~~~

### 通过 · world.mjs

退出码：0

~~~
0 个问题，4 条提醒。
世界：167 个地点，50 个角色（47 个能说话），72 件东西，107 条事实，主线 7 个阶段。

提醒 4 条（不挡路）：
  · loc:east_bank_wharf 的 west 是个带条件的出口，条件写得看不懂：undefined
  · loc:east_bank_wharf 的 west 有 gate 但没写 blocked，过不去时玩家只会看到一句默认的话
  · loc:east_bank_south 的 east 到 loc:city_gate_east，但 loc:city_gate_east 的 west 是 loc:market_east，走不回来
  · loc:city_gate_east 的 east 到 loc:east_bank_south，但 loc:east_bank_south 的 west 是 （没有），走不回来

没有发现问题。

~~~

