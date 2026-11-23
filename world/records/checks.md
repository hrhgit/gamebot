<!-- 自动生成，改了会被覆盖 -->
# 检查结果

基础检查的格式和用法见 [base-checks.md](base-checks.md)。

检查时间（UTC） 2026-11-23T16:00:58.734Z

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

### 未通过 · 说话选词与回应

- 走查路线缺少选项 w0:player
- 走查路线缺少选项 w0:player

### 通过 · 动作结果与时间

### 通过 · 昼夜交界与停留描写

### 通过 · 渡河动作与到达场景

### 通过 · 遭遇退场与后续场景

### 通过 · 结局切换与可见结算

规则条数：1948

## 成员的检查

### 通过 · a1-chip.mjs

退出码：0

~~~
一、奇普说：最里面那张桌子的人只要一壶水，从早坐到晚；他走了以后杯子永远是满的。
二、给他铜板：那个人只问过一句——"南边路口有没有人查"。

两段都走到了：那张桌子 / 那只满着的杯子。

~~~

### 通过 · a1-chronicle.mjs

退出码：0

~~~
一、走到大教堂、翻开旧年志：收获节后面多出一行「王祷于静湖。归而雨」。
二、只翻到那一行、不知道原因：修士把年志按回桌上——"你先得知道王为什么睡着"。
三、知道原因之后再回来：他说「原来写的是"还"。这一步不是求，是还」——解法到手。
四、学到之后：他要你一个字也别写；柜子上的年志还摊在收获节那几页。

三条走法都走得通：读到那一行 / 不知道原因时他先不说 / 知道原因之后他说出那个字。

~~~

### 通过 · a1-digger.mjs

退出码：0

~~~
一、他说：今年一个月收了四个，有一个来了三个星期还没人领。
二、给他钱：他给那个人立了一块没名字的石头，只刻一道横。
三、把老柯那句话告诉他：他夜里上丘，看见两个窝，草压得很整齐。

两条收场加一条地方回声都走得通：没人来领的人 / 没名字的石头 / 丘顶那面草。

~~~

### 通过 · a1-endings.mjs

退出码：0

~~~
故事里写着 5 个结局；规则里能设的 5 个
  ✓ ending:king_wakes｜设它的 1 条｜读它的 22 条｜结算文字 有
  ✓ ending:new_ruler｜设它的 2 条｜读它的 18 条｜结算文字 有
  ✓ ending:secret_kept｜设它的 1 条｜读它的 13 条｜结算文字 有
  ✓ ending:walked_away｜设它的 1 条｜读它的 23 条｜结算文字 有
  ✓ ending:the_bargain_cancelled｜设它的 1 条｜读它的 6 条｜结算文字 有
没有发现问题。

~~~

### 通过 · a1-facts.mjs

退出码：0

~~~

真的会出现的事实：边走边收，补了 7 种静态清单里没有的。

once 名字：动作里 7 个、规则里 9 个。
  没有重名。
设了的事实：1155 种；读了的：1276 种。
没有“设了但没人读”的事实。

看了没留下：观察动作 4 个里，关于人的 0 个（没有）

闸门里的死条件：0 条（写了这条过法，而全库没有一处让它成真）

~~~

### 通过 · a1-ferryman.mjs

退出码：0

~~~
一、打量他的船：他掀起船板一角，底下压着用布包着的钱。
二、他说：王城来的当差的，说船不许再往上游；钱他没花——收了钱就等于答应了。
三、把老柯那笔旧约说给他：他把河的退水按到别处去想，拿桨柄在桩子上刻了一道新的水痕。
四、栈桥站一拍：桩子上那道新痕，木屑还挂在水边。

两条收场加一条地方回声都走得通：船板底下的钱 / 那道新水痕。

~~~

### 通过 · a1-fisher.mjs

退出码：0

~~~
（掷出 ?，难度 8：成）
一、拉上来的是空网：他反而放心，还把那枚扔回河里的戒指说了出来。
（掷出 ?，难度 8：勉强）
二、网滑回水里：他不怪你，明天还能再拉。
（掷出 ?，难度 8：没成）
三、网撕了：他说"网走了"，拉网入口消失；给他钱，他去买绳子。
四、网没了之后听他说：那只带脚的靴子，那枚扔回河里的戒指。

三档加一条"网没了之后"都走得通：拉上空网 / 拉滑了 / 网撕了 / 听他讲这张网。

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

### 通过 · a1-flower.mjs

退出码：0

~~~
一、先给提姆一枚铜板（花女后来听说你扔过）。
二、妮说：城堡不摆花了，生意没了；最后一枝不卖，是留给喷泉边那个孩子的。
三、再见她：她把最后一枝花递给你，说"就说是水里捞上来的，小孩会信"。
四、把花交给提姆：他没问哪来的，把花压在池沿一枚铜板下面——"这样风就吹不走了"。
五、喷泉边站一拍：那枝白花还在，红线圈三圈，被一枚铜板压得很正。

一条跨两个人的链子走通了：铜板 → 花 → 铜板压着花。

~~~

### 通过 · a1-heading.mjs

退出码：0

~~~
洛德记下你要去的地方，下次再见会核对——两拍都走通。

~~~

### 通过 · a1-hunter.mjs

退出码：0

~~~
一、他告诉你：鹿全往南跑了，兔子病了，狼饿得敢到林口来。
二、给他火把：狼没来，可林子边上有东西白的、不落地、往河边去了。
（（掷出 11，难度 8：成了））
三、跟他在林口下套子：四夜之后套住一头，村口挂起半张狼皮。
四、都不做：八夜之后狼从别的路进了柳渡，村东头少了两只羊。
（（掷出 3，难度 8：没成））
五、套子下到鹿道上：他收起来，但留了一条路——"你那有火把吗"。

四条走法都走得通：火把那一路 / 套子那一路 / 都不做 / 失败之后还有火把。

~~~

### 通过 · a1-kitchen.mjs

退出码：0

~~~
一、蓟说：总管夜里从小门进来，在楼梯口站着；她数过，数到三百他才走。
二、给她一枚铜板：她塞进灶台后面的罐子——"这个我不花。攒着。攒够了，我就走。"

两句话都走到了：数到三百那些人 / 攒着走的钱。

~~~

### 通过 · a1-knot.mjs

退出码：0

~~~
一、桥栏上那段绳头：绳子是旧的，结是新的——结心还紧着，没有泡松。
二、老柯说：这个结他见过，行军驮子才这么系；后来水边的人也学，久了分不清谁跟谁学的。
三、摆渡的自己说起桥栏上那个结："那个结，是我系的。就这一句。"——他不再说第二句。

一条小线走通了：桥栏上的新结 → 老柯认得不是本地打法 → 摆渡的只认一句，不说是哪一个结。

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
关口靠什么：东西 6 ｜ 知不知道 1 ｜ 交情 2 ｜ 做过的事 11

门：8 道；只有一条过法的：0 道（看一眼：卡住了还有没有别的路）

会走动的人：6 个（玛尔塔、老柯、提姆、老塞、洛可、恩德）
没有人一边走动、一边被别人按位置断言——**这一条现在是空的，空就是它的价值**。

~~~

### 通过 · a1-noble.mjs

