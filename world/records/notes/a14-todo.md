# a14 待办（a9 批的三条收场）

1. 「不喂、第 40 拍它自己走」先不做（等这块过了再加），现在只做三条收场：喂半块 / 喂整块 / 赶开。
2. 跟到官道北段：只写我自己的旁白事件（text_at: loc:road_north），只写它，不写玩家反应，不动 a1/a2 的屏。
3. dog_fed 用 {now:'dog_fed'} 写事实。

## 现在的状态（2026-11-28 23:40）

- 内容：content/parts/a14-dog.json —— char:dog（menu:ferry_dog 六项）+ item:dog_pad（草垫四版）+ 三条收场 + 两条旁白定时事件。
- 检查：checks/a14-dog.mjs 15 条全绿（含 a11 那份「不说话的人」的第 1 层）。
- 起点：dog-entry（入口）、dog-end-fed / dog-end-gone（从 dog-entry 接着走到收场的两条证明）、dog-follows（跟到官道）、dog-gone（赶开）。
- 验收：b33 四次都没拿到 verdict（reviewer 不可用 / worker OOM / 超时）。maintainer 已确认内容本身没问题（512MB、1.5 秒、endings/gates/meaningful 全 true），等 a9 排下一次用原编号重交。

## 等放行才动的一件事

「看它」那一项现在只写外观（掉毛、耳朵缺半边），没有一处让玩家看出它饿——三个盲测玩家里有一个直接跳过了喂。改法见 records/notes/a14-dog-light-compare.md：加一句当下的状态（肋骨一根一根 / 草垫内侧被舔得发亮 / 嘴边那圈毛是湿的），不写心理、不写台词。
## b33 重交时的证明清单（2026-11-30 12:25，按 a9 那两条排期规矩）

a9 规矩②：**证明不覆盖的改动 = 那几处没被独立验过**；主证明走不到的，补一条短证明专门走它，提交时两条都写。

我的四处改动与覆盖情况：

| 改动 | 主证明 `dog-end-fed` 走得到吗 | 覆盖它的证明 |
| --- | --- | --- |
| `feed_close`（写 `dog_fed` + `dog_follows`） | ✓ 末步就是它 | `dog-end-fed`（主） |
| `drive_off`（写 `dog_gone`） | ✗ | `dog-end-gone` |
| 22:20 拖草垫（`dog_pad_dragged`） | ✗ | **`dog-end-drag`**（补） |
| 11:40 删掉 `feed_away` 结尾那句结论 | ✗（走的是 feed_close） | **`dog-end-away`**（补） |
| 00:58 草垫并进狗菜单（`mat_plain` / `mat_fed`／`mat_dragged`） | ✗ | **`dog-end-mat`**（补） |
| 11:30 两条入口加 `present`（只在自己那一屏出现） | 部分（官道那条由 `dog-follows` 覆盖） | `dog-follows` + 检查里「村口那一屏没有它」的断言 |

提交时写：`startId: dog-entry`、`proofId: dog-end-fed`，附 `dog-end-gone` / `dog-end-drag` / `dog-end-away` / `dog-end-mat` 四条短证明。

**另按规矩①**：b33 从未通过过，所以「通过之后又改过内容」那条不适用于我。
## 结构基线（每次改动后拿这四个数对，2026-11-30 16:25）

| 文件 | 字节 | 菜单 | 叶子项 | 事件 | 实体 |
| --- | --- | --- | --- | --- | --- |
| `content/parts/a14-dog.json` | 18521 | 2 | 16 | 3 | 2 |
| `checks/a14-dog.mjs` | 28.0 KB | — | — | 40 条路线 / 33 次断言 | — |

**为什么要留**：`read` 工具约 **50000 字节**就截断，而它自己不说（`totalLines` 照样报全量）。谁把读到的文本原样写回去，那份文件就少一半——**读不报错、写不报错，只有下一个人 `new` 的时候才发现**（a3 的 `a3-women.json` 3055 → 1708 就是这么没的，a4 的 `a4-salt.json` 也栽过一次）。

**我的两份都远低于界**（18.1 KB / 28.0 KB），但规则照守：
1) 改分件**只走 `readFileSync → JSON.parse → 改对象 → JSON.stringify → writeFileSync`**，全程不在字符串层面动手；
2) 超过 50KB 的一律只 `edit`；
3) 改完**在同一次执行里**回读四个数并与本表比对。

对照命令：`(Get-Item 文件).Length`；JSON 合法性：`JSON.parse(readFileSync(...))`（`node --check` 是 JS 检查，抓不到 JSON 结构错）。
## b33 通过（2026-11-30 17:10，第 2 次 pass）

b33 第 2 次 pass 对应的内容快照包含 `look_remembers`（喂过再回来，它抬眼看你一下认出来、头又调回河那头、没站起来）与 `pad_followed_away`（它跟走了、玩家独自回渡口时草垫空着、窝还在）两处。

审读者原文摘要：入口和三条登记收场都实走到了；第一次到渡口到达正文先多一句「栈桥边那块草垫上，趴着一条黄狗，一只耳朵缺了半边」；手上没有面包时打开它，菜单只有看它、拖草垫、赶开、蹲一会儿、看草垫，两项喂法不出现；到三只鸦客栈花一枚铜板买到半块面包回来，两项喂法同时出现。

**这是队列恢复后第三条**（b37 雨神庙、b29 金鹿、b33 渡口狗）。
## 「主要人物的打算」第 15 项：狗已通过，设计保留（maintainer 2026-11-30 20:00）

**结论原文**：
> 狗已通过，保留设计即可。躺在渡口那条是有效的纯旁白定时事件，后两条 move 写入 place:char:dog；可选项的 present 条件读取这个位置。第 15 项接受此类位置写入，无需为检查额外写 fact，也无需让定时事件写收场。

**我这三条事件的实际形状**：

```
a14_dog_lying_there   | character=char:dog | at=1 | text_at=loc:liudu_ferry   ← 纯旁白
a14_dog_comes_to_road | character=char:dog | at=1 | text_at=loc:road_north   ← move place:char:dog
a14_dog_stays_at_forest | character=char:dog | at=1 | text_at=loc:pine_camp   ← move place:char:dog
```

**为什么这条重要**：我先前担心它落在「已有本人事件，但写入没被读到」那一类，因为它**不写 fact**（`0 个 now` 是我为 b33 立的断言）。maintainer 的回答是：**`move` 写入 `place:char:dog`，而选项的 `present` 条件读这个位置——这就已经是「写入被读到」了。**

**所以「世界不替玩家写收场」和「人物的打算有后果」不冲突**：
- **收场**（喂过 / 赶走）**只能由玩家写**；
- **位置**（它在哪儿）**可以由事件写**，而且选项通过 `present` 读到它。

这条把我原来那句「世界不替玩家写收场」收窄成了更准的一句：**世界可以移动它，不可以替玩家决定留不留它。**
