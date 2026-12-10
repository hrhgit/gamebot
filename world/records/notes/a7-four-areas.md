# a7 的四片地方：速查

谁要接市集、城南河沿、药市后巷、大教堂钟楼/地窖，或者要读我的键，看这一页就够。

## 分件

- `content/parts/a7-market.json` —— 银冠城·市集（5 个地方：西头布摊、肉铺、东头旧货摊、箍桶铺、广场喷泉）。四个人：格蕾塔（屠户）、恩德（箍桶匠）、罗普（收旧货）、卢婶（卖布的）；另加喷泉边的孩子提姆（不新开地方）。
- `content/parts/a7-river.json` —— 城南河沿（3 个地方：城南·水门、水门底下两间房、水门外的营）。一个人：顾三（贩子）。车夫那孩子没有独立可交互实体，但会在车边与营地正文里出场（跑掉/回来/没回来）。
- `content/parts/a7-lane.json` —— 银冠城·药市后巷（2 个地方：当铺、深处）。两个人：朝奉老隋、崔嫂。
- `content/parts/a7-chapel.json` —— 大教堂·钟楼 / 大教堂·地窖（两处，挂在银冠城区）。
- `content/parts/a7-south.json` —— 城南·水门外的路（1 个地方：岔口与界石）。
- 自检：`checks/a7-market.mjs`（7 条）、`checks/a7-river.mjs`（11 条）、`checks/a7-lane.mjs`（5 条）、`checks/a7-chapel.mjs`（3 条）。

## 怎么进

- **市集**：银冠城西门 `loc:silver_gate` → `go:loc:market_west` 1 拍；市集内部同区一步 1 拍（同区也花拍，a1 在 engine 里核过）。东头出巷往南 2 拍到 `loc:south_watergate`。
- **城南河沿**：水门 → 水门外的营、水门 → 两间房，同区各 1 拍；水门底下再往南 1 拍到 `loc:south_road`（岔口，再往南没有地方）。
- **药市后巷**：西门 `loc:silver_gate` → `go:loc:herb_market`（a1 的地方）→ 「绕到药摊背后，进那条巷子」1 拍到 `loc:pawnshop`。
- **钟楼/地窖**：西门 → `go:loc:big_chapel`（大教堂，1 拍）→ `go:loc:chapel_bell` / `go:loc:chapel_cellar`（同区各 1 拍）。西门与钟楼不在同一个 area，直接走不到。钟楼顶层能看城，看不见静湖；钟绳拉不响。

## 我写的键（别人可以读）

- 市集那条：`pig_kept` / `pig_hauled_away`（互斥）、`rop_enemy`、`fountain_coins_taken`、`cart_gone`、`market_night`（15 起、每 24 拍）、`rop_boy_*_after`（收场后那几句的已问标记，不必读）。
- 车边那孩子：`cart_boy_met`、`boy_warned`、`boy_found` / `boy_hidden` / `boy_freed`（互斥）、`boy_lost`、`ditch_cloth`（水门台阶下那截裹脚布）。
- 河沿营地：`trader_gone`（第 60 拍拆棚）、`coin_on_step`（第 59 拍）、`firewood_told`、`yellow_taken`（第 56 拍提笼子）、`rooms_flooded` / `rooms_saved`（第五十二拍涨水，垒沙袋成/不成）、`water_rose`。
- 当铺：`plane_kept` / `plane_bought` / `plane_pawned_fair` / `plane_pawned_cheap`（四收场）、`pawn_limit_short`（讲价勉强的十五天）、`broker_sorted`（第 45 拍摆铜壶）、`item:plane`（买下时给玩家）。
- 赎壶那条：`kuang_came`（第 51 拍老头进来）、`pot_price_known`、`pot_redeemed` / `pot_lost`（互斥）、`kuang_left`（第 59 拍自己走）。
- 钟楼/地窖：`edge_taken`（= 知识 + 事实；`item:torn_paper_edge` 到手）、`city_seen` / `city_night_seen` / `city_king_seen`、`bell_seen` / `rope_seen`、`nail_seen`。

## 我读别人的键（只读，不写）

- a1：`child_helped` / `child_gone`（卢婶两版）、`saw_king`（卢婶与格蕾塔各一句）、`kings_sleep_suspected`（罗普那句「睡下去，不是病」）、`regent_sealed`（换主以后：卢婶「布价没变，买布的人少了，都在等」／罗普「新来的人不认得这条街上谁欠谁的」）。伊尔玛读我的 `item:torn_paper_edge`。
- a4：`salt_weighed` / `salt_dumped`（格蕾塔两句盐价）。
- a5：`cage_told`（顾三认北门葛六）、`north_quiet` / `north_funded`（「他们自己搬走」）、`north_cleared` + `ge_liu_dismissed`（北门换数车的）。
- a3：`lake_dark`（卢婶那句「那湖收东西」）。

## 定时拍（世界自己走）

- 15 起每 24：市集点灯（`market_night`）；26 起每 24：市集重新开摊，并清掉 `market_night`（不是「天亮」）。
- 26：罗普的板车来拉猪（`pig_hauled_away`）。
- 34：恩德问桶；38：格蕾塔离开（`greta_left`）；42：恩德回来。
- 45：老隋把押死的铜壶摆到柜角（`broker_sorted`）。
- 51：来赎铜壶的老况掀帘子进来（`kuang_came`）；59：没替他补上，他自己走（`pot_lost` + `kuang_left`）。
- 48：板车出巷（`cart_gone`）。
- 52：水涨上水门（`water_rose`）；54：没垒住就漫进灶房（`rooms_flooded`）。
- 56：穿好料子外套的人来提黄毛的笼子（`yellow_taken`）。
- 59：顾三把一枚铜板压在门槛上（`coin_on_step`；要先告诉过他「墙根那捆柴」写 `firewood_told`）。
- 60：顾三拆棚上路（`trader_gone`）；同一刻若玩家遇见过那孩子（`cart_boy_met`）但没走 found / hidden / freed 任一条，才写 `boy_lost`；没遇见过就不写。
- 30：当铺那边崔嫂自己把刨子当掉（`plane_pawned_cheap`）。