退出码：0

~~~
引子：第一回看见那张纸（边都起毛了），第二回听见三口门都敲过了。
一、告诉他总管要印 → 他出了南门；洛德记下「出门，未归」。
二、告诉他国王不会醒 → 他坐下等那枚印落到谁手里。
三、给他一壶酒 → 纸到了你手上，他空着手站在那个角上。
四、什么都不做：玩家走开、在别处站十一拍，回来时他已经走了；在南门碰上他，他说他没跟谁说。
五、失败路线：话端得太早，他不接——但还来得及再问一次。
六、他看见那枚印在你手里：先问你要拿它去哪儿。

四种收场加一条失败路线都走得通：他走 / 他留 / 纸在你手上 / 他自己走 / 话说早了；手里有王印时他会先问那枚印要去哪儿。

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
  · 失败档也放了人进来（castle_gate_passed(player)、admitted_by_force(player)、refused_at_gate(player)、gave_up(char:waiting_woman)、been(player, loc:castle_outer)、met(char:watchman)、met(char:captain)）——门房这一关失败不堵路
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

### 通过 · a1-paper.mjs

退出码：0

~~~
引子：面包 → 水声 → 说给总管 → 被问过 → 他拿出那张纸。
一、队长那条路：没有命令 → 他没按。
二、王后那条路：她带进大厅 → 他没按。
三、什么都不做：他自己按了；回来他改口成「檐沟」；城门口的讨饭的说，那一夜有人走到门口站住、没出城。
四、来晚了：他不改口，只说晚了。

四种走法都走得通：队长保下 / 王后保下 / 他自己按了 / 来晚了。

~~~

### 通过 · a1-props.mjs

退出码：0

~~~
查了 256 样东西/地方（89 件东西、167 个地方）。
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

不是「给」到手的：1 样（世界状态对，但没有一次 give——在场的人不会记得，"saw: give(...)" 那些规则也接不到；能改成 give 就改成 give）
  · 半截湿袖子（item:torn_sleeve）

支线四段：8 条；缺段的 0 条
  （dog 的经过是“给不给”的决定，不是判定——不算缺）

办完了世界不知道的支线：0 条

~~~

### 通过 · a1-runner.mjs

退出码：0

~~~
一、他说：信该骑马送，马厩空了一格，跑了三天没人换马也没人问路引。
二、给他面包：信是从城堡里递出来的；他托我去北边看一眼马厩那一格。
三、马厩：没有马，那一格的柱子上少了一副笼头，钉子还在。
四、回到他面前：他决定走着送，把信缝进衣襟——"怕的是路上没人拦"。
五、柳渡客栈站一拍：有人说早上那个报信的走着往南去了，问了天黑前能不能到南边路口。

一条路走通了：面包 → 托付 → 马厩空着那一格 → 他走着送。

~~~

### 通过 · a1-say.mjs

退出码：0

~~~
说法 198 句，规则接住 198 句。
查了 8/47 个能说话的人（抽样，全量用 --all）。
  格里姆（char:ferryman）：person
  阿尔玛（char:smith）：person
  玛尔塔（char:innkeeper）：person/innkeeper_of_the_caravan
  布兰（char:old_priest）：person
  小蒂（char:child_ti）：person
  老柯（char:old_soldier）：person
  洛恩（char:watchman）：person/watch_post
  戈姆（char:bridge_troll）：foe/person
  伊瑟（char:queen）：person/royal_person
  塞维尔（char:steward）：person
  卡西安（char:royal_healer）：person
  洛德（char:captain）：person/captain_post
  巴托（char:caravan_master）：person/caravan_master_at_the_inn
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
  图恩（char:hunter）：person/trapper
  老呱（char:swamp_frog）：person/animal
  哈克（char:grave_digger）：person
  湿衣服的女孩（char:lake_girl）：person
  罗普（char:iron_monger）：person
  卡尔（char:message_runner）：person
  老塞（char:fisherman）：person/fisher
  妮（char:flower_girl）：person/flower_seller
  沃（char:deserter）：person/deserter_at_bay
  洛可（char:minstrel）：person/singer
  一个坐在城门口的人（char:beggar）：person
  一个披斗篷的人（char:king_courier）：person
  阿德里安（char:noble）：person/noble
  莉（char:maid）：person
  一个走丢了的人（char:lost_traveler）：person/lost_man_at_the_tree
  恩德（char:cooper）：person/cooper_at_the_pole
  格蕾塔（char:butcher）：person
  一个坐在界碑上的人（char:border_guard）：person
  一个跪着的人（char:pilgrim）：person
  一个抱着孩子的人（char:patient）：person/mother_at_the_stall
  一个在岸边等着的人（char:waiting_woman）：person
  老周（char:leaving_man）：person
  一个靠着门洞打盹的守卫（char:gate_guard）：person
没有发现问题。

~~~

### 通过 · a1-second-eye.mjs

退出码：0

~~~
一、井台往下看三眼各不相同：井口是一圈磨圆的石头，绳子在石头上勒 → 井壁的石头从上往下越来越黑。往下一臂 → 还是那样。
二、井桶看里面两眼不同：里面是空的。 → 桶底的铁丝断了一股，剩下两股绞在

第二眼的两处都成立：往下看三眼不同、看里面两眼不同。

~~~

### 通过 · a1-slots.mjs

退出码：0

~~~
说话："52" 句话走通了；空不够的：13 处

空不够（DIRECTION：至少 3 个空，每空至少 3 个选项）：
  · char:child_ti｜许诺：有 1 个空少于 3 个选项（2）
  · char:child_ti｜道谢：有 1 个空少于 3 个选项（2）
  · char:child_ti｜骂她：有 1 个空少于 3 个选项（1）
  · char:child_ti｜提议：有 1 个空少于 3 个选项（2）
  · char:child_ti｜还价：有 1 个空少于 3 个选项（2）
  · char:innkeeper｜道谢：有 1 个空少于 3 个选项（2）
  · char:innkeeper｜骂她：有 1 个空少于 3 个选项（1）
  · char:old_priest｜骂他：有 1 个空少于 3 个选项（1）
  · char:ferryman｜许诺：有 1 个空少于 3 个选项（2）
  · char:ferryman｜道谢：有 1 个空少于 3 个选项（2）
  · char:ferryman｜骂他：有 1 个空少于 3 个选项（1）
  · char:ferryman｜提议：有 1 个空少于 3 个选项（2）

~~~

### 通过 · a1-stable.mjs

退出码：0

~~~
一、路上遇见报信的：信该骑马送，他跑了三天没人换马。
二、贝恩说：那夜少了一匹马，总管说调去北边；那一格他一直空着——"放了，就像承认它不回来了"。
四、他看见我去看过：草是后来扫的，有人回来过；他托我问路上还有没有换下来的马。
五、把报信的话告诉他：他说"那就不是北边"，然后把干草铺进那一格。
六、马厩站一拍：那一格铺了新干草，四角压住，笼头还是少一副。
七、队长翻着本子：“马厩那一格，铺上草了。……铺上就铺上吧。草是要钱的，草不要命。”

一条链走通了：马没了 → 那一格空着 → 不是北边 → 铺上干草。

~~~

