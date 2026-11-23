<!-- 自动生成，改了会被覆盖 -->
# 检查结果

基础检查的格式和用法见 [base-checks.md](base-checks.md)。

检查时间（UTC） 2026-11-23T05:23:17.777Z

## 基础检查

### 通过 · 出口

### 通过 · 沟通语法

### 通过 · 能重放

### 通过 · 说话时的空和选项

### 通过 · 不同的话有不同的回答

### 通过 · 规则

### 通过 · 地图

### 通过 · 检查工具

### 通过 · 菜单入口、选项与取消

### 通过 · 物品数量与转交

### 通过 · 说话选词与回应

### 通过 · 动作结果与时间

### 通过 · 昼夜交界与停留描写

### 通过 · 渡河动作与到达场景

### 通过 · 遭遇退场与后续场景

### 通过 · 结局切换与可见结算

规则条数：1588

## 成员的检查

### 通过 · a1-facts.mjs

退出码：0

~~~

真的会出现的事实：边走边收，补了 8 种静态清单里没有的。

once 名字：动作里 7 个、规则里 9 个。
  没有重名。
设了的事实：573 种；读了的：660 种。
没有“设了但没人读”的事实。

看了没留下：观察动作 4 个里，关于人的 0 个（没有）

闸门里的死条件：0 条（写了这条过法，而全库没有一处让它成真）

~~~

### 通过 · a1-fixed.mjs

退出码：0

~~~
固定文字里"一直/永远/从来不"出现在人身上：19 处（清单，不判红）
  · 玛尔塔（char:innkeeper）persona：我这客栈开了十五年，从没像今年这样过。
  · 布兰（char:old_priest）desc：一个背驼得很厉害的老人，法衣洗得发白，手指一直在数一串磨光了的念珠。
  · 老柯（char:old_soldier）desc：一个少了一条腿的老兵，木腿搁在桌上，手里捧着一只永远不满的杯子。
  · 洛恩（char:watchman）persona：我娘在柳渡打铁，我一直跟她说这里挺好。
  · 奥德里克（char:king）persona：雨一直下，这就好。
  · 奇普（char:tavern_boy）persona：可他走了以后，那只杯子永远是满的。
  · 贝恩（char:stable_hand）persona：那一格我一直空着，谁也没往里放，放了就像承认它不回来了。
  · 老呱（char:swamp_frog）persona：泥里有话，泥一直说，只是人听不见。
  · 哈克（char:grave_digger）desc：一个矮壮的男人，身上有股土腥味，指甲缝里永远是黑的。
  · 哈克（char:grave_digger）persona：这丘底下的旧骨头我从来不碰，碰了会做梦。
  · 湿衣服的女孩（char:lake_girl）persona：后来我就一直站在这儿，看着爹在屋里数东西，数到天亮。
  · 湿衣服的女孩（char:lake_girl）persona：他从来不看我。
  · 老塞（char:fisherman）persona：河里有东西，我一直知道，只是不敢说。
  · 沃（char:deserter）persona：我跑进林子，一直住到现在。
  · 一个走丢了的人（char:lost_traveler）persona：我一直在往一个方向走，可那棵死树我碰到四次。
  · 一个走丢了的人（char:lost_traveler）persona：我不敢再走了，可我也不能一直坐着。
  · 一个坐在界碑上的人（char:border_guard）persona：不是我走不了，是我一直没走。
  · 一个坐在界碑上的人（char:border_guard）persona：我从来不问他们为什么走。
  · 一个跪着的人（char:pilgrim）persona：我想问问他，可我一直没回去。

看一遍：主语是人、玩家又可能改变这件事的，改成"此刻"或交给规则；
习惯/动作（削木片、数念珠、指甲缝）和空间描写（「一直通向官道」）不用动。

~~~

### 通过 · a1-layers.mjs

退出码：0

~~~
该接的 shape 里，没有规则说的：0 句（比对了 358 句；其中 10 句是靠“这个触发现有规则”放行的，不是靠 text 对上的）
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

### 通过 · a1-noluck.mjs

退出码：0

~~~
一条不看运气的走法：每一次玩家判定都强制取失败档。
[rumor] 0 拍 loc:village_road_fork
—— rumor ——
  · 这一段世界里没有玩家判定（只是说话），所以没有可压的分档
