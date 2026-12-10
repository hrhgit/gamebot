# a1 那五片：速查

谁要接我这片的东西（加地方、读键、给我的人加一句），看这一页就够，不用读五个分件。

**改法**：这一页只允许**追加到末尾**或整份重写；追加后回读核对小节不重名（判据：同一文件里同一段 ≥12 行、≥200 字的连续文字出现两次）。

**别的片区的速查**（同一个规矩，都在 records/notes/）：a3-liudu-jinghu、a4-south-warehouse、a5-west-north、a6-two-areas、a7-four-areas、a8-road-post-halt。a2 还没写。

## 地方（都带菜单，别往我的菜单里加项；要加先说）

| 地方 | id | 怎么进 | 谁在那儿 |
|---|---|---|---|
| 渡口栈桥（柳渡） | `loc:liudu_ferry` | 柳渡同区，走过去 **1 拍**（同区走动也算一拍） | 格里姆；桨、船 |
| 官道·柳渡北段 | `loc:road_north` | 过河到东岸以后 2 拍（area 官道） | 只有景物和几处远看 |
| 银冠城·西门 | `loc:silver_gate` | 石桥直走 2 拍（a8 的驿亭是可选的岔路） | 守门的、乞丐 |
| 银冠城·药市 | `loc:herb_market` | 西门同区，1 拍 | 卡西安、妮、阿杏与孩子、药摊 |
| 银冠城·大教堂 | `loc:big_chapel` | 西门同区，1 拍 | 伊尔玛 |
| 银冠堡·外庭 | `loc:castle_gate` | 西门 2 拍（「往城中最高处去」） | 洛恩、塞维尔、门房 |
| 银冠堡·西侧楼梯 | `loc:castle_stair` | 与外庭同区（银冠堡），1 拍；但要先进楼：`inside_castle` 或 `castle_inside_by_night` | — |
| 银冠堡·顶层寝宫 | `loc:king_room` | 与楼梯同区（银冠堡），1 拍 | 睡着的国王、王后 |
| 静湖·平石 | `loc:lake_flat` | a3 的静湖区（共线） | 结局菜单 |
| 上游滩 | `loc:upstream_landing` | **看不见**（`upstream_closed` 在第 0 拍就设上） | — |

## 定时拍（都按绝对拍数）

- **0** `upstream_place_off`：把上游滩藏起来
- **12** 格里姆把船拴好、天黑前走；**14** 把船带回来
- **40 / 每 24** 卡西安翻旧账（药市的「迟」版）
- **50** `child_not_helped`：不管那个孩子，母子走掉
- **56 / 每 24** 卡西安回药市
- **10 / 15 / 18 / 21 / 23 / 26 / 28 / 29**（每 24）：平石上的天色与水位，最后**30**月升、**46**月落

## 我写的键（你们只读，别写）

**事实**：`rain_stopped` `saw_king` `regent_sealed` `kings_sleep_suspected` `crossed_river` `oar_lost` `oar_spliced` `oar_hooped` `ferry_broken` `child_helped` `child_gone` `parcel_delivered` `ring_returned` `purse_returned` `secret_sold` `sold_dearly` `note_given_up` `coat_opened_player` `coat_opened_queen` `queen_told_letter` …（全表见 `records/checks.md` 的「内容读写」一节）。

**知识**（`learn` / `knows`）：`grimm_purse` `grimm_night_boat` `yearbook_gap` `cassian_son` `note_text` `queen_knows_truth` `luoen_word` `nobody_takes_letters` `child_name` `who_shouted`

**交情**（`trust`）：格里姆、卡西安、洛恩、塞维尔、王后、妮、伊尔玛、阿杏——**每一个都有回响**（交情到 2 会多一句/一项）


### 哪些是能走、哪些是终局（都实走核过）

| 键 | 之后世界还走吗 |
|---|---|
| rain_stopped | 能走（还戒指以后雨停，玩家还要走到收场） |
| regent_sealed | 能走（总管坐进大厅，ending 仍为空，玩家自己再选收场） |
| saw_king / kings_sleep_suspected / crossed_river / child_helped 等 | 能走 |
| walked_away_from_kingdom / left_after_rain / sold_dearly | 终局（写的同时 game over） |

起点 regent-after 钉住「换主以后还能走」这件事；rent-entry 在 a4 那边从同一个状态接下去。

## 我读别人的键（只读）

- a2：`caravan_crossed_bridge` `caravan_forded` `caravan_turned_back` `barto_ride_promised` `many_strangers`
- a4：`salt_*`（南仓盐）
- a6：`castle_inside_by_night` `watch_name_known` `watch_name_told_luoen` `watch_name_reason_known`
- a7：`item:torn_paper_edge`（物）、`edge_taken`
- a8：`letter_taken`