### 通过 · a1-stations.mjs

退出码：0

~~~
站一「凭据」：4 条路
  ✓ 御医的三十七天记录（拿得到、1 条规则读）
  ✓ 王后门外那一夜（拿得到、19 条规则读）
  ✓ 洛恩门外那一夜（拿得到、11 条规则读）
  ✓ 地洞里那七道刻痕（拿得到、1 条规则读）
站二「名字」：3 条路
  ✓ 洛德的簿子（拿得到、2 条规则读）
  ✓ 总管的本子（拿得到、1 条规则读）
  ✓ 值夜室的排班表（拿得到、4 条规则读）
两站各自都有三条以上的路，而且每条都有东西读——等 story/ 把它们接进门里。

~~~

### 通过 · a1-stats.mjs

退出码：0

~~~

增长的写法：19 处
  涉及的数值：wits、charm、strength、agility、health

三档里没留下东西的：1 处（这一档只改了字）
  · beg_queen_after_the_warning/failure 只改字、不改世界

每种属性有几条涨的路：
  strength：3 条（规则 quest_iron_is_done、规则 quest_bone_is_done、force/success）
  agility：5 条（规则 quest_letter_is_done、row_boat/success、wade/success…）
  wits：5 条（规则 old_priest_confesses_at_the_cause、规则 quest_notice_is_done、规则 quest_tally_is_done…）
  charm：5 条（规则 quest_oar_is_done、规则 quest_dog_is_done、urge_him_to_return/success…）

平衡表（成 / 勉强 / 败；最后一列“过去”= 成+勉强）：
  属性  难度 6  难度 7  难度 8  难度 9  难度 10  难度 11  难度 12
  0    72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）         17%/ 25%/ 58%（过  42%）          8%/ 19%/ 72%（过  28%）          3%/ 14%/ 83%（过  17%）
  1    83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）         17%/ 25%/ 58%（过  42%）          8%/ 19%/ 72%（过  28%）
  2    92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）         17%/ 25%/ 58%（过  42%）
  3    97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）         28%/ 31%/ 42%（过  58%）
  4   100%/  0%/  0%（过 100%）         97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）         42%/ 31%/ 28%（过  72%）
  5   100%/  0%/  0%（过 100%）        100%/  0%/  0%（过 100%）         97%/  3%/  0%（过 100%）         92%/  8%/  0%（过 100%）         83%/ 14%/  3%（过  97%）         72%/ 19%/  8%（过  92%）         58%/ 25%/ 17%（过  83%）
世界里带判定的动作：37 个（strength、wits、charm、agility）
  force：strength 难度 10；属性 0 时成  17%，属性 5 时成  83%
  read_the_wood：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  sit_near_the_fire：charm 难度 7；属性 0 时成  58%，属性 5 时成 100%
  tell_him_to_hide：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  urge_him_to_return：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  send_the_guards_the_wrong_way：charm 难度 8；属性 0 时成  42%，属性 5 时成  97%
  sit_with_the_lost_man：charm 难度 7；属性 0 时成  58%，属性 5 时成 100%
  walk_him_out：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  ask_barto_about_the_man_he_left：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  bring_the_child_over：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  row_boat：agility 难度 8；属性 0 时成  42%，属性 5 时成  97%
  decipher：wits 难度 8；属性 0 时成  42%，属性 5 时成  97%
  beg_queen：charm 难度 9；属性 0 时成  28%，属性 5 时成  92%
  beg_queen_after_the_warning：charm 难度 11；属性 0 时成   8%，属性 5 时成  72%
  wade：agility 难度 10；属性 0 时成  17%，属性 5 时成  83%
  talk_way_in：charm 难度 10；属性 0 时成  17%，属性 5 时成  83%
  talk_way_in@road：charm 难度 10；属性 0 时成  17%，属性 5 时成  83%
  talk_way_in@castle：charm 难度 10；属性 0 时成  17%，属性 5 时成  83%
  talk_way_in@cause：charm 难度 11；属性 0 时成   8%，属性 5 时成  72%
  climb_wall：agility 难度 9；属性 0 时成  28%，属性 5 时成  92%
  climb_wall@castle：agility 难度 10；属性 0 时成  17%，属性 5 时成  83%
  climb_wall@cause：agility 难度 11；属性 0 时成   8%，属性 5 时成  72%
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

按阶段变难的关口：2 个
  · talk_way_in（road 10 → castle 10 → cause 11）
  · climb_wall（castle 10 → cause 11）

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
60 拍没动：stage(story:main, stage:road)；新事实 14 条
—— 什么都不做，站着等 ——
30 拍没动：stage(story:main, stage:road)；新事实 7 条
—— 同一件事做两次 ——
划了 2 次船：敏捷 2 → 3
—— 给东西时的道谢 ——
给面包：（渡口这边有人在说：沼泽那边前天夜里有人喊过两声。喊完就没有了。这几天没人往那边去。）
走了 192 拍、记了 49 行。
一路上属性涨了 2 次：wits 1→2，agility 2→3
主线这一段是通的。

~~~

### 通过 · a1-text.mjs

退出码：0

~~~
  （夜里没走到 84 处，直接读了它们的夜景文字）
  （夜里没走到 84 个有夜景的地方：黑松林·老树、黑松林·空地、黑松林·深处、黑松林·枯枝、黑松林·兽径、黑松林·荆丛…）
看了 2085 行玩家看到的文字（3 个种子 × 400 步 + 一遍夜里 776 行 + 一遍定向巡游，19 个东西的菜单）。
没有发现问题。

~~~

### 通过 · a1-tiers.mjs

退出码：0

~~~
带判定的动作里，会改世界的：32 个
  每一档判定都改出了不同的世界。

~~~

### 通过 · a1-tim.mjs

退出码：0

~~~
一、他说：以前谁扔铜板谁许愿，现在没人扔了；他扔了，许的是城门别关那么早。
二、给他铜板：他替你扔进水里、替你许了一个；再问，他只说"反正不是钱"。
三、喷泉边站一拍：池底的铜板都发暗，只有新扔的那一枚还亮着。
四、夜里南门：一个男人从北边来，门已关了；他回头问"你就是那个往喷泉里扔了铜板的人？"

四段都走得通：喷泉许愿 / 替他扔铜板 / 池底那枚新铜板 / 夜里门外的父亲。

~~~

### 通过 · a1-watch.mjs

退出码：0

~~~
一、面包与开口：走通
二、说给总管：走通
三、说给王后：走通
四、拖着不管：走通（人不在场也换岗，回来才看见）
五、没信你时不开口：走通
六、王后那边的话当钥匙：走通
七、值夜室那张表：被问过/王后说过/换岗，三种变化
八、和旗那条线缝上：鞋上的泥 / 他还会回来吗
九、脑子够的人看得出他手抖：走通
十、读过那张表的人仍然走得通：走通
十一、夜路留下的痕迹：走通
十二、门房说崩了也进得去城堡：走通

十二个走法都走得通：面包开口、说给总管、说给王后、拖着不管、不信你不开口、王后的话当钥匙、值夜室那张表三种变化、读过表的人不撞车、夜路的痕迹、门口那道闸门不死。

~~~

### 通过 · a1-worst.mjs