[road] 1 拍 loc:village_road_fork
—— road ——
掷骰：问格里姆能不能白渡 → failure（强制）
  · 白渡被拒（asked_and_refused），走第二条：给一枚铜币
  · 过了河：loc:east_bank_wharf（对岸渡口）
[castle] 15 拍 loc:city_gate_east
—— castle ——
掷骰：跟门房说一声 → failure（强制）
  · 失败档也放了人进来（castle_gate_passed(player)、admitted_by_force(player)、refused_at_gate(player)、been(player, loc:castle_outer)、met(char:watchman)、met(char:captain)）——门房这一关失败不堵路
  · 第二条（翻教堂后巷的墙）没用上；城外也就没有别的门了：王印在城堡里的值夜室，御医的好感要静湖的水
  · 到了 loc:castle_outer（银冠堡外庭）
掷骰：请求王后让开 → failure（强制）
  · 王后没让开（queen_had_you_watched(player)），走第二条：去外庭找队长要小本子（说话，不掷骰）
  · 本子到手（holder(item:order_book, player)）——这就是第二条路：不掷骰，靠一样东西
[cause] 32 拍 loc:king_chamber
—— cause ——
掷骰：请他开口 → failure（强制）
  · 神父没说出旧约，走第二条：在对话里问他湖边的旧约
[method] 54 拍 loc:chapel_altar
—— method ——
掷骰：求她先开口 → failure（强制）
  · 女巫没给解法（witch_set_you_a_task），走第二条：在对话里问她怎么解
  · 女巫只派了活、没给解法——**这一关全失败真的过不去**，下面换路
  · 全失败下求不出解法——换一条路：走回城堡，把你知道的卖给总管
[ending] 103 拍 loc:castle_hall

走到了 ending
结局：ending:secret_kept
判定 5 次，其中强制失败 5 次，掷不出失败 0 次
总拍数：103（上限 350）；走过的阶段：rumor → road → castle → cause → method → ending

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
查了 243 样东西/地方（76 件东西、167 个地方）。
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
说法 198 句，规则接住 198 句。
查了 8/47 个能说话的人（抽样，全量用 --all）。
  格里姆（char:ferryman）：person
  阿尔玛（char:smith）：person
  玛尔塔（char:innkeeper）：person
  布兰（char:old_priest）：person
  小蒂（char:child_ti）：person
  老柯（char:old_soldier）：person
  洛恩（char:watchman）：person/watch_post
  戈姆（char:bridge_troll）：foe/person
  伊瑟（char:queen）：person/royal_person
  塞维尔（char:steward）：person
  卡西安（char:royal_healer）：person
  洛德（char:captain）：person/captain_post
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
  湿衣服的女孩（char:lake_girl）：person
  罗普（char:iron_monger）：person
  卡尔（char:message_runner）：person
  老塞（char:fisherman）：person
  妮（char:flower_girl）：person/flower_seller
  沃（char:deserter）：person/deserter_at_bay
  洛可（char:minstrel）：person/singer
  一个坐在城门口的人（char:beggar）：person
  一个披斗篷的人（char:king_courier）：person
  阿德里安（char:noble）：person/noble
  莉（char:maid）：person
  一个走丢了的人（char:lost_traveler）：person
  恩德（char:cooper）：person
  格蕾塔（char:butcher）：person
  一个坐在界碑上的人（char:border_guard）：person
  一个跪着的人（char:pilgrim）：person
  一个抱着孩子的人（char:patient）：person/mother_at_the_stall
  一个在岸边等着的人（char:waiting_woman）：person
  老周（char:leaving_man）：person
  一个靠着门洞打盹的守卫（char:gate_guard）：person
没有发现问题。

~~~

### 通过 · a1-slots.mjs

退出码：0

~~~
说话："52" 句话走通了；空不够的：9 处