## 登记起点

市集：`market-pig-entry` / `market-pig-kept` / `market-pig-sold` / `market-pig-late` / `market-fountain`。
河沿：`river-camp` / `river-found` / `river-hidden` / `river-freed` / `watergate-rooms` / `south-road`。
当铺：`lane-pawn` / `lane-kept` / `lane-bought` / `lane-fair` / `lane-cheap`；赎壶：`pot-entry` / `pot-redeemed` / `pot-lost`。

## 开着的口（别再替我填，除非先说）

- 那只黄毛的东西是什么、谁订的、脚上那圈旧勒痕是谁留下的——只到第五十六拍被一个往北去的人提走。
- 跑掉的车夫为什么跑（是听懂「装活的」才走，还是躲债）——故意留白。
- 南边三天以外是什么、界石上被凿掉的那半行字——不写。
- 地窖纸边上那半个字、半个印是什么——归 a1 的真相，我只给物和条件。
## 三屏收紧（a9 分派）

`menu:greta` / `menu:rop` / `menu:gu_san` 的顶层项数现在是 12 / 11 / 10；只问一句、标记只被自己读的对话项挪进了各自的下级菜单 `chat_greta` / `chat_rop` / `chat_gu_san`（「跟他/她闲扯几句」），正文一句没删。要加新对话前先看它属于「有后果」还是「闲聊」，有后果的留在顶层。

## 接我分件时最容易踩的三个坑

1. **`learn` 出来的不在 facts 里**：`learn: 'x'` 写的是 knownThings，读它必须 `{ knows: 'x', kind: 'thing' }`；写成 `{ fact: 'x' }` 条件永远假、不报错、那一项永远不出现。我栽过三次（yellow_seen / pig_in_cart / cage_told）。自检：把分件里 `fact` 读到的名字收集起来，减去全库 `now/set/add` 写过的名字，剩下的要么是别人的键、要么是这种错。
2. **收场事实的写入者要挂在大纲块上**：菜单（以及写收场的 option）的 `block` 不是支线块时，content 审核会说「收场没有写入者」。
3. **入口收不收要看它是不是别的走法的必经点**：桶搬进铺子能收（`item:barrels` 挂 `not pig_kept`）；猪上了车不能收（`item:pig` 不能挂 `not pig_hauled_away`，否则硬卸那条断在「走到猪跟前」）。
## 别人在我分件里写的项

- a10 的「空仓」三处：`a10_slip`（肉铺案板条子，写 `granary_butcher`）、`a10_barrels`（箍桶铺桶箍，写 `granary_cooper`）、`a10_cooper_nailed` / `a10_cooper_open` / `a10_slip_after_exposed` / `a10_slip_after_hidden`（读 `granary_abandoned` / `granary_exposed` / `granary_hidden`）；`char:ende` 挂了 `not ende_nailed`。
- 空仓的合同只认两条「看见即得」：`granary_butcher` / `granary_cooper`（加 a6 的 `granary_stable`）；`granary_mismatch_*` 那层已撤，别加回来。
## 最近一轮（全队 16/16、61/61）

- 试玩 23：2 位玩家走过我这四片，无硬伤；三条闲聊下级进出正常，六个定时拍落屏正确，空手时认骨片/认铜舀子不出现。
- 新增可读别人的键：`rain_stopped`（提姆雨停那句）、`has item:morga_chip` / `has item:brass_bailer`（罗普与朝奉认骨片、认铜舀子；用 has，不用事实键）。
- 认物之后再给一步「卖／押」：罗普照价收骨片（+2，骨片转给他）、收铜舀子（+3，木柄不卖）；朝奉把骨片押一个月（+1）。条件都读 `rop_chip_priced` / `rop_bailer_priced` / `broker_chip_priced`，所以 a16 报的「只写不读」三个空动作现在有承重了。
- 检查：`a7-market`（10 条）、`a7-river`（11）、`a7-lane`（7）、`a7-chapel`（3）、`a7-gates`（死选项/重号/留白守卫）、`a7-facts`（learn/fact 误读）。
## 已知的引擎层重复（改不掉，别当成 bug 修）

- **去某地 + 去找那地方的人**：`go:loc:X` 是引擎给同区地点生成的，只要玩家和 X 同区就一直有一条；同一屏里还会另有一条 `go:char:Y`（那人正好在那个地方）。我只能改字（`goLabel`），改不掉条目本身。已知，属引擎层（a9-36 第 3 层）。市集、水门、当铺都会看到这种成对入口。
- **走过去 + 查看**：同一个人／物在远处时是「去找」，走近了是「跟…说话／看…」，两条不会同屏；这是对的，不是重复。
## 常驻观察（防空门）

每个地方至少留**一项 `changes: []` 的常驻观察**——不写 fact（不自己关掉自己）、不让人说话、每次点都还能看出点东西。现在的七处：水门「蹲下看门下淌过去的水」、营地「看营里那块压平的泥地」、当铺「看柜台上那把算盘」、后巷「在巷子里听一会儿」、东头「看东头这片地」、两间房「看门槛上的痕迹」、岔口「在岔口听一会儿」，笼子是「蹲下来看笼底的草」。
理由：常驻实体 + 全一次性项 = 玩到最后菜单只剩「取消」，入口还挂着。加新菜单时**先问这一屏会不会被点空**。
