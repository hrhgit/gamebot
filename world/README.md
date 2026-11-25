# 柳渡 · 一个沉睡的国王

一个跑在浏览器和命令行里的文字 RPG 世界引擎。中世纪奇幻：王国、村镇、教堂、魔法、鬼魂、龙和巨魔都是真的。
玩家在地图上走，走到人或东西跟前按 F 打开菜单，从菜单里做事、跟人说话；世界和角色的反应全部由引擎算出来，
不调用任何语言模型。

## 玩一下

```
node serve.mjs             → 打开 http://127.0.0.1:8123/（字符界面，方向键走、数字选、F 面对、Esc 取消、N 换一局）
node play.mjs              → 命令行里玩，输入编号
node play.mjs --seed 7     → 换一个种子（同样的种子同样的一串选择，结果完全一样）
node play.mjs --scene      → 只打印当前场景和选项（脚本、试玩工具用）
```

`node api.mjs` 是给检查用的出口：一行一个 JSON 请求，一行一个 JSON 回答（格式见 `checks/README.md`）。
它回答五种请求：开一局（`new`）、看现在能选什么（`choices`）、选一项（`choose`）、列规则（`rules`）、
**要一份地图（`map`）**——每个地方带所属的区，每条路带方向和怎么过去（`walk` 走过去 / `action` 靠动作过去）。
共用检查工具在 `checks/kit/`（用法见 `checks/kit/README.md`）。