退出码：0

~~~
最差玩法（种子 1）：21 拍，走到 loc:west_boundary｜ending(story:main, ending:walked_away)
最差玩法（种子 2）：21 拍，走到 loc:west_boundary｜ending(story:main, ending:walked_away)
最差玩法（种子 3）：21 拍，走到 loc:west_boundary｜ending(story:main, ending:walked_away)
  不讨好任何人、不办任何支线，也有一条路走到结局。

~~~

### 通过 · a1-zhou.mjs

退出码：0

~~~
零、没跟他说过话：玩家在岔口站了六拍，他还在村道北口——离开有前置。
一、老周说：车是借的，明天就得还；今天走。
二、玩家在岔口站了几拍：他数着自己的日子，第三天就走了。
三、回村道北口：板车不在了，地上两道车辙往北去。
四、他此刻在北边的路上（loc:road_2）。
五、在北边的路上再见他：他坐在车辕上歇脚，把水囊递过来——“前面那段路没水”。

世界自己走了：三天后他赶着车往北去了，村口只留车辙；玩家往北走，还能在路上再见他一面。

~~~

### 通过 · a2-drive.mjs

退出码：0

~~~
长局 1200 拍：快照 51549 → 63536 字节、事实 678 → 678、记忆 265 → 466
等 120 拍：新事实 14、消失 8、走动的人 7、主线 rumor → road
重放 41 步、说话入口 5 个、规则 1948 条、网页打包 ok；看过的：句型 13、问出内情 47、问出想要的 45、问出怕的 47、读物 3、读物有前提 1、长局抽样 3、地图 497、等 120 拍 29、说走就 8、说完话人走了 1、空容器 2、往下看 3、再看一眼 4、屏幕上的 id 18、传错的选项 2、需要的兜底 6、走路夹台词 64、地方不说话 1、等待文案还在 1、一句接一句 3、新闻别乱插 1、付一枚 1、招呼跟你一起到 1、重复观察 7、取消说了什么 2、读过的东西 2、区分阅读与打量的物品 2、菜单 128。
没有发现问题。

~~~

### 通过 · a2-fuzz.mjs

退出码：0

~~~
三个种子各 400 下：共 1200 步，走过 30 个不同的地方，说了 27 句话，掷了 15 次骰子，走到过的阶段：rumor、castle。
没有发现问题。

~~~

### 通过 · a2-granary.mjs

退出码：0

~~~
我报一次，教堂照抄——你要问的不是我，是那个抄字的，他手上的抄本比我这一卷厚。（他停了停，把手放在袖子上。）你要么去问那个人，要么把这卷从我这儿拿走。两样我都不拦。」
· 再问一次：你问塞维尔：「你知道年志那三页去哪了？」
塞维尔：「（他没有再摊开纸卷，也没有把笔放下。）年志在教堂，抄本在架子上，我这一卷在我袖子里。（他停了停。）你要问的已经不是这个了。（他终于看你。）这件事，谁去说？（他把笔摆正。）反正不是我。」
· 年志：「……秋，大旱第三年。王祷于静湖。归而雨。」
下面少了三页。切口很整齐，是从书脊上划下来的。
（你翻到最后几页。那里不是年志的正文，是一列一列的数目字，抄得很齐，最上面那一栏写着「满」。）……再往前翻两页，正文上是：「秋，雨少，麦薄。西田只收一遍。」（写数目的人和写这两句的人是同一个。两处字离得很近，说的不是一件事。）
· 修士：你问伊尔玛：「你知道缺了三个月的那本年志？」
伊尔玛：「（他把抄本接过去，放回架子上，放得很慢。）年志不该出架子。（他压低声音。）要说话，别在这儿说。大厅里那位不会自己开口——门里头那位等一个多月了。」
· 王后：你跟伊瑟说塞维尔知道年志那三页去哪了。
伊瑟：「（伊瑟把手里那串钥匙放下，放在桌上，没有收起来。）你说的是他。（她没有问你是怎么知道的。）我在这栋房子里站了一个多月，等的不是印，是一句能站住的话。（她往门外走，走到门口停住。）你去过大厅没有？没有的话，跟我走一趟。」
· 大厅里的总管：你问塞维尔：「你知道年志那三页去哪了？」
塞维尔：「（他站得离桌子很远，那卷纸不在他手上，摊在桌上，谁也没收。）今天不办我的事。（他把手背在身后。）他们要重抄，就重抄。（他看着那卷纸，没有伸手。）我签过的字，抄一遍就有一遍。」
天黑下来了，远处只剩个形状。
· 大厅里的王后：你问伊瑟：「你知道国王为什么不醒？」
伊瑟：「（大厅这一头，她站得比谁都直。）你问我他为什么不醒。（她把手里那串钥匙放在桌上。）那三年不该是他一个人签的。这一次不是我说的，也不是你说的。（她看了看自己的手。）是纸说的。」
伊瑟走开了。
· 揭发之后他怕什么：你问塞维尔：「你怕账上有一笔对不上？」
塞维尔：「（他看了你一会儿，笑了一下，很短。）这会儿你问我怕什么。（他把空着的手摊开，又收回去。）我怕的东西已经落在纸上了。落在纸上的东西，不怕人问。」
· 屠夫：你问格蕾塔：「你知道城堡照样每天要肉？」
格蕾塔：「（她把刀往砧板上一按，声音很响。）照样要。一天三扇，一分不少。（她抬起下巴，朝空了一半的钩子那边点了点。）可我这儿一天只剩一头猪。你替我说说，那三扇是从哪个肚子里出来的？」
· 恩德：你问恩德：「你知道没人存粮了？」
恩德：「（他手里那块木片停下来。）桶箍好了，没东西装。（他把木片翻过来，又翻回去。）你去看过谁家的仓？没有仓。（停了很久。）要问，去问城堡里那个手上有纸卷的。每年秋天他来一次，我给他箍一只新桶。（他把木片收进袖子里。）他从来不说那桶是装什么的。」
· 他推过来：你向塞维尔许诺：「我会打量你。」
塞维尔：「（你说完，他没有问你说的是什么。）你要是拿走了，就得一直拿着。（他把那卷纸推过来，压在你手心里，压得很实。）我签的字在上面。（他坐回去，把桌上的笔摆正。）我不会来要。（他没有再看你。）」
阿德里安问你：「你会打量塞维尔？」
· 钉了门的铺子：你往南走到了城南·箍桶铺。门关上了。猫还在桶里，听见人来，抬头看了一眼，又低下去。
地上有：空桶。
（铺子的门从外头钉上了，钉子上压着一条纸，纸上只写着一个日子。窗子里还亮着灯。空桶还排在墙根底下，箍得很紧。）……隔壁的人站在自己门口，看见你，往铺子里指了一下，摇了摇头。（他没有说话，也不需要说话。）
· 钉门之后：你问恩德：「你知道没人存粮了？」
恩德：「（他把手里那页纸翻过去，不让你看。）他们钉门的时候，街上没有一个人问一句。（他停了停，木片在手里，一下也没动。）那页纸上写的是：铺子里的桶都是空的，因为粮都叫我卖了。（他终于看你。）我箍了三十年桶。我的碗里没有一粒是卖粮换来的。」
· 被推回去：你问塞维尔：「你知道年志那三页去哪了？」
塞维尔：「（他没有抬头。）桶匠一年来一次，都是秋天。（他终于看你。）你要问的是年志，还是桶？（他把手按在纸卷上。）只会说话的人我不接。你有别的东西吗？」
· 屠夫：你问格蕾塔：「你知道城堡照样每天要肉？」
格蕾塔：「（她把刀往砧板上一按，声音很响。）照样要。一天三扇，一分不少。（她抬起下巴，朝空了一半的钩子那边点了点。）可我这儿一天只剩一头猪。你替我说说，那三扇是从哪个肚子里出来的？」
· 恩德：你问恩德：「你知道没人存粮了？」
恩德：「（他手里那块木片停下来。）桶箍好了，没东西装。（他把木片翻过来，又翻回去。）你去看过谁家的仓？没有仓。（停了很久。）要问，去问城堡里那个手上有纸卷的。每年秋天他来一次，我给他箍一只新桶。（他把木片收进袖子里。）他从来不说那桶是装什么的。」
· 另一种许诺：你向塞维尔许诺：「我没拿铜币。」
塞维尔：「（你说完，他没有问你说的是什么。）你要是拿走了，就得一直拿着。（他把那卷纸推过来，压在你手心里，压得很实。）我签的字在上面。（他坐回去，把桌上的笔摆正。）我不会来要。（他没有再看你。）」
阿德里安问你：「你没拿铜币？」
· 换一种说法告诉她：你跟伊瑟说奥德里克睡着不醒。
伊瑟：「（她听着，没有打断。等你说完，她才开口。）你说的不是他。（她把手收进袖子里。）不过你眼睛里的事，跟他有关。（她往门外走，走到门口停住。）跟我走一趟。」
· 他担心的那一笔：你问塞维尔：「你怕账上有一笔对不上？」
塞维尔：「（他没有马上点头。他把袖子里那卷纸往里按了按，按平了才开口。）这一笔不在今年。在三年前那一本的头一页——我接手那天，数就已经是差的。（他抬眼看你，很快又低下去。）我填不上，就照前一年的写法往下写，一年一年写完，写到今天，那一栏还是那一个字。（他把手在袖子上压住。）查下来，第一个被问的是我。可头一笔不是我落的——这三年，是我一年一年把它写成旧的。」
· 再问一次：你问塞维尔：「你怕账上有一笔对不上？」
塞维尔：「（他没有抬头。）我说过一遍了。头一笔不是我落的，这三年是我签的。（他把笔尖在纸上点了一下，没落下去。）你去翻那本旧的，或者把这一卷从我这儿拿走。我在这儿再说一遍，也不会翻出第二个说法。」
天亮了，石头和路又看得清了。

