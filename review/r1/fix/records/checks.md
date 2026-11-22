<!-- 自动生成，改了会被覆盖 -->
# 检查结果

检查时间（UTC） 2026-11-22T00:40:42.401Z

## 基础检查

### 通过 · 出口

### 通过 · 沟通语法

### 通过 · 能重放

### 通过 · 说话时的空和选项

### 通过 · 不同的话有不同的回答

### 通过 · 规则

规则条数：1235

## 成员的检查

### 通过 · a1-layers.mjs

退出码：0

~~~
该接的 shape 里，没有规则说的：0 句（比对了 360 句）
素材（写着备用、不要求被说到）：0 句
其余层（reactions / hands / thanks / threatened / quests / secret_* / does_not_*）没接上的：0

~~~

### 通过 · a1-say.mjs

退出码：0

~~~
说法 198 句，规则接住 198 句。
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

### 通过 · a1-stats.mjs

退出码：0

~~~

增长的写法：15 处
  涉及的数值：wits、charm、strength、agility、health
世界里带判定的动作：5 个（strength、agility、wits、charm）
  force：strength 难度 10；属性 0 时成  17%，属性 5 时成  83%
  row_boat：agility 难度 8；属性 0 时成  42%，属性 5 时成  97%
  decipher：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  beg_queen：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  wade：agility 难度 9；属性 0 时成  28%，属性 5 时成  92%
  难度范围：8–10

一局（随机走 400 步，只用来抓乱值，量不出成长）：属性 {"strength":2,"agility":2,"wits":1,"charm":1} → {"strength":2,"agility":2,"wits":1,"charm":1}，成长 0 次
用到的属性：4/4（strength、agility、wits、charm）
没有发现问题。

~~~

### 通过 · a1-story.mjs

退出码：0

~~~
—— 村子 ——
跟小蒂打招呼，阶段：road
—— 城堡 ——
队长回话：{answer: knows(char:captain, secret:order_book)}
问过队长之后，本子在玩家手上：true
从王后门前往北，到了 国王寝宫
打量过睡着的国王，阶段：cause
—— 查原因 ——
神父回话：{answer sigh: knows(char:old_priest, secret:lake_bargain)} / {tell: wants(char:old_priest, item:silver_ring)} / {tell: feels(char:queen, mood:afraid)} / {tell: knows(player, secret:kings_sleep)}
问过神父之后，玩家知道了真相：true，阶段：method
—— 问怎么解 ——
女巫回话：{answer grin: knows(char:witch, secret:ritual_cure)} / {tell: wants(char:witch, item:silver_ring)}
问过女巫之后，玩家知道怎么解了：true，阶段：ring
—— 了结 ——
戒指交出去之后：ending 有没有 true，主线进到“了结”这一段 true，国王还睡着 false
—— 另一局：走到西关界碑 ——
走到 西关·界碑、还不知道真相：ending(walked_away) 有没有 true，主线进到“了结”这一段 true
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
走了 80 拍、记了 35 行。
一路上属性涨了 2 次：wits 1→2，agility 2→3
主线这一段是通的。

~~~

### 通过 · a1-text.mjs

退出码：0

~~~
看了 1090 行玩家看到的文字（3 个种子 × 300 步 + 一遍定向巡游，19 个东西的菜单）。
没有发现问题。

~~~

### 通过 · a2-drive.mjs

退出码：0

~~~
重放 41 步、说话入口 5 个、规则 1235 条、网页打包 ok；看过的：句型 13、问出内情 47、问出想要的 45、问出怕的 47、菜单 115。
没有发现问题。

~~~

### 通过 · a2-fuzz.mjs

退出码：0

~~~
三个种子各 400 下：共 1200 步，说了 57 句话，掷了 27 次骰子，走到过的阶段：rumor、road、castle。
没有发现问题。

~~~

### 通过 · a2-lint.mjs

退出码：0

~~~
内容自检：167 个地方、50 个角色、72 件东西、1235 条规则、3 组敌人办法。
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：person_shuns_someone_who_hit_it、person_remembers_a_gift_and_agrees、person_helps_people_it_likes
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）（其中 person_warns_about_what_blocks_the_road、ask_blocking_yes 跟同组的其它规则不互斥）：person_warns_about_what_blocks_the_road、ask_blocking_yes、ask_blocking_no
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：person_reminds_the_player_of_a_promise、person_speaks_up_when_the_player_drifts
  · 有 25 个地方的出口通到同名的地方，玩家那一行会重复同一个名字（是故意的就没事）：loc:village_road_north（村道×2）；loc:village_road_mid（村道×2）；loc:south_lane_north（南街×2）；loc:chapel（南街×2）；loc:south_lane_west_end（南野×2）；loc:south_lane_w2（南街×3）……