空不够（DIRECTION：至少 3 个空，每空至少 3 个选项）：
  · char:child_ti｜许诺：有 1 个空少于 3 个选项（2）
  · char:child_ti｜道谢：有 1 个空少于 3 个选项（2）
  · char:child_ti｜提议：有 1 个空少于 3 个选项（2）
  · char:child_ti｜还价：有 1 个空少于 3 个选项（2）
  · char:innkeeper｜道谢：有 1 个空少于 3 个选项（2）
  · char:ferryman｜许诺：有 1 个空少于 3 个选项（2）
  · char:ferryman｜道谢：有 1 个空少于 3 个选项（2）
  · char:ferryman｜提议：有 1 个空少于 3 个选项（2）
  · char:ferryman｜还价：有 1 个空少于 3 个选项（2）

~~~

### 通过 · a1-stats.mjs

退出码：0

~~~

增长的写法：19 处
  涉及的数值：wits、charm、strength、agility、health

每种属性有几条涨的路：
  strength：3 条（规则 quest_iron_is_done、规则 quest_bone_is_done、force/success）
  agility：5 条（规则 quest_letter_is_done、row_boat/success、wade/success…）
  wits：5 条（规则 old_priest_confesses_at_the_cause、规则 quest_notice_is_done、规则 quest_tally_is_done…）
  charm：5 条（规则 quest_oar_is_done、规则 quest_dog_is_done、urge_him_to_return/success…）

平衡表（成 / 勉强 / 败；最后一列“过去”= 成+勉强）：
  属性  难度 6  难度 7  难度 8  难度 9  难度 10  难度 12
  0    72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）         17%/ 25%/ 58%（过  42%）          3%/ 14%/ 83%（过  17%）
  1    83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）          8%/ 19%/ 72%（过  28%）
  2    92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         17%/ 25%/ 58%（过  42%）
  3    97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         28%/ 31%/ 42%（过  58%）
  4   100%/  0%/  0%（过 100%）         97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         42%/ 31%/ 28%（过  72%）
  5   100%/  0%/  0%（过 100%）        100%/  0%/  0%（过 100%）         97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         58%/ 25%/ 17%（过  83%）
世界里带判定的动作：28 个（strength、wits、charm、agility）
  force：strength 难度 10；属性 0 时成  17%，属性 5 时成  83%
  read_the_wood：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  sit_near_the_fire：charm 难度 7；属性 0 时成  58%，属性 5 时成 100%
  tell_him_to_hide：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  urge_him_to_return：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  send_the_guards_the_wrong_way：charm 难度 8；属性 0 时成  42%，属性 5 时成  97%
  bring_the_child_over：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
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
  count_beside_him：wits 难度 6；属性 0 时成  72%，属性 5 时成 100%
  ask_about_the_last_mark：charm 难度 8；属性 0 时成  42%，属性 5 时成  97%
  finish_the_mark：strength 难度 12；属性 0 时成   3%，属性 5 时成  58%
  难度范围：6–12
  按阶段变难的能力还没有关口用——所有关口的难度都是固定的

一局（随机走 400 步，只用来抓乱值，量不出成长）：属性 {"strength":2,"agility":2,"wits":1,"charm":1} → {"strength":2,"agility":2,"wits":1,"charm":1}，成长 0 次
用到的属性：4/4（strength、wits、charm、agility）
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
请他开口：他说到一半，忽然不说了。（他抬手按了按眼睛，按了很久。）「我送他到水边。回来的时候，是我一个人。」（他没有看你。）「后面的事我没看着——那天夜里还有一个人跟着，穿的是宫里人的衣裳，站在比我更靠水的地方。你去问那天在岸上的人。」（他停了停，又补一句，声音低下去。）「别去问巴托。」 / （掷出 7，难度 9：勉强）
神父回话：{answer sigh: knows(char:old_priest, secret:lake_bargain)} / {tell: wants(char:old_priest, item:silver_ring)} / {tell: feels(char:queen, mood:afraid)} / {tell: knows(player, secret:kings_sleep)}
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
城堡侧门开门尝试 2 次：城堡侧门还锁着。 / 你打开了城堡侧门。
一个披斗篷的人走到了柳渡·岔口。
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
走了 192 拍、记了 49 行。
一路上属性涨了 2 次：wits 1→2，agility 2→3
主线这一段是通的。

~~~

### 通过 · a1-text.mjs

退出码：0