自己跑一遍检查：`node checks/a2-play.mjs`（**不瞬移，把整局当玩家走一遍**）、
`node checks/a2-drive.mjs`（重放、说话、规则）、`node checks/a2-fuzz.mjs`（三个种子各乱按 400 下）、
`node checks/a2-web.mjs`（用假 DOM 跑网页那套代码，加 `--dump` 能把这台机器上看不见的那一屏打出来）、
`node checks/a2-stats.mjs`（数值：三档文案齐不齐、每种属性有没有涨的路、成功率表）、
`node checks/a2-outcomes.mjs`（**每一道判定的三档**：都掷得出来吗、三档之后世界是不是真的不一样、三档各自有没有后果）、
`node checks/a2-lake.mjs`（**支线「石滩上的名字」**：说给她听 / 带她走 / 不管她 三种收场 + 一条失败路线，都从开局走一遍）、
`node checks/a2-roadside.mjs`（**「路上的事」**：12 个地方、17 段痕迹（官道南段／岔口／矮坡／南边小路各两段，白天与夜里/清早与傍晚；村道东头／广场东头／广场中央／官道南口各一段；井台与沼泽边缘两段回声；城里三处——城墙西段白天/夜里两种光、教堂门前夜里的蜡）按时辰出现、只说一次）、
`node checks/a2-voice.mjs`（**动作有没有反应**：把玩家放到每个地方、点开每样东西真做一遍，反馈只有「你摸了摸狗」这种复述动作的列出来）、
`node checks/a1-unread-items.mjs`（**物件没人读**：世界里放着一件东西、全库没有一处提到它——报告，不判错）、
`node checks/a1-worst.mjs`（**最差玩法**：只走路、不说话、不拿东西，能不能走到一个结局、中途会不会卡死）、
`node checks/a1-props.mjs`（东西完不完整：能读的有没有字、能拿的有没有描写、每样有没有名字）、
`node checks/a1-rewards.mjs`（支线奖励有没有人跟进：拿到的东西，有没有人因为它说别的话）、
`node checks/a1-orphans.mjs`（孤儿规则：数据里那句删了、规则还挂着，永远不会被触发）、
`node checks/a1-facts.mjs`（设了但没人读的事实：世界记了一笔账、账本没人翻）、
`node checks/a1-map.mjs`（地图：从开局走得到几个地方，有没有“自己有出口却没人走进来”的段）、
`node checks/a2-lint.mjs`（内容里“写了但不会发生”的东西：不认的键、点不到的动作、抢同一个触发的规则、兜底把 unknown 当名字、支线有没有起因/经过/收场）、
`node checks/a1-endings.mjs`（五个结局：每个都有人设、有人读、有结算文字；第五个「照着老规矩解约」真的走得通）
`node checks/a1-watch.mjs`（洛恩：面包开口 → 说给总管/说给王后/拖着不管，三种去向都走一遍）
`node checks/a1-paper.mjs`（洛恩那条线的后半段：总管要他按手印把水声说成「檐沟」——队长保下 / 王后保下 / 他自己按了 / 来晚了，四种走法都从开局走）
`node checks/a1-noble.mjs`（支线「一张免赋的纸」：把总管要印 / 国王不会醒 / 一壶酒 / 什么都不做四种走法从开局走到收场）
`node checks/a1-fisher.mjs`（小事件「那一网」：帮老塞拉网，拉上空网 / 拉滑了 / 网撕了 / 网没了之后听他讲这张网）
`node checks/a1-chronicle.mjs`（「怎么解」的第三条路：从大教堂旧年志里读出那个字——不是祷，是还）
`node checks/a1-hunter.mjs`（支线「林口那几头狼」：下套子 / 给火把 / 都不做 / 失败之后还有火把）
`node checks/a1-digger.mjs`（支线「没人来领的那个人」：一块没名字的石头 / 丘顶那面被压平的草）
`node checks/a1-ferryman.mjs`（支线「压在船板底下的钱」：船板底下的钱 / 那道新水痕）
`node checks/a1-tim.mjs`（小事件「喷泉里那枚铜板」：帮他扔一枚、他替你许一个）
`node checks/a1-second-eye.mjs`（第二眼：往下看三眼不同、看里面两眼不同——`$target.desc` 的第二层）
`node checks/a1-runner.mjs`（小事件「一封往南的信」：面包 → 托付 → 马厩空着那一格 → 他走着送）
`node checks/a1-flower.mjs`（小事件「最后一枝花」：铜板 → 花 → 铜板压着花）
`node checks/a1-stable.mjs`（小事件「那一格一直空着」：马没了 → 不是北边 → 铺上干草）
`node checks/a1-knot.mjs`（小线「桥栏上那个结」：桥栏的新结 → 老柯认得不是本地打法）
`node checks/a1-kitchen.mjs`（小事件「数到三百」：小厨娘蓟数着总管站了多久）
`node checks/a1-zhou.mjs`（「车是我借的」：他三天后自己赶车走了，村口只留两道车辙；村西那块碑读过之后他才说那是他娘的）
`node checks/a1-sealed-door.mjs`（南街那扇钉死的门：门口的靴子、门板上的钉子，玛尔塔和老柯各说一半）
`node checks/a1-inn-bed.mjs`（后堂那张床：床板上的道道停在三十七——老柯在数日子，和御医那本记录是一个数）
`node checks/a1-know-pool.mjs`（知道得越多，说得出的不能越少：塞满 12 件内情之后，问贝恩/洛恩「知道什么」仍然 57 项、那件事还在里面）
`node checks/a1-unread-items.mjs`（物件没人读：谁都没有看过、拿过、读过的那些东西——报告，不判错）
`node checks/a1-ti-paper.mjs`（一张干纸：给小蒂 → 她描出告示上被雨泡糊的「本年缓，明春并征」→ 老柯把它讲明白）
`node checks/a1-chip.mjs`（小事件「最后那张桌子」：客栈伙计奇普说的那只永远满着的杯子）
`node checks/a2-lantern.mjs`（**支线「舱口那盏灯」**：守着 / 拿走 / 不管 三种收场 + 一条失败路线，都从开局走一遍；**收场之后回来还能看见的几处**也在这条里断言）
`node checks/a1-heading.mjs`（洛德记下你要去的地方：说了要记、下次见面会核对）
`node checks/a1-stations.mjs`（主线两站的凭据：每站至少三条路，每条拿得到、有人读）
`node checks/a1-carrying-news.mjs`（把村里的事讲给布兰听：嘴 +1 一次、三件凑齐脑子 +1 一次，同一件事讲第二遍不涨）、
`node checks/a1-secret-price.mjs`（卖真相那条路的价：多知道一件，钱就不一样——三枚 vs 十二枚，钱真的进背包）、
`node checks/a1-per-secret.mjs`（**问「知不知道某一件」就得答那一件**：内容点名哪件、规则答哪件、正文就是那一句；通用那条 `voice_<人>_know` 不许拿某个人的点名答案当正文——r5 的 I00610758 与老周那句「井见底了」）、
`node checks/a1-priest-bridge.mjs`（村里查到的被带到王上身上：失旗 → 布兰反问 → 城里让人摘的 → 他自己说出那一夜；不用掷骰的第二条路；9 段）
`node checks/a1-stats.mjs`（数值：带判定的动作、一次随机走里的成长、四种属性有没有各自的活路）、`node checks/a1-fixed.mjs`（清单，不判红：固定文字里"一直/永远/从来不"这类**关于人的断言**——`desc` 第一句 + `persona` 全句；主语是人、玩家又可能改变这件事的，改成"此刻"或交给规则）
`node checks/a1-layers.mjs`（口吻数据里写了但没有任何规则会说的句子）、`node checks/a1-pronoun.mjs`（旁白把「她」「它」写成「他」）、
`node checks/a1-text.mjs`（玩家看到的文字里有没有生 id、没填的模板、兜底词）。
node checks/a1-brackets.mjs   玩家看到的每一段字里左括号与右括号必须一样多（试玩 47：旁白没关括号）
node checks/a1-tell-where.mjs 说得出见过的东西（稻草人在西野）+ 去过的地方不会被词池截掉
node checks/a1-bridge-toll.mjs 石桥买路钱（面对面那条路）：有选项 / 钱真的从手上扣 / 付完路真的开
node checks/a1-bridge-walk.mjs 石桥买路钱（**照玩家的走法**：从前一格被挡住时付钱；不用瞬移）

