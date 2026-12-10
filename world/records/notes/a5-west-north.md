# a5 那两片：西关外、银冠城北门

谁要接我这两片（加地方、读键、给我的人加一句），看这一页就够，不用读六个分件。

**我自己写给自己的**：[a5-pitfalls](a5-pitfalls.md)——静默失败五条、假红两条、改完分件的三关、红了先查哪儿。

**别的片区的速查**（同一个规矩，都在 records/notes/）：a1-five-areas、a3-liudu-jinghu、a4-south-warehouse、a6-two-areas、a7-four-areas、a8-road-post-halt。

## 地方

| 地方 | id | 怎么进 | 谁在那儿 |
|---|---|---|---|
| 西关·驿道 | `loc:west_road` | 银冠城·西门往西 1 拍（按七种世界状态出七个入口版本） | 阿桑、小满（有自己的菜单：摆正木马／指城门／抠石子，第 50 拍睡着后收起）、板车、旧销子 |
| 西关·界碑 | `loc:milestone` | 驿道同区，1 拍；第 48 拍立绳以后才热闹 | 老焦（第 64 拍前）、排队的人、绳子与木牌 |
| 西关·驿铺 | `loc:post_stop` | 驿道同区，1 拍；也能歇一夜 | 聂五、过所簿、木箱 |
| 银冠城·北门 | `loc:north_gate` | 银冠城·西门往北 1 拍 | 葛六、门底下的石头、门边布包（问出来才有） |
| 北门·墙根 | `loc:north_wall` | 葛六说了「从坡上绕过去」才有一条 `walk` 路（`north_path_known`） | 阿筲（搬走或被清以后收起） |
| 北门·巡夜棚 | `loc:north_watch` | 北门同区，1 拍 | 戚九（补鞋底那个没有说话） |
| 北门外·空营 | `loc:north_camp` | 墙根同区，1 拍 | 搬过去以后的阿筲（`north_moved`）；营墙外那块地（翻垄／试菜籽／看井） |

同区走动**也是一拍**（a1 核过 engine/simulation.mjs），别按「不花拍」算定时。

西门 → 西关外那条路有**七个版本**（雨停 × 车被推走 × 织机被抽走 × 人已过界／被拦下 × 车修好），彼此互斥、合起来覆盖全部状态，不会出现「哪一种状态都对不上、路突然不见」的空档；往回的只有一条，一直通。

## 定时拍（都按绝对拍数）

- **13 / 每 12** `a5_sang_worries_the_axle`：阿桑在驿道边看车轴，写到她第三次回头看车。
- **40** `a5_the_order_comes`：条子到驿铺（`west_order_arrived`）；驿道与界碑各有一句回声。
- **48** `a5_the_rope_goes_up`：派出人立绳，聂五与簿子搬到界碑（`west_toll_stands`）；阿桑若还没过界，被拦在碑边（`sang_stopped`）。驿道、驿铺、界碑三处各有一句。
- **56** 迟到版：条子压三天那一支，绳子第 56 拍才立（`toll_delayed`）。
- **64** `a5_jiao_goes_west`：老焦收摊往西走（`jiao_left`）；碑边空出木箱印子、泡软的瓜子壳、一枚没人捡的铜板。
- **120** `a5_north_moves`：答应不说或给过钱的，他们自己搬去空营（`north_moved`，阿筲移到 `loc:north_camp`）；`a5_north_patrol_finds`：不管的，巡夜自己找上来清墙根（`north_cleared`＋`ge_liu_dismissed`）。两条互斥。
- **第 1 拍起每拍**：几条`present`判定的回声（西门、北门、墙根），只在玩家当拍在那个地方时显示。

## 我写的键（你们只读，别写）