~~~
  （夜里没走到 43 处，直接读了它们的夜景文字）
  （夜里没走到 43 个有夜景的地方：黑松林·老树、黑松林·空地、黑松林·深处、黑松林·枯枝、黑松林·兽径、黑松林·荆丛…）
看了 1971 行玩家看到的文字（3 个种子 × 400 步 + 一遍夜里 676 行 + 一遍定向巡游，19 个东西的菜单）。
没有发现问题。

~~~

### 通过 · a1-tiers.mjs

退出码：0

~~~
带判定的动作里，会改世界的：28 个
  每一档判定都改出了不同的世界。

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
长局 1200 拍：快照 49469 → 59118 字节、事实 661 → 661、记忆 242 → 404
等 120 拍：新事实 10、消失 6、走动的人 5、主线 rumor → road
重放 41 步、说话入口 5 个、规则 1588 条、网页打包 ok；看过的：句型 13、问出内情 47、问出想要的 45、问出怕的 47、读物 2、长局抽样 3、地图 497、等 120 拍 21、说走就 8、屏幕上的 id 20、传错的选项 2、需要的兜底 6、走路夹台词 64、重复观察 4、取消说了什么 2、读过的东西 3、区分阅读与打量的物品 3、菜单 116。
没有发现问题。

~~~

### 通过 · a2-fuzz.mjs

退出码：0

~~~
三个种子各 400 下：共 1200 步，走过 32 个不同的地方，说了 48 句话，掷了 18 次骰子，走到过的阶段：rumor、castle。
没有发现问题。

~~~

### 通过 · a2-lake.mjs

退出码：0

~~~
支线「石滩上的名字」：
  · 一：她说出「他给出去的是我」，世界记下了。
  · 一：老鸦说出了「小禾」，托玩家带回去。
  · 一：名字到了，她走进浅水坐下——收场一成立。
  · 二：她跟进了客栈，站在门里——收场二成立。
  · 三：第二次走开，她自己走进了水里。
  · 三：客栈里有人提起她不见了——世界记住了玩家没做的事。
  · 三：回石滩，只剩靠水的湿石头。
  · 四：交铜币，水把它推了回来，没有说「够了」。
  · 四：拿走戒指、交错过东西，仍然走到了收场一。

三种收场与失败路线都走得通。

~~~

### 通过 · a2-lint.mjs

退出码：0