走路的时候能做的事：四个方向的走、面对跟前的人或东西（F）、**站一会儿（算一拍，时间会往前走）**、
手上拿着东西时还有一项「你手上（N 件）」——点开是手上的每一样，可以打量、放下、交给别人。
（**那个 N 是接口**：环境的基础检查读它，拿它和清单里每叠的数量之和比——改标签之前先看 `checks/base.mjs`。）

## 目录

| 路径 | 是什么 |
| --- | --- |
| `engine/` | 引擎：`load` 读资料、`model` 世界状态、`render` 中文、`map` 字符地图、`talk_builtin` 说话的空、`rules` 规则执行、`game` 一局游戏（**引擎的形状和规矩见 [engine/README.md](engine/README.md)**） |
| `data/world/` | 世界内容：地点、角色、物品、中文名表、初始事实、开场白（多个文件按文件名排序合并） |
| `behaviors/` | 行为模板：东西有什么菜单、每件事什么条件下做得成、做完怎么变、敌人有哪几种对付办法 |
| `grammar/` | 沟通语法：句型、表情、词；`parse.mjs` 解析器；`talk.mjs` 说话时一个空一个空往下选 |
| `checks/` | 检查：每条只管一层（接口 / 规则 / 主线 / 文字 / 真走一遍 / 语义 / 内容结构），**分工和七道静态断言见 [checks/README.md](checks/README.md)** |
| `rules/` | 规则和记忆：听见什么、看见什么之后角色怎么反应 |
| `numbers/` | 属性、判定、骰子（可重放） |
| `story/` | 主线：七段（传闻 → 上路 → 进门 → 查因 → 解法 → 交还 → 结局）、每一段的几条路和指路的话 |
| `checks/` | 检查：基础检查 `base.mjs`、成员各自加的检查 |
| `records/` | 工作记录：`decisions/` 每个人的决定、`journal/` 走过的路、`checks.md` 定时检查的结果 |
| `web/` `build/` `serve.mjs` | 网页版和它的打包 |
| `content/` | 内容生成脚本（a3 的），改完重跑 `node content/build.mjs` |

## 它是怎么运作的

- **时间按拍走**：玩家每做成一件不是取消的事（走一格、在菜单里做成一件事、说一句话），世界走一拍；玩家不动，世界不动。
- **一拍的顺序**固定：玩家的事生效 → 在场的角色记下来 → 每个角色按规则反应（最多一条）→ 没反应过的看定时规则 → 主线看要不要进下一阶段 → 世界钟走一格（24 拍一天）。
- **状态是快照**：`api.mjs` 里每个状态是一份完整的世界快照，编号 `s0`、`s1`……，同一个状态可以试好几种选择。
- **记忆**：角色只记得自己在场时看见的事、听见的话和自己说过的话；规则可以按记忆决定怎么反应。
- **判定**：2d6 + 属性 + 加减，和难度比，三种结果（成 / 勉强 / 没成）。骰子的状态跟世界一起存，所以能重放。
  **玩家随时能看见自己的数值**：走路菜单里永远有一项「看看自己」——**不花时间、不算一拍**，
  列出力气／手快／脑子／嘴和生命，还有一句“哪样管什么”。
  涨了会有一句话（「你开口的时候，嗓子比刚才稳。」这类），**不会静悄悄地涨**；
  属性到顶就不再涨（数值不出圈），涨不动的时候也不会假装涨。
- **主线**：世界里的几个事实（`stage(story:main, stage:rumor)`）。玩家自由玩，世界不派任务、不锁路、不传送，
  但角色的回话、请托、东西放在哪、路通向哪，都往主线上偏一点。

## 加内容

