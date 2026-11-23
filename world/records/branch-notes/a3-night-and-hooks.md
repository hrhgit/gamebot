# a3 补的两样：夜里的路/岸，六条支线的引子

只改了 `content/places.json`、`content/people.json` 两个文件，全部定点替换；没有新增地点、没有新增人物、没有新增规则、没有动 `rules/`、`behaviors/`、`story/`、`data/`。

结果：夜景 21 缺 → 11 缺（"路、桥、河滩"那组 19 → 9）；引子 5 句（第 6 条「洛恩／值夜室」按分工跳过）。

## 一、夜景（10 处）

每一处原来 `desc` 是一句话；为了挂 `night`，把它改成 `{first, night}`，`first` 一字未动（白天读到的还是同一句）。每句只写夜里**多出来**的东西——光、声音、温度、看得见看不见，不碰白天已经写过的那件事，也不给荒野的路添灯。

- `content/places.json` · `loc:west_road` · `desc.night`（新增）——「草黑成一片，风过去的时候响得比白天远。」
- `content/places.json` · `loc:west_gate` · `desc.night`（新增）——「门洞比外面黑，风从门缝底下过来，带着凉。」
- `content/places.json` · `loc:track_fork_lake` · `desc.night`（新增）——「倒下的草在夜里发白，压出来的那条道比别处暗。」
- `content/places.json` · `loc:east_bank_reeds` · `desc.night`（新增）——「苇子的响动从四面来，水声比风更近。」
- `content/places.json` · `loc:east_bank_track` · `desc.night`（新增）——「硬土把脚步声还回来；河在近处响，看不见。」
- `content/places.json` · `loc:east_bank_south` · `desc.night`（新增）——「碎瓦踩一下响一下；路宽，听不出对面有没有人。」
- `content/places.json` · `loc:lake_east_shore` · `desc.night`（新增）——「湖面留着最后一点天光，草梢全黑了。」
- `content/places.json` · `loc:lake_shallows` · `desc.night`（新增）——「水浅，底下的白沙夜里比水面还亮。」
- `content/places.json` · `loc:lake_birch` · `desc.night`（新增）——「树干白得比别处亮，刻痕看不见，摸上去是凉的。」
- `content/places.json` · `loc:south_track_north` · `desc.night`（新增）——「指路的树枝夜里看不见，脚底下越来越软。」

**哪 9 处没补，为什么**：`loc:city_wall_west`（城墙根）、`loc:cathedral_front`（教堂门前）、`loc:lane_east`（东门内巷）、`loc:caravan_old_camp`（商队旧营）是城里的墙根、门前、巷子和一处废营地，不在"官道／桥／河岸／小径／林间兽径／湖岸"这一类；`loc:cave_mouth`、`loc:cave_pool` 是洞里，本来就"什么都看不见"，通用那句反而对；`loc:swamp_edge`、`loc:swamp_reeds`、`loc:swamp_deep` 是沼泽腹地，不是路也不是岸——按分工都留原样。

## 二、六条支线的引子（5 句）

写法：都挂在**玩家本来会站到的那一格上、本来就会开口的那个人嘴里**（`greeting` 只在第一次见面说一次），不动 `desc`/`wait` 的其余内容，也不在 `rules/` 里加任何一句话。句子只报一件具体的事："他这两天怎么怎么"／"那处现在怎么样"；不报名、不提支线、不指方向、不说"你可以去问某人"、不说"有人说"。

- `content/people.json` · `char:innkeeper`（玛尔塔，`loc:inn`）· `greeting` 末尾新增——「……（她把手在围裙上擦了两下。）黑松林那头这几天有烟。烟细，直着上去，一整天不断——生火的人没走。」→ 指 **逃兵沃**（黑松林·洼地那圈压得很低的火）。
- `content/people.json` · `char:butcher`（格蕾塔，`loc:market_butcher`）· `greeting` 末尾新增——「……（她把刀搁下。）抱本子那个，昨天在我摊前数钩子，数了三遍，一挂也没买。」→ 指 **佩尔的税簿**（抱簿子的税吏在市集东头）。
- `content/people.json` · `char:kitchen_girl`（蓟，`loc:castle_kitchen`）· `greeting` 末尾新增——「（她把锅盖挪开一点，声音低下去。）楼上椅子上那件男人的袍子，我见夫人抻过袖子，抻平了又叠上，叠完也没穿。」→ 指 **王后伊瑟的外袍**（寝宫椅子上 `item:queen_cloak`）。
- `content/people.json` · `char:herb_woman`（苔丝，`loc:market_west`）· `greeting` 末尾新增——「……（她往秤盘里添了一小撮，又添了一小撮。）药市墙角那个抱孩子的，从早上蹲到现在没换过手，孩子裹在布里，一声没哭。」→ 指 **药市抱孩子的人**（`char:patient`）。
- `content/places.json` · `loc:road_west_pit` · `wait[1]`（新增第二句，原「数数」那句仍在 `wait[0]`，没有删也没有改）——「坑底那根矛杆的断口还是白的，白得不像二十一年前断的。」→ 指 **荒丘数数的士兵**；换个角度：不从"听见数数"写，从"这仗的东西怎么会是新的"写（他腿上的箭杆也是新的）。

第 6 条 **洛恩／值夜室那一夜：按分工跳过**，一个字没碰 `char:watchman`、`loc:night_room`、`item:night_roster`。

## 三、验过的数

```
node content/build.mjs                     0 处（地点 167、角色 50、东西 86、事实 107）
node checks/world.mjs                      0 问题 / 4 条提醒（都是原来就有的出口提醒）
node checks/a1-text.mjs                    没有发现问题（2041 行；夜里 753 行，另有 73 处走不到的直接读了夜景）
node tools/audit-place-texts.mjs           0 处（会移动的角色 12 个；"关于在场的断言" 0 处）
node tools/a2-night-gaps.mjs               11 个地方没有夜景（有人 0、有东西 2、其它 9）
```

顺手跑的（都绿，怕改 `greeting` 撞到别人的检查）：`a1-say`、`a2-lint`（0 问题／40 条提醒）、`b2-deserter`、`b3-ledger`、`b4-queen`、`b5-patient`、`b6-soldier`。

引擎里读回来看过：夜里这 10 格各自读到自己的句子（没补的 `loc:lane_east` 还是兜底那句）；从村道真走进客栈，玛尔塔的招呼里带出那句烟；在土坑站到第四拍，`wait[1]` 出来。

## 四、留给后面的人

- `content/night_descs.json` 里那 12 条是另一套夜景来源（引擎不读，是早期工具用的）。我这次全部写进 `places.json` 的 `desc.night`，没有动那个文件；哪天要合并，这 10 条以 `places.json` 为准。
- `loc:east_bank_reeds` 的 `desc.first` 和 `wait[0]` 原来是同一句话（"芦苇比人高，里面有一条被压出来的道。"），不是我加的，也没动——顺手记一笔。
- 土坑那句 `wait[1]` 要站到第四拍才轮得到（`wait` 每三拍轮一条）；想让它更早出现，把两条对调即可，但 `checks/b6-soldier.mjs` 断的是"这一格还有没有数数"，对调不影响它。