~~~
�ledger_collector_after_abandoned_asked
  · 这 4 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_collector_after_kept_greets_you、ledger_collector_after_sold_greets_you、ledger_collector_after_delayed_greets_you、ledger_collector_after_abandoned_greets_you
  · 这 5 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_iron_monger_reports_kept、ledger_iron_monger_reports_sold、ledger_iron_monger_reports_delayed、ledger_iron_monger_reports_abandoned、ledger_iron_monger_remembers_the_note
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_child_ti_hears_the_fields_were_saved、ledger_child_ti_hears_the_fields_were_sold
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_steward_remembers_you_stopped_him、ledger_steward_is_pleased_you_sold_the_village
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：herb_woman_hears_the_child_pulled_through、herb_woman_says_what_the_pinch_could_not_do
  · ⚠ 这 9 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：branch_queen_notices_the_cloak、branch_queen_tells_the_night_by_the_roster、branch_queen_tells_the_night_by_the_candles、branch_queen_asks_why_you_want_in、branch_queen_waits_for_an_answer、branch_queen_goes_down_to_speak、queen_admits_the_damp、queen_who_read_the_book_gets_a_different_question、queen_heard_you_call_his_name
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：branch_queen_tells_the_night_by_the_cloak、queen_remembers_that_li_saw_you
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：branch_queen_maid_keeps_it_too、branch_queen_maid_sees_your_empty_hands
  · ⚠ 这 2 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：branch_queen_steward_asks_the_price_again、ending_the_steward_buys_silence
  · ⚠ 这 6 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：after_new_ruler_innkeeper、after_king_wakes_innkeeper、after_secret_kept_innkeeper、after_walked_away_innkeeper、news_innkeeper_after_the_castle、news_innkeeper_after_the_cause
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：innkeeper_asks_about_her_husband、innkeeper_mentions_the_woman_who_stopped_waiting
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：person_shuns_someone_who_hit_it、person_remembers_a_gift_and_agrees、person_helps_people_it_likes
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）（其中 person_warns_about_what_blocks_the_road、ask_blocking_yes 跟同组的其它规则不互斥）：person_warns_about_what_blocks_the_road、ask_blocking_yes、ask_blocking_no
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_tally_is_done、ghost_soldier_reads_his_own_tally
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：witch_asks_for_the_thing_she_named、witch_reminds_you_of_the_task
  · 这 4 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：priest_speaks_for_you_after_the_kneel、read_reaction_cathedral_bell、priest_asks_about_the_old_chronicle、priest_asks_about_the_pulse
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_story_oar_echo、innkeeper_offers_a_bed_to_a_messenger、innkeeper_asks_which_family_you_came_for
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：read_reaction_sealed_note_gate_guard、gate_guard_mentions_the_lantern_again
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：quest_story_notice_echo、old_soldier_teaches_you_to_ask_by_name
  · 这 48 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：who_knows_barrow_battle_points_at_ghost_soldier、who_knows_boats_stopped_points_at_ferryman、who_knows_border_counts_points_at_border_guard、who_knows_bridge_toll_points_at_bridge_troll、who_knows_caravan_lost_points_at_caravan_master、who_knows_castle_buys_meat_points_at_butcher、who_knows_castle_sealed_points_at_captain、who_knows_children_game_points_at_city_child、who_knows_chronicle_gone_points_at_cathedral_monk、who_knows_gate_curfew_points_at_beggar、who_knows_gate_unwatched_points_at_gate_guard、who_knows_grave_silence_points_at_grave_digger、who_knows_healer_walks_fast_points_at_patient、who_knows_herb_running_out_points_at_patient、who_knows_horses_cold_points_at_stable_hand、who_knows_hunters_sight_points_at_hunter、who_knows_keeper_gift_points_at_lake_girl、who_knows_kings_last_words_points_at_king、who_knows_kings_sleep_points_at_old_priest、who_knows_kitchen_door_unlocked_points_at_kitchen_girl、who_knows_lake_bargain_points_at_ghost_soldier、who_knows_leaving_today_points_at_innkeeper、who_knows_missing_records_points_at_cathedral_monk、who_knows_night_walker_points_at_child_ti、who_knows_no_flowers_points_at_flower_girl、who_knows_no_grain_stored_points_at_cooper、who_knows_old_song_points_at_minstrel、who_knows_order_book_points_at_captain、who_knows_priest_changed_points_at_pilgrim、who_knows_queen_grief_points_at_flower_girl、who_knows_ring_below_points_at_lake_spirit、who_knows_ritual_cure_points_at_herb_woman、who_knows_river_low_points_at_waiting_woman、who_knows_river_things_points_at_fisherman、who_knows_road_closed_points_at_border_guard、who_knows_sealed_letters_points_at_message_runner、who_knows_sealed_note_points_at_iron_monger、who_knows_seven_witnesses_points_at_deserter、who_knows_steward_night_visits_points_at_kitchen_girl、who_knows_steward_regent_points_at_beggar、who_knows_steward_watcher_points_at_tavern_boy、who_knows_swamp_frog_points_at_swamp_frog、who_knows_tax_ledger_points_at_cooper、who_knows_village_failing_points_at_leaving_man、who_knows_village_notice_lies_points_at_child_ti、who_knows_water_sound_points_at_watchman、who_knows_well_dry_points_at_leaving_man、who_knows_wreck_crew_points_at_witch
  · 在别处把东西设到手上的动作：3 处（scoop_water 在静湖·石滩把静湖的水（本来在静湖·湖心岛）设到手上；sift_the_ash 在南街·烧纸把烧了一半的信（本来在小礼拜堂·祭坛）设到手上；pull_the_bone 在荒丘·旧壕把一根人骨（本来在荒丘·坡下）设到手上）——是“生产”（捧水、从灰里找信）就没事；是“挪”的话，那样东西可能从别处被拿过来
  · 分身的检查 checks/b5-patient.mjs 还没写进 README（合进来时补上）
  · 分身的检查 checks/b6-soldier.mjs 还没写进 README（合进来时补上）
没有发现问题（37 条提醒）。

~~~

