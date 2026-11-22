<!-- 自动生成，改了会被覆盖 -->
# 检查结果

检查时间（UTC） 2026-11-22T03:32:10.709Z

## 基础检查

### 通过 · 出口

### 通过 · 沟通语法

### 通过 · 能重放

### 通过 · 说话时的空和选项

### 通过 · 不同的话有不同的回答

### 通过 · 规则

规则条数：1265

## 成员的检查

### 通过 · a1-facts.mjs

退出码：0

~~~

真的会出现的事实：边走边收，补了 12 种静态清单里没有的。

once 名字：动作里 6 个、规则里 9 个。
  没有重名。
设了的事实：159 种；读了的：192 种。
没有“设了但没人读”的事实。

读了但没人设的：3 种（drop、heading、fight）

~~~

### 通过 · a1-layers.mjs

退出码：0

~~~
该接的 shape 里，没有规则说的：0 句（比对了 359 句）
素材（写着备用、不要求被说到）：0 句
其余层（reactions / hands / thanks / threatened / quests / secret_* / does_not_*）没接上的：0

~~~

### 通过 · a1-map.mjs

退出码：0

~~~
地图：167 个地方，从「柳渡·岔口」走得到 167 个。

会走动的人：6 个（玛尔塔、老柯、提姆、老塞、洛可、恩德）
没有人一边走动、一边被别人按位置断言——**这一条现在是空的，空就是它的价值**。

~~~

### 通过 · a1-orphans.mjs

退出码：0

~~~

标注过期：1 条（meaning 里说“走不到”，其实已经走得到了）
  · talk_refuses_by_default——现在有 15 个人会走到它（char:smith、char:innkeeper、char:old_priest…）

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

~~~

### 通过 · a1-rewards.mjs

退出码：0

~~~
支线奖励：4 样东西被塞进玩家手里。
每一样都有人跟进：有人因为它说别的、或者它开了一道门。

~~~

### 通过 · a1-say.mjs

退出码：0

~~~
说法 166 句，规则接住 166 句。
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
世界里带判定的动作：12 个（strength、agility、wits、charm）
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
  难度范围：8–10
  按阶段变难的能力还没有关口用——所有关口的难度都是固定的

一局（随机走 400 步，只用来抓乱值，量不出成长）：属性 {"strength":2,"agility":2,"wits":1,"charm":1} → {"strength":2,"agility":2,"wits":1,"charm":1}，成长 0 次
用到的属性：4/4（strength、agility、wits、charm）
没有发现问题。

~~~

### 通过 · a1-story.mjs

退出码：0

~~~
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
—— 同一件事做两次 ——
划了 2 次船：敏捷 2 → 3
—— 给东西时的道谢 ——
给面包：（他把面包掰成两半，一半塞进自己嘴里，一半揣进怀里。）「上来吧。」他说。「今天风小。」
走了 95 拍、记了 42 行。
一路上属性涨了 2 次：wits 1→2，agility 2→3
主线这一段是通的。

~~~

### 通过 · a1-text.mjs

退出码：0

~~~
看了 1453 行玩家看到的文字（3 个种子 × 300 步 + 一遍夜里 355 行 + 一遍定向巡游，19 个东西的菜单）。
没有发现问题。

~~~

### 通过 · a2-drive.mjs

退出码：0

~~~
长局 1200 拍：快照 49928 → 60641 字节、事实 656 → 656、记忆 253 → 432
重放 41 步、说话入口 5 个、规则 1265 条、网页打包 ok；看过的：句型 11、问出内情 47、问出想要的 45、问出怕的 47、读物 2、长局抽样 3、菜单 115。
没有发现问题。

~~~

### 通过 · a2-fuzz.mjs

退出码：0

~~~
三个种子各 400 下：共 1200 步，说了 44 句话，掷了 29 次骰子，走到过的阶段：rumor、road、castle。
没有发现问题。

~~~

### 通过 · a2-lint.mjs

退出码：0