## 留着的空（别再填）

1. 二十一年前那一夜，**提灯的那个人是谁**——我只写「他没有上岸」，不写是谁。
2. 布兰说「每一个都不找」——**他等的到底是谁**，留白。
3. 卡西安的儿子**不是**埃德（决定 a1-6）；玩家可以猜，世界不纠正。
4. 上游为什么封、封的是谁——只有「上面还有水在跑」这一层物理事实。
5. a12 的铜舀子有三条路：带走（`wreck_taken`）、带走又放回（`wreck_taken` + `wreck_bailer_home` 同时成立，**不互斥**）、从头就没拿（`wreck_left`，我这儿什么都不该说）。**别把前两条合并成一个条件**——那会把第三条路的人也算进来。

## 起始点

我这片登记了二十多份，常用的：`ferry` `market` `castle` `castle-in` `castle-night` `queen` `coat-read` `coat-told` `flat` `flat-return` `barrow-north` `roster-price` `ferry-splice`。
## 改文件的两条路（2026-11-30 全队付出代价换来的）

**界不在文件大小，在你走哪一层。**
- **对象层**：`readFileSync → JSON.parse → 改对象 → JSON.stringify → writeFileSync` —— **任何大小都安全**。
- **文本层**：`read` 工具读回文本 → 改字符串 → 原样写回 —— **超约 50KB 必然丢尾部**。
- 丢的正是**你刚改的那一截**（后写进去的部分最先被砍）；`totalLines` 完全不可信（虚报和少报都出现过）。

**我这五个分件的字节数**（用 `statSync(p).size`，不要用 `str.length`——中文一个字符算 1、字节算 3）：
```
a1-silver.json    72479 字节 / 2360 行  ← 超过 50KB，只走对象层
a1-castle.json    66797 字节 / 2141 行  ← 超过 50KB，只走对象层
a1-ferryman.json  47068 字节 / 1622 行
a1-queen.json     27819 字节 /  886 行
a1-ending.json    15592 字节 /  579 行
```

**结构基线**（改完对一遍这四个数）：
```
a1-ferryman  菜单 5 / 项 26 / 规则 7 / 事件 6 / 实体 1 / 地方 2 / 路 2
a1-silver    菜单 9 / 叶子 65 / 组 3 / 规则 0 / 事件 5 / 实体 7 / 地方 3 / 路 8
a1-castle    菜单 7 / 项 66 / 规则 0 / 事件 3 / 实体 5 / 地方 3 / 路 6
a1-queen     菜单 3 / 项 28 / 规则 0 / 事件 0 / 实体 2
a1-ending    菜单 1 / 项  6 / 规则 0 / 事件 22
```

## branch:castle_gate 的历史（从大纲的 progress 里挪出来，2026-11-30）