输出已截断。

### 通过 · a2-outcomes.mjs

退出码：0

~~~
三档的世界后果：22 道判定，三档都留下不同的后果。（另有 6 道要先过别的关口才够得着，这次没验：read_the_wood、tell_him_to_hide、urge_him_to_return、send_the_guards_the_wrong_way、bring_the_child_over、ask_about_the_last_mark）
force（被钉死的门）：成 / 勉强 / 没成
  成：open(item:sealed_door)、grew(player, once:forced_a_door)、力气=3
  勉强：door_weakened(player)
  没成：door_would_not_budge(player)、health=9、-health=10
read_the_wood：走不到（它挂在 黑松林·洼地，要先过别的关口才够得着）——这一道这次没验
sit_near_the_fire（沃，位置是摆出来的）：成 / 勉强 / 没成
  成：wals_trusts(player)
  勉强：wals_trusts(player)、wals_afraid_of_you(player)
  没成：wals_clammed(player)
tell_him_to_hide：走不到（它挂在 沃，要先过别的关口才够得着）——这一道这次没验
urge_him_to_return：走不到（它挂在 沃，要先过别的关口才够得着）——这一道这次没验
send_the_guards_the_wrong_way：走不到（它挂在 洛德，要先过别的关口才够得着）——这一道这次没验
bring_the_child_over：走不到（它挂在 一个抱着孩子的人，要先过别的关口才够得着）——这一道这次没验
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
  勉强：queen_will_hear_you_again(player)
  没成：queen_had_you_watched(player)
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
  成：knows(player, secret:ritual_cure)、stage(story:main, stage:ring)、-stage(story:main, stage:rumor)
  勉强：knows(player, secret:ritual_cure)、witch_wants_something(player)、stage(story:main, stage:ring)
  没成：witch_set_you_a_task(player)
plead_priest（小礼拜堂·祭坛）：成 / 勉强 / 没成
  成：priest_told_you(player)、knows(player, secret:kings_sleep)、stage(story:main, stage:method)
  勉强：priest_told_you(player)、priest_hesitates(player)
  没成：priest_told_you(player)、priest_hesitates(player)、priest_prays_for_you(player)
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
sift_the_ash（南街·烧纸）：成 / 勉强 / 没成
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
count_beside_him（荒丘·乱葬）：成 / 勉强 / 没成
  成：counted_with_him(player)、counted_with_him_twice(player)
  勉强：counted_with_him(player)
  没成：you_lost_count_yourself(player)
ask_about_the_last_mark：到了荒丘·乱葬，但它被 shown_when 挡着（要先知道/先办成别的事）——这一道这次没验
finish_the_mark（荒丘·乱葬）：成 / 勉强 / 没成
  成：you_finished_his_mark(player)
  勉强：you_finished_his_mark(player)、the_mark_came_out_crooked(player)
  没成：the_mark_would_not_bite(player)

~~~

### 通过 · a2-play.mjs

退出码：0

~~~
��你要的。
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
种子 2：第二次提起那次约定 → 没掷骰，门开了
种子 2：掷出 8，难度 9：勉强 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 5，难度 8：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 5，难度 10：没成））
种子 3：第二次提起那次约定 → 没掷骰，门开了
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
种子 8：第二次提起那次约定 → 没掷骰，门开了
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
只看一样属性的门：力量 6 道、敏捷 4 道、机智 7 道、魅力 11 道
一道门有几种过法：8 处带闸门的出口
  埠头·栈桥 往east：5 种闸门［holder(item:coin, char:ferryman)←引擎自带的动作；ferries_free(player)←ask_ferry/规则 quest_oar_is_done/规则 ferryman_watched_you_take_the_boat/等 4 个；rowed_across(player)←row_boat；knows(player, secret:boats_stopped)←规则 ferryman_mentions_the_boats_staying；likes(char:ferryman, player)←row_boat/talk_way_in/ask_ferry/等 4 个］
  静湖·石滩 往east：2 种闸门［waded_to_island(player)←wade；keeper_led_you(player)←wade/规则 the_keeper_comes_over_while_you_wait_on_the_east_shore］
  静湖·东岸 往north：2 种闸门［waded_to_island(player)←wade；keeper_led_you(player)←wade/规则 the_keeper_comes_over_while_you_wait_on_the_east_shore］
  大教堂·门前 往north：3 种闸门［holder(item:royal_seal, player)←引擎自带的动作；castle_gate_passed(player)←talk_way_in；likes(char:royal_healer, player)←bring_the_child_over/规则 quest_herb_is_done］ + 动作 urge_him_to_return、climb_wall
  银冠堡·厨房门 往north：等时辰
  王后寝宫外 往north：2 种闸门［holder(item:order_book, player)←引擎自带的动作；queen_lets_you_in(player)←beg_queen/规则 queen_counts_the_two_papers/规则 queen_reads_the_guard_captains_note/等 6 个］
  塔梯 往north：等时辰
  地洞·前厅 往east：1 种闸门［cleared_the_rubble(player)←heave_rubble］