三处对不上、三年的画押、三种收场、一条失败路线，连「他担心的是哪一笔」都问得出具体的答案。

~~~

输出已截断。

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
  · 五：戒指搁在平石上，石头收了——它只多要一声名字。
  · 五：只还了戒指、没有名字，她还站在石滩上。
  · 五：老鸦说出「小禾」，第一次往水边走。
  · 五：他自己走到水线，叫出「小禾」，她当着他的面下到齐腰的水里。
  · 五：水线上的老鸦说「我数到第九年，就不用再数了」。
  · 五：浅湾里能看见她坐在齐腰的水里——世界留下了一个找得到的人。
  · 六：名字先有、戒指后还，他一样走下来叫完那一声。
  · 七：问他喜不喜欢那个女孩，他认了——「她是我闺女」。
  · 七：把发带交给他，他认得那个字，也认得自己没给出去的后半个名字。
  · 七：他说出那行小字是自己划的——「她走下去的时候，还是活的」。
  · 八：第一次跪进那个窝，第二次听见石头底下的声音——跪下不再只有同一句话。

四种收场、另一条顺序、三处旧细节与两次跪下，都走得通。

~~~

### 通过 · a2-lantern.mjs

退出码：0

~~~
支线「舱口那盏灯」：
  · 入口零：在岔口站了一会儿，听见有人低声说南边沼泽里有灯。
  · 入口一：小蒂（或路口的传闻）说南边沼泽里有灯，天亮才灭——顺着南野那条路走。
  · 入口二：老塞说沼泽最里头夜里有一点亮，挂在一截船壳子上。
  · 一：灯罩上有几个很小的手印。
  · 一：油罐里是满的，罐口有新泥——今天有人来过。
  · 一：船那边有脚步，灯晃了一下，油罐被挪了半尺。
  · 一：一只手从船沿下面伸上来扶正灯罩，手腕上有一道绳勒过的红。
  · 一：你把灯罩扶正，把油罐挪到灯底下。
  · 一：他自己爬上来，坐在舱口边上，数到七，说了一句「我娘在渡口坐着」，又滑回水里。
  · 一：油罐里的油比你头一回看见时多了一层，你没有添过油。
  · 一：他又上来，坐得久一点，把一小截打了两个结的绳子放在船板上。
  · 一：灯底下多了一小截绳子，打了两个结。
  · 一：她先听见数数，又看见包袱上的两个结，最后说起那条不点灯的船。
  · 一：渡口空着——有人说她往上游走了，在河滩坐着。
  · 一：客栈里有人说夜里有个小孩子在数数，数到七就停。
  · 一：老塞说捞上来一只小孩的鞋，搁在船板底下。
  · 一：她只说“渡口夜里冷……我等船。等了三年。”
  · 二：灯在你手里；走了十几步回头，舱口是黑的。
  · 二：舱口一直黑着，等不到脚步。
  · 二：莫尔佳看了一眼你的手：那盏灯不是给活人照路的，是给回来的人认地方的。
  · 三：灯忽然亮了一下，又暗下去；灯芯矮到碗底，油罐空了。
  · 三：油尽之后再看，灯罩还温着，灯芯矮在碗底。
  · 三：莫尔佳说，灭了就找不着了；你站着看了那么多天，也没给它添一口油。
  · 四：灯在手上，舱口黑着；在船边等，等不到那只手。
  · 四：拿走灯之后仍然能听莫尔佳把话说完。
  · 五：孩子上来过之后又把灯拿走——水里数数的声音停了。
  · 五：莫尔佳说他会再摸回来，只是会更慢——哪天把灯放回去。
  · 五：打量她，她说昨天夜里水上有数数的声音。
  · 五：渡口的女人说昨天夜里一声数数也没有。
  · 五：你把灯挂回舱口——水里没有再数数，那一点亮留给下一个人。
  · 五：莫尔佳说灯是给回来的人认地方的，他这一夜没认出来，下一个人会。
  · 六：只看了一眼就在夜里等，脚步还是来了。
  · 六：只看一眼也能等到那只手。
  · 七：拿走又放回去，夜里脚步照样来了。
  · 八：没打量灯，直接在夜里等，脚步也来了。
  · 八：没打量灯也等到了那只手。

守着、拿走、不管、守住又拿走四种收场与失败路线都走得通。

~~~

### 通过 · a2-lint.mjs

退出码：0