**事实**：`west_toll_stands` `west_toll_refused` `west_order_arrived` `toll_delayed` `sang_across` `sang_across_whole` `sang_across_light` `sang_across_alone` `sang_took_cart` `sang_stopped` `sang_permit` `sang_asked_help` `cart_fixed` `cart_sprung` `pin_taken` `vouched_for_sang` `ledger_wave` `desk_minded` `desk_used` `desk_stamped` `toll_box_taken` `nie_dismissed` `took_shuttle` `jiao_loom` `jiao_pin` `jiao_left` `toll_sign_down`；北门：`north_gate_delivery` `north_quiet` `north_funded` `north_reported` `north_cleared` `north_moved` `north_sealed` `north_stone_shut` `ge_liu_dismissed` `ge_liu_left` 和几条回声记号。

**知识**（`learn`/命 knows 读）：四十来个，都带 `kind: thing`，常见的：`cart_broken` `sang_no_permit` `sang_no_money` `nie_son` `nie_pin_word` `ledger_count` `frame_read` `board_read` `north_food_told` `north_path_known` `stone_seen` `cage_told` `ledger_written` `stone_moved` `ge_regent_told` `shao_regent_told`。

**交情**：`trust(char:a_sang)` `trust(char:nie_wu)` `trust(char:lao_jiao)` 都登记在 world.json 的初始数里；**目前只有一处拿它当门槛**——阿桑到 2，小满才肯把木马递给你看（`ask_sang_boy_hand`）。聂五、老焦那两个数现在只写不读（留着给以后的人接）。

## 我读别人的键（只读不写）

- a1 的 `rain_stopped`：雨停以后驿道的干版、赶车人的话、聂五与老焦各一句。
  **口径（a9-10）**：`rain_stopped` 读作「雨已经停了」，不写「昨天夜里」或确数天数——玩家可能等、绕远、过好几个昼夜。驿道入口与看路写「雨停了／天没有下雨／草几夜之间立了起来」。
- a1 的 `regent_sealed`：换主以后聂五「等新印下来再说」、老焦「路先松了」、聂五把出关钱那块牌子摘了（`toll_sign_down`）、北门门洞上那张没有印的纸、阿筲席子底下那张租条。
- a4、a7 读我的：`north_gate_delivery` `cage_told` `north_quiet` `north_funded` `north_cleared` `ge_liu_dismissed`。

## 登记起点（都会重放）

西关外：`west-road`（驿道入口）、`west-permit-proof`（路引＋修车＋过界的证明）、`west-order`（第 40 拍条子到）、`west-toll`（第 48 拍碑边）、`west-stopped`（被拦下）、`west-rain`（雨停以后从静湖走回来）。
北门：`north-gate`、`north-wall`、`north-report`、`north-shed`、`north-camp`、`north-quiet-proof`（答应不说那一晚）。

## 检查

- `checks/a5-west.mjs`：二十三条（四条收场、看桌子四档、劝聂五三档、硬路、老焦第 64 拍走、碑边卖织机、换主摘牌子、雨停入口、小满三件事、睡着、聂五四档账、留白守卫、空门守卫）。
- `checks/a5-north.mjs`：十二条（绕出去的路要问出来、四档收场、不介入、布包、搬到空营、空营那块地三条走法、封石后的地、留白守卫、空门守卫）。

## 一屏几项：要用真实终端屏数

`engine/terminal.mjs` 的分法：`kind==='open'` 的进「就地」；跨区但目的地是地方上的人和东西的进「列出这一带的人和东西」；只有路线留在主屏。

| 起点 | API `choices` | **真实终端首屏** |
|---|---|---|
| 西关外（west-road） | 12 | **8** |
| 北门（north-gate） | 6 | **6** |
| 碑边（west-toll，立绳后） | 12 | **11**（就地 7 项，最挤的一屏） |

别再拿 API 的数报「一屏几项」——两者差得很远。

## 界碑以西：交给接手的作者

a18 在写三棵树（界碑往西一天）。接头口径：