~~~
内容自检：167 个地方、50 个角色、72 件东西、1265 条规则、3 组敌人办法。
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：person_shuns_someone_who_hit_it、person_remembers_a_gift_and_agrees、person_helps_people_it_likes
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）（其中 person_warns_about_what_blocks_the_road、ask_blocking_yes 跟同组的其它规则不互斥）：person_warns_about_what_blocks_the_road、ask_blocking_yes、ask_blocking_no
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：person_reminds_the_player_of_a_promise、person_speaks_up_when_the_player_drifts
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_tally_is_done、ghost_soldier_reads_his_own_tally
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：witch_asks_for_the_thing_she_named、witch_reminds_you_of_the_task
  · 大教堂·门前 往north是进银冠堡·外庭的唯一一条路，而那道门要判定——判定失败就再也进不去了
  · 有 25 个地方的出口通到同名的地方，玩家那一行会重复同一个名字（是故意的就没事）：loc:village_road_north（村道×2）；loc:village_road_mid（村道×2）；loc:south_lane_north（南街×2）；loc:chapel（南街×2）；loc:south_lane_west_end（南野×2）；loc:south_lane_w2（南街×3）……
没有发现问题（7 条提醒）。

~~~

### 通过 · a2-play.mjs

退出码：0

~~~
��这件事从这一刻起不归你管了。
=== 五、把真相说给总管 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 10，难度 10：成了））
  （在小礼拜堂·祭坛试了「请他开口」（掷出 10，难度 9：成了））
  （在小礼拜堂·祭坛试了「请他开口」（掷出 14，难度 9：成了））
结局：阶段 ending，ending(story:main, ending:secret_kept)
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
  （在静湖·石滩试了「蹚过去」（掷出 10，难度 10：成了））
  （在静湖·石滩试了「蹚过去」（掷出 12，难度 10：成了））
记录到手：true
读完记录：知道原因 true，阶段 method
=== 八、从后巷翻墙进城堡 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 10，难度 9：成了），之后在银冠堡·外庭）
种子 1：到后巷之后自己翻了墙，已经在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 12，难度 9：成了），之后在银冠堡·外庭）
种子 2：到后巷之后自己翻了墙，已经在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在教堂后巷试了「翻墙过去」（掷出 10，难度 9：成了），之后在银冠堡·外庭）
种子 3：到后巷之后自己翻了墙，已经在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 9，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在教堂后巷试了「翻墙过去」（掷出 8，难度 9：勉强），之后在银冠堡·外庭）
种子 4：到后巷之后自己翻了墙，已经在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 7，难度 9：勉强），之后在银冠堡·外庭）
种子 5：到后巷之后自己翻了墙，已经在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在教堂后巷试了「翻墙过去」（掷出 7，难度 9：勉强），之后在银冠堡·外庭）
种子 6：到后巷之后自己翻了墙，已经在 银冠堡·外庭

~~~

输出已截断。

### 通过 · a2-stats.mjs

退出码：0

~~~
只看一样属性的门：力量 2 道、敏捷 3 道、机智 2 道、魅力 5 道
一道门有几种过法：8 处带闸门的出口
  埠头·栈桥 往east：4 种闸门（holder(item:coin, char:f / ferries_free(player) / rowed_across(player) / knows(player, secret:boa）
  静湖·石滩 往east：2 种闸门（waded_to_island(player) / keeper_led_you(player)）
  静湖·东岸 往north：2 种闸门（waded_to_island(player) / keeper_led_you(player)）
  大教堂·门前 往north：2 种闸门（holder(item:royal_seal,  / castle_gate_passed(playe） + 动作 climb_wall
  银冠堡·厨房门 往north：等时辰
  王后寝宫外 往north：2 种闸门（holder(item:order_book,  / queen_lets_you_in(player）
  塔梯 往north：等时辰
  地洞·前厅 往east：1 种闸门（cleared_the_rubble(playe）
数值自检：4 项属性（0–5）、2d6、要掷骰的动作 12 个、三档文案 36 句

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