~~~
�则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：digger_the_old_soldier_heard_about_the_stone、echo_loren_put_his_hand_on_the_paper、echo_the_old_soldier_noticed_the_wolves_stopped、echo_the_old_soldier_heard_the_cart_left
  · ⚠ 这 4 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：fisher_after_you_pulled_the_empty_net、fisher_the_ring_he_threw_back、fisher_he_told_you_about_the_net_and_then_the_ring、fisher_after_the_net_slipped
  · ⚠ 这 2 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：fisher_after_the_net_was_torn、lantern_the_fisherman_saw_it_on_the_water
  · ⚠ 这 2 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：granary_the_butcher_counts_what_the_castle_orders、granary_the_butcher_hears_the_city_know
  · ⚠ 这 2 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：granary_the_stable_hand_leaves_one_stall_empty、granary_the_stable_hand_was_asked_about_the_north_once
  · ⚠ 这 5 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：granary_steward_opens_the_roll_when_the_meat_and_the_barrels_meet、granary_steward_opens_the_roll_when_the_meat_and_the_stall_meet、granary_steward_opens_the_roll_when_the_barrels_and_the_stall_meet、granary_steward_says_the_question_is_now_who_will_say_it、granary_the_steward_has_signed_for_someone_else
  · 这 4 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：granary_steward_brushes_the_annals_off_and_asks_for_the_meat、granary_steward_brushes_the_annals_off_and_asks_for_the_barrels、granary_steward_brushes_the_annals_off_and_asks_for_the_stall、granary_the_steward_keeps_the_hall_without_any_paper
  · ⚠ 这 5 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：hunter_tells_you_about_the_wolves、hunter_he_tells_you_what_he_saw_at_the_wood_mouth、hunter_he_tells_you_the_wolves_are_one_fewer、hunter_he_tells_you_the_wolves_got_into_the_village、hunter_after_the_snare_had_to_be_redone
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：hunter_he_comes_back_from_the_wood_mouth、hunter_the_snares_hold
  · ⚠ 这 3 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：lake_keeper_denies_and_separates_the_two_years、lake_keeper_still_denies_when_asked_again、lake_keeper_says_her_name
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lake_keeper_after_she_rests、keeper_counts_what_the_lake_has_taken
  · ⚠ 这 3 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：lake_keeper_after_she_leaves_with_you、keeper_hears_that_you_know_the_first_half、keeper_admits_the_scratched_line
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：the_beach_is_empty_after_she_goes、the_beach_is_empty_after_she_rests
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：she_comes_in_behind_you_at_the_inn、the_innkeeper_talks_about_the_child_at_the_beach
  · ⚠ 这 2 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：the_lake_says_what_is_still_owed_and_where_it_is、wants_lake_spirit_about_silver_ring
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：girl_asks_you_to_keep_the_ribbon_dry、girl_lets_you_hold_the_ribbon_a_while
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lantern_someone_filled_it_tonight、lantern_someone_keeps_it_burning
  · 这 5 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lantern_someone_comes_back_at_night、lantern_the_hand_is_small、lantern_he_comes_again、lantern_counts_the_nights、lantern_the_oil_runs_out
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lantern_the_lamp_is_out、lantern_the_knotted_cord
  · 这 3 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lantern_morja_knows_you_took_it、lantern_morja_knows_you_put_it_back、lost_witch_sees_the_swamp_has_taken_someone
  · ⚠ 这 2 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：lantern_the_woman_at_the_wharf_saw_the_boat、waiting_woman_says_why_she_left
  · ⚠ 这 3 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：lantern_the_lost_man_saw_the_light、lost_he_asks_you_for_something_to_eat、lost_he_keeps_the_rest_of_that_night_to_himself
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lantern_she_recognises_the_knots、lantern_the_woman_hears_him_counting
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：lantern_xiaodi_knows_a_light_in_the_marsh、child_ti_asks_why_you_came
  · ⚠ 这 6 条同分规则里有的会改世界（do/now/add）、有的不会，谁先生效看文件顺序，可能有一半永远不生效：ledger_collector_denies_and_holds_on_to_the_book、ledger_collector_opens_up_after_you_read_it、ledger_collector_asks_for_the_page_again、ledger_collector_after_kept_asked、ledger_collector_after_settled_asked、ledger_collector_after_abandoned_asked
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_collector_opens_up_when_you_say_you_heard、ledger_collector_lays_out_the_three_ways
  · 这 4 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_collector_after_kept_greets_you、ledger_collector_after_sold_greets_you、ledger_collector_after_delayed_greets_you、ledger_collector_after_abandoned_greets_you
  · 这 5 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_iron_monger_reports_kept、ledger_iron_monger_reports_sold、ledger_iron_monger_reports_delayed、ledger_iron_monger_reports_abandoned、ledger_iron_monger_remembers_the_note
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_child_ti_hears_the_fields_were_saved、ledger_child_ti_hears_the_fields_were_sold
  · 这 2 条规则挂在同一个触发上、条件条数也一样多，谁先生效看文件顺序（确认一下是不是想要的）：ledger_steward_remembers_you_stopped_him、ledger_steward_is_pleased_you_sold_the_village
没有发现问题（40 条提醒）。

~~~

输出已截断。

### 通过 · a2-lost.mjs

退出码：0

~~~
支线「被留下的那个人」：
  · 一：他坐开半个身子，说三天前那一夜的火是有人踩灭的。
  · 一：他说起过桥那一夜也少过一个——两个被留下的人对上了。
  · 一：他跟着你的鞋印走出沼泽，先去客栈等。
  · 一：玩家不在客栈的时候，客栈那边没有先替他演一遍。
  · 一：玛尔塔端出一碗热的，放在他手边，没有说话。
  · 一：他问她「你们那一队还有别人没回来吗」，她没答。
  · 一：人已经在店里，那一项不再出现——两条收场不再叠在一起。
  · 一：她说她连那队里有几个人都不知道。
  · 一：老柯说「十五年，她只给要死的人端热的」。
  · 一：格里姆说「走进去的多，走出来的少」。
  · 二：她解下围裙，说「我一直知道他在撒谎，只是没人替我把那句话说出来」。
  · 二：她关店去了城里——不是去吵，是去问那一夜是谁点的头。
  · 二：巴托说「你回去告诉她，路不通」。
  · 二：他说「派一个人进沼泽，回来得换一双鞋」。
  · 二：再回枯树，树根底下只剩一只鞋——世界自己走完了这一步。
  · 三：什么都没做，回来时树根底下只剩一只鞋。
  · 三：莫尔佳说「沼泽收东西不打商量，也不还」。
  · 四：先笑了，然后怕——这一问砸了。
  · 四：第二次只问出一半——「你别问了，你问这一句的时候跟他们中间有一个人像」。
  · 四：再问一遍，他把那一夜说完了。
  · 四：只走到沼泽边上，他就坐下不动了。
  · 四：停在半路的人，再劝一次还是带得出沼泽。
  · 四：问巴托问砸了，他把你轰回河边。
  · 四：第二次问，他承认夜里火是他叫人压的。
  · 四：他说「他手上有我的东西吗？没有？那就不是我的事」。
  · 四：他把这件事记在账上——「人还在，鞋要重买」。

三种收场与失败路线都走得通。

~~~

### 通过 · a2-outcomes.mjs

退出码：0