没有发现问题（4 条提醒）。

~~~

### 未通过 · a2-play.mjs

退出码：1

~~~
不瞬移走一遍：2 个问题。
- 从 大教堂·门前 根本找不到去 王后寝宫外 的路
- 在 大教堂·门前 看不到 伊瑟
· 这些段一次骰子都没掷过：rumor、road、castle、cause、method、ending（要“反复碰到要掷骰的事”，这里得有关口）
—— 走过的路 ——
=== 一、主线（不瞬移） ===
—— 村口 ——
起点：柳渡·岔口，阶段 rumor
打完招呼，阶段 road
—— 渡口 ——
把铜币给了格里姆
过河到了对岸
—— 王城 ——
问过队长，拿到本子：true
—— 国王寝宫 ——
打量过国王：true，阶段 cause
—— 查原因 ——
知道真相：true，阶段 method
—— 学解法 ——
知道解法：true，阶段 ring
—— 说破 ——
  （大教堂·门前 往north走不通：门口的人把横杆横着没动。"你找谁？"）
把队长的小本子放在了王后门前
没本子时被拦下：门口的人把横杆横着没动。"你找谁？"
—— 银戒指 ——
银戒指到手：true
—— 下水 ——
蹚水：你蹚过去了，可是在最后一步踩空了，整个人湿到胸口。**水面上有一点动静**，像是有什么翻了个身。 / （掷出 7，对上 9：勉强）
—— 了结 ——
你把银戒指给了水下的东西。 / 水下的东西：「（水面上的暗处停住了，慢慢沉了下去。）」 / 你把手里的东西放下了。雨是下午开始下的，不是小雨。你没有回头看湖。
结局：阶段 ending，国王还睡着 false
这一路的掷骰：rumor 0、road 0、castle 0、cause 0、method 0、ring 1、ending 0
这一路掷了 1 次骰，成了 0 次；属性涨了 1 次
属性成长：wits +1（method）
主线一段不落：rumor → road → castle → cause → method → ring → ending
=== 二、什么都不做，直接走开 ===
  付了过路费
走到界碑：阶段 ending，结局 ending(story:main, ending:walked_away)
=== 三、把戒指留在石头上，再走开 ===
  把铜币给了格里姆
留在祭台上：true
走到界碑：阶段 ending，walked_away true
=== 四、把王印交给总管 ===
  把铜币给了格里姆
王印到手：true
你把王印给了塞维尔。 / 塞维尔：「（他接过去，翻过来看背面，又翻回去。）」
结局：阶段 ending，ending(story:main, ending:new_ruler)
=== 五、把真相说给总管 ===
  把铜币给了格里姆
结局：阶段 ending，ending(story:main, ending:secret_kept)

~~~

### 通过 · a2-stats.mjs

退出码：0

~~~
数值自检：4 项属性（0–5）、2d6、要掷骰的动作 6 个、三档文案 18 句

成功率（属性 → 难度）
  属性  难度8  难度9  难度10
  1     58%/25%/17%  42%/31%/28%  28%/31%/42%
  2     72%/19%/8%  58%/25%/17%  42%/31%/28%
  3     83%/14%/3%  72%/19%/8%  58%/25%/17%
  4     92%/8%/0%  83%/14%/3%  72%/19%/8%
  5     97%/3%/0%  92%/8%/0%  83%/14%/3%
  （成/勉强/不成）
  「力量」有 3 条增长来源，上限 5
  「敏捷」有 3 条增长来源，上限 5
  「机智」有 5 条增长来源，上限 5
  「魅力」有 3 条增长来源，上限 5

  · force 的 outcomes.partial 只改字、不改世界——“成了但有代价”得真留下点什么
  · row_boat 的 outcomes.failure 只改字、不改世界——“成了但有代价”得真留下点什么
  · decipher 的 outcomes.partial 只改字、不改世界——“成了但有代价”得真留下点什么
  · decipher 的 outcomes.failure 只改字、不改世界——“成了但有代价”得真留下点什么

没有发现问题（4 条提醒）。

~~~

### 通过 · a2-web.mjs

退出码：0

~~~
网页假件跑了一遍：日志 31 行、最后一屏 31 个选项。
没有发现问题。

~~~

### 通过 · world.mjs

退出码：0

~~~
0 个问题，2 条提醒。
世界：167 个地点，50 个角色（47 个能说话），72 件东西，109 条事实，主线 7 个阶段。

提醒 2 条（不挡路）：
  · loc:east_bank_south 的 east 到 loc:city_gate_east，但 loc:city_gate_east 的 west 是 loc:market_east，走不回来
  · loc:city_gate_east 的 east 到 loc:east_bank_south，但 loc:east_bank_south 的 west 是 （没有），走不回来

没有发现问题。

~~~