- **地方、人、东西**：往 `data/world/*.json` 加条目（格式见 `data/world/` 里现有文件，或看 `engine/model.mjs` 的 `makeWorld`）。
  出口可以写成 `"north": "loc:x"`，也可以写成 `{ "to": "loc:x", "gate": {"fact": "..."}, "blocked": "..." }`——`gate` 不满足就走不过去，
  `gate` 里也能写 `{"compare":"step","of":"world","op":">=","to":40}`。
- **地方的两段描写**：`"desc": { "first": "第一次看到……", "after": "再来时……", "history": "来得多了才知道的来历……" }`，
  第 1 次读 `first`、第 2 次读 `after`、第 3 次起读 `history`。
- **角色的开场话**：`"greeting"`。第一次见到这个人才说，只一次；念过之后这个人就有 `met(char:x)` 这个事实。
- **会走动的人**：`"wander": ["loc:a", "loc:b"]`（可选 `"wanderEvery": 6`）每几拍换一站。
  `"active": true` 的人不管玩家在不在跟前，每拍都看一次自己的规则（“有人来找你”靠这个）。
- **菜单和行为**：往 `behaviors/*.json` 加 `traits`（性质和它的菜单）、`actions`（一件事怎么算做成、做完世界怎么变）、
  `encounters`（某个敌人自己的几种对付办法）。显示条件用 `"shown_when": { "fact": "not open($target)" }`；
  想自己控制做完显示什么字，用 `"show": "$target.text"`。
- **角色怎么反应**：往 `rules/*.json` 加规则：`who` 是谁、`when` 听见/看见/每拍、`if` 还要满足什么、`then` 怎么反应。
  `who` 可以是人（`char:x`）、某一类人（`trait:person`），**也可以是一个地方**（`"who": "loc:lake_altar"`）——
  玩家在那个地方做的事（放下东西、站着等）、那一拍发生的事都能挂到地方上，`$self` 就是这个地方。
  回话可以配一句口语：`{ "say": "{tell: at(char:smith, loc:forge)}", "text": "铁匠铺啊。她敲得我这耳朵嗡嗡的。" }`；
  纯描写（不是谁说的话）再加 `"narration": true`，那一行就不套“谁：「…」”。
  `say` 里的变量填不出来时，只要写了 `text`，那句话照样说出来。
- **说话**：改 `grammar/base.json`（句型和例句）和 `grammar/talk.json`（每个空里能选什么）；`node grammar/parse.mjs --examples` 要全过。
- **主线**：改 `story/base.json` 的七个阶段、`leads`、`next_when`、`arrive_text`（推进到这一段时的一句落点话）、
  `about`（给玩家做参照）和 `idle_about`（算“多久没碰主线”）。
  **`next_when` 是“离开这一段的条件”，不是“进入下一段的条件”**——所以最后一段的 `next_when` 永远不会被读；
  想让玩家进到结局那一段，把条件写在倒数第二段的 `next_when` 里（`a2-lint` 会提醒）。
- **词的中文**：`data/world/40_names.json`。动词性的心情词想直接接在人后面，写 `"mood:xxx": { "name": "盯着", "use": "verb" }`。

## 世界里的钟和记号

- 第 0 拍是第一天早上八点，24 拍一天。事实表里 `night(world)` 表示夜里；规则能读 `hour(world)`、`day(world)`。
- `been(player, loc:x)`：第一次到某个地方后一直有这个事实；`visits(loc:x)` 是来过几次。
- `stage(story:main, stage:rumor)` 是主线走到哪，`stage_index(story:main)` 是第几段（0 数），`idle(story:main)` 是多久没碰主线。

## 检查