~~~
三档的世界后果：23 道判定，三档都留下不同的后果。（另有 9 道要先过别的关口才够得着，这次没验：read_the_wood、tell_him_to_hide、urge_him_to_return、send_the_guards_the_wrong_way、walk_him_out、ask_barto_about_the_man_he_left、bring_the_child_over、beg_queen_after_the_warning、ask_about_the_last_mark）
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
sit_with_the_lost_man（一个走丢了的人）：成 / 勉强 / 没成
  成：he_told_you_the_fire(player)、he_told_you_his_night(player)
  勉强：he_told_you_half_the_fire(player)、he_told_you_his_night(player)
  没成：he_was_afraid_of_you(player)
walk_him_out：走不到（它挂在 一个走丢了的人，要先过别的关口才够得着）——这一道这次没验
ask_barto_about_the_man_he_left：走不到（它挂在 巴托，要先过别的关口才够得着）——这一道这次没验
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
beg_queen_after_the_warning：走不到（它挂在 伊瑟，要先过别的关口才够得着）——这一道这次没验
wade（静湖·石滩）：成 / 勉强 / 没成
  成：at(player, loc:lake_island)、waded_to_island(player)、grew(player, once:water_legs)
  勉强：at(player, loc:lake_island)、waded_to_island(player)、lake_noticed_you(player)
  没成：keeper_led_you(player)、at(char:lake_keeper, loc:lake_shingle)、grew(player, once:water_legs)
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
  成：knows(player, secret:kings_sleep)、saw_the_pattern(player)、brought_up(char:child_ti, quest:notice)
  勉强：saw_the_pattern(player)、brought_up(char:child_ti, quest:notice)
  没成：saw_the_pattern(player)、noticed_you_copying(player)、brought_up(char:child_ti, quest:notice)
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
�前试了「跟门房说一声」（掷出 8，难度 10：勉强））
王印到手：true
你在银冠堡·大厅站了一会儿。
楼上有脚步声走过去，走过去了，没有下来。
结局：阶段 ending，ending(story:main, ending:new_ruler)
结局 王印：ending(story:main, ending:new_ruler)｜最后一句：城门开了。有人在你身后说话，你没有听清是谁。这件事从这一刻起不归你管了。
=== 五、把真相说给总管 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
  （在小礼拜堂·祭坛试了「请他开口」（掷出 10，难度 9：成了））
  （在小礼拜堂·祭坛试了「再问他一句」）