数值自检：4 项属性（0–5）、2d6、要掷骰的动作 28 个、三档文案 84 句

成功率（属性 → 难度）
  属性  难度6  难度7  难度8  难度9  难度10  难度12
  1     83%/14%/3%  72%/19%/8%  58%/25%/17%  42%/31%/28%  28%/31%/42%  8%/19%/72%
  2     92%/8%/0%  83%/14%/3%  72%/19%/8%  58%/25%/17%  42%/31%/28%  17%/25%/58%
  3     97%/3%/0%  92%/8%/0%  83%/14%/3%  72%/19%/8%  58%/25%/17%  28%/31%/42%
  4     100%/0%/0%  97%/3%/0%  92%/8%/0%  83%/14%/3%  72%/19%/8%  42%/31%/28%
  5     100%/0%/0%  100%/0%/0%  97%/3%/0%  92%/8%/0%  83%/14%/3%  58%/25%/17%
  （成/勉强/不成）
  「力量」有 3 条增长来源，上限 5
  「敏捷」有 5 条增长来源，上限 5
  「机智」有 5 条增长来源，上限 5
  「魅力」有 5 条增长来源，上限 5

没有发现问题。

~~~

### 通过 · a2-voice.mjs

退出码：0

~~~
扫了 167 个地方、116 个对象、254 个动作；只得到通用完成句的：20 处。

take（19 处，例：你拿起了柳条扎的小人。）
  · 柳林·深处｜柳条扎的小人｜拿起
  · 广场·井台｜井桶｜拿起
  · 小礼拜堂｜半截蜡烛｜拿起
  · 小礼拜堂｜一束晒干的草｜拿起
  · 渔屋｜渔网｜拿起
  · 河岸·柳丛｜一根骨头｜拿起
  · 黑松林·猎人营地｜火把｜拿起
  · 黑松林·猎人营地｜猎刀｜拿起
  …还有 11 处

look（1 处，例：你看了看静湖的水。）
  · 静湖·湖心岛｜静湖的水｜打量

20 处动作做了等于没做（提醒：不是每条都要写反应，但玩家点开的是它）。

~~~

### 通过 · a2-web.mjs

退出码：0

~~~
网页假件跑了一遍：日志 17 行、最后一屏 7 个选项。
没有发现问题。

~~~

### 通过 · b2-deserter.mjs

退出码：0

~~~
零、门：认 holder(item:order_book, player) / queen_lets_you_in(player)
一、交出去：走通——沃在外庭 loc:castle_outer，名册 说过，纸条 到手，门 开了
二、藏起来：走通——沃在 loc:pinewood_thicket，藏好了 true，洛德扑空 false
三、不管：走通——沃在 loc:castle_outer，settled true，记在玩家头上 false
四、劝他自己回去：走通——沃在 loc:castle_outer，went_back true，玩家头上多记了一次"劝" false
五、把他的人指到别处去：走通——沃在 loc:pinewood_deep，挡住搜林 true，洛德起疑 true
六、喂过面包就走开：走通——二十拍后沃在 loc:pinewood_hollow，记下「他等过又不等了」true，戒备了 true，没过河拆桥 true
七、骂过他：走通——闭嘴 true，信任 拿走了，还能递木棍 true
八、记数石：走通——有石头时能数 true，数完记下 true
九、人走了字不跟着：夜 干净，站一会儿 0 条还写着他（共 4 条）
十、问第二遍：走通——第一遍后收口 true，第二遍后收口 true
十一、名册那一页给王后：走通——她认得 true