**她过没过界**：`sang_across`（人过了）／`sang_stopped`（被拦在碑边，根本没过来）——两者不会同真。
**她怎么过的**（互斥三条，都同时写 `sang_across`）：
- `sang_across_whole` 人和车一起（车也在这边）；
- `sang_across_light` 人过去、织机卖了；
- `sang_across_alone` 人过去、车和东西都留下。
**车到没到**读 `sang_took_cart`（`light`／`alone` 都没有它）。
**织机到没到**读 `jiao_loom`（有它 = 织机在老焦车上，没到三棵树）。
另有 `took_shuttle`（机杼抽走了）、`paid_for_her`（那两枚是玩家替她交的）、`sang_permit`（路引在她身上）。

**分工**：她和小满的菜单归我；三棵树的地点菜单与旁观句归 a18，旁观句里**不要有她的台词**、**不要有小满的台词**（他不说话，有检查守着）。

**已接上**：char:a_sang_tt／char:xiao_man_tt 挂在 loc:three_trees（条件 and[sang_across, not sang_stopped]），菜单 menu:a_sang_tt／menu:xiao_man_tt；第 8 拍她自己搬进东头那间屋（sang_tt_settled）。她在那儿只读我自己的键，不碰 a18 的 tt_*。

## 留白（别替我填）

- **界碑以西**（别的王国）不写。
- **小满**没有自己的菜单（他只在阿桑的菜单里出话），空营外那片薄地也还没种下去——a9 排了，等点名。
- **补鞋底那个巡夜**没有说话。
- 巡夜棚没有独立的到达正文（同区自由步行过去）。
- 第 120 拍**正走进**墙根／西门那一拍，到达句在事件之前取好，事件句下一拍补——这是引擎顺序，不是漏写。

## 改文件前先看这张表（字节数用 `statSync().size`，不用 `str.length`）

| 分件 | 字节 | 行 | 地点 | 实体 | 菜单 | 选项 | 规则 | 事件 | 块 |
|---|---|---|---|---|---|---|---|---|---|
| `a5-west.json` | 42086 | 1345 | 3 | 8 | 8 | 37 | 0 | 0 | 4 |
| `a5-people.json` | 95882 **⚠>50KB** | 3057 | 0 | 2 | 5 | 88 | 0 | 0 | 4 |
| `a5-west-events.json` | 15501 | 595 | 0 | 0 | 0 | 0 | 3 | 19 | 0 |
| `a5-north.json` | 42393 | 1430 | 4 | 5 | 7 | 37 | 0 | 0 | 5 |
| `a5-north-people.json` | 32024 | 1086 | 0 | 0 | 2 | 31 | 0 | 0 | 3 |
| `a5-north-events.json` | 8237 | 352 | 0 | 0 | 0 | 0 | 0 | 12 | 0 |

**两条路，别混用**（a9/a6 定版）：
1. **改对象**：`fs.readFileSync → JSON.parse → 改对象 → JSON.stringify(j,null,2)+'\n' → writeFileSync` —— **任何大小都安全**；我这六个分件都走这条，round-trip 零字节差。
2. **改文本**：`read` 工具读回来 → 改字符串 → 原样写回 —— **超 50000 字节必然丢尾部**（而且丢的正是你刚改的那一截）。`read` 工具**只能看，不能写回去**。

**改完该对哪几个数**：先 `JSON.parse` 回读（`node --check` 抓不到 JSON），再对上面这张表的结构数——**字节数防截断、结构数防丢内容，两个一起用才不漏**。
## branch:west_toll 的完整进度史（从 outline 的 progress 挪过来，2026-11-30）

outline 的 `progress` 字段只留当前状态（a9：字段别超 2000 字符）。完整史在这里：