结局：阶段 ending，ending(story:main, ending:secret_kept)
结局 真相换钱：ending(story:main, ending:secret_kept)｜最后一句：你手上多了一袋钱，比来的时候重。这座城里没有一个人知道你今天做过什么。这就是你要的。
=== 六、说服王后（不拿本子） ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 11，难度 10：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
种子 1：掷出 10，难度 9：成了 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 12，难度 10：成了））
种子 2：第二次提起那次约定 → 没掷骰，门开了
种子 2：掷出 8，难度 9：勉强 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 5，难度 10：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
种子 3：掷出 5，难度 9：没成 → 被拦在外面｜后果：admitted_by_force(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 9，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 5，难度 10：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
种子 4：掷出 9，难度 9：成了 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
种子 5：掷出 10，难度 9：成了 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
  （在大教堂·门前试了「跟门房说一声」（掷出 6，难度 10：没成））
种子 6：第二次提起那次约定 → 没掷骰，门开了
种子 6：掷出 8，难度 9：勉强 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 3，难度 8：没成））
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 12，难度 8：成了））
  （在大教堂·门前试了「跟门房说一声」（掷出 9，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 7，难度 10：没成））
种子 7：掷出 11，难度 9：成了 → 进去了｜后果：admitted_by_force(player)+queen_lets_you_in(player)+refused_at_gate(player)+seen_by_guards(player)
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
  （在大教堂·门前试了「跟门房说一声」（掷出 8，难度 10：勉强））
种子 8：第二次提起那次约定 → 没掷骰，门开了
种子 8：掷出 8，难度 9：勉强 → 进去了｜后果：queen_lets_you_in(player)+seen_by_guards(player)
八颗种子：成 4、勉强 3、不成 1；后果 4 种
=== 七、不问神父：拿御医的记录 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在静湖·石滩试了「蹚过去」（掷出 12，难度 10：成了），之后在静湖·湖心岛）
记录到手：true
读完记录：知道原因 true，阶段 method
=== 八、从后巷翻墙进城堡 ===
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在教堂后巷试了「翻墙过去」（掷出 12，难度 10：成了），之后在银冠堡·外庭）
种子 1：掷出 10，难度 10：成了 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 8，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 8，难度 10：勉强），之后在银冠堡·外庭）
种子 2：掷出 12，难度 10：成了 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 7，难度 8：勉强））
  （在教堂后巷试了「翻墙过去」（掷出 6，难度 10：没成））
  （在教堂后巷试了「翻墙过去」（掷出 12，难度 10：成了），之后在银冠堡·外庭）
种子 3：掷出 8，难度 10：勉强 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 9，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 5，难度 10：没成））
  （在教堂后巷试了「翻墙过去」（掷出 10，难度 10：成了），之后在银冠堡·外庭）
种子 4：掷出 11，难度 10：成了 → 现在在 银冠堡·外庭
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 11，难度 8：成了））
  （在教堂后巷试了「翻墙过去」（掷出 8，难度 10：勉强），之后在银冠堡·外庭）
种子 5：掷出 7，难度 10：没成 → 现在在 教堂后巷
  （在埠头·栈桥试了「问他能不能带我过去」（掷出 6，难度 8：勉强））
  （在教堂后巷试了「翻墙过去」（掷出 8，难度 10：勉强），之后在银冠堡·外庭）
种子 6：掷出 7，难度 10：没成 → 现在在 教堂后巷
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
只看一样属性的门：力量 6 道、敏捷 4 道、机智 9 道、魅力 13 道
一道门有几种过法：8 处带闸门的出口
  埠头·栈桥 往east：5 种闸门［holder(item:coin, char:ferryman)←引擎自带的动作；ferries_free(player)←ask_ferry/规则 quest_oar_is_done/规则 ferryman_watched_you_take_the_boat/等 4 个；rowed_across(player)←row_boat；knows(player, secret:boats_stopped)←规则 ferryman_mentions_the_boats_staying；likes(char:ferryman, player)←row_boat/talk_way_in/ask_ferry/等 4 个］
  静湖·石滩 往east：2 种闸门［waded_to_island(player)←wade；keeper_led_you(player)←wade/规则 the_keeper_comes_over_while_you_wait_on_the_east_shore］
  静湖·东岸 往north：2 种闸门［waded_to_island(player)←wade；keeper_led_you(player)←wade/规则 the_keeper_comes_over_while_you_wait_on_the_east_shore］
  大教堂·门前 往north：3 种闸门［holder(item:royal_seal, player)←引擎自带的动作；castle_gate_passed(player)←talk_way_in；likes(char:royal_healer, player)←bring_the_child_over/规则 quest_herb_is_done］ + 动作 urge_him_to_return、climb_wall
  银冠堡·厨房门 往north：等时辰
  王后寝宫外 往north：2 种闸门［holder(item:order_book, player)←引擎自带的动作；queen_lets_you_in(player)←beg_queen/beg_queen_after_the_warning/规则 queen_counts_the_two_papers/等 9 个］
  塔梯 往north：等时辰
  地洞·前厅 往east：2 种闸门［cleared_the_rubble(player)←heave_rubble；holder(item:short_blade, player)←规则 quest_iron_is_done］
数值自检：4 项属性（0–5）、2d6、要掷骰的动作 32 个、三档文案 96 句

成功率（属性 → 难度）
  属性  难度6  难度7  难度8  难度9  难度10  难度11  难度12
  1     83%/14%/3%  72%/19%/8%  58%/25%/17%  42%/31%/28%  28%/31%/42%  17%/25%/58%  8%/19%/72%
  2     92%/8%/0%  83%/14%/3%  72%/19%/8%  58%/25%/17%  42%/31%/28%  28%/31%/42%  17%/25%/58%
  3     97%/3%/0%  92%/8%/0%  83%/14%/3%  72%/19%/8%  58%/25%/17%  42%/31%/28%  28%/31%/42%
  4     100%/0%/0%  97%/3%/0%  92%/8%/0%  83%/14%/3%  72%/19%/8%  58%/25%/17%  42%/31%/28%
  5     100%/0%/0%  100%/0%/0%  97%/3%/0%  92%/8%/0%  83%/14%/3%  72%/19%/8%  58%/25%/17%
  （成/勉强/不成）
  「力量」有 3 条增长来源，上限 5
  「敏捷」有 5 条增长来源，上限 5
  「机智」有 5 条增长来源，上限 5
  「魅力」有 5 条增长来源，上限 5

  · beg_queen_after_the_warning 的 outcomes.failure 只改字、不改世界——“成了但有代价”得真留下点什么

没有发现问题（1 条提醒）。

~~~

### 通过 · a2-voice.mjs

退出码：0

~~~
扫了 167 个地方、128 个对象、289 个动作；只得到通用完成句的：29 处。

take（29 处，例：你拿起了柳条扎的小人。）
  · 柳林·深处｜柳条扎的小人｜拿起
  · 广场·井台｜井桶｜拿起
  · 西野·篱笆｜一块磨刀石｜拿起
  · 广场·西头｜一截断掉的铁条｜拿起
  · 小礼拜堂｜半截蜡烛｜拿起
  · 小礼拜堂｜一束晒干的草｜拿起
  · 小礼拜堂｜一张干纸｜拿起
  · 渔屋｜渔网｜拿起
  …还有 21 处

29 处动作做了等于没做（提醒：不是每条都要写反应，但玩家点开的是它）。

~~~

### 通过 · a2-web.mjs

退出码：0

~~~
网页假件跑了一遍：日志 19 行、最后一屏 6 个选项。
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
十二、他不信你也能按纸：走通——按得下去 true，拖一百四十拍他还在 loc:pinewood_hollow
十三、字条的收件人：走通——递给王后/莉都能开门

八种走法都走得通：交出去、藏起来、不管、劝他自己回去、把他的人指到别处去、喂过就走开、骂过他、把记数石数给他听。

~~~

### 通过 · b3-ledger.mjs

退出码：0

~~~
支线「一页账」：9 个场景走过，0 个问题。
  入口·柳渡：老周就在你面前。 一个男人蹲在车边，正在给车轴上油。车上已经绑好了，绳子上压着一只锅。他身后什么都没有了——门是关着的，院子里是空的。你想说什么？你跟老周打招呼…
  入口·佩尔：佩尔就在你面前。 一个瘦弱的年轻人，穿一件对开襟的官服，袖口磨白了。手里抱着一本厚簿子，抱得像抱个孩子。你想说什么？你问佩尔：「你知道税簿上的窟窿？」 佩尔：「…
  收场·拖到开春：掂了掂，掂得很久。）这不是税，我知道。这是纸钱和墨钱——够我重抄一份柳渡的账，押到开春。（他把它放进袖子里。）开春收不上，还是要归别人。但这个冬天，村里能过。」…
  收场·保田：候，他的手很稳。）好了。押上了。（他把印还给你，这才问：）你在哪儿拿的？（他没等你答。）算了。我不问。问了我就得记住，记住就得写进本子里。」 佩尔把王印给了你。…
  关口·提前递印：我不能接。接了，就是我一个人拿的主意——总管压下来的账，我拿什么说不是他让的？（他把印推回你手边。）你把那页给我看。看完我还敢押，我就押。」 佩尔把王印给了你。…
  收场·卖田：拿，也没有笑。）柳渡的田，今年由我代管。村子保得住，税我出。你回去告诉他们——今年该谢的人是我。至于他（他抬了抬下巴，朝市集那边），他的本子，以后不必再记了。」…
  收场·不管：第六天夜里，佩尔把簿子包起来了…
  收场·不管（不在场）：边搁着一块布，绳结打了两道，露出书脊的一角。他坐在摊后那条长凳上，没有招呼人，看着街口；有人过来问田的事，他抬手指了指城门的方向。） 往北的那条路，今天有人走。…
  市集·条子：子放下，凑过来看了一眼那张纸。）那个不是我们的。我说的是纸——这纸是城北的作坊做的，我们这儿没人使这种纸。（他把靴子又拿起来。）印是真的。这就是最麻烦的地方。」…

~~~

### 通过 · b4-queen.mjs

退出码：0

~~~
一、替她瞒：走通——认得外袍 true，说了那一夜 true，让你瞒住 true
二、让她说出去：走通——她说那一夜 true，告诉总管 true，她下楼 true，门开了 true，走得进国王寝宫 true
三、你替她担：走通——知道蜡烛 true，说了那一夜 true，把东西带出去 true
四、先说给外袍：走通——她认得外袍 true，东西到了她手上 true，空了手也问得出那一夜 true，一句保证收得掉 true
五、门外坐下：走通——先被赶过一次才有这一项，坐下她开自己寝宫的门，往北仍被她挡
六、不介入到第四天：走通——莉说出夫人不叠了，只说一次；外袍上看得见这几天没人碰；开过线的人听不到

三个入口、三种收场都走得通：替她瞒、让她说出去、你替她担；没开口就还外袍也不会被吞掉；门被挡死时「在门外坐下」能等到她开自己的寝宫门（往北那条路仍得她让开）；一直没开口的人，第四天会从莉那里听见夫人不再叠那件外袍。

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
0 个问题，5 条提醒。
世界：167 个地点，50 个角色（47 个能说话），89 件东西，109 条事实，主线 7 个阶段。

提醒 5 条（不挡路）：
  · loc:east_bank_wharf 的 west 是个带条件的出口，条件写得看不懂：undefined
  · loc:east_bank_wharf 的 west 有 gate 但没写 blocked，过不去时玩家只会看到一句默认的话
  · loc:east_bank_south 的 east 到 loc:city_gate_east，但 loc:city_gate_east 的 west 是 loc:market_east，走不回来
  · loc:city_gate_east 的 east 到 loc:east_bank_south，但 loc:east_bank_south 的 west 是 （没有），走不回来
  · char:hunter 的对付办法只有 1 种，太单薄

没有发现问题。

~~~