八种走法都走得通：交出去、藏起来、不管、劝他自己回去、把他的人指到别处去、喂过就走开、骂过他、把记数石数给他听。

~~~

### 通过 · b3-ledger.mjs

退出码：0

~~~
支线「一页账」：8 个场景走过，0 个问题。
  入口·柳渡：老周就在你面前。 一个男人蹲在车边，正在给车轴上油。车上已经绑好了，绳子上压着一只锅。他身后什么都没有了——门是关着的，院子里是空的。你想说什么？你跟老周打招呼…
  入口·佩尔：佩尔就在你面前。 一个瘦弱的年轻人，穿一件对开襟的官服，袖口磨白了。手里抱着一本厚簿子，抱得像抱个孩子。你想说什么？你问佩尔：「你知道税簿上的窟窿？」 佩尔：「…
  收场·拖到开春：掂了掂，掂得很久。）这不是税，我知道。这是纸钱和墨钱——够我重抄一份柳渡的账，押到开春。（他把它放进袖子里。）开春收不上，还是要归别人。但这个冬天，村里能过。」…
  收场·保田：候，他的手很稳。）好了。押上了。（他把印还给你，这才问：）你在哪儿拿的？（他没等你答。）算了。我不问。问了我就得记住，记住就得写进本子里。」 佩尔把王印给了你。…
  关口·提前递印：我不能接。接了，就是我一个人拿的主意——总管压下来的账，我拿什么说不是他让的？（他把印推回你手边。）你把那页给我看。看完我还敢押，我就押。」 佩尔把王印给了你。…
  收场·卖田：拿，也没有笑。）柳渡的田，今年由我代管。村子保得住，税我出。你回去告诉他们——今年该谢的人是我。至于他（他抬了抬下巴，朝市集那边），他的本子，以后不必再记了。」…
  收场·不管：第六天夜里，佩尔把簿子包起来了…
  市集·条子：子放下，凑过来看了一眼那张纸。）那个不是我们的。我说的是纸——这纸是城北的作坊做的，我们这儿没人使这种纸。（他把靴子又拿起来。）印是真的。这就是最麻烦的地方。」…

~~~

### 通过 · b4-queen.mjs

退出码：0

~~~
一、替她瞒：走通——看得出外袍 true，说了那一夜 true，让你瞒住 true，把负担带出去 false
二、让她说出去：走通——她说那一夜 true，告诉总管 true，她下楼 true，门开了 true
三、你替她担：走通——知道蜡烛 true，说了那一夜 true，把东西带出去 true

三个入口、三种收场都走得通：替她瞒、让她说出去、你替她担。

~~~

### 通过 · b5-patient.mjs

退出码：0

~~~
· 二：半副药送到、烧退了、孩子落下咳嗽——救了一半
· 一：御医蹲下来看了孩子、把药给了；过一夜孩子醒了，还问玩家饿不饿
· 三：你走开、再回来，墙角空了——她抱着孩子去了教堂巷
· 四：御医让开了，苔丝那条半副药仍然走到了收场
三种收场与失败路线都走得通。

~~~

### 通过 · b6-soldier.mjs

退出码：0

~~~
三种收场与失败路线都走得通：刻完还给他、刻完自己留着、不管；空手刻不动。

~~~

### 通过 · world.mjs

退出码：0

~~~
0 个问题，4 条提醒。
世界：167 个地点，50 个角色（47 个能说话），76 件东西，107 条事实，主线 7 个阶段。

提醒 4 条（不挡路）：
  · loc:east_bank_wharf 的 west 是个带条件的出口，条件写得看不懂：undefined
  · loc:east_bank_wharf 的 west 有 gate 但没写 blocked，过不去时玩家只会看到一句默认的话
  · loc:east_bank_south 的 east 到 loc:city_gate_east，但 loc:city_gate_east 的 west 是 loc:market_east，走不回来
  · loc:city_gate_east 的 east 到 loc:east_bank_south，但 loc:east_bank_south 的 west 是 （没有），走不回来

没有发现问题。

~~~

