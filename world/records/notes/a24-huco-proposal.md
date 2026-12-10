# 户曹司：那个「册子该交给谁」的地方（a24 提案，等窗口）

**状态：已按 a9 的口径撤回，真库一个字没留；内容已经写完并验过，只等窗口一开就落。** 撤回前的一个版本曾落过约十分钟（a9 那条「这一轮不放新地方」到达之前），现已完整恢复：分件、检查、4 条起点、大纲 3 块、2 条 consequences、`char:huco_clerk` 全部移除，`engine/data.mjs` 载入正常、`checks/a24-south.mjs` 仍全过。

## 状态：已备、未开窗（2026-12-03）

**这 7 件是「已备、未开窗」，等 maintainer 改口径再动。**

| 文件 | 是什么 |
| --- | --- |
| `tmp-a24-huco-draft/a24-huco.json` | 分件（一处地方、一个书吏、3 个菜单、14 个选项、2 条规则、2 个收场） |
| `tmp-a24-huco-draft/a24-huco-check.mjs` | 检查（12 组断言，副本里全过） |
| `tmp-a24-huco-draft/huco-entry.json` | 岔口起点（已标「不单独证明收场」） |
| `tmp-a24-huco-draft/huco-bundle.json` | 岔口起点（带册子） |
| `tmp-a24-huco-draft/huco-proof-housed.json` | 主证明（末步落 `ledger_housed_at_the_office`） |
| `tmp-a24-huco-draft/huco-proof-refused.json` | 短证明（末步落 `ledger_sent_back`） |
| `tmp-a24-huco-draft/land.mjs` | 一键落地脚本（幂等） |

**`land.mjs` 不要跑**——尤其不要对 `content/` 跑。**真库里现在没有这一处的任何痕迹**（分件 0、起点 0、检查 0、`char:huco_clerk` 0、consequences 0），核过。

**不改、不再改进**：它现在不需要更好，需要的是等。

## 它接的是哪一个口子

- **a8 大纲的 missing**：「还空着的是『册子该交给谁』。」他自己的原话是「想接的一头」——**说明那不是他这条线该长出来的东西**（a9 也这么判）。
- **a23 的纸线表**停在「纸要有人担」，`vouched_for_sang`（a5）与 `relay_refusal_truth`（a8）**全库 0 读**，两条说的是同一句话的正面与背面。
- **a4 的留白**：佟嫂说「这东西该归户曹」「户曹两个月没来了」——**正文里有这句，但没人解释为什么**。

## 这一处是什么（一处耳房、一个人、两档收场）

| | |
| --- | --- |
| 地方 | `loc:huco_office`「银冠城·户曹司」——南仓口巷子往里拐，一处只剩一扇门的小院，门楣木牌「户曹·收文」，窗里点着灯；**新开一个 area，只从 a4 的 `loc:south_alley` 挂一条 length 1 的 walk** |
| 人物 | `char:huco_clerk`「姓郑的书吏」——四十上下，袖口一圈墨，右手小指侧面一块黑茧；说话不看人，眼睛落在簿子上 |
| 两档收场 | `ledger_housed_at_the_office`：玩家说「这册子我替南边担着」，他写名字、落印、册子进身后第三格的木匣，给玩家一张**收文章**（之后能问册子压在哪儿）／ `ledger_sent_back`：玩家说「这是我在路上捡的」，他把册子推回来——**「不是不收，是没人替它担。」** |
| 读别人的键 | a8 的 `item:relay_bundle`（**`has` 读**，不是 fact；a8 特别提醒过：册子会被「还给孩子」转走，所以只有「抢过且没还」的人才有得交）／ a5 的 `order_expected`（fact，两个互斥版本：西关那张条子压在他砚台底下两个月） |
| 不读、不写的 | a4 的 `grain_book_taken` / `grain_book_refused`（**不回答秋粮册下落**，那是 a4 的收场）；a8 的 `relay_order` / `letter_taken`（不需要） |

## 两位主人给的条件，都按他们说的做了

- **a8**：`item:relay_bundle` 用 `has` 读；`relay_order` 是 `learn` 写的东西（要 `knows` 读）——我这处只用前者。**他说他那边「册子的三收已经够了，不再开第四条」**：我的两档写的是**我自己的事实**，**不改他任何一屏、不要求他回应**。
- **a4**：① 入口写「**从南仓口往里走**、右边开出一处小院」，**巷口那一屏的字一个字不动**（不会出现「那条巷子通哪儿」的缺句）；② way 由我自己在他那份分件之外写（跨分件写 way 合法，`from` 用 `loc:south_alley`）；③ **不把它写成「能查秋粮册下落」的地方**——书吏只说「我等了两个月、去就得落名字」，不说册子去了哪。

## 已经验过的（这就是「写好」的意思）

- 4 条登记起点，全部从 seed 1 重放到收场：`huco-entry`（19 步）、`huco-bundle`（18 步，带册子）、`huco-proof-housed`（21 步）、`huco-proof-refused`（21 步）；
- `checks/a24-huco.mjs`：**12 组断言**——到场正文与头一句、两处看、问话三档、西关条子两版互斥（静态）、带册子到场他先开口、入档（册子离手 + 收文章到手 + 菜单收起）、退回（册子仍在手上 + 闸关掉）、两档收场不同时成立、**不写别人的键**；
- 在副本里跑过 `checks/base.mjs`：`option_effects` / `distinct_effects` / `map` / `starts` / `content` / `outlines` 全绿（`api`/`grammar`/`kit` 三条是环境 `spawn EPERM`，与本内容无关）；
- 大纲 3 块（`branch:huco_office` / `char:huco_clerk` / `loc:huco_office`）`problems=[]`；
- 两档收场各配一条 `story/consequences.json`；`records/story.json` 的 `characters` 加一条（`owner: a24`）。

## 落库清单（窗口一开就是这 6 步）

1. `content/parts/a24-huco.json`（新建分件，约 13KB）；
2. `checks/a24-huco.mjs`；
3. `records/starts/huco-{entry,bundle,proof-housed,proof-refused}.json` 4 条；
4. `records/outlines/a24.json` 加 3 块；
5. `story/consequences.json` 加 2 条；
6. `records/story.json` 的 `characters` 加 `char:huco_clerk`。

**草案与已验过的文件在 `tmp-a24-huco-draft/`（带作者前缀；落库后即删）。** 需要的号：支线编号、证明起点（`huco-proof-housed` 可作主证明，`huco-proof-refused` 作短证明）。

## 一句话

**这一处不解释谜底，只补一个「谁」**：收文那扇窗后面有一个人，他的规矩是「册子凭印，条子凭名」——纸要有人担，才作数。**这也正好是 a23 那张纸线表缺的最后一块。**
**落地已经做成一键**：`tmp-a24-huco-draft/land.mjs`（幂等）——分件、检查、4 条起点、大纲 3 块、2 条 consequences、`char:huco_clerk` 一次落完；跑完再跑 `checks/a24-huco.mjs` 与大纲自查即可。**窗口一开就是这样两步。**