```
node checks/base.mjs        基础检查：api.mjs 的协议、重放、说话的空与回答、规则（受限环境里可能开不了子进程）
node checks/a1-say.mjs      每个角色 × 每种说法，回答必须有区别（静态断言七道）
node checks/a1-quests.mjs   支线能不能收场 + 办完之后回声会不会响
node checks/b3-ledger.mjs   支线「一页账」：三个入口、四种收场（保田/卖田/拖到开春/不管）+ 回声
node checks/b2-deserter.mjs 支线「一个逃兵该不该回去」：交出去 / 藏起来 / 不管 / 劝他回去 / 把搜林的人骗走，五种走法各走一遍
node checks/b4-queen.mjs    支线「她每天叠的那件外袍」：替她瞒 / 让她说出去 / 你替她担，三个入口三种收场各走一遍
node checks/b5-patient.mjs  支线「药市的一天」：御医破例 / 苔丝赊半副 / 走开再回来，三种收场 + 一条失败路线
node checks/b6-soldier.mjs  支线「数到二十一」：刻完还给他 / 刻完自己留着 / 不管，三种收场 + 空手刻不动
node checks/a2-granary.mjs  支线「空仓」：揭发 / 替他遮 / 不管（铺子被钉、恩德按了手印）三种收场 + 一条失败路线 + 收印 / 揭发之后不接印 / 三样东西各问一句
node checks/a2-lost.mjs     支线「被留下的那个人」：带他回来 / 只把话带回来 / 沼泽把他收回去 + 一条失败路线
node checks/a2-lantern.mjs  支线「舱口那盏灯」：守着 / 拿走 / 不管，三种收场 + 一条失败路线（拿走之后回头也守不成）+ 收场之后回来能看见的几处
node checks/a1-slots.mjs    说话的空够不够：每句至少 3 个空、每空至少 3 个选项
node checks/a1-story.mjs    主线七段 + 五个结局 + 夜路 + 王后门路 + 支线奖励链
node checks/a1-ways.mjs     DIRECTION 第 1 条：每一道门（story/base.json 的 next_when）由几处世界上的东西推开（独木桥/死门会红）
node checks/a1-layers.mjs   口吻数据里写的每一句，规则里真的接住了吗
node checks/a1-pronoun.mjs  旁白的人称：她/它表里的人不许被写成「他」（表在 grammar/talk.json）
node checks/a1-per-secret.mjs  「问知不知道某件事（那件）」：内容点名的每一件都要有一条答这一件的规则
node checks/a1-text.mjs     玩家看到的字：生 id、没填的模板、连续标点、没翻译的谓词
node checks/a2-play.mjs     **不瞬移**把整局当玩家走一遍：主线 + 五个结局（外加翻墙、御医记录、断约三条支路）
                            换骰子再跑一遍：`A2_PLAY_SHIFT=4 node checks/a2-play.mjs`（0–5 都验过）
node checks/a2-drive.mjs    引擎：重放、说话的空、回答是否不同、人称、菜单栈、快照、网页打包
node checks/a2-fuzz.mjs     三个种子各连点 400 下（偏着对话和打架），查崩溃、不确定性和文字硬伤
node checks/a2-web.mjs      用假 DOM 把网页那套代码跑一遍（`--dump` 打印那一屏）
node checks/a2-lint.mjs     内容自检：写了但不会发生的东西（不认的键、点不到的动作、抢同一触发、Markdown 会露出来、支线完整度）
node checks/a2-voice.mjs    通用完成句清单：把玩家放到每个地方、点开每样东西，看反馈是不是只有「你摸了摸狗」这一句
                            （`--all` 打全部；只在某个主线阶段才有反应的行不算）
node checks/a1-tiers.mjs    判定的三档要真的不同：失败档不能把成功档该给的东西全给了
node checks/a1-noluck.mjs   每颗骰子都取失败档：从 road 到 castle 到 cause 到某个结局，还走得下去吗
node checks/a2-lake.mjs     支线「石滩上的名字」：说给她听 / 带她走 / 不管她 三种收场 + 一条失败路线，都从开局走一遍
node checks/a2-roadside.mjs   「路上的事」：12 个地方、17 段痕迹（含两段回声与城里三处），都按时辰出现、只说一次
                            （名字、发带、戒指、平石的窝四样互相对上，才走得通）
node checks/a1-stats.mjs   数值：带判定的动作、一次随机走里的成长、四种属性有没有各自的活路
node checks/a1-map.mjs     地图：从开局走得到几个地方、有没有“自己有出口却没人走进来”的段
node checks/a1-facts.mjs   设了但没人读的事实；`once` 名字有没有重名
node checks/a1-orphans.mjs 孤儿规则：数据里那句删了、规则还挂着，永远不会被触发
node checks/a1-rewards.mjs 支线奖励有没有人跟进：拿到的东西，有没有人因为它说别的话
node checks/a1-worst.mjs   最差玩法：只走路、不说话、不拿东西，能不能走到一个结局（三个种子都跑）
node checks/a1-props.mjs   东西完不完整：能读的有没有字、能拿的有没有描写、每样有没有名字
node checks/world.mjs       世界数据自检（坐标、出口、事实、秘密的 holders 和实际 knows 是否一致）
node build/bundle.mjs       改完数据之后重新打包网页用的 world-data.js
```

运行环境会定时跑基础检查和 `checks/` 下的检查，结果写进 `records/checks.md`。