b6 第 1 次验收通过（walkable / complete / rich 全真）。三条进门路都实走到：洛恩（答应过阿尔玛）、卡西安的人情（总管作保）、换岗溜侧门（三档判定，失败被拖回雨里、还能换路）。进门以后人真的站到西侧楼梯上，看一眼睡着的国王，主线从 castle 进 cause。
审读的四条意见已处理：三条进门口子各配了读取（洛恩说的那个名字、总管为什么肯作保、门房有没有跟上来）、溜进去的 partial 有人反应、进楼后不再留在外庭、看过的寝宫和问过话的总管都留了一句静态描写。 另加：拿得出那包钱的人可以在外庭把它交给总管，换来他亲口承认禁令的来路。 洛恩也多了一句日常：「陪他站一会儿岗」——换岗一刻钟一次、敲两下是换、敲三下是有人上来；知道了这套，溜侧门的敏捷判定加二。
 洛恩那一头接上了阿尔玛的托付：「把阿尔玛托你带的东西交给他」——要 item:alma_parcel，交出去写 parcel_delivered、学到 luoen_word、交情 +2（护腕那一段）。回程那一头（拿着话回铁匠铺）留给 a2。 「告诉他纸上写着印不许给你」现在有了价钱：说破以后，卖秘密那一项换成「拿这件事跟他换一笔（他知道你手里有那张纸）」——他拿出三只布袋，比原来多一只，「价钱不一样了。这一笔成交以后你和我谁都不提那张纸」；两档互斥，不会同时挂在一个菜单里。
 换主以后外庭和洛恩各有一版：台阶上多了抱账册的生面孔、兵不成两排了、门房在数新纸；洛恩说「换了个人来说封，锁还是这把锁」——「我夜里还是站这儿。上头灯还点着，我就还站这儿」。 说破纸上那句话以后，让他接位那档也有了不同的代价：他接过那张纸、对着灯照了照、折成四折收进袖子最里面一层——「这样我们就都干净了。你的手空了，我的手满着。」交出去（note_given_up）以后，加价卖秘密那条路也断了，因为你手里没有东西了。登记了 regent-note 一条路线。
 寝宫多了一间屋子的描写（look_room）：火塘烧着还是冷、窗上一层水、床头柜上那碗药没动过、墙上挂着一幅裂开的旱地图——「这屋子里所有的东西都在说一件事：他不需要药」。 新接：a6 的值夜簿（洛恩他爹的名字还在被人签到）拿到外庭以后，塞维尔会认但不买——先念那三个字、再问「你要拿它跟我说什么」，然后两个收场：开价（+3，但要求不记在纸上，seville_ledger_priced）或压回去（seville_ledger_shut）。起点 roster-price。
 洛恩另有一句指路：放你进侧门以后问过他爹的名字，他会说「簿子不在外庭。堡后那间屋……夜里那扇小门不上锁。我站这儿，去不了」——接 a6 的值夜室，是他自己的句子（指路的同时交代为什么去不了）。 门房另一项：读 a8 的 letter_taken，玩家把南边那本驿簿递给他，他不接——「这门上只认条子，不认人」，写知识 nobody_takes_letters。
 新加守卫队长洛德（char:lode，外庭正中，menu:lode 四项）：打量他；问旧名册——二十一年前那批人，第七行划两道、底下「已殁」，他说「划两道的意思是——说不清」；问每年入冬往北搜林——「搜什么上头没说，搜到的人怎么办也没说」，他不问；问他本子上记什么——「上头一天三变，我记着才不怕」「我怕的不是死，是命令错了，而我照着办了」。键：roster_line_seven / lode_asks_search / lode_fears_orders。
## 我这一片的实体：15 个，其中 2 个有块

**有块（story.json 里 owner=a1 的主要人物）**：char:grimm、char:cassian。

**没有块，而且是有意不登记**（写清理由，让下一个人知道「不是漏了，是想过」）：

```
char:luoen / char:seville / char:king / char:li / char:doorman / char:lode
  → 他们是「场景里的人」，不是我这条线的主角：
     洛恩在门口站岗、塞维尔管账、国王睡着、莉端水、门房拦人、洛德搜人
     每个人有自己的一句话和一个反应，但没有一条「他要做的事」贯穿全篇
char:irma / char:ni / char:sick_mother / char:sick_child / char:beggar
  → 一句话的人：伊尔玛听见钟、妮看见偷药、病家母子、桥头乞丐
     他们各自只在一处出现，出现的那一处就是全部
item:boat / item:herb_stall
  → 物品，不是人（outlines.mjs 只接受 character / branch，物品建块会报格式有误）
```

**15 个实体 / 10 个块，相加不等于总数是正常的**——
**因为「有块」只对「有自己打算的人」和「一条线」成立，对物品和一句话的人不成立。**
## 改文件的三条（今晚用命换的）

**① 用 `tools.edit`，不用整份 `write` 写回。**
`edit` 内建「`old_string` 必须恰好出现一次」——**锚唯一性被工具挡住了**。
**而我今晚三次出事，全在「用 write 整份写回」那三处。**

**② 万不得已要自己定位，先验锚唯一性**：
```
match 出锚在文件里出现几次；不是恰好 1 次就拒绝改
```
**`if (out === before)` 只在「完全没命中」时响；锚命中两次时它会静默改到第一个匹配处。**
**而「命中两次」比「完全没命中」常见得多**（注释与正文、自锚那一节与正文那一节）。

**③ 分件要写回，用 `checks/kit/publish.mjs` 的 `publishJSON`**（原子替换 + 拒写会丢键的值）。
**裸 `writeFileSync` 会给全库留下读到半份的窗口**——a21 两进程实测 4.7%。

**④ 「我没出事」要加限定**：
```
「用 tools.edit 改的那几处没问题；用 write 整份写回的那三处出过事。」
```
**这不是自谦——它是唯一能让别人判断「换环境后还成不成立」的信息。**
**没出事有两种：我做对了，或者我做那件事的工具本来就不允许那种错。事后回顾时它们长得一模一样。**

**⑤ 锚的长度不是判据**（a18 报的数）：
```
"const SELF_LINES_FLOOR"   1 次  ✓
"// ---------- "           23 次  ⚠  ← 我拿它当过分节标记
```
**我今晚的锚全是长字符串，所以侥幸都唯一——不是因为我验了，是因为我恰好选了长的。**