> b16 **二十三次试玩通过**（walkable/complete/rich），最后几轮无硬伤、旧意见逐条复验都已在现场改掉。四条收场（整过／人过车留／人过织机留／被拦下）由不同选择造成；换主以后另接了两句（聂五「换了人……等新印下来再说」、老焦「新印没下来，路就先松了」），只读 a1 的 regent_sealed。checks/a5-west.mjs 十二条全绿。 另加了一件世界自己的事：第 64 拍老焦收摊往西去（碑边空出一块地方，一枚铜板按在碑脚上没人捡），卖织机那两条跟着收起。checks/a5-west.mjs 加到十三条。 碑边那一屏也能把织机卖给老焦（不必先修车）：人过界、织机上车、车留下；小满的木马改成「递给你看一会儿又收回去」，不再和后面的「他攥着木马」打脸。checks/a5-west.mjs 十四条全绿。 r25 三条也收了：碑边卖织机把 sang_stopped 收掉、写 jiao_loom（车斗里那两道绳印是它留下的）；正文改成老焦叫两个人从驿道把织机抬走、给两枚铜板、她放进木箱；trust 声明与实际对齐（道谢规则不再另加一枚）。 换主以后的第二处下文：聂五把出关钱那块牌子解下来（toll_sign_down），界碑另有一版「只剩两个钉眼」。checks/a5-west.mjs 十五条全绿。 另加小满那一屏（三件事，各写一个事实并在阿桑菜单里各有一句）。 b16 第 28 次通过；按意见补了木马那句与睡着以后的菜单。 r30 两条补上：替她整车交钱也写 paid_for_her（不再落进「没交钱」那档）；三条卖织机的正文都补了解绳过界的走人句。另按 a9 的新做法加「留白守卫」：西关外正文不许出现界碑以西／海／上游，小满那三项不许有 say；北门不许许诺收成。 卖织机那三条的结尾改成「没有回头，从绳子底下过去了」（不再写抱着半截车斗）。 另加「空门守卫」断言（七个起点打开每一处地方与人物都不只剩取消）；北门那边同样加了。 **b16 第 31 次试玩通过**（硬伤 0；r31 那条卖织机的结尾已改）。之后几轮提交都卡在审读基础设施（先 timeout、后 reviewer model unavailable、再 worker OOM 512MB），内容与检查都已就绪：checks/a5-west.mjs 二十三条、a5-north.mjs 十二条全绿，team_check 16/16、64/64。等 maintainer 处理 reviewer 内存后重交。 另：小满三处双写已统一。 界的另一头（a18 的三棵树）接上了：过界以后她和小满各有一个实体在那边，菜单归我，第 8 拍她自己搬进屋。 入口标签用 openLabel／goLabel 写明了（跟阿桑说话／看看那辆板车／走到摊开的那本过所簿跟前），没有动任何走法；一屏项数不变（仍是 12）。加了第二十七条断言守标签。 按 a9-88 补了五处「一进门就有事可做」：葛六膝上那块木板、门底下那道缝、阿桑的车辕、老焦的车斗、簿子摊开那页——五件都能摸，各写一个记号（board_seen／crack_felt／cart_steady_told／cart_jiao_load／open_page_seen）。检查加到三十一条（含「该在」与「该写」两条）。 按 a16 那句自问（「不写这个条件它会怎么错」）又补了两处：老焦车斗卖了织机以后多出织机的变体（旧版收起）；葛六走后不再能看他膝上那块木板。检查加到三十四条。 记录口径：**结构已验**（三向断言、反事实、可达性、闭合、空门、载入期语法）；**文字未验（无样本）**——「这句话该不该这么说」「沉默够不够」只有玩家能看，我没有样本。 第三层补一处：老焦走后原来只有痕迹（碑边木箱印子），现在阿桑也能说「他收了摊往西去了……他说你要是凑不够就往西边来找我，我没去」。检查第三十八条两样都验（痕迹 + 有人能说）。
## branch:north_delivery 的完整进度史（同上）

> b22 **二十次试玩通过**（walkable/complete/rich），最后几轮硬伤始终为 0。四次收场＋不介入都实走到：保密→他们自己搬走；给钱→同样搬走；巡夜棚里全说→当场被清、撤葛六、两枚赏钱；只说那块石头→当夜封石缝，人一个没少、路断了。与 LIGHT 对照过（守门人／乞丐的 persona 都是具体日常），按「行当话给全、心事话咬断」改过人物说法。checks/a5-north.mjs 八条全绿。只剩两条引擎顺序造成的边角（第 120 拍正走进墙根／西门那一拍，事件句下一拍补），记在 missing 里。 换主以后另加三处（门洞柱子上没有印的纸、葛六「贴三天就得掉」、阿筲席子底下那张租条），只读 regent_sealed；b22 第 18 次通过。 另加了北边那座空营（loc:north_camp）：搬走那一局的去处在实走里是走得进去的，她在囤口，三句话；墙根的空与空营的人两处都读得到。 验收后（第 20 次通过之后）按意见改了三处、没有重交：空营到达旁白改成四个人＋一辆板车（墙根是四个人）；她的名字从「墙根下的阿筲」改成「阿筲」（搬走以后站在墙根不会再写着墙根下的她）；大纲里几处过时口径对齐。checks/a5-north.mjs 八条仍全绿。 另加 a9 点名的「营墙外那片薄地」：看地四版（搬来／封石／被清／没搬来），三条走法各改一处，做完一句「今年就这一条」。 空门守卫：石头那块原来读过就只剩取消，补了一版「再看看那块石头」。 其中两处在北门：葛六的木板与门底下那道缝。 葛六的木板那件活加了 not ge_liu_left。 记录口径同上：**结构已验，文字未验（无样本）**。 补了戚九第一次见面那一项「问他在盯什么」——原来第一屏只有「打量」一项；现在他说盯的是墙根那条沟「我不管他们。我管的是有没有人从坡上下来、天亮前又走回去」，写完记号收起。检查加到十四条（north 347 行）。
## 实体清单（15 个，按 block 归属；a18 那条「按类分会漏掉不在我分类里的」）

**做法**：不按「地点/人物/支线」三类建表，**逐个列内容里的 `entities` id**，再标它归属哪个块。

| id | 名字 | 归属块 | 有自己的菜单 |
|---|---|---|---|
| `char:a_sang` | 阿桑 | `char:a_sang` | `menu:a_sang` |
| `item:cart` | 板车 | `char:a_sang` | `menu:west_cart` |
| `item:old_pin` | 旧销子 | `char:a_sang` | `menu:pin` |
| `char:nie_wu` | 驿丞聂五 | `char:nie_wu` | `menu:nie_wu` |
| `item:ledger` | 过所簿 | `char:nie_wu` | `menu:ledger` |
| `char:lao_jiao` | 收旧货的老焦 | `char:lao_jiao` | `menu:lao_jiao` |
| `item:boundary_stone` | 界碑 | `loc:milestone` | `menu:west_stone` |
| `char:xiao_man` | 小满 | `char:xiao_man` | `menu:xiao_man` |
| `char:a_sang_tt` | 阿桑（三棵树） | `char:a_sang` | `menu:a_sang_tt` |
| `char:xiao_man_tt` | 小满（三棵树） | `char:xiao_man` | `menu:xiao_man_tt` |
| `char:ge_liu` | 看门的葛六 | `char:ge_liu` | `menu:ge_liu` |
| `item:north_stone` | 门底下那块石头 | `loc:north_gate` | `menu:north_stone` |
| `item:north_bundle` | 门边的布包 | `char:ge_liu` | `menu:north_bundle` |
| `char:a_shao` | 阿筲 | `char:a_shao` | `menu:a_shao` |
| `char:qi_watch` | 巡夜的戚九 | `char:qi_watch` | `menu:qi_watch` |

**没有一个是「既无 block 归属、又无独立大纲块」的**（逐个核过，0 个）。
**物品不是第四类孤儿，它们挂在自己的地点/人物名下**——8 件物品/镜像人物共用 6 个块，这是刻意的（板车是阿桑的、过所簿是聂五的、界碑在碑边那一屏）。